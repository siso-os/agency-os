// The chat bridge, host-agnostic: host session -> derived key, host roles -> room rosters on the relay, and every
// event signed here so no key reaches a browser. Identity, membership, the people list, roster edits (kinds 9000/9001,
// signed by the service key) and service posts read the @siso-blocks/host contract; rooms are created with NIP-43 kind
// 9030. PROVENANCE.md names the gateway this was adapted from.
import { createHash } from "node:crypto";
import type pg from "pg";
import type { BlockUser } from "@siso-blocks/host";
import { assertRelayOwnerMatchesServiceKey, deriveKeys, signEvent, tag, type EventTemplate, type Keys, type NostrEvent } from "./nostr.ts";
import { newestFirst, oldestFirst, Stamps } from "./order.ts";
import { Relay, RelayError } from "./relay.ts";
import { ROOM_CATEGORIES, type BotSpec, type RoomCategory, type RoomSpec } from "./rooms.ts";

export type ChatConfig = { secret: string; tenant: string; relayUrl: string; rooms: RoomSpec[]; bots?: BotSpec[]; relayOwnerPubkey?: string };

export class ChatError extends Error {
  readonly status: number;
  readonly detail: string;
  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

export const MAX_TEXT = 20_000; // characters; the relay's own cap is 262,144 bytes
const ROOM_GONE = "Không tìm thấy phòng";
/**
 * The tag a bot's quiet notice carries: drawn as one quiet line, never counted unread. Only bots and the service sign it:
 * send() never adds it and signFor() refuses it.
 */
export const NOTICE_TAG = "notice";
export const NOTICE_MAX = 500; // characters in one notice line
/** Search reads at most this many of the newest messages across the person's rooms. */
export const SEARCH_WINDOW = 1000;

/** person: a personal room's one reader (postToPerson; the host's user id), else null. */
export type Room = { slug: string; name: string; about: string; roles: string[] | null; relay_id: string | null; sort: number; category: RoomCategory; person: string | null };
export type Author = { pubkey: string; name: string; kind: "person" | "bot" | "system" };
export type Reaction = { emoji: string; count: number; mine: boolean };
export type Message = {
  id: string; room: string; author: Author; text: string; created_at: string; ts: number;
  reply_to: string | null; reactions: Reaction[];
  /** Pubkeys this message @mentions (its p tags). */
  mentions: string[];
  /** A bot's quiet notice (one muted line, never unread). */
  notice: boolean;
  /** Replies to this message (the thread), counted on history pages; 0 elsewhere. */
  reply_count: number;
};

/** Lowercase, no Vietnamese diacritics (đ -> d): what search compares. */
export function foldText(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase();
}

const ALLOWED_SIGN_KINDS = new Set([9, 7, 5, 40003, 20002]);

export class ChatService {
  readonly relay: Relay;
  readonly service: Keys;
  private setup: Promise<void> | null = null;
  private lastAdminAt = new Map<string, number>();
  private readonly stamps = new Stamps();
  private memberFresh = new Map<string, { roles: string; until: number }>();
  readonly pool: pg.Pool;
  readonly cfg: ChatConfig;

  constructor(pool: pg.Pool, cfg: ChatConfig) {
    assertRelayOwnerMatchesServiceKey({ secret: cfg.secret, tenant: cfg.tenant, relayOwnerPubkey: cfg.relayOwnerPubkey });
    this.pool = pool;
    this.cfg = cfg;
    this.relay = new Relay(cfg.relayUrl);
    this.service = deriveKeys(cfg.secret, cfg.tenant, "service");
  }

  keysFor(user: Pick<BlockUser, "id">): Keys {
    return deriveKeys(this.cfg.secret, this.cfg.tenant, `user:${user.id}`);
  }
  botKeys(name: string): Keys {
    return deriveKeys(this.cfg.secret, this.cfg.tenant, `bot:${name}`);
  }

  /**
   * Roster edits must carry strictly increasing created_at: the relay drops a 9000 in the same second as a 9001.
   * Counted per room (the h tag; relay-wide edits share one key), so opening chat for a person in 14 rooms does not push
   * every later edit 14 s ahead of the clock.
   */
  private async admin(kind: number, tags: string[][]): Promise<void> {
    const key = tags.find((t) => t[0] === "h")?.[1] ?? "relay";
    const now = Math.floor(Date.now() / 1000);
    const at = Math.max(now, (this.lastAdminAt.get(key) ?? 0) + 1);
    this.lastAdminAt.set(key, at);
    await this.relay.publish(this.service, signEvent({ kind, tags, content: "", created_at: at }, this.service));
  }

  /** Seeds the configured rooms and creates any the relay does not have yet. Retried on the next call if it fails. */
  ensureSetup(): Promise<void> {
    this.setup ??= this.doSetup().catch((e) => {
      this.setup = null;
      throw e;
    });
    return this.setup;
  }

