import {
  createMlsVisioClient,
  uid,
  type ChatMessage,
  type ConnectionState,
  type PeerCapabilities,
  type RemoteMedia,
  type Role,
  type Room,
} from '@mlsvisio/core';
import { AnnotationLayer } from './annotation';
import { buildMeasure, type MeasureState } from './measure';
import { PinTracker } from './tracker';
import { icon, type IconName } from './icons';
import { makeDraggable } from './pip';
import { styles } from './styles';

const T = {
  connecting: 'Connexion',
  waitingGuest: "En attente de l'invité",
  waitingAgent: "En attente de l'agent",
  live: 'En ligne',
  error: 'Connexion impossible',
  joinTitleGuest: "Rejoindre l'assistance",
  joinTextGuest: 'Votre caméra et votre micro seront partagés avec votre interlocuteur.',
  joinTitleAgent: "Démarrer l'assistance",
  joinTextAgent: 'Votre caméra et votre micro seront partagés avec la personne invitée.',
  join: 'Rejoindre',
  start: 'Démarrer',
  inviteTitle: 'Invitez votre interlocuteur',
  inviteText: "L'appel démarre à l'ouverture du lien.",
  copy: 'Copier le lien',
  copied: 'Lien copié',
  endedTitle: 'Appel terminé',
  retry: 'Réessayer',
  chat: 'Messages',
  chatEmpty: 'Aucun message pour le moment',
  offline: 'Hors ligne',
  chatPlaceholder: 'Écrire un message',
  send: 'Envoyer',
  close: 'Fermer',
  switching: 'Changement de caméra',
  weak: 'Connexion faible',
  measureStart: "Mesure : touchez les 4 coins d'une feuille A4, en en faisant le tour",
  measurePick: 'Touchez maintenant deux points, dans le plan de la feuille',
  weakToast: 'Connexion faible, vidéo allégée pour garder le son',
  whoAgent: 'Agent',
  whoGuest: 'Invité',
  photoTaken: 'Votre interlocuteur a pris une photo',
  photoFail: 'Capture impossible, réessayez',
  photoAlt: "Photo de l'invité",
  download: 'Télécharger',
  remove: 'Supprimer',
} as const;

type Action =
  | 'mic' | 'cam' | 'flip' | 'torch' | 'chat' | 'screen' | 'pen' | 'pin' | 'measure' | 'clear' | 'shot' | 'hang';

interface Source {
  key: string;
  local: boolean;
  mirror: boolean;
  attach: (el: HTMLVideoElement) => void;
}

/** apiRTC rejette parfois avec un objet simple : on en tire un message lisible. */
function describeError(e: unknown): string {
  const raw =
    e instanceof Error
      ? e.message
      : typeof e === 'string'
        ? e
        : ((e as { message?: string; error?: string; reason?: string } | null)?.message ??
          (e as { error?: string } | null)?.error ??
          (e as { reason?: string } | null)?.reason ??
          JSON.stringify(e));
  if (/not authorized/i.test(raw)) {
    return `Ce domaine (${location.hostname}) n'est pas autorisé pour la clé ApiRTC. Ajoutez-le dans cloud.apirtc.com, section API.`;
  }
  if (/NotAllowed|Permission|denied/i.test(raw)) {
    return "L'accès à la caméra ou au micro est refusé.\nTouchez le cadenas à gauche de l'adresse, autorisez la caméra et le micro, puis réessayez.";
  }
  if (/NotFound|Requested device/i.test(raw)) return 'Aucune caméra ni micro détecté.\nBranchez-en un, puis réessayez.';
  if (/NotReadable|TrackStart|in use/i.test(raw)) {
    return "La caméra est utilisée par une autre application.\nFermez-la, puis réessayez.";
  }
  return raw;
}

/** Base commune aux balises <mlsvisio-agent> et <mlsvisio-guest>. */
export abstract class MlsVisioCall extends HTMLElement {
  protected abstract readonly callRole: Role;
  /** Instance apiRTC à utiliser (défaut : window.apiRTC) */
  apiRTC?: unknown;

