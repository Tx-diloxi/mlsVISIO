import { describe, expect, it, vi } from 'vitest';
import { createMlsVisioClient } from '../src';

/** Faux apiRTC minimal : enregistre les écouteurs pour pouvoir les déclencher. */
function fakeApi(createStreamImpl?: (o: { constraints: { video: unknown } }) => Promise<unknown>) {
  const convHandlers: Record<string, (p: unknown) => void> = {};
  const sessionHandlers: Record<string, (p: unknown) => void> = {};
  const sent: unknown[] = [];
  const peer = { getId: () => 'peer-1', sendData: vi.fn(async (m: unknown) => void sent.push(m)) };
  const stream = {
    streamId: 'local-1',
    attachToElement: vi.fn(),
    isAudioEnabled: () => true,
    isVideoEnabled: () => true,
    getCapabilities: async () => ({ video: { torch: true } }),
    release: vi.fn(),
  };
  const conversation = {
    on: (e: string, fn: (p: unknown) => void) => void (convHandlers[e] = fn),
    join: vi.fn(async () => undefined),
    publish: vi.fn(async () => undefined),
    unpublish: vi.fn(async () => undefined),
    subscribeToStream: vi.fn(),
    leave: vi.fn(async () => undefined),
    destroy: vi.fn(),
  };
  const session = {
    getOrCreateConversation: () => conversation,
    on: (e: string, fn: (p: unknown) => void) => void (sessionHandlers[e] = fn),
  };
  class UserAgent {
    constructor(public opts: { uri: string }) {}
    register = vi.fn(async () => session);
    createStream = vi.fn(createStreamImpl ?? (async () => stream));
  }
  return { api: { UserAgent }, convHandlers, sessionHandlers, conversation, peer, sent, stream };
}

