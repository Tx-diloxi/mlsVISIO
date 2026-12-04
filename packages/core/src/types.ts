export type Role = 'agent' | 'guest';
export type Facing = 'user' | 'environment';
export type ConnectionState = 'idle' | 'connecting' | 'waiting' | 'live' | 'ended' | 'error';
export type MediaKind = 'camera' | 'screen';

export interface Point {
  /** Coordonnées normalisées 0..1 dans l'image de l'invité */
  x: number;
  y: number;
}

export interface Stroke {
  id: string;
  color: string;
  width: number;
  points: Point[];
}

/** Repère épinglé sur un objet : il suit l'image quand la caméra bouge. */
export interface Pin extends Point {
  id: string;
  /** Le suivi a perdu l'objet (hors cadre, flou) : le repère garde sa dernière position */
  lost?: boolean;
}

/** Mesure posée par l'agent, calculée à partir d'une feuille A4 de référence. */
export interface Measure {
  quad: Point[];
  lines: Array<{ a: Point; b: Point; label: string; lost?: boolean }>;
  /** Points posés mais pas encore mesurés */
  dots: Point[];
}

export interface ChatMessage {
  id: string;
  from: 'me' | 'peer';
  text: string;
  at: number;
}

export interface RemoteMedia {
  id: string;
  kind: MediaKind;
  attach(el: HTMLVideoElement): void;
  /**
   * Capture d'image (data URI). Avec `highRes`, la photo est prise par l'appareil distant
   * à la résolution du capteur et transférée, sans dépendre de la qualité du flux vidéo.
   */
  snapshot(opts?: { highRes?: boolean }): Promise<string>;
}

export interface PeerCapabilities {
  torch: boolean;
  facing: Facing;
  canSwitchCamera: boolean;
}

export interface RoomEvents {
  state: ConnectionState;
  'local-media': { attach(el: HTMLVideoElement): void; facing: Facing };
  'remote-media': RemoteMedia;
  'remote-media-removed': { id: string; kind: MediaKind };
  'peer-capabilities': PeerCapabilities;
  chat: ChatMessage;
  stroke: Stroke;
  'strokes-clear': undefined;
  pins: Pin[];
  measure: Measure;
  /** Qualité de la liaison, lissée : « poor » réduit automatiquement la vidéo */
  quality: 'good' | 'fair' | 'poor';
  /** Le pair change de caméra : son flux va disparaître puis revenir, ce n'est pas une déconnexion */
  'peer-switching': undefined;
  /** L'agent vient de prendre une photo de la caméra de l'invité */
  'photo-taken': undefined;
  error: Error;
}

/** Surface d'apiRTC utilisée, volontairement non typée : la lib est chargée par CDN. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ApiRTC = any;

export interface ClientOptions {
  /** Clé API ApiRTC (sans le préfixe `apzkey:`) */
  apiKey: string;
  /** Instance de la lib. Défaut : `window.apiRTC` */
  apiRTC?: ApiRTC;
  cloudUrl?: string;
}

export interface JoinOptions {
  room: string;
  role: Role;
  /** Caméra de départ. Défaut : `environment` pour l'invité, `user` pour l'agent */
  facing?: Facing;
}

/** Messages échangés entre pairs via Contact.sendData */
export type WireMessage =
  | { v: 1; t: 'hello' }
  | { v: 1; t: 'caps'; caps: PeerCapabilities }
  | { v: 1; t: 'chat'; id: string; text: string; at: number }
  | { v: 1; t: 'stroke'; stroke: Stroke }
  | { v: 1; t: 'clear' }
  | { v: 1; t: 'pins'; pins: Pin[] }
  | { v: 1; t: 'measure'; measure: Measure }
  | { v: 1; t: 'photo' }
  | { v: 1; t: 'switching' }
  | { v: 1; t: 'torch'; on: boolean };