  private $!: ShadowRoot;
  private room?: Room;
  private offs: Array<() => void> = [];
  private state: ConnectionState = 'idle';
  private localMedia?: { attach: (el: HTMLVideoElement) => void; facing: 'user' | 'environment' };
  private localVersion = 0;
  private remote: { camera?: RemoteMedia; screen?: RemoteMedia } = {};
  private caps: PeerCapabilities | null = null;
  private ownTorch = false;
  private canTorch = false;
  private canFlip = false;
  private penOn = false;
  private pinOn = false;
  private measureOn = false;
  private mst: MeasureState = { quad: [], segments: [], pending: null };
  private tracker?: PinTracker;
  private torchOn = false;
  private unread = false;
  private switching = false;
  private weak = false;
  private chatOpen = false;
  private messages: ChatMessage[] = [];
  private lastMsgEl?: HTMLElement;
  private ann!: AnnotationLayer;
  private pip?: ReturnType<typeof makeDraggable>;
  private mainKey = '';
  private pipKey = '';
  private copyTimer = 0;

  static observedAttributes = ['autostart', 'room', 'api-key'];

  connectedCallback() {
    if (this.$) return;
    this.$ = this.attachShadow({ mode: 'open' });
    this.$.innerHTML = `<style>${styles}</style>${this.template()}`;
    this.q('.stage').classList.add(this.callRole);
    this.bindUi();
    this.refresh();
    window.addEventListener('online', this.onOnline);
    this.maybeAutostart();
  }

  /** `autostart` peut être posé après l'insertion de la balise (frameworks, scripts). */
  attributeChangedCallback() {
    this.maybeAutostart();
  }

  private maybeAutostart() {
    if (!this.$ || this.state !== 'idle') return;
    if (!this.getAttribute('api-key') || !this.getAttribute('room')) return;
    if (this.hasAttribute('autostart') || this.hasSession()) void this.join();
  }

  // ---- Reprise de session ----------------------------------------------------
  // Un rechargement de page ou une coupure réseau ramène dans la même salle, sans nouveau lien.

  private sessionKey() {
    return `mlsvisio:${this.getAttribute('room')}:${this.callRole}`;
  }

  private hasSession() {
    try {
      return sessionStorage.getItem(this.sessionKey()) === '1';
    } catch {
      return false;
    }
  }

  private setSession(on: boolean) {
    try {
      if (on) sessionStorage.setItem(this.sessionKey(), '1');
      else sessionStorage.removeItem(this.sessionKey());
    } catch {
      /* stockage indisponible : pas de reprise */
    }
  }

  private onOnline = () => {
    if (this.state === 'error' && this.hasSession()) void this.join();
  };

  disconnectedCallback() {
    this.pip?.destroy();
    window.removeEventListener('online', this.onOnline);
    void this.teardown();
  }

  // ---- Gabarit -------------------------------------------------------------

  private q = <T extends Element = HTMLElement>(sel: string) => this.$.querySelector(sel) as T;

  private button(act: Action, label: string, ic: IconName, extra = ''): string {
    return `<button class="ctl ${extra}" data-act="${act}" aria-label="${label}" title="${label}" ${
      act === 'hang' || act === 'shot' || act === 'clear' || act === 'flip' ? '' : 'aria-pressed="false"'
    }>${icon(ic)}</button>`;
  }

