import { Emitter } from './emitter';
import { uid } from './id';
import { qualityLevel, type Quality } from './quality';
import type {
  ApiRTC,
  ChatMessage,
  ConnectionState,
  Facing,
  JoinOptions,
  Measure,
  MediaKind,
  PeerCapabilities,
  Pin,
  RoomEvents,
  Stroke,
  WireMessage,
} from './types';

const idOf = (contact: unknown): string => {
  const c = contact as { getId?: () => unknown; id?: unknown } | null;
  return String(c?.getId?.() ?? c?.id ?? contact ?? '');
};

/** Une conversation ApiRTC vue comme une « salle d'assistance » à deux personnes. */
export class Room extends Emitter<RoomEvents> {
  readonly role: JoinOptions['role'];
  readonly name: string;

  private conversation: ApiRTC;
  private local: ApiRTC = null;
  private screen: ApiRTC = null;
  private peer: ApiRTC = null;
  private kinds = new Map<string, MediaKind>();
  private remoteIds = new Map<string, MediaKind>();
  private facing: Facing;
  private _state: ConnectionState = 'idle';
  private offData?: () => void;
  /** Disparition de la caméra du pair en attente de confirmation (changement de caméra, micro-coupure) */
  private goneTimer: ReturnType<typeof setTimeout> | null = null;
  private peerSwitching = false;

  constructor(
    private api: ApiRTC,
    private ua: ApiRTC,
    private session: ApiRTC,
    opts: JoinOptions,
  ) {
    super();
    this.role = opts.role;
    this.name = opts.room;
    this.facing = opts.facing ?? (opts.role === 'guest' ? 'environment' : 'user');
  }

  get state(): ConnectionState {
    return this._state;
  }
  get currentFacing(): Facing {
    return this.facing;
  }
  get sharingScreen(): boolean {
    return this.screen !== null;
  }
  get micEnabled(): boolean {
    return this.local?.isAudioEnabled?.() ?? false;
  }
  get cameraEnabled(): boolean {
    return this.local?.isVideoEnabled?.() ?? false;
  }

  private setState(s: ConnectionState) {
    if (this._state === s) return;
    this._state = s;
    this.emit('state', s);
  }

  async join(): Promise<void> {
    this.setState('connecting');
    try {
      this.conversation = this.session.getOrCreateConversation(this.name);
      this.bindConversation();
      this.bindData();
      this.local = await this.openCamera({ facingMode: { ideal: this.facing } }, true);
      await this.conversation.join();
      await this.conversation.publish(this.local);
      this.emitLocal();
      this.setState(this.peer ? 'live' : 'waiting');
      void this.announceCapabilities();
    } catch (e) {
      this.setState('error');
      this.emit('error', e instanceof Error ? e : new Error(String(e)));
      throw e;
    }
  }

  private quality: Quality = 'good';
  private pendingQuality: Quality | null = null;