  private async doSetup(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext('chat:setup'))");
      // A pack room takes the pack's roles at every setup, not only when first made: with DO NOTHING a role added to the
      // pack never reached a room that already existed. Only roles; a personal room and a room made at run time (not in
      // the pack) are never touched, and a row that already matches is not written.
      for (const r of this.cfg.rooms) {
        await client.query(
          `INSERT INTO chat.rooms AS cur (slug, name, about, roles, sort, category) VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (slug) DO UPDATE SET roles = EXCLUDED.roles
           WHERE cur.person IS NULL AND cur.roles IS DISTINCT FROM EXCLUDED.roles`,
          [r.slug, r.name, r.about, r.roles, r.sort, r.category ?? "general"],
        );
      }
      const pending = (await client.query<{ slug: string; about: string }>("SELECT slug, about FROM chat.rooms WHERE relay_id IS NULL AND archived_at IS NULL")).rows;
      for (const r of pending) {
        const id = crypto.randomUUID();
        await this.admin(9007, [["h", id], ["name", r.slug], ["about", r.about], ["visibility", "private"]]);
        await client.query("UPDATE chat.rooms SET relay_id=$2 WHERE slug=$1", [r.slug, id]);
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  async rooms(): Promise<Room[]> {
    await this.ensureSetup();
    return (await this.pool.query<Room>(
      "SELECT slug, name, about, roles, relay_id::text AS relay_id, sort, category, person FROM chat.rooms WHERE archived_at IS NULL ORDER BY sort, slug",
    )).rows;
  }

  entitled(user: BlockUser, room: Pick<Room, "roles"> & { person?: string | null }): boolean {
    // A personal room is its one person's: no role lets anyone else in (its roles are empty), the chat manager's included.
    if (room.person) return room.person === user.id;
    return room.roles === null || room.roles.some((r) => user.roles.includes(r));
  }

  async roomsFor(user: BlockUser): Promise<Room[]> {
    return (await this.rooms()).filter((r) => this.entitled(user, r) && r.relay_id);
  }

  async roomFor(user: BlockUser, slug: string): Promise<Room & { relay_id: string }> {
    const room = (await this.rooms()).find((r) => r.slug === slug);
    // A room the person may not be in reads exactly like a room that does not exist.
    if (!room || !room.relay_id || !this.entitled(user, room)) throw new ChatError(404, ROOM_GONE);
    return room as Room & { relay_id: string };
  }

  /**
   * The person opened chat: record them, admit their key to the relay once, and make their room rosters match their
   * host roles now (adds and removals). Cheap when nothing changed (30 s per process).
   */
  async ensureMember(user: BlockUser): Promise<Keys> {
    const keys = this.keysFor(user);
    const rolesKey = [...user.roles].sort().join(",");
    const fresh = this.memberFresh.get(user.id);
    if (fresh && fresh.roles === rolesKey && fresh.until > Date.now()) return keys;
    const rooms = await this.rooms();
    const upsert = () => this.pool.query<{ relay_member_at: Date | null }>(
      `INSERT INTO chat.members (user_id, pubkey, username, name, roles) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (user_id) DO UPDATE SET username=EXCLUDED.username, name=EXCLUDED.name, roles=EXCLUDED.roles, last_seen=now()
       RETURNING relay_member_at`,
      [user.id, keys.publicKey, user.username, user.name, user.roles],
    );
    // Two first requests at once (two tabs): the loser of the race trips the pubkey index, not the user_id arbiter;
    // by then the winner's row exists, so the same upsert again takes the UPDATE path.
    const row = (await upsert().catch((e: { code?: string }) => (e.code === "23505" ? upsert() : Promise.reject(e)))).rows[0]!;
    if (!row.relay_member_at) {
      await this.admin(9030, [["p", keys.publicKey], ["role", "member"]]);
      await this.pool.query("UPDATE chat.members SET relay_member_at=now() WHERE user_id=$1", [user.id]);
    }
    await this.syncRosters(keys.publicKey, rooms.filter((r) => r.relay_id && this.entitled(user, r)).map((r) => r.slug), rooms);
    this.memberFresh.set(user.id, { roles: rolesKey, until: Date.now() + 30_000 });
    return keys;
  }

  private async syncRosters(pubkey: string, want: string[], rooms: Room[]): Promise<void> {
    const have = new Set((await this.pool.query<{ room_slug: string }>("SELECT room_slug FROM chat.room_members WHERE pubkey=$1", [pubkey])).rows.map((r) => r.room_slug));
    const byslug = new Map(rooms.map((r) => [r.slug, r]));
    for (const slug of have) {
      if (want.includes(slug)) continue;
      const room = byslug.get(slug);
      if (room?.relay_id) await this.admin(9001, [["h", room.relay_id], ["p", pubkey]]);
      await this.pool.query("DELETE FROM chat.room_members WHERE room_slug=$1 AND pubkey=$2", [slug, pubkey]);
    }
    for (const slug of want) {
      if (have.has(slug)) continue;
      await this.admin(9000, [["h", byslug.get(slug)!.relay_id!], ["p", pubkey]]);
      await this.pool.query("INSERT INTO chat.room_members (room_slug, pubkey) VALUES ($1,$2) ON CONFLICT DO NOTHING", [slug, pubkey]);
    }
  }

  /** Who the person can talk to: everyone who has opened chat, and the bots. */
  async people(): Promise<Array<{ pubkey: string; name: string; username: string | null; kind: "person" | "bot"; last_seen: string | null }>> {
    const people = (await this.pool.query<{ pubkey: string; name: string; username: string; last_seen: Date }>(
      "SELECT pubkey, name, username, last_seen FROM chat.members ORDER BY name",
    )).rows.map((p) => ({ pubkey: p.pubkey, name: p.name, username: p.username, kind: "person" as const, last_seen: p.last_seen.toISOString() }));
    const bots = (await this.pool.query<{ pubkey: string; display_name: string }>("SELECT pubkey, display_name FROM chat.bots ORDER BY display_name")).rows
      .map((b) => ({ pubkey: b.pubkey, name: b.display_name, username: null, kind: "bot" as const, last_seen: null }));
    return [...people, ...bots];
  }

  async authors(pubkeys: string[]): Promise<Map<string, Author>> {
    const out = new Map<string, Author>();
    if (!pubkeys.length) return out;
    const uniq = [...new Set(pubkeys)];
    for (const r of (await this.pool.query<{ pubkey: string; name: string }>("SELECT pubkey, name FROM chat.members WHERE pubkey = ANY($1)", [uniq])).rows) {
      out.set(r.pubkey, { pubkey: r.pubkey, name: r.name, kind: "person" });
    }
    for (const r of (await this.pool.query<{ pubkey: string; display_name: string }>("SELECT pubkey, display_name FROM chat.bots WHERE pubkey = ANY($1)", [uniq])).rows) {
      out.set(r.pubkey, { pubkey: r.pubkey, name: r.display_name, kind: "bot" });
    }
    out.set(this.service.publicKey, { pubkey: this.service.publicKey, name: "Hệ thống", kind: "system" });
    return out;
  }

  /** One page of a room, newest first: `before` is the cursor from the previous page ("<ts>:<id>"). */
  async history(user: BlockUser, slug: string, opts: { before?: string | null; limit?: number } = {}): Promise<{ messages: Message[]; next: string | null }> {
    const room = await this.roomFor(user, slug);
    const keys = await this.ensureMember(user);
    const limit = Math.min(Math.max(Math.trunc(opts.limit ?? 50) || 50, 1), 200);
    const filter: Record<string, unknown> = { kinds: [9], "#h": [room.relay_id], limit };
    if (opts.before) {
      const m = /^(\d{1,12}):([0-9a-f]{64})$/.exec(opts.before);
      if (!m) throw new ChatError(422, "Con trỏ trang không hợp lệ");
      filter.until = Number(m[1]);
      filter.before_id = m[2];
    }
    const events = (await this.relay.query(keys, [filter])).filter((e) => e.kind === 9 && tag(e, "h") === room.relay_id);
    const messages = await this.fold(keys, room, newestFirst(events));
    const last = events.at(-1);
    return { messages, next: events.length === limit && last ? `${last.created_at}:${last.id}` : null };
  }

  /** Messages with their reactions, deletions removed. */
  async fold(keys: Keys, room: Room & { relay_id: string }, events: NostrEvent[]): Promise<Message[]> {
    if (!events.length) return [];
    const ids = events.map((e) => e.id);
    const related = await this.relay.query(keys, [{ kinds: [7, 5, 9005, 9], "#h": [room.relay_id], "#e": ids, limit: 1000 }]);
    const deleted = new Set<string>();
    const reactionsByMsg = new Map<string, NostrEvent[]>();
    const removedReactions = new Set<string>();
    const replies = new Map<string, number>();
    for (const r of related) {
      const target = tag(r, "e");
      if (!target) continue;
      if (r.kind === 5 || r.kind === 9005) for (const t of r.tags) if (t[0] === "e" && t[1]) deleted.add(t[1]);
      if (r.kind === 7) reactionsByMsg.set(target, [...(reactionsByMsg.get(target) ?? []), r]);
      if (r.kind === 9) replies.set(target, (replies.get(target) ?? 0) + 1);
    }
    // Reactions withdrawn later (kind 5 naming the reaction): one more read for deletions of the reactions themselves.
    const reactionIds = [...reactionsByMsg.values()].flat().map((r) => r.id);
    if (reactionIds.length) {
      for (const d of await this.relay.query(keys, [{ kinds: [5], "#h": [room.relay_id], "#e": reactionIds, limit: 1000 }])) {
        for (const t of d.tags) if (t[0] === "e" && t[1]) removedReactions.add(t[1]);
      }
    }
    const names = await this.authors(events.map((e) => e.pubkey));
    return events.filter((e) => !deleted.has(e.id)).map((e) => {
      const counts = new Map<string, Reaction>();
      for (const r of reactionsByMsg.get(e.id) ?? []) {
        if (removedReactions.has(r.id)) continue;
        const emoji = r.content || "+";
        const c = counts.get(emoji) ?? { emoji, count: 0, mine: false };
        c.count += 1;
        if (r.pubkey === keys.publicKey) c.mine = true;
        counts.set(emoji, c);
      }
      return { ...this.toMessage(e, room.slug, names, [...counts.values()]), reply_count: replies.get(e.id) ?? 0 };
    });
  }

  /** fold() for events from several rooms (mentions, search): one pass per room, newest first. */
  private async foldMany(keys: Keys, rooms: Array<Room & { relay_id: string }>, events: NostrEvent[]): Promise<Message[]> {
    const out: Message[] = [];
    for (const room of rooms) {
      const mine = events.filter((e) => tag(e, "h") === room.relay_id);
      if (mine.length) out.push(...await this.fold(keys, room, mine));
    }
    const place = new Map(newestFirst(events).map((e, n) => [e.id, n]));
    return out.sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  }

  toMessage(e: NostrEvent, slug: string, names: Map<string, Author>, reactions: Reaction[] = []): Message {
    const reply = e.tags.find((t) => t[0] === "e" && (t[3] === "reply" || t[3] === "root"))?.[1] ?? null;
    const author = names.get(e.pubkey) ?? { pubkey: e.pubkey, name: "Không rõ", kind: "person" as const };
    return {
      id: e.id, room: slug, text: e.content, created_at: new Date(e.created_at * 1000).toISOString(), ts: e.created_at,
      author, reply_to: reply, reactions,
      mentions: [...new Set(e.tags.filter((t) => t[0] === "p" && t[1]).map((t) => t[1]!))],
      notice: author.kind !== "person" && e.tags.some((t) => t[0] === NOTICE_TAG),
      reply_count: 0,
    };
  }

  private checkText(text: unknown): string {
    if (typeof text !== "string") throw new ChatError(422, "Thiếu nội dung tin nhắn");
    const t = text.replace(/\r\n/g, "\n").trim();
    if (!t) throw new ChatError(422, "Tin nhắn trống");
    if ([...t].length > MAX_TEXT) throw new ChatError(413, `Tin nhắn quá dài (tối đa ${MAX_TEXT.toLocaleString("vi-VN")} ký tự)`);
    return t.normalize("NFC");
  }

  async send(user: BlockUser, slug: string, text: unknown, replyTo?: unknown): Promise<Message> {
    const room = await this.roomFor(user, slug);
    const keys = await this.ensureMember(user);
    const content = this.checkText(text);
    const tags = [["h", room.relay_id]];
    if (replyTo !== undefined && replyTo !== null) {
      if (typeof replyTo !== "string" || !/^[0-9a-f]{64}$/.test(replyTo)) throw new ChatError(422, "Tin nhắn trả lời không hợp lệ");
      tags.push(["e", replyTo, "", "reply"]);
    }
    for (const p of await this.mentioned(content, room)) tags.push(["p", p]);
    const ev = await this.publishAs(keys, { kind: 9, tags, content });
    return this.toMessage(ev, slug, await this.authors([ev.pubkey]));
  }

  /**
   * @username in a message -> the pubkeys of people who have opened chat AND may read this room (a mention never
   * tells anyone about a room they are not in), plus @bot-name for bots. At most 20 per message.
   */
  async mentioned(text: string, room: Pick<Room, "roles">): Promise<string[]> {
    const names = [...new Set([...text.matchAll(/(?:^|[^\w@])@([a-z0-9][a-z0-9._-]{0,63})/gi)].map((m) => m[1]!.toLowerCase().replace(/[._-]+$/, "")))].slice(0, 20);
    if (!names.length) return [];
    const people = (await this.pool.query<{ pubkey: string; roles: string[] }>(
      "SELECT pubkey, roles FROM chat.members WHERE lower(username) = ANY($1)", [names],
    )).rows.filter((p) => room.roles === null || room.roles.some((r) => p.roles.includes(r))).map((p) => p.pubkey);
    const bots = (await this.pool.query<{ pubkey: string }>("SELECT pubkey FROM chat.bots WHERE name = ANY($1)", [names])).rows.map((b) => b.pubkey);
    return [...new Set([...people, ...bots])];
  }

  /** Messages that @mention this person, newest first, across the rooms they are in (at most 50). */
  async mentions(user: BlockUser): Promise<{ messages: Message[] }> {
    const keys = await this.ensureMember(user);
    const rooms = (await this.roomsFor(user)) as Array<Room & { relay_id: string }>;
    if (!rooms.length) return { messages: [] };
    const events = (await this.relay.query(keys, [{ kinds: [9], "#h": rooms.map((r) => r.relay_id), "#p": [keys.publicKey], limit: 50 }]))
      .filter((e) => e.kind === 9 && e.tags.some((t) => t[0] === "p" && t[1] === keys.publicKey));
    return { messages: await this.foldMany(keys, rooms, events) };
  }

  /** A message and every reply to it, oldest first (the thread panel). */
  async thread(user: BlockUser, slug: string, messageId: string): Promise<{ root: Message; replies: Message[] }> {
    const room = await this.roomFor(user, slug);
    const keys = await this.ensureMember(user);
    if (!/^[0-9a-f]{64}$/.test(messageId)) throw new ChatError(404, "Không tìm thấy tin nhắn");
    const rootEv = (await this.relay.query(keys, [{ ids: [messageId], kinds: [9], "#h": [room.relay_id] }])).filter((e) => e.id === messageId);
    const [root] = await this.fold(keys, room, rootEv);
    if (!root) throw new ChatError(404, "Không tìm thấy tin nhắn");
    const replyEvs = (await this.relay.query(keys, [{ kinds: [9], "#h": [room.relay_id], "#e": [messageId], limit: 200 }]))
      .filter((e) => e.kind === 9 && tag(e, "e") === messageId);
    const replies = await this.fold(keys, room, oldestFirst(replyEvs));
    return { root: { ...root, reply_count: replies.length }, replies };
  }

  /**
   * Finds messages containing every word of q (case and Vietnamese diacritics ignored: "don hang" finds "Đơn hàng")
   * in the newest SEARCH_WINDOW messages of the person's rooms, or of one room. At most 50, newest first.
   */
  async search(user: BlockUser, q: unknown, roomSlug?: string | null): Promise<{ messages: Message[]; searched: number; window: number }> {
    const words = typeof q === "string" ? foldText(q).split(/\s+/).filter(Boolean) : [];
    if (!words.length || words.join(" ").length < 2) throw new ChatError(422, "Nhập ít nhất 2 ký tự để tìm");
    if (words.join(" ").length > 200) throw new ChatError(422, "Từ khoá quá dài");
    const keys = await this.ensureMember(user);
    const rooms = roomSlug ? [await this.roomFor(user, roomSlug)] : (await this.roomsFor(user)) as Array<Room & { relay_id: string }>;
    if (!rooms.length) return { messages: [], searched: 0, window: SEARCH_WINDOW };
    const events = (await this.relay.query(keys, [{ kinds: [9], "#h": rooms.map((r) => r.relay_id), limit: SEARCH_WINDOW }])).filter((e) => e.kind === 9);
    const hits = events.filter((e) => { const t = foldText(e.content); return words.every((w) => t.includes(w)); }).slice(0, 50);
    return { messages: await this.foldMany(keys, rooms, hits), searched: events.length, window: SEARCH_WINDOW };
  }

  /** The configured bots with the rooms (of those this person can see) each posts into, and whether it has posted yet. */
  async bots(user: BlockUser): Promise<{ bots: Array<{ name: string; display_name: string; about: string; rooms: string[]; active: boolean }> }> {
    const visible = new Set((await this.roomsFor(user)).map((r) => r.slug));
    const known = new Map((await this.pool.query<{ name: string; relay_member_at: Date | null }>("SELECT name, relay_member_at FROM chat.bots")).rows.map((b) => [b.name, b]));
    return {
      bots: (this.cfg.bots ?? []).map((b) => ({
        name: b.name, display_name: b.display_name, about: b.about, rooms: b.rooms.filter((r) => visible.has(r)), active: Boolean(known.get(b.name)?.relay_member_at),
      })),
    };
  }

  async react(user: BlockUser, slug: string, messageId: string, emoji: unknown): Promise<{ id: string }> {
    const room = await this.roomFor(user, slug);
    const keys = await this.ensureMember(user);
    if (typeof emoji !== "string" || !emoji.trim() || [...emoji].length > 8) throw new ChatError(422, "Biểu tượng cảm xúc không hợp lệ");
    if (!/^[0-9a-f]{64}$/.test(messageId)) throw new ChatError(404, "Không tìm thấy tin nhắn");
    const ev = await this.publishAs(keys, { kind: 7, tags: [["h", room.relay_id], ["e", messageId]], content: emoji.trim() });
    return { id: ev.id };
  }

  /** Withdraws this person's own reactions with that emoji on that message. */
  async unreact(user: BlockUser, slug: string, messageId: string, emoji: string): Promise<{ removed: number }> {
    const room = await this.roomFor(user, slug);
    const keys = await this.ensureMember(user);
    const mine = (await this.relay.query(keys, [{ kinds: [7], "#h": [room.relay_id], "#e": [messageId], authors: [keys.publicKey], limit: 100 }]))
      .filter((r) => r.content === emoji);
    if (mine.length) await this.publishAs(keys, { kind: 5, tags: [["h", room.relay_id], ...mine.map((r) => ["e", r.id])], content: "" });
    return { removed: mine.length };
  }

  /** Deletes a message: the author deletes their own; chat.manage may delete anyone's (signed by the service). */
  async remove(user: BlockUser, slug: string, messageId: string, canManage: boolean): Promise<{ deleted: true }> {
    const room = await this.roomFor(user, slug);
    const keys = await this.ensureMember(user);
    if (!/^[0-9a-f]{64}$/.test(messageId)) throw new ChatError(404, "Không tìm thấy tin nhắn");
    const target = (await this.relay.query(keys, [{ ids: [messageId], "#h": [room.relay_id] }]))[0];
    if (!target) throw new ChatError(404, "Không tìm thấy tin nhắn");
    if (target.pubkey === keys.publicKey) await this.publishAs(keys, { kind: 5, tags: [["h", room.relay_id], ["e", messageId]], content: "" });
    else if (canManage) await this.admin(9005, [["h", room.relay_id], ["e", messageId]]);
    else throw new ChatError(403, "Chỉ người viết hoặc quản trị mới xoá được tin này");
    return { deleted: true };
  }

  async lastRoom(user: BlockUser): Promise<string | null> {
    const rooms = await this.roomsFor(user);
    const reads = (await this.pool.query<{ room_slug: string }>("SELECT room_slug FROM chat.reads WHERE user_id=$1 ORDER BY read_until DESC, room_slug", [user.id])).rows;
    return reads.find(r => rooms.some(room => room.slug === r.room_slug))?.room_slug
      ?? rooms.find(r => r.category === "general")?.slug ?? rooms[0]?.slug ?? null;
  }

  async markRead(user: BlockUser, slug: string): Promise<void> {
    await this.roomFor(user, slug);
    await this.pool.query(
      `INSERT INTO chat.reads (user_id, room_slug, read_until) VALUES ($1,$2,now())
       ON CONFLICT (user_id, room_slug) DO UPDATE SET read_until=GREATEST(chat.reads.read_until, EXCLUDED.read_until)`,
      [user.id, slug],
    );
  }

  /** Rooms with unread counts (others' messages since the person last read the room; capped at 100). */
  async roomList(user: BlockUser): Promise<Array<{ slug: string; name: string; about: string; unread: number; mentions: number; open_to: string[] | null; category: RoomCategory }>> {
    const rooms = await this.roomsFor(user);
    const keys = await this.ensureMember(user);
    const reads = new Map((await this.pool.query<{ room_slug: string; read_until: Date }>("SELECT room_slug, read_until FROM chat.reads WHERE user_id=$1", [user.id])).rows
      .map((r) => [r.room_slug, Math.floor(r.read_until.getTime() / 1000)]));
    // No read mark means this person has read none of that room, including rooms added after their first visit.
    // Keep a per-room limit: a busy room must not consume another room's unread window.
    const counts = new Map<string, number>();
    const mentions = new Map<string, number>();
    if (rooms.length) {
      const evs = await this.relay.query(keys, rooms.map(r => ({ kinds: [9], "#h": [r.relay_id], since: (reads.get(r.slug) ?? 0) + 1, limit: 1000 })));
      for (const r of rooms) {
        const from = reads.get(r.slug) ?? 0;
        const candidates = evs.filter(e => tag(e, "h") === r.relay_id && e.created_at > from && e.pubkey !== keys.publicKey && !e.tags.some(t => t[0] === NOTICE_TAG));
        // Apply the same deletion fold as room history, even if a relay returns a retired kind 9 payload.
        const unread = await this.fold(keys, r as Room & { relay_id: string }, candidates);
        counts.set(r.slug, Math.min(100, unread.length));
        mentions.set(r.slug, Math.min(100, unread.filter(e => e.mentions.includes(keys.publicKey)).length));
      }
    }
    return rooms.map((r) => ({
      slug: r.slug, name: r.name, about: r.about, unread: counts.get(r.slug) ?? 0, mentions: mentions.get(r.slug) ?? 0, open_to: r.person ? [user.name] : r.roles, category: r.category,
    }));
  }

  /**
   * Signs an event template for a client that speaks the relay protocol itself (the Buzz desktop module, an agent):
   * relay AUTH (22242) and HTTP auth (27235) for this person's own key, and room events only into rooms they are in.
   */
  async signFor(user: BlockUser, t: unknown): Promise<NostrEvent> {
    const keys = await this.ensureMember(user);
    const tpl = t as Partial<EventTemplate> | null;
    if (!tpl || typeof tpl.kind !== "number" || !Array.isArray(tpl.tags) || !tpl.tags.every((x) => Array.isArray(x) && x.every((s) => typeof s === "string"))) {
      throw new ChatError(422, "Mẫu sự kiện không hợp lệ");
    }
    const content = typeof tpl.content === "string" ? tpl.content : "";
    if (tpl.kind !== 22242 && tpl.kind !== 27235) {
      if (!ALLOWED_SIGN_KINDS.has(tpl.kind)) throw new ChatError(403, "Loại sự kiện này không được ký");
      if (tpl.tags.some((x) => x[0] === NOTICE_TAG || x[0] === "bot")) throw new ChatError(403, "Chỉ bot mới gửi được thông báo");
      const h = tpl.tags.find((x) => x[0] === "h")?.[1];
      const room = (await this.roomsFor(user)).find((r) => r.relay_id === h);
      if (!room) throw new ChatError(404, ROOM_GONE);
      if (tpl.kind === 9) this.checkText(content);
    }
    return signEvent({ kind: tpl.kind, tags: tpl.tags, content }, keys);
  }

  /** Messages signed here keep the order they were sent in (order.ts). */
  private stamp(t: EventTemplate): EventTemplate {
    const h = t.kind === 9 ? t.tags.find((x) => x[0] === "h")?.[1] : undefined;
    return !h || t.created_at ? t : this.stamps.stamp(h, t);
  }

  private async publishAs(keys: Keys, t: EventTemplate): Promise<NostrEvent> {
    t = this.stamp(t);
    try {
      return await this.relay.publish(keys, t);
    } catch (e) {
      if (e instanceof RelayError) {
        // The relay refused (stale roster, missing target) or is down: say which, never its raw words.
        if (e.status === 503) throw new ChatError(503, "Máy chủ trò chuyện đang tạm dừng, thử lại sau");
        if (e.status === 429) throw new ChatError(429, "Gửi quá nhanh, chờ một chút rồi gửi lại");
        if (/not a channel member|not a relay member|relay_membership_required/.test(e.reason)) {
          this.memberFresh.clear();
          throw new ChatError(409, "Quyền vào phòng vừa thay đổi, tải lại trang");
        }
        if (/target event not found/.test(e.reason)) throw new ChatError(404, "Không tìm thấy tin nhắn");
        throw new ChatError(422, "Máy chủ trò chuyện từ chối tin này");
      }
      throw e;
    }
  }

  /**
   * A named bot posts into a room (the job runner, the outbox, an agent). The same idempotency key posts once.
   * A room that does not exist is an error (404), never a silent drop.
   */
  async postAsBot(input: { room?: unknown; bot?: unknown; display_name?: unknown; text?: unknown; idempotency_key?: unknown; notice?: unknown }, postedBy: string | null): Promise<{ id: string; room: string; bot: string; duplicate: boolean }> {
    const slug = typeof input.room === "string" ? input.room.replace(/^#/, "") : "";
    const post = this.checkBotPost(input);
    // A personal room takes only its own bot's lines, through postToPerson: here it reads like a room that does not exist.
    const room = (await this.rooms()).find((r) => r.slug === slug && r.relay_id && !r.person);
    if (!room) throw new ChatError(404, `Không có phòng #${slug || "?"}`);
    return this.postInto(room, post, input.display_name, postedBy);
  }

  /** A bot post's checks, before anything is read or written: the bot's name, notice, text and idempotency key. */
  private checkBotPost(input: { bot?: unknown; text?: unknown; idempotency_key?: unknown; notice?: unknown }): { bot: string; notice: boolean; text: string; key: string | undefined } {
    const bot = typeof input.bot === "string" ? input.bot : "";
    if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(bot)) throw new ChatError(422, "Tên bot chỉ gồm a-z, 0-9 và dấu gạch (2-32 ký tự)");
    if (input.notice !== undefined && typeof input.notice !== "boolean") throw new ChatError(422, "notice phải là true hoặc false");
    const notice = input.notice === true;
    // A notice is one plain line: whitespace folded, cut at NOTICE_MAX with an ellipsis.
    const text = notice ? (() => { const flat = this.checkText(input.text).replace(/\s+/g, " "); return [...flat].length > NOTICE_MAX ? `${[...flat].slice(0, NOTICE_MAX - 1).join("")}…` : flat; })() : this.checkText(input.text);
    const key = input.idempotency_key;
    if (key !== undefined && (typeof key !== "string" || !key || key.length > 200)) throw new ChatError(422, "idempotency_key không hợp lệ");
    return { bot, notice, text, key: key as string | undefined };
  }

  /** The slug of one person's room with one bot: stable, and neither the person's id nor their name is in it. */
  personalSlug(person: string, bot: string): string {
    return `dm-${createHash("sha256").update(`${this.cfg.tenant}\n${person}\n${bot}`).digest("hex").slice(0, 24)}`;
  }

  /**
   * A bot writes to one person, in that person's own room with that bot (made on first use: no role
   * let in, person = their host id, category automated). Only that person reads it: entitled() lets nobody else in, and
   * the relay roster is that person (once they have opened chat; ensureMember adds them then) and the bot. The same
   * idempotency key posts once. It never writes into any other room: a room of that slug that is not this person's is
   * refused (409).
   */
  async postToPerson(input: { person?: unknown; bot?: unknown; display_name?: unknown; room_name?: unknown; room_about?: unknown; text?: unknown; idempotency_key?: unknown; notice?: unknown }, postedBy: string | null): Promise<{ id: string; room: string; bot: string; duplicate: boolean }> {
    const person = typeof input.person === "string" ? input.person.trim() : "";
    if (!person || person.length > 128) throw new ChatError(422, "Người nhận không hợp lệ");
    const post = this.checkBotPost(input);
    const room = await this.personalRoom(person, post.bot, input.room_name, input.room_about);
    return this.postInto(room, post, input.display_name, postedBy);
  }

  private async personalRoom(person: string, bot: string, name: unknown, about: unknown): Promise<Room & { relay_id: string }> {
    await this.ensureSetup();
    const slug = this.personalSlug(person, bot);
    const title = typeof name === "string" && name.trim() ? name.trim().slice(0, 80) : bot;
    const blurb = typeof about === "string" ? about.slice(0, 300) : "";
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`chat:room:${slug}`]);
      const row = (await client.query<{ person: string | null; relay_id: string | null; archived: boolean }>(
        "SELECT person, relay_id::text AS relay_id, archived_at IS NOT NULL AS archived FROM chat.rooms WHERE slug=$1", [slug],
      )).rows[0] ?? null;
      if (row && (row.person !== person || row.archived)) throw new ChatError(409, `Phòng #${slug} không phải phòng riêng đang mở của người này`);
      if (!row) await client.query("INSERT INTO chat.rooms (slug, name, about, roles, sort, category, person) VALUES ($1,$2,$3,'{}',900,'automated',$4)", [slug, title, blurb, person]);
      let relayId = row?.relay_id ?? null;
      if (!relayId) {
        relayId = crypto.randomUUID();
        await this.admin(9007, [["h", relayId], ["name", slug], ["about", blurb], ["visibility", "private"]]);
        await client.query("UPDATE chat.rooms SET relay_id=$2 WHERE slug=$1", [slug, relayId]);
      }
      const member = (await client.query<{ pubkey: string }>("SELECT pubkey FROM chat.members WHERE user_id=$1 AND relay_member_at IS NOT NULL", [person])).rows[0];
      if (member && !(await client.query("SELECT 1 FROM chat.room_members WHERE room_slug=$1 AND pubkey=$2", [slug, member.pubkey])).rowCount) {
        await this.admin(9000, [["h", relayId], ["p", member.pubkey]]);
        await client.query("INSERT INTO chat.room_members (room_slug, pubkey) VALUES ($1,$2) ON CONFLICT DO NOTHING", [slug, member.pubkey]);
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
    const room = (await this.rooms()).find((r) => r.slug === slug && r.relay_id && r.person === person);
    if (!room) throw new ChatError(404, `Không có phòng #${slug}`);
    return room as Room & { relay_id: string };
  }

