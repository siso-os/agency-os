// Real relay regression: counters must describe the same visible messages as room history.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { json, makeHost, relay, type Host } from './helpers.ts';

describe.skipIf(!relay)('retired messages and unread (on the relay)', () => {
  let h: Host;
  beforeAll(async () => { h = await makeHost(); });
  afterAll(async () => { await h?.close(); });

  it('excludes author-deleted and moderated messages, including mentions and bot posts, for an unread room', async () => {
    const chat = h.block.service()!;
    const slug = 'retired-unread';
    await chat.createRoom({ slug });
    await h.as.PRODUCT.get('/api/b/chat/rooms'); // Register the mention target, without marking anything read.
    const path = `/api/b/chat/rooms/${slug}/messages`;
    const post = async (text: string) => (await json(await h.as.MARKETING.post(path, { text }))).body;
    const ownDelete = await post('@product tin rút lại');
    const moderated = await post('@product tin quản trị rút lại');
    const bot = await chat.postAsBot({ room: slug, bot: 'approvals-bot', text: 'Đề xuất cũ' }, 'test');
    const kept = await post('@product tin còn hiển thị');
    await h.as.PRODUCT.post(path, { text: 'Tin của tôi' });
    await chat.postAsBot({ room: slug, bot: 'approvals-bot', text: 'Thông báo yên lặng', notice: true }, 'test');
    const reader = { id: h.users.PRODUCT.id, username: h.users.PRODUCT.username, name: 'Reader', roles: ['PRODUCT'] };
    const room = await chat.roomFor(reader, slug), keys = await chat.ensureMember(reader);
    const raw = await chat.relay.query(keys, [{ kinds: [9], '#h': [room.relay_id], limit: 100 }]);
    expect((await json(await h.as.MARKETING.request('DELETE', `${path}/${ownDelete.id}`))).status).toBe(200);
    expect((await json(await h.as.CEO.request('DELETE', `${path}/${moderated.id}`))).status).toBe(200);
    expect((await json(await h.as.CEO.request('DELETE', `${path}/${bot.id}`))).status).toBe(200);
    const visible = (await json(await h.as.PRODUCT.get(path))).body.messages;
    expect(visible.map((m: any) => m.id)).toContain(kept.id);
    for (const id of [ownDelete.id, moderated.id, bot.id]) expect(visible.map((m: any) => m.id)).not.toContain(id);
    const after = await chat.relay.query(keys, [{ kinds: [9], '#h': [room.relay_id], limit: 100 }]);
    // Pinned Buzz removes both author-deleted and admin-deleted payloads from /query, including bot posts.
    for (const id of [ownDelete.id, moderated.id, bot.id]) expect(after.map(e => e.id)).not.toContain(id);
    const row = (await json(await h.as.PRODUCT.get('/api/b/chat/rooms'))).body.rooms.find((r: any) => r.slug === slug);
    expect(row).toMatchObject({ unread: 1, mentions: 1 });
    // Also exercise the history fold if a relay returns a deleted payload together with its durable tombstone.
    const query = chat.relay.query.bind(chat.relay);
    const replay = vi.spyOn(chat.relay, 'query').mockImplementation(async (k, filters) => {
      const result = await query(k, filters);
      return filters.some(f => (f.kinds as number[])?.length === 1 && (f.kinds as number[])[0] === 9)
        ? [...new Map([...result, ...raw].map(e => [e.id, e])).values()] : result;
    });
    try {
      expect((await chat.roomList(reader)).find(r => r.slug === slug)).toMatchObject({ unread: 1, mentions: 1 });
    } finally { replay.mockRestore(); }
  });
});
