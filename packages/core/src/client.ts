import { Room } from './room';
import type { ApiRTC, ClientOptions, JoinOptions } from './types';

export class MlsVisioClient {
  private ua: ApiRTC = null;
  private session: ApiRTC = null;
  private pending: Promise<void> | null = null;

  constructor(private opts: ClientOptions) {}

  private get api(): ApiRTC {
    const api = this.opts.apiRTC ?? (globalThis as { apiRTC?: ApiRTC }).apiRTC;
    if (!api) throw new Error('apiRTC introuvable : chargez apiRTC-latest.min.js avant mlsVISIO.');
    return api;
  }

  /** Ouvre la session ApiRTC. Idempotent. */
  connect(): Promise<void> {
    if (this.session) return Promise.resolve();
    this.pending ??= (async () => {
      this.ua = new this.api.UserAgent({ uri: `apzkey:${this.opts.apiKey}` });
      this.session = await this.ua.register({
        cloudUrl: this.opts.cloudUrl ?? 'https://cloud.apirtc.com',
      });
    })().catch((e) => {
      this.pending = null;
      throw e;
    });
    return this.pending;
  }

  /** Prépare une salle sans la rejoindre : permet de brancher les écouteurs avant `room.join()`. */
  async createRoom(opts: JoinOptions): Promise<Room> {
    await this.connect();
    return new Room(this.api, this.ua, this.session, opts);
  }

  async joinRoom(opts: JoinOptions): Promise<Room> {
    const room = await this.createRoom(opts);
    await room.join();
    return room;
  }
}

export function createMlsVisioClient(opts: ClientOptions): MlsVisioClient {
  return new MlsVisioClient(opts);
}

/** Identifiant de salle difficile à deviner, utilisable dans une URL. */
export function createRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return 'viz-' + Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
}