describe('Room', () => {
  it('rejoint, publie le flux local et passe en attente', async () => {
    const f = fakeApi();
    const client = createMlsVisioClient({ apiKey: 'k', apiRTC: f.api });
    const room = await client.joinRoom({ room: 'r1', role: 'guest' });
    expect(f.conversation.join).toHaveBeenCalled();
    expect(f.conversation.publish).toHaveBeenCalledWith(f.stream);
    expect(room.state).toBe('waiting');
  });

  it("s'abonne au flux distant puis passe en ligne", async () => {
    const f = fakeApi();
    const room = await createMlsVisioClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({
      room: 'r1',
      role: 'agent',
    });
    const media = vi.fn();
    room.on('remote-media', media);
    f.convHandlers['streamListChanged']!({
      isRemote: true,
      listEventType: 'added',
      streamId: 7,
      contact: f.peer,
    });
    expect(f.conversation.subscribeToStream).toHaveBeenCalledWith('7');
    f.convHandlers['streamAdded']!({ streamId: 7, attachToElement: vi.fn(), takeSnapshot: vi.fn() });
    expect(media).toHaveBeenCalledWith(expect.objectContaining({ id: '7', kind: 'camera' }));
    expect(room.state).toBe('live');
  });

  it("distingue le partage d'écran de la caméra, même sans type fourni", async () => {
    const f = fakeApi();
    const room = await createMlsVisioClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({
      room: 'r1',
      role: 'guest',
    });
    const media = vi.fn();
    room.on('remote-media', media);
    const add = (id: number, extra = {}) => {
      f.convHandlers['streamListChanged']!({ isRemote: true, listEventType: 'added', streamId: id, contact: f.peer, ...extra });
      f.convHandlers['streamAdded']!({ streamId: id, attachToElement: vi.fn(), takeSnapshot: vi.fn() });
    };
    add(1);
    add(2);
    add(3, { contentType: 'screenSharing' });
    expect(media.mock.calls.map((c) => (c[0] as { kind: string }).kind)).toEqual(['camera', 'screen', 'screen']);
  });

  it("ne traite pas un changement de caméra du pair comme une déconnexion", async () => {
    vi.useFakeTimers();
    const f = fakeApi();
    const room = await createMlsVisioClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({ room: 'r1', role: 'agent' });
    const removed = vi.fn();
    const added = vi.fn();
    room.on('remote-media-removed', removed);
    room.on('remote-media', added);
    const add = (id: number) => {
      f.convHandlers['streamListChanged']!({ isRemote: true, listEventType: 'added', streamId: id, contact: f.peer });
      f.convHandlers['streamAdded']!({ streamId: id, attachToElement: vi.fn(), takeSnapshot: vi.fn() });
    };
    add(1);
    // L'invité annonce son changement puis son flux disparaît et revient avec un autre identifiant.
    f.sessionHandlers['contactData']!({ sender: f.peer, content: { v: 1, t: 'switching' } });
    f.convHandlers['streamRemoved']!({ streamId: 1 });
    await vi.advanceTimersByTimeAsync(4000);
    expect(removed).not.toHaveBeenCalled();
    expect(room.state).toBe('live');
    add(2);
    expect(added).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(20000);
    expect(removed).not.toHaveBeenCalled();
    // Sans retour du flux, c'est bien un départ.
    f.convHandlers['streamRemoved']!({ streamId: 2 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(removed).toHaveBeenCalledTimes(1);
    expect(room.state).toBe('waiting');
    vi.useRealTimers();
  });

  it('reçoit le chat du pair et ignore les autres expéditeurs', async () => {
    const f = fakeApi();
    const room = await createMlsVisioClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({
      room: 'r1',
      role: 'agent',
    });
    f.convHandlers['streamListChanged']!({ isRemote: true, listEventType: 'added', streamId: 1, contact: f.peer });
    const chat = vi.fn();
    room.on('chat', chat);
    f.sessionHandlers['contactData']!({
      sender: { getId: () => 'intrus' },
      content: { v: 1, t: 'chat', id: 'x', text: 'non', at: 1 },
    });
    f.sessionHandlers['contactData']!({
      sender: f.peer,
      content: { v: 1, t: 'chat', id: 'y', text: 'bonjour', at: 2 },
    });
    expect(chat).toHaveBeenCalledTimes(1);
    expect(chat).toHaveBeenCalledWith({ id: 'y', from: 'peer', text: 'bonjour', at: 2 });
  });

  it("prévient l'invité d'une photo et demande la capture haute résolution à l'appareil distant", async () => {
    const f = fakeApi();
    const agent = await createMlsVisioClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({ room: 'r1', role: 'agent' });
    const taken = vi.fn();
    // côté invité, un message « photo » du pair déclenche l'événement
    const g = fakeApi();
    const guest2 = await createMlsVisioClient({ apiKey: 'k', apiRTC: g.api }).joinRoom({ room: 'r1', role: 'guest' });
    g.convHandlers['streamListChanged']!({ isRemote: true, listEventType: 'added', streamId: 1, contact: g.peer });
    guest2.on('photo-taken', taken);
    g.sessionHandlers['contactData']!({ sender: g.peer, content: { v: 1, t: 'photo' } });
    expect(taken).toHaveBeenCalledTimes(1);

    f.convHandlers['streamListChanged']!({ isRemote: true, listEventType: 'added', streamId: 9, contact: f.peer });
    agent.notifyPhoto();
    await vi.waitFor(() => expect(f.sent).toContainEqual({ v: 1, t: 'photo' }));

    const takeSnapshot = vi.fn(async () => 'data:image/jpeg;base64,AAA');
    const media = vi.fn();
    agent.on('remote-media', media);
    f.convHandlers['streamAdded']!({ streamId: 9, attachToElement: vi.fn(), takeSnapshot });
    const remote = media.mock.calls[0]![0] as { snapshot(o?: { highRes?: boolean }): Promise<string> };
    await remote.snapshot({ highRes: true });
    expect(takeSnapshot).toHaveBeenCalledWith({ applyRemotely: true, fullResolution: true });
  });

  it('bascule vers la caméra suivante quand facingMode est indisponible (ordinateur)', async () => {
    const opened: unknown[] = [];
    const cam = (id: string) => ({
      streamId: id,
      attachToElement: vi.fn(),
      isAudioEnabled: () => true,
      isVideoEnabled: () => true,
      getCapabilities: async () => ({}),
      getSettings: async () => ({ video: { deviceId: id } }),
      disableAudio: vi.fn(),
      release: vi.fn(),
    });
    const f = fakeApi(async (o) => {
      opened.push(o.constraints.video);
      const v = o.constraints.video as { facingMode?: { exact?: string }; deviceId?: { exact?: string } };
      if (v.facingMode?.exact) throw new Error('OverconstrainedError');
      return cam(v.deviceId?.exact ?? 'cam-a');
    });
    vi.stubGlobal('navigator', {
      mediaDevices: {
        enumerateDevices: async () => [
          { kind: 'videoinput', deviceId: 'cam-a', label: 'Webcam A' },
          { kind: 'videoinput', deviceId: 'cam-b', label: 'Webcam B' },
        ],
      },
    });
    const room = await createMlsVisioClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({ room: 'r1', role: 'guest' });
    await room.switchCamera();
    expect(opened).toContainEqual({ deviceId: { exact: 'cam-b' } });
    expect(room.currentFacing).toBe('user');
    vi.unstubAllGlobals();
  });

  it('envoie le chat via sendData et annonce la torche au pair', async () => {
    const f = fakeApi();
    const room = await createMlsVisioClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({
      room: 'r1',
      role: 'guest',
    });
    f.convHandlers['streamListChanged']!({ isRemote: true, listEventType: 'added', streamId: 1, contact: f.peer });
    room.sendChat('  salut ');
    await vi.waitFor(() => expect(f.sent.length).toBeGreaterThan(1));
    expect(f.sent).toContainEqual(expect.objectContaining({ t: 'chat', text: 'salut' }));
    expect(f.sent).toContainEqual({ v: 1, t: 'hello' });
  });

  it('allège la vidéo envoyée quand la liaison reste mauvaise, puis la rétablit', async () => {
    const f = fakeApi();
    const apply = vi.fn(async () => undefined);
    Object.assign(f.stream, { applyConstraints: apply });
    const room = await createMlsVisioClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({ room: 'r1', role: 'guest' });
    const seen = vi.fn();
    room.on('quality', seen);
    const stats = (loss: number) => ({ stats: { videoSent: { packetLossRatio: loss } } });
    f.convHandlers['callStatsUpdate']!(stats(0.2));
    expect(seen).not.toHaveBeenCalled(); // une seule mesure ne suffit pas
    f.convHandlers['callStatsUpdate']!(stats(0.2));
    expect(seen).toHaveBeenCalledWith('poor');
    expect(apply).toHaveBeenLastCalledWith({ video: expect.objectContaining({ frameRate: { ideal: 12 } }) });
    f.convHandlers['callStatsUpdate']!(stats(0));
    f.convHandlers['callStatsUpdate']!(stats(0));
    expect(seen).toHaveBeenLastCalledWith('good');
    expect(apply).toHaveBeenLastCalledWith({ video: expect.objectContaining({ frameRate: { ideal: 30 } }) });
  });
});
