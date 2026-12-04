import { describe, expect, it, vi } from 'vitest';
import { createViziewClient } from '../src';

/** Faux apiRTC minimal : enregistre les écouteurs pour pouvoir les déclencher. */
function fakeApi() {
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
    createStream = vi.fn(async () => stream);
  }
  return { api: { UserAgent }, convHandlers, sessionHandlers, conversation, peer, sent, stream };
}

describe('Room', () => {
  it('rejoint, publie le flux local et passe en attente', async () => {
    const f = fakeApi();
    const client = createViziewClient({ apiKey: 'k', apiRTC: f.api });
    const room = await client.joinRoom({ room: 'r1', role: 'guest' });
    expect(f.conversation.join).toHaveBeenCalled();
    expect(f.conversation.publish).toHaveBeenCalledWith(f.stream);
    expect(room.state).toBe('waiting');
  });

  it("s'abonne au flux distant puis passe en ligne", async () => {
    const f = fakeApi();
    const room = await createViziewClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({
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

  it('reçoit le chat du pair et ignore les autres expéditeurs', async () => {
    const f = fakeApi();
    const room = await createViziewClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({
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

  it('envoie le chat via sendData et annonce la torche au pair', async () => {
    const f = fakeApi();
    const room = await createViziewClient({ apiKey: 'k', apiRTC: f.api }).joinRoom({
      room: 'r1',
      role: 'guest',
    });
    f.convHandlers['streamListChanged']!({ isRemote: true, listEventType: 'added', streamId: 1, contact: f.peer });
    room.sendChat('  salut ');
    await vi.waitFor(() => expect(f.sent.length).toBeGreaterThan(1));
    expect(f.sent).toContainEqual(expect.objectContaining({ t: 'chat', text: 'salut' }));
    expect(f.sent).toContainEqual({ v: 1, t: 'hello' });
  });
});
