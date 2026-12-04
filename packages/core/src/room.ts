import { Emitter } from './emitter';
import type {
  ApiRTC,
  ChatMessage,
  ConnectionState,
  Facing,
  JoinOptions,
  MediaKind,
  PeerCapabilities,
  RoomEvents,
  Stroke,
  WireMessage,
} from './types';

const uid = () => Math.random().toString(36).slice(2, 10);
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
      this.local = await this.openCamera(this.facing);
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

  private bindConversation() {
    const c = this.conversation;
    c.on('streamListChanged', (info: ApiRTC) => {
      if (info.isRemote !== true) return;
      const id = String(info.streamId);
      if (info.listEventType === 'added') {
        this.kinds.set(id, info.contentType === 'screenSharing' ? 'screen' : 'camera');
        this.peer = info.contact ?? this.peer;
        c.subscribeToStream(id);
        this.send({ v: 1, t: 'hello' });
      }
    });
    c.on('streamAdded', (stream: ApiRTC) => {
      const id = String(stream.streamId);
      const kind = this.kinds.get(id) ?? 'camera';
      this.remoteIds.set(id, kind);
      if (kind === 'camera') this.setState('live');
      this.emit('remote-media', {
        id,
        kind,
        attach: (el) => stream.attachToElement(el),
        snapshot: () => stream.takeSnapshot(),
      });
    });
    c.on('streamRemoved', (stream: ApiRTC) => {
      const id = String(stream.streamId);
      const kind = this.remoteIds.get(id) ?? 'camera';
      this.remoteIds.delete(id);
      this.kinds.delete(id);
      this.emit('remote-media-removed', { id, kind });
      if (kind === 'camera' && ![...this.remoteIds.values()].includes('camera')) {
        this.peer = null;
        if (this._state === 'live') this.setState('waiting');
      }
    });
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

  private async openCamera(facing: Facing): Promise<ApiRTC> {
    try {
      return await this.ua.createStream({
        constraints: { audio: true, video: { facingMode: { ideal: facing } } },
      });
    } catch (first) {
      // Pas de caméra ou refus : on tente l'audio seul pour ne pas bloquer l'assistance.
      try {
        return await this.ua.createStream({ constraints: { audio: true, video: false } });
      } catch {
        throw first;
      }
    }
  }

  private emitLocal() {
    this.emit('local-media', {
      attach: (el) => this.local?.attachToElement(el),
      facing: this.facing,
    });
  }

  async switchCamera(): Promise<void> {
    if (!this.local) return;
    const next: Facing = this.facing === 'user' ? 'environment' : 'user';
    const audioOn = this.micEnabled;
    const old = this.local;
    // Les mobiles n'ouvrent généralement qu'une caméra à la fois : on libère d'abord.
    await this.conversation.unpublish(old).catch(() => undefined);
    old.release?.();
    try {
      this.local = await this.openCamera(next);
      this.facing = next;
    } catch {
      this.local = await this.openCamera(this.facing);
    }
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

  sendClear() {
    this.send({ v: 1, t: 'clear' });
  }

  // ---- Fin d'appel -------------------------------------------------------

  async leave(): Promise<void> {
    this.offData?.();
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