  /** Lisse la qualité (deux mesures identiques d'affilée) puis réduit ou rétablit la vidéo envoyée. */
  private onStats(stats: unknown) {
    const level = qualityLevel(stats);
    if (!level || level === this.quality) {
      this.pendingQuality = null;
      return;
    }
    if (this.pendingQuality !== level) {
      this.pendingQuality = level;
      return;
    }
    this.pendingQuality = null;
    const wasPoor = this.quality === 'poor';
    this.quality = level;
    this.emit('quality', level);
    if (level === 'poor' || wasPoor) {
      // Le son passe avant l'image : on allège la vidéo envoyée tant que la liaison est mauvaise.
      const video =
        level === 'poor'
          ? { width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 12 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
      void Promise.resolve(this.local?.applyConstraints?.({ video })).catch(() => undefined);
    }
  }

  private bindConversation() {
    const c = this.conversation;
    c.on('streamListChanged', (info: ApiRTC) => {
      if (info.isRemote !== true) return;
      const id = String(info.streamId);
      if (info.listEventType === 'added') {
        // Sans type fourni par apiRTC, un second flux de l'agent est forcément son partage d'écran :
        // sinon il écraserait sa caméra au lieu de passer au premier plan.
        const typed = info.contentType;
        const hasCamera = [...this.kinds.values()].includes('camera');
        const isScreen = typed === 'screenSharing' || (typed === undefined && hasCamera);
        this.kinds.set(id, isScreen ? 'screen' : 'camera');
        this.peer = info.contact ?? this.peer;
        c.subscribeToStream(id);
        this.send({ v: 1, t: 'hello' });
      }
    });
    c.on('callStatsUpdate', (e: ApiRTC) => this.onStats(e?.stats));
    c.on('streamAdded', (stream: ApiRTC) => {
      const id = String(stream.streamId);
      const kind = this.kinds.get(id) ?? 'camera';
      this.remoteIds.set(id, kind);
      if (kind === 'camera') {
        // Le flux revient : c'était un changement de caméra, pas un départ.
        this.cancelGone();
        this.peerSwitching = false;
        this.setState('live');
      }
      this.emit('remote-media', {
        id,
        kind,
        attach: (el) => stream.attachToElement(el),
        snapshot: (opts) => this.snapshotOf(stream, opts?.highRes === true),
      });
    });
    c.on('streamRemoved', (stream: ApiRTC) => {
      const id = String(stream.streamId);
      const kind = this.remoteIds.get(id) ?? 'camera';
      this.remoteIds.delete(id);
      this.kinds.delete(id);
      if (kind === 'camera' && ![...this.remoteIds.values()].includes('camera')) {
        // Le dernier flux caméra disparaît : on laisse un délai de grâce avant de parler de départ.
        // Un changement de caméra annoncé en laisse davantage (la caméra met du temps à s'ouvrir).
        this.scheduleGone(id, kind);
        return;
      }
      this.emit('remote-media-removed', { id, kind });
    });
  }

  private goneArgs: [string, MediaKind] | null = null;

  private scheduleGone(id: string, kind: MediaKind) {
    this.cancelGone();
    this.goneArgs = [id, kind];
    this.goneTimer = setTimeout(
      () => {
        this.goneTimer = null;
        this.goneArgs = null;
        this.peerSwitching = false;
        this.emit('remote-media-removed', { id, kind });
        this.peer = null;
        if (this._state === 'live') this.setState('waiting');
      },
      this.peerSwitching ? 10000 : 1500,
    );
  }

  private cancelGone() {
    if (this.goneTimer) clearTimeout(this.goneTimer);
    this.goneTimer = null;
    this.goneArgs = null;
  }

  private bindData() {
    const handler = (e: ApiRTC) => {
      const msg = e?.content as WireMessage | undefined;
      if (!msg || msg.v !== 1) return;
      if (this.peer && e.sender && idOf(e.sender) !== idOf(this.peer)) return;
      this.onWire(msg);
    };
    this.session.on('contactData', handler);
    this.offData = () => this.session.removeListener?.('contactData', handler);
  }

  private onWire(msg: WireMessage) {
    switch (msg.t) {
      case 'hello':
        void this.announceCapabilities();
        break;
      case 'caps':
        this.emit('peer-capabilities', msg.caps);
        break;
      case 'chat':
        this.emit('chat', { id: msg.id, from: 'peer', text: msg.text, at: msg.at });
        break;
      case 'stroke':
        this.emit('stroke', msg.stroke);
        break;
      case 'clear':
        this.emit('strokes-clear', undefined);
        break;
      case 'pins':
        this.emit('pins', msg.pins);
        break;
      case 'measure':
        this.emit('measure', msg.measure);
        break;
      case 'photo':
        this.emit('photo-taken', undefined);
        break;
      case 'switching':
        this.peerSwitching = true;
        // Le message peut arriver après la disparition du flux : on rallonge alors le délai de grâce.
        if (this.goneArgs) this.scheduleGone(...this.goneArgs);
        this.emit('peer-switching', undefined);
        break;
      case 'torch':
        if (this.role === 'guest') void this.setTorch(msg.on).catch(() => undefined);
        break;
    }
  }

  private send(msg: WireMessage) {
    if (!this.peer?.sendData) return;
    this.peer.sendData(msg).catch(() => undefined);
  }

  // ---- Média local -------------------------------------------------------

  private async openCamera(video: MediaTrackConstraints, audioOnlyFallback: boolean): Promise<ApiRTC> {
    try {
      return await this.ua.createStream({ constraints: { audio: true, video } });
    } catch (first) {
      if (!audioOnlyFallback) throw first;
      // Pas de caméra ou refus : on tente l'audio seul pour ne pas bloquer l'assistance.
      try {
        return await this.ua.createStream({ constraints: { audio: true, video: false } });
      } catch {
        throw first;
      }
    }
  }

  /** Photo à pleine résolution prise par l'appareil distant, avec repli sur l'image du flux. */
  private async snapshotOf(stream: ApiRTC, highRes: boolean): Promise<string> {
    if (!highRes) return stream.takeSnapshot();
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Délai de capture dépassé')), 15000),
    );
    try {
      return await Promise.race([
        stream.takeSnapshot({ applyRemotely: true, fullResolution: true }),
        timeout,
      ]);
    } catch {
      return stream.takeSnapshot();
    }
  }