  private template(): string {
    const agent = this.callRole === 'agent';
    // Outils d'annotation de l'agent : un groupe à part, pour ne pas surcharger la barre d'appel.
    const tools = agent
      ? `<div class="tools" id="tools" role="toolbar" aria-label="Outils d'annotation" hidden>${[
          this.button('pen', 'Annoter', 'pen', 'accent'),
          this.button('pin', "Poser un repère qui suit l'objet", 'pin', 'accent'),
          this.button('measure', 'Mesurer avec une feuille A4', 'ruler', 'accent'),
          this.button('clear', 'Effacer les annotations', 'eraser'),
          this.button('shot', "Capturer l'image", 'camera'),
          this.button('torch', "Allumer la torche de l'invité", 'torch'),
        ].join('')}</div>`
      : '';
    const controls = agent
      ? [
          this.button('mic', 'Couper le micro', 'mic'),
          this.button('cam', 'Couper la caméra', 'video'),
          this.button('screen', "Partager l'écran", 'screen'),
          this.button('chat', T.chat, 'chat'),
          this.button('hang', "Terminer l'appel", 'hangup', 'danger'),
        ]
      : [
          this.button('mic', 'Couper le micro', 'mic'),
          this.button('cam', 'Couper la caméra', 'video'),
          this.button('flip', 'Changer de caméra', 'flip'),
          this.button('torch', 'Allumer la torche', 'torch'),
          this.button('chat', T.chat, 'chat'),
          this.button('hang', "Quitter l'appel", 'hangup', 'danger'),
        ];
    return `
<div class="stage">
  <div class="frame" id="frame"><video class="main" id="main" autoplay playsinline></video></div>
  <div class="vfbox" id="vfbox" hidden><i class="vf tl"></i><i class="vf tr"></i><i class="vf bl"></i><i class="vf br"></i></div>
  <div class="status" id="status" role="status" aria-live="polite"><span class="dot"></span><span id="status-text"></span></div>
  <div class="pip" id="pip" hidden><video id="pipv" autoplay playsinline></video></div>
  <div class="shots" id="shots"></div>
  ${tools}
  <div class="bar" id="bar" role="toolbar" aria-label="Commandes de l'appel" hidden>${controls.join('')}</div>
  <aside class="sheet" id="sheet" aria-label="${T.chat}" inert>
    <header>
      <div class="who"><span class="avatar" aria-hidden="true">${agent ? T.whoGuest[0] : T.whoAgent[0]}</span>
        <div><h2>${agent ? T.whoGuest : T.whoAgent}</h2><small id="peer-sub"></small></div></div>
      <button class="ctl" data-act="chat-close" aria-label="${T.close}">${icon('close')}</button>
    </header>
    <div class="msgs" id="msgs" aria-live="polite"></div>
    <form class="compose" id="compose">
      <input type="text" id="msg-input" placeholder="${T.chatPlaceholder}" aria-label="${T.chatPlaceholder}" autocomplete="off" />
      <button class="send" type="submit" id="send" aria-label="${T.send}" title="${T.send}" disabled>${icon('arrowUp')}</button>
    </form>
  </aside>
  <div class="flash" id="flash"></div>
  <div class="toasts" id="toasts" role="log" aria-live="polite"></div>
  <div class="veil" id="veil"></div>
</div>`;
  }

  // ---- Interface -----------------------------------------------------------