  private async postInto(room: Room, post: { bot: string; notice: boolean; text: string; key: string | undefined }, displayName: unknown, postedBy: string | null): Promise<{ id: string; room: string; bot: string; duplicate: boolean }> {
    const { bot, notice, text, key } = post;
    const input = { display_name: displayName };
    const spec = this.cfg.bots?.find((b) => b.name === bot);
    const display = typeof input.display_name === "string" && input.display_name.trim() ? input.display_name.trim().slice(0, 80) : spec?.display_name ?? bot;
    const keys = this.botKeys(bot);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      if (key) {
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`chat:bot:${key}`]);
        const prior = (await client.query<{ event_id: string; room_slug: string; bot_name: string }>("SELECT event_id, room_slug, bot_name FROM chat.bot_posts WHERE idempotency_key=$1", [key])).rows[0];
        if (prior) {
          await client.query("COMMIT");
          return { id: prior.event_id, room: prior.room_slug, bot: prior.bot_name, duplicate: true };
        }
      }
      const b = (await client.query<{ relay_member_at: Date | null }>(
        `INSERT INTO chat.bots (name, display_name, pubkey) VALUES ($1,$2,$3)
         ON CONFLICT (name) DO UPDATE SET display_name=EXCLUDED.display_name RETURNING relay_member_at`,
        [bot, display, keys.publicKey],
      )).rows[0]!;
      if (!b.relay_member_at) {
        await this.admin(9030, [["p", keys.publicKey], ["role", "member"]]);
        await client.query("UPDATE chat.bots SET relay_member_at=now() WHERE name=$1", [bot]);
      }
      const inRoom = (await client.query("SELECT 1 FROM chat.room_members WHERE room_slug=$1 AND pubkey=$2", [room.slug, keys.publicKey])).rowCount;
      if (!inRoom) {
        await this.admin(9000, [["h", room.relay_id!], ["p", keys.publicKey]]);
        await client.query("INSERT INTO chat.room_members (room_slug, pubkey) VALUES ($1,$2) ON CONFLICT DO NOTHING", [room.slug, keys.publicKey]);
      }
      const ev = await this.publishAs(keys, { kind: 9, tags: [["h", room.relay_id!], ["bot", bot], ...(notice ? [[NOTICE_TAG, "1"]] : [])], content: text });
      if (key) {
        await client.query("INSERT INTO chat.bot_posts (idempotency_key, bot_name, room_slug, event_id, posted_by) VALUES ($1,$2,$3,$4,$5)", [key, bot, room.slug, ev.id, postedBy]);
      }
      await client.query("COMMIT");
      return { id: ev.id, room: room.slug, bot, duplicate: false };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  /** Creates a room (chat.manage). roles null = everyone. */
  async createRoom(input: { slug?: unknown; about?: unknown; roles?: unknown; category?: unknown }): Promise<Room> {
    const slug = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(slug)) throw new ChatError(422, "Tên phòng chỉ gồm a-z, 0-9 và dấu gạch (tối đa 40 ký tự)");
    const roles = input.roles === null || input.roles === undefined ? null
      : Array.isArray(input.roles) && input.roles.every((r) => typeof r === "string" && r.length <= 40) && input.roles.length ? (input.roles as string[]) : undefined;
    if (roles === undefined) throw new ChatError(422, "Danh sách vai trò không hợp lệ");
    const about = typeof input.about === "string" ? input.about.slice(0, 300) : "";
    const category = input.category === undefined || input.category === null ? "general" : input.category;
    if (typeof category !== "string" || !(ROOM_CATEGORIES as readonly string[]).includes(category)) throw new ChatError(422, `Nhóm phòng phải là một trong: ${ROOM_CATEGORIES.join(", ")}`);
    await this.ensureSetup();
    const ins = await this.pool.query("INSERT INTO chat.rooms (slug, name, about, roles, sort, category) VALUES ($1,$1,$2,$3,200,$4) ON CONFLICT (slug) DO NOTHING", [slug, about, roles, category]);
    if (!ins.rowCount) throw new ChatError(409, `Phòng #${slug} đã có`);
    this.setup = null;
    this.memberFresh.clear();
    await this.ensureSetup();
    return (await this.rooms()).find((r) => r.slug === slug)!;
  }

  /** Maps one live relay event to what a client draws. */
  async liveItem(keys: Keys, rooms: Room[], e: NostrEvent): Promise<{ type: string; data: unknown } | null> {
    const h = tag(e, "h");
    const room = rooms.find((r) => r.relay_id === h);
    if (!room) return null;
    if (e.kind === 9) return { type: "message", data: this.toMessage(e, room.slug, await this.authors([e.pubkey])) };
    if (e.kind === 7) return { type: "reaction", data: { room: room.slug, message_id: tag(e, "e"), id: e.id, emoji: e.content || "+", mine: e.pubkey === keys.publicKey } };
    if (e.kind === 5 || e.kind === 9005) return { type: "deleted", data: { room: room.slug, ids: e.tags.filter((t) => t[0] === "e").map((t) => t[1]) } };
    return null;
  }
}