  /** L'agent prévient l'invité qu'une photo est prise. */
  notifyPhoto() {
    this.send({ v: 1, t: 'photo' });
  }

  private async cameras(): Promise<MediaDeviceInfo[]> {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      return all.filter((d) => d.kind === 'videoinput');
    } catch {
      return [];
    }
  }

  private async videoSettings(stream: ApiRTC): Promise<{ deviceId?: string; facingMode?: string }> {
    try {
      return (await stream?.getSettings?.())?.video ?? {};
    } catch {
      return {};
    }
  }

  private emitLocal() {
    this.emit('local-media', {
      attach: (el) => this.local?.attachToElement(el),
      facing: this.facing,
    });
  }

  /**
   * Bascule de caméra. Sur mobile : avant ↔ arrière (facingMode). Sur ordinateur, où facingMode
   * n'existe pas, on passe à la caméra suivante de la liste. En cas d'échec on revient à la précédente.
   */
  async switchCamera(): Promise<void> {
    if (!this.local) return;
    const audioOn = this.micEnabled;
    const old = this.local;
    const prev = await this.videoSettings(old);
    const cams = await this.cameras();
    const wanted: Facing = this.facing === 'user' ? 'environment' : 'user';

    const attempts: MediaTrackConstraints[] = [{ facingMode: { exact: wanted } }];
    if (cams.length > 1) {
      const i = cams.findIndex((c) => c.deviceId === prev.deviceId);
      const next = cams[(i + 1) % cams.length];
      if (next) attempts.push({ deviceId: { exact: next.deviceId } });
    }

    // Prévenir le pair : son écran garde la dernière image au lieu d'afficher une déconnexion.
    this.send({ v: 1, t: 'switching' });
    // Les mobiles n'ouvrent généralement qu'une caméra à la fois : on libère d'abord.
    // unpublish peut ne jamais se résoudre : on n'attend pas plus de 1,5 s.
    await Promise.race([
      Promise.resolve()
        .then(() => this.conversation.unpublish(old))
        .catch(() => undefined),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
    old.release?.();

    let stream: ApiRTC = null;
    for (const video of attempts) {
      try {
        stream = await this.openCamera(video, false);
        break;
      } catch {
        /* contrainte non satisfaite : essai suivant */
      }
    }
    stream ??= await this.openCamera(
      prev.deviceId ? { deviceId: { exact: prev.deviceId } } : { facingMode: { ideal: this.facing } },
      true,
    );

    this.local = stream;
    const now = await this.videoSettings(stream);
    const label = cams.find((c) => c.deviceId === now.deviceId)?.label ?? '';
    this.facing =
      now.facingMode === 'environment' || now.facingMode === 'user'
        ? now.facingMode
        : /back|rear|environment|arri[eè]re/i.test(label)
          ? 'environment'
          : 'user';

    if (!audioOn) this.local.disableAudio?.();
    await this.conversation.publish(this.local);
    this.emitLocal();
    void this.announceCapabilities();
  }

  toggleMic(): boolean {
    if (!this.local) return false;
    if (this.micEnabled) this.local.disableAudio();
    else this.local.enableAudio();
    return this.micEnabled;
  }

  toggleCamera(): boolean {
    if (!this.local) return false;
    if (this.cameraEnabled) this.local.disableVideo();
    else this.local.enableVideo();
    return this.cameraEnabled;
  }

  async canSwitchCamera(): Promise<boolean> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'videoinput').length > 1;
    } catch {
      return false;
    }
  }

  async torchSupported(): Promise<boolean> {
    try {
      const caps = await this.local?.getCapabilities?.();
      return Boolean(caps?.video?.torch);
    } catch {
      return false;
    }
  }

  async setTorch(on: boolean): Promise<void> {
    await this.local?.applyConstraints({ video: { advanced: [{ torch: on }] } });
  }

  /** L'agent demande à l'invité d'allumer ou d'éteindre sa torche. */
  requestTorch(on: boolean) {
    this.send({ v: 1, t: 'torch', on });
  }

  private async announceCapabilities() {
    if (this.role !== 'guest') return;
    const caps: PeerCapabilities = {
      torch: await this.torchSupported(),
      facing: this.facing,
      canSwitchCamera: await this.canSwitchCamera(),
    };
    this.send({ v: 1, t: 'caps', caps });
  }

  // ---- Partage d'écran (agent) -------------------------------------------

  async startScreenShare(): Promise<void> {
    if (this.screen) return;
    const s = await this.api.Stream.createScreensharingStream();
    this.screen = s;
    await this.conversation.publish(s);
    const stop = () => void this.stopScreenShare();
    s.on?.('stopped', stop);
    s.getData?.()?.getVideoTracks?.()[0]?.addEventListener('ended', stop);
  }

  async stopScreenShare(): Promise<void> {
    const s = this.screen;
    if (!s) return;
    this.screen = null;
    await this.conversation.unpublish(s).catch(() => undefined);
    s.release?.();
    this.emit('state', this._state);
  }

  // ---- Chat & annotations ------------------------------------------------

  sendChat(text: string): ChatMessage | null {
    const clean = text.trim();
    if (!clean) return null;
    const msg: ChatMessage = { id: uid(), from: 'me', text: clean, at: Date.now() };
    this.send({ v: 1, t: 'chat', id: msg.id, text: msg.text, at: msg.at });
    return msg;
  }

  sendStroke(stroke: Stroke) {
    this.send({ v: 1, t: 'stroke', stroke });
  }

  sendMeasure(measure: Measure) {
    this.send({ v: 1, t: 'measure', measure });
  }

  sendPins(pins: Pin[]) {
    this.send({ v: 1, t: 'pins', pins });
  }

  sendClear() {
    this.send({ v: 1, t: 'clear' });
  }

  // ---- Fin d'appel -------------------------------------------------------

  async leave(): Promise<void> {
    this.offData?.();
    this.cancelGone();
    await this.stopScreenShare();
    try {
      await this.conversation?.leave();
      this.conversation?.destroy?.();
    } catch {
      /* déjà quitté */
    }
    this.local?.release?.();
    this.local = null;
    this.setState('ended');
    this.clearHandlers();
  }
}