  private bindUi() {
    const main = this.q<HTMLVideoElement>('#main');
    this.ann = new AnnotationLayer(main);
    this.q('#frame').appendChild(this.ann.canvas);
    this.ann.onStroke = (s) => this.room?.sendStroke(s);
    // Les coins de viseur sont posés dans l'image, pas dans la scène : ils suivent le cadrage réel.
    this.ann.onLayout = (r) =>
      Object.assign(this.q('#vfbox').style, {
        left: `${r.left + 12}px`,
        top: `${r.top + 12}px`,
        width: `${Math.max(0, r.width - 24)}px`,
        height: `${Math.max(0, r.height - 24)}px`,
      });
    new ResizeObserver(() => this.ann.layout()).observe(main);
    if (this.callRole === 'agent') {
      // L'agent suit les repères sur l'image reçue et envoie leurs positions à l'invité.
      this.tracker = new PinTracker(main);
      this.tracker.onUpdate = (all) => {
        const pins = all.filter((p) => p.id.startsWith('p'));
        this.ann.setPins(pins);
        this.room?.sendPins(pins);
        this.updateMeasure();
      };
      this.ann.onPin = (p) => {
        if (this.measureOn) return this.addMeasurePoint(p);
        const placed = this.tracker!.list().filter((t) => t.id.startsWith('p')).length;
        if (placed < 3) this.tracker!.add({ ...p, id: `p${uid()}` });
      };
    }

    const stage = this.q('.stage');
    const bar = this.q('#bar');
    this.pip = makeDraggable(this.q('#pip'), stage, {
      // 16px sous la barre + 12px d'air ; la barre peut passer sur deux lignes sur mobile.
      insets: () => {
        const tools = this.$.querySelector<HTMLElement>('#tools');
        const stacked = tools && !tools.hidden && matchMedia('(max-width: 560px)').matches ? tools.offsetHeight + 8 : 0;
        return { top: 64, bottom: bar.hidden ? 0 : bar.offsetHeight + 32 + stacked };
      },
    });
    new ResizeObserver(() => this.pip?.refresh()).observe(bar);

    this.$.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (target) void this.onAction(target.dataset.act as Action | 'chat-close', target);
    });
    this.q<HTMLFormElement>('#compose').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.q<HTMLInputElement>('#msg-input');
      const msg = this.room?.sendChat(input.value);
      if (msg) {
        this.addMessage(msg);
        input.value = '';
        this.q<HTMLButtonElement>('#send').disabled = true;
      }
    });
    this.q<HTMLInputElement>('#msg-input').addEventListener('input', (e) => {
      this.q<HTMLButtonElement>('#send').disabled = !(e.target as HTMLInputElement).value.trim();
    });
    this.$.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Escape' && this.chatOpen) this.setChat(false);
    });
  }

  private setVeil(html: string) {
    const v = this.q('#veil');
    v.innerHTML = html;
    v.hidden = html === '';
  }

  private refresh() {
    const s = this.state;
    const agent = this.callRole === 'agent';
    const switching = this.switching && s === 'live';
    const label =
      s === 'connecting' ? T.connecting
      : s === 'waiting' ? (agent ? T.waitingGuest : T.waitingAgent)
      : switching ? T.switching
      : s === 'live' && this.weak ? T.weak
      : s === 'live' ? T.live
      : s === 'error' ? T.error
      : '';
    const sub = this.q('#peer-sub');
    sub.textContent = this.remote.camera ? T.live : T.offline;
    sub.dataset.on = this.remote.camera ? '1' : '';
    const status = this.q('#status');
    status.dataset.state = switching || (s === 'live' && this.weak) ? 'waiting' : s;
    status.hidden = label === '';
    this.q('#status-text').textContent = label;
    this.q('#bar').hidden = !(s === 'waiting' || s === 'live' || s === 'connecting');

    if (s === 'idle') {
      this.setVeil(`<div class="card">
        <h1>${agent ? T.joinTitleAgent : T.joinTitleGuest}</h1>
        <p>${agent ? T.joinTextAgent : T.joinTextGuest}</p>
        <button class="btn primary" data-act="join">${agent ? T.start : T.join}</button></div>`);
    } else if (s === 'waiting' && agent && this.getAttribute('invite-url')) {
      this.setVeil(`<div class="card">
        <h1>${T.inviteTitle}</h1><p>${T.inviteText}</p>
        <div class="link"><span id="invite">${this.escape(this.getAttribute('invite-url')!)}</span>
        <button class="btn small primary" data-act="copy">${icon('link', 16)}<span id="copy-label">${T.copy}</span></button></div></div>`);
    } else if (s === 'ended') {
      this.setVeil(`<div class="card"><h1>${T.endedTitle}</h1>
        <button class="btn primary" data-act="join">${agent ? T.start : T.join}</button></div>`);
    } else if (s === 'error') {
      this.setVeil(`<div class="card"><h1>${T.error}</h1><p class="err" id="err"></p>
        <button class="btn primary" data-act="join">${T.retry}</button></div>`);
    } else this.setVeil('');

    this.syncControls();
    this.layoutVideos();
  }

  private escape(s: string) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  private syncControls() {
    const agent = this.callRole === 'agent';
    const set = (act: Action, on: { pressed?: boolean; hidden?: boolean; label?: string; ic?: IconName }) => {
      const b = this.$.querySelector<HTMLButtonElement>(`[data-act="${act}"]`);
      if (!b) return;
      if (on.hidden !== undefined) b.hidden = on.hidden;
      if (on.pressed !== undefined) b.setAttribute('aria-pressed', String(on.pressed));
      if (on.label) {
        b.setAttribute('aria-label', on.label);
        b.title = on.label;
      }
      if (on.ic) b.innerHTML = icon(on.ic) + (act === 'chat' && this.unread ? '<i class="badge"></i>' : '');
    };
    const mic = this.room?.micEnabled ?? true;
    const cam = this.room?.cameraEnabled ?? true;
    set('mic', { pressed: !mic, label: mic ? 'Couper le micro' : 'Activer le micro', ic: mic ? 'mic' : 'micOff' });
    set('cam', { pressed: !cam, label: cam ? 'Couper la caméra' : 'Activer la caméra', ic: cam ? 'video' : 'videoOff' });
    set('chat', { pressed: this.chatOpen, ic: 'chat' });
    if (agent) {
      const live = Boolean(this.remote.camera);
      this.q('#tools').hidden = !live;
      set('pen', { pressed: this.penOn, hidden: !live });
      set('pin', { pressed: this.pinOn, hidden: !live });
      set('measure', { pressed: this.measureOn, hidden: !live });
      set('clear', { hidden: !live });
      set('shot', { hidden: !live });
      set('torch', {
        hidden: !this.caps?.torch,
        pressed: this.torchOn,
        label: this.torchOn ? "Éteindre la torche de l'invité" : "Allumer la torche de l'invité",
      });
      const sharing = this.room?.sharingScreen ?? false;
      set('screen', {
        pressed: sharing,
        label: sharing ? "Arrêter le partage d'écran" : "Partager l'écran",
        hidden: !navigator.mediaDevices?.getDisplayMedia,
      });
    } else {
      set('flip', { hidden: !this.canFlip });
      set('torch', {
        hidden: !this.canTorch,
        pressed: this.ownTorch,
        label: this.ownTorch ? 'Éteindre la torche' : 'Allumer la torche',
      });
    }
  }

  /** Choisit quelle vidéo occupe l'écran et laquelle la vignette. */
  private layoutVideos() {
    const local: Source | null = this.localMedia
      ? {
          key: `local:${this.localVersion}`,
          local: true,
          mirror: this.localMedia.facing === 'user',
          attach: this.localMedia.attach,
        }
      : null;
    const asSource = (m?: RemoteMedia): Source | null =>
      m ? { key: m.id, local: false, mirror: false, attach: (el) => m.attach(el) } : null;
    const guest = this.callRole === 'guest';
    const { camera, screen } = this.remote;
    const main = guest ? (asSource(screen) ?? local) : asSource(camera);
    const side = guest ? (screen ? local : asSource(camera)) : local;

    const mainEl = this.q<HTMLVideoElement>('#main');
    const pipEl = this.q<HTMLVideoElement>('#pipv');
    this.place(main, mainEl, 'mainKey');
    this.place(side, pipEl, 'pipKey');
    this.q('#frame').classList.toggle('mirror', Boolean(main?.mirror));
    this.q('#pip').classList.toggle('mirror', Boolean(side?.mirror));
    this.q('#pip').hidden = !side;
    this.q('#vfbox').hidden = !main;
    this.pip?.refresh();

    // Les annotations vivent sur l'image de l'invité : sa caméra, vue par l'agent ou par lui-même.
    const annotatable = guest ? main === local : Boolean(main);
    this.ann.canvas.hidden = !annotatable;
    this.ann.pinMode = this.pinOn || this.measureOn;
    this.ann.setEnabled(!guest && (this.penOn || this.pinOn || this.measureOn) && annotatable);
  }

  private place(src: Source | null, el: HTMLVideoElement, slot: 'mainKey' | 'pipKey') {
    if (!src) {
      el.srcObject = null;
      this[slot] = '';
      return;
    }
    el.muted = src.local;
    if (this[slot] === src.key) return;
    this[slot] = src.key;
    src.attach(el);
    void el.play?.().catch(() => undefined);
  }

  // ---- Actions -------------------------------------------------------------

  private async onAction(act: Action | 'chat-close' | 'join' | 'copy', target: HTMLElement) {
    const room = this.room;
    try {
      switch (act) {
        case 'join': return void (await this.join());
        case 'copy': return void (await this.copyInvite(target));
        case 'mic': room?.toggleMic(); break;
        case 'cam': room?.toggleCamera(); break;
        case 'flip': await room?.switchCamera(); break;
        case 'torch':
          if (this.callRole === 'agent') {
            this.torchOn = !this.torchOn;
            room?.requestTorch(this.torchOn);
          } else {
            this.ownTorch = !this.ownTorch;
            await room?.setTorch(this.ownTorch);
          }
          break;
        case 'chat': this.setChat(!this.chatOpen); break;
        case 'chat-close': this.setChat(false); break;
        case 'screen':
          if (room?.sharingScreen) await room.stopScreenShare();
          else await room?.startScreenShare();
          break;
        case 'pen': this.setTool('pen'); break;
        case 'pin': this.setTool('pin'); break;
        case 'measure': this.setTool('measure'); break;
        case 'clear': this.ann.clear(); this.tracker?.clear(); this.mst = { quad: [], segments: [], pending: null }; room?.sendClear(); break;
        case 'shot': await this.snapshot(); break;
        case 'hang': this.setSession(false); await this.teardown(); this.emit('mlsvisio-ended'); break;
      }
    } catch (e) {
      this.emit('mlsvisio-error', e);
    }
    this.syncControls();
    this.layoutVideos();
  }

  /** Un seul outil d'annotation actif à la fois ; un second appui le désactive. */
  private setTool(tool: 'pen' | 'pin' | 'measure') {
    const on = { pen: this.penOn, pin: this.pinOn, measure: this.measureOn }[tool];
    this.penOn = this.pinOn = this.measureOn = false;
    if (on) return;
    if (tool === 'pen') this.penOn = true;
    else if (tool === 'pin') this.pinOn = true;
    else {
      this.measureOn = true;
      if (this.mst.quad.length < 4) this.toast(T.measureStart, { ms: 7000 });
    }
  }

  private addMeasurePoint(p: { x: number; y: number }) {
    const t = this.tracker!;
    const st = this.mst;
    if (st.segments.length >= 6 && !st.pending && st.quad.length === 4) return;
    const id = `m${uid()}`;
    t.add({ ...p, id });
    if (!t.has(id)) return;
    if (st.quad.length < 4) {
      st.quad.push(id);
      if (st.quad.length === 4) this.toast(T.measurePick, { ms: 7000 });
    } else if (!st.pending) {
      st.pending = id;
    } else {
      st.segments.push({ a: st.pending, b: id });
      st.pending = null;
    }
    this.updateMeasure();
  }

  /** Recalcule les longueurs à partir des positions suivies et les envoie à l'invité. */
  private updateMeasure() {
    const main = this.q<HTMLVideoElement>('#main');
    const points = new Map(this.tracker!.list().map((p) => [p.id, p]));
    const m = buildMeasure(points, this.mst, main.videoWidth, main.videoHeight);
    this.ann.setMeasure(m);
    this.room?.sendMeasure(m);
  }

  private async copyInvite(btn: HTMLElement) {
    const url = this.getAttribute('invite-url');
    if (!url) return;
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    const label = btn.querySelector('#copy-label');
    if (label) label.textContent = T.copied;
    clearTimeout(this.copyTimer);
    this.copyTimer = window.setTimeout(() => {
      if (label) label.textContent = T.copy;
    }, 2000);
  }

  /**
   * La photo est prise par l'appareil de l'invité à la résolution du capteur, puis transférée :
   * elle ne dépend ni de la qualité ni du cadrage du flux vidéo affiché.
   */
  private async snapshot() {
    const cam = this.remote.camera;
    if (!cam || !this.room) return;
    this.room.notifyPhoto();
    const shot = this.addShot();
    try {
      shot.set(await cam.snapshot({ highRes: true }));
    } catch {
      shot.remove();
      this.toast(T.photoFail);
    }
  }

  private addShot() {
    const wrap = document.createElement('div');
    wrap.className = 'thumb pending';
    wrap.setAttribute('aria-busy', 'true');
    wrap.tabIndex = 0;
    const name = `mlsvisio-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`;
    wrap.innerHTML = `<img class="small" alt="${T.photoAlt}" />
      <div class="acts"><a download="${name}" aria-label="${T.download}" title="${T.download}">${icon('download', 16)}</a>
      <button type="button" aria-label="${T.remove}" title="${T.remove}">${icon('close', 16)}</button></div>
      <div class="big"><img alt="" /></div>`;
    const remove = () => wrap.remove();
    wrap.querySelector('button')!.addEventListener('click', remove);
    this.q('#shots').appendChild(wrap);
    return {
      remove,
      set: (uri: string) => {
        wrap.querySelectorAll('img').forEach((i) => (i.src = uri));
        wrap.querySelector('a')!.href = uri;
        wrap.classList.remove('pending');
        wrap.removeAttribute('aria-busy');
      },
    };
  }

  /**
   * Notification en haut à droite : au plus 3 empilées, taille bornée (texte coupé à 2 lignes),
   * disparition automatique. `onClick` rend la notification cliquable (ex. ouvrir le chat).
   */
  private toast(
    text: string,
    opts: { icon?: IconName; title?: string; onClick?: () => void; ms?: number } = {},
  ) {
    const stack = this.q('#toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `${icon(opts.icon ?? 'camera', 16)}<div class="body"><b class="who" hidden></b><span class="txt"></span></div>`;
    const who = el.querySelector<HTMLElement>('.who')!;
    if (opts.title) {
      who.textContent = opts.title;
      who.hidden = false;
    }
    el.querySelector('.txt')!.textContent = text.length > 160 ? `${text.slice(0, 159)}…` : text;

    let timer = 0;
    const dismiss = () => {
      clearTimeout(timer);
      if (!el.isConnected || el.hasAttribute('data-leaving')) return;
      el.setAttribute('data-leaving', '');
      setTimeout(() => el.remove(), 200);
    };
    if (opts.onClick) {
      el.classList.add('action');
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      const go = () => {
        opts.onClick!();
        dismiss();
      };
      el.addEventListener('click', go);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      });
    }
    stack.appendChild(el);
    while (stack.children.length > 3) stack.firstElementChild?.remove();
    timer = window.setTimeout(dismiss, opts.ms ?? 4000);
  }

  /** Éclair bref de l'écran à la prise de vue (supprimé si le mouvement est réduit). */
  private flash() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.q('#flash').animate([{ opacity: 0 }, { opacity: 0.5 }, { opacity: 0 }], {
      duration: 260,
      easing: 'ease-out',
    });
  }

  private setChat(open: boolean) {
    this.chatOpen = open;
    const sheet = this.q<HTMLElement>('#sheet');
    sheet.toggleAttribute('data-open', open);
    sheet.inert = !open;
    if (open) {
      this.unread = false;
      this.q<HTMLInputElement>('#msg-input').focus({ preventScroll: true });
    }
    this.syncControls();
  }

  private addMessage(msg: ChatMessage) {
    this.messages.push(msg);
    const list = this.q('#msgs');
    list.querySelector('.empty')?.remove();
    const prev = this.messages.length > 1 ? this.messages[this.messages.length - 2]! : null;
    // Heure affichée au premier message et après une pause de plus de 5 minutes.
    if (!prev || msg.at - prev.at > 5 * 60_000) {
      const stamp = document.createElement('div');
      stamp.className = 'stamp';
      stamp.textContent = new Date(msg.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      list.appendChild(stamp);
    }
    // Messages consécutifs du même expéditeur : regroupés, seul le dernier a l'angle en pointe.
    const cont = Boolean(prev && prev.from === msg.from && msg.at - prev.at < 5 * 60_000 && this.lastMsgEl);
    this.lastMsgEl?.classList.toggle('last', !cont);
    const el = document.createElement('div');
    el.className = `msg ${msg.from === 'me' ? 'me' : 'peer'} last${cont ? ' cont' : ''}`;
    el.textContent = msg.text;
    list.appendChild(el);
    this.lastMsgEl = el;
    list.scrollTop = list.scrollHeight;
  }

  // ---- Cycle de vie --------------------------------------------------------

  async join() {
    const apiKey = this.getAttribute('api-key');
    const name = this.getAttribute('room');
    if (!apiKey || !name) {
      this.fail(new Error('Attributs api-key et room requis'));
      return;
    }
    if (this.state === 'connecting') return;
    if (!window.isSecureContext) {
      this.fail(new Error('La caméra exige une connexion sécurisée.\nOuvrez ce lien en https://.'));
      return;
    }
    this.state = 'connecting';
    this.refresh();
    await this.teardown(false);
    try {
      const client = createMlsVisioClient({
        apiKey,
        apiRTC: this.apiRTC,
        cloudUrl: this.getAttribute('cloud-url') ?? undefined,
      });
      const room = await client.createRoom({ room: name, role: this.callRole });
      this.room = room;
      this.wire(room);
      await room.join();
      this.setSession(true);
      this.canFlip = await room.canSwitchCamera();
      this.canTorch = await room.torchSupported();
      this.lastMsgEl = undefined;
      this.q('#msgs').innerHTML = `<div class="empty">${icon('chat', 28)}<p>${T.chatEmpty}</p></div>`;
      this.refresh();
    } catch (e) {
      this.fail(e);
    }
  }

  private fail(e: unknown) {
    this.state = 'error';
    this.refresh();
    const err = this.q('#err');
    if (err) err.textContent = describeError(e);
    this.emit('mlsvisio-error', e);
  }

  private wire(room: Room) {
    const on = <K extends Parameters<Room['on']>[0]>(ev: K, fn: Parameters<Room['on']>[1]) =>
      this.offs.push(room.on(ev, fn as never));
    on('state', (s) => {
      this.state = s as ConnectionState;
      this.refresh();
      this.emit('mlsvisio-state', this.state);
    });
    on('local-media', (m) => {
      this.localMedia = m as typeof this.localMedia;
      this.localVersion++;
      this.layoutVideos();
    });
    on('remote-media', (m) => {
      const media = m as RemoteMedia;
      this.remote[media.kind] = media;
      if (media.kind === 'camera') this.switching = false;
      this.refresh();
    });
    on('remote-media-removed', (m) => {
      const { id, kind } = m as { id: string; kind: 'camera' | 'screen' };
      if (this.remote[kind]?.id === id) delete this.remote[kind];
      if (kind === 'camera') {
        this.caps = null;
        this.switching = false;
      }
      this.refresh();
    });
    // Le pair change de caméra : on garde la dernière image et on l'indique, sans parler de déconnexion.
    on('peer-switching', () => {
      this.switching = true;
      this.refresh();
    });
    on('peer-capabilities', (c) => {
      this.caps = c as PeerCapabilities;
      this.syncControls();
    });
    on('chat', (m) => {
      const msg = m as ChatMessage;
      this.addMessage(msg);
      if (!this.chatOpen) {
        this.unread = true;
        this.syncControls();
        this.toast(msg.text, {
          icon: 'chat',
          title: this.callRole === 'agent' ? T.whoGuest : T.whoAgent,
          onClick: () => this.setChat(true),
          ms: 5000,
        });
      }
    });
    on('stroke', (s) => this.ann.addRemote(s as never));
    on('strokes-clear', () => this.ann.clear());
    on('pins', (p) => this.ann.setPins(p as never));
    on('measure', (m) => this.ann.setMeasure(m as never));
    on('quality', (q) => {
      const poor = q === 'poor';
      if (poor && !this.weak) this.toast(T.weakToast, { ms: 6000 });
      this.weak = poor;
      this.refresh();
    });
    on('photo-taken', () => {
      this.flash();
      this.toast(T.photoTaken);
    });
  }

  private async teardown(keepState = true) {
    this.offs.splice(0).forEach((off) => off());
    const room = this.room;
    this.room = undefined;
    this.remote = {};
    this.localMedia = undefined;
    this.caps = null;
    this.mainKey = this.pipKey = '';
    this.weak = false;
    this.penOn = this.pinOn = this.measureOn = this.torchOn = this.ownTorch = false;
    this.mst = { quad: [], segments: [], pending: null };
    this.tracker?.clear();
    this.ann?.clear();
    if (room) await room.leave().catch(() => undefined);
    if (keepState && this.$) {
      this.state = room ? 'ended' : this.state;
      this.refresh();
    }
  }

  private emit(name: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }
}

export class MlsVisioAgent extends MlsVisioCall {
  protected readonly callRole = 'agent' as const;
}

export class MlsVisioGuest extends MlsVisioCall {
  protected readonly callRole = 'guest' as const;
}
