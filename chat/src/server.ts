// SISO block "chat": rooms where people and agents talk (replaces Discord), on the Buzz relay (block/buzz,
// Apache-2.0) pinned by digest in compose.yaml. Every route mounts under /api/b/chat/ behind the host's session guard;
// the relay is never reachable without a host session, and only this server holds keys. Routes: API.md.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withBlockDatabase, attachmentBook, AttachmentError, type BlockHost, type BlockUser, type ServerBlock } from "@siso-blocks/host";
import { ChatError, ChatService, type ChatConfig, type Room } from "./service.ts";
import { checkPack, DEFAULT_ROOMS, readPack, ROOM_CATEGORIES, type BotSpec, type ChatPack, type RoomCategory, type RoomSpec } from "./rooms.ts";
import { assertRelayOwnerMatchesServiceKey, RelayOwnerMismatchError, type NostrEvent } from "./nostr.ts";
import { RelayError } from "./relay.ts";

export { ChatService, ChatError, DEFAULT_ROOMS, ROOM_CATEGORIES, checkPack, readPack, assertRelayOwnerMatchesServiceKey, RelayOwnerMismatchError };
export type { ChatConfig, RoomSpec, BotSpec, RoomCategory, ChatPack };

export type ChatBlockOptions = {
  /** The host's rooms. Unset: the pack file named in CHAT_PACK, else DEFAULT_ROOMS (one room for everyone). */
  rooms?: RoomSpec[];
  /** The named bots and the rooms each posts into (GET /bots; postAsBot's default display name). */
  bots?: BotSpec[];
  /** Overrides process.env (tests, a host that reads config elsewhere). */
  env?: Record<string, string | undefined>;
  /** How long one live stream stays open before the client reconnects through the session guard again. */
  streamSeconds?: number;
};

const BASE = "/api/b/chat";

/**
 * The migrations folder: next to src/ from source, or <cwd>/blocks/chat/migrations when a host bundled this file into
 * its own dist and copied the block folder beside it.
 */
export function migrationsDir(): string {
  const candidates = [join(dirname(fileURLToPath(import.meta.url)), "..", "migrations"), join(process.cwd(), "blocks", "chat", "migrations")];
  const found = candidates.find((d) => existsSync(join(d, "0001_chat.sql")));
  if (!found) throw new Error(`chat block migrations not found (looked in ${candidates.join(", ")})`);
  return found;
}

/** The rooms and bots in force: the options, else the CHAT_PACK file, else one room for everyone. */
export function packFor(options: Pick<ChatBlockOptions, "rooms" | "bots">, env: Record<string, string | undefined>): ChatPack {
  if (options.rooms) return checkPack({ rooms: options.rooms, bots: options.bots ?? [] }, "chatBlock options");
  const file = env.CHAT_PACK?.trim();
  if (file) {
    const pack = readPack(file);
    return options.bots ? { rooms: pack.rooms, bots: checkPack({ rooms: pack.rooms, bots: options.bots }).bots } : pack;
  }
  return { rooms: DEFAULT_ROOMS, bots: options.bots ?? [] };
}

export function configFromEnv(env: Record<string, string | undefined>, rooms: RoomSpec[], bots: BotSpec[] = []): ChatConfig {
  const secret = env.CHAT_IDENTITY_SECRET ?? "";
  if (secret.length < 32) throw new Error("CHAT_IDENTITY_SECRET is missing or shorter than 32 characters");
  const tenant = env.CHAT_TENANT?.trim() || "default";
  const relayOwnerPubkey = env.CHAT_RELAY_OWNER_PUBKEY?.trim() || undefined;
  assertRelayOwnerMatchesServiceKey({ secret, tenant, relayOwnerPubkey });
  return {
    secret,
    tenant,
    relayUrl: env.CHAT_RELAY_URL?.trim() || "http://chat-relay:3000",
    rooms,
    bots,
    ...(relayOwnerPubkey ? { relayOwnerPubkey } : {}),
  };
}

// biome-ignore lint: the host's Hono context type
type Ctx = any;

export function chatBlock(options: ChatBlockOptions = {}): ServerBlock & { service(): ChatService | null } {
  let svc: ChatService | null = null;
  let streamMs = 45_000;
  return withBlockDatabase({
    id: "chat",
    get migrationsDir() { return migrationsDir(); },
    service: () => svc,
    mount(app, host: BlockHost) {
      let cfgError: string | null = null;
      const env = options.env ?? process.env;
      streamMs = (options.streamSeconds ?? (Number(env.CHAT_STREAM_SECONDS) || 45)) * 1000;
      try {
        const pack = packFor(options, env);
        svc = new ChatService(host.pool, configFromEnv(env, pack.rooms, pack.bots));
      } catch (e) {
        if (e instanceof RelayOwnerMismatchError) {
          console.error(JSON.stringify({ event: "chat.relay_owner_mismatch", reason: e.message }));
          throw e;
        }
        // The host still boots without chat configured; every chat route answers 503 and says why.
        // A host without chat configured has no chat: no route is mounted (the screen says so), the host boots.
        cfgError = (e as Error).message;
        console.error(JSON.stringify({ event: "chat.config_missing", reason: cfgError }));
        return;
      }

      const fail = (c: Ctx, e: unknown) => {
        if (e instanceof ChatError) return c.json({ detail: e.detail }, e.status);
        if (e instanceof AttachmentError) return c.json({ detail: e.message, code: e.code }, e.status);
        if (e instanceof RelayError) {
          // A read the relay refused or could not serve: say which, never its raw words.
          if (e.status === 429) return c.json({ detail: "Thao tác quá nhanh, chờ một chút rồi thử lại" }, 429);
          if (e.status === 503) return c.json({ detail: "Máy chủ trò chuyện đang tạm dừng, thử lại sau" }, 503);
          return c.json({ detail: "Máy chủ trò chuyện từ chối yêu cầu này" }, 502);
        }
        const code = (e as { code?: unknown }).code;
        console.error(JSON.stringify({ event: "chat.error", name: (e as Error)?.name, code: typeof code === "string" ? code : undefined }));
        return c.json({ detail: "Lỗi trò chuyện, đã ghi lại, thử lại sau" }, 500);
      };
      const body = async (c: Ctx): Promise<Record<string, unknown>> => {
        try {
          const b = await c.req.json();
          return b && typeof b === "object" && !Array.isArray(b) ? b : {};
        } catch {
          throw new ChatError(422, "Dữ liệu gửi lên không phải JSON");
        }
      };
      /** route(method, path, capability, handler): session user + capability check, errors in Vietnamese. */
      const route = (method: "get" | "post" | "delete", path: string, cap: string, fn: (c: Ctx, u: BlockUser, s: ChatService) => Promise<Response>) => {
        app[method](BASE + path, async (c: Ctx) => {
          try {
            if (!svc) throw new ChatError(503, "Trò chuyện chưa được cấu hình trên máy chủ này");
            const u = host.user(c);
            if (!u) throw new ChatError(401, "Chưa đăng nhập");
            if (!host.can(u, cap)) throw new ChatError(403, "Bạn không có quyền dùng phần trò chuyện này");
            return await fn(c, u, svc);
          } catch (e) {
            return fail(c, e);
          }
        });
      };

      // forward_auth target for block.caddy: 204 when the session may use chat, with the person's relay key.
      route("get", "/auth", "chat.read", async (c, u, s) => {
        const keys = await s.ensureMember(u);
        return new Response(null, { status: 204, headers: { "x-chat-pubkey": keys.publicKey, "cache-control": "no-store" } });
      });

      // The bridge: identity without a key, the people list, and signing for relay clients.
      route("get", "/bridge/identity", "chat.read", async (c, u, s) => {
        const keys = await s.ensureMember(u);
        return c.json({
          pubkey: keys.publicKey, name: u.name, username: u.username, can_manage: host.can(u, "chat.manage"),
          last_room: await s.lastRoom(u), relay: { path: "/b/chat/relay" }, rooms: (await s.roomsFor(u)).map((r) => ({ slug: r.slug, relay_id: r.relay_id })),
        });
      });
      route("get", "/bridge/people", "chat.read", async (c, _u, s) => c.json({ people: await s.people() }));
      route("post", "/bridge/sign", "chat.write", async (c, u, s) => c.json(await s.signFor(u, await body(c))));

      route("get", "/rooms", "chat.read", async (c, u, s) => c.json({ rooms: await s.roomList(u) }));
      route("post", "/rooms", "chat.manage", async (c, _u, s) => c.json(await s.createRoom(await body(c)), 201));
      route("get", "/rooms/:slug/messages", "chat.read", async (c, u, s) =>
        c.json(await s.history(u, c.req.param("slug"), { before: c.req.query("before") ?? null, limit: Number(c.req.query("limit") ?? 50) })));
      route("post", "/rooms/:slug/messages", "chat.write", async (c, u, s) => {
        const b = await body(c);
        return c.json(await s.send(u, c.req.param("slug"), b.text, b.reply_to), 201);
      });
      route("delete", "/rooms/:slug/messages/:id", "chat.write", async (c, u, s) =>
        c.json(await s.remove(u, c.req.param("slug"), c.req.param("id"), host.can(u, "chat.manage"))));
      route("post", "/rooms/:slug/messages/:id/reactions", "chat.write", async (c, u, s) =>
        c.json(await s.react(u, c.req.param("slug"), c.req.param("id"), (await body(c)).emoji), 201));
      route("delete", "/rooms/:slug/messages/:id/reactions/:emoji", "chat.write", async (c, u, s) =>
        c.json(await s.unreact(u, c.req.param("slug"), c.req.param("id"), decodeURIComponent(c.req.param("emoji")))));
      route("get", "/rooms/:slug/messages/:id/thread", "chat.read", async (c, u, s) => c.json(await s.thread(u, c.req.param("slug"), c.req.param("id"))));
      route("get", "/mentions", "chat.read", async (c, u, s) => c.json(await s.mentions(u)));
      route("get", "/search", "chat.read", async (c, u, s) => c.json(await s.search(u, c.req.query("q"), c.req.query("room") ?? null)));
      route("get", "/bots", "chat.read", async (c, u, s) => c.json(await s.bots(u)));
      route("post", "/rooms/:slug/read", "chat.read", async (c, u, s) => {
        await s.markRead(u, c.req.param("slug"));
        return c.json({ ok: true });
      });

      // A named bot posts into a room. Over HTTP: chat.manage (an agent with a manager's session). In process (the job
      // runner, the outbox): chatBlock().service().postAsBot(...), the same code path.
      route("post", "/post", "chat.manage", async (c, u, s) => c.json(await s.postAsBot(await body(c), u.username), 201));
      // Attachments: reserve -> browser PUTs to the store -> done -> the file link goes in the message. Every call checks
      // the person is in the room NOW (membership before and after).
      const files = attachmentBook(host.pool, host.files, { table: "chat.attachments", area: "chat", urlFor: (id) => `${BASE}/attachments/${id}` });
      const inRoom = async (s: ChatService, u: BlockUser, slug: string) => {
        if (!(await s.roomsFor(u)).some((r) => r.slug === slug)) throw new ChatError(404, `Không có phòng #${slug}`);
      };
      // A file in a room the person is not in answers exactly like a file that does not exist: it never names the room.
      const fileInRoom = async (s: ChatService, u: BlockUser, slug: string) => {
        if (!(await s.roomsFor(u)).some((r) => r.slug === slug)) throw new AttachmentError(404, "NOT_FOUND", "Không tìm thấy tệp");
      };
      route("post", "/rooms/:slug/attachments", "chat.write", async (c, u, s) => {
        await inRoom(s, u, c.req.param("slug"));
        return c.json(await files.reserve(u.id, c.req.param("slug"), await body(c)), 201);
      });
      route("post", "/attachments/:id/done", "chat.write", async (c, u, s) => {
        const d = await files.complete(u.id, c.req.param("id"));
        await fileInRoom(s, u, (await files.read(d.id)).row.scope);
        return c.json(d);
      });
      route("get", "/attachments/:id", "chat.read", async (c, u, s) => {
        const r = await files.read(c.req.param("id"));
        await fileInRoom(s, u, r.row.scope);
        const g = r.get(c.req.query("tai") !== "1");
        if (c.req.query("mo") === "1") {
          c.header("cache-control", "private, no-store");
          return c.redirect(g.url, 302);
        }
        return c.json({ ...g, name: r.row.file_name, size: Number(r.row.byte_size), type: r.row.content_type });
      });

      // Live: Server-Sent Events from one relay subscription per stream, as this person, over the rooms they are in.
      // A stream ends after streamSeconds; the browser's EventSource reconnects through the session guard (so a logout,
      // an expiry or a deactivation stops delivery within that window) and sends Last-Event-ID to resume.
      route("get", "/stream", "chat.read", async (c, u, s) => {
        const keys = await s.ensureMember(u);
        const rooms = await s.roomsFor(u);
        const now = Math.floor(Date.now() / 1000);
        const last = Number(c.req.header("last-event-id") ?? c.req.query("since") ?? "");
        const since = Number.isFinite(last) && last > 0 ? Math.max(Math.trunc(last), now - 600) : now;
        const enc = new TextEncoder();
        let stop = () => {};
        const stream = new ReadableStream<Uint8Array>({
          start(ctrl) {
            let open = true;
            const write = (s: string) => { if (open) try { ctrl.enqueue(enc.encode(s)); } catch { open = false; } };
            const close = () => {
              if (!open) return;
              open = false;
              clearInterval(beat);
              clearTimeout(life);
              unsub();
              try { ctrl.close(); } catch { /* closed */ }
            };
            stop = close;
            write(`retry: 1500\n\nevent: hello\ndata: ${JSON.stringify({ rooms: rooms.map((r) => r.slug), since })}\n\n`);
            const beat = setInterval(() => write(": beat\n\n"), 15_000);
            const life = setTimeout(close, streamMs);
            const ids = rooms.map((r: Room) => r.relay_id!);
            let chain = Promise.resolve();
            const unsub = ids.length
              ? s.relay.subscribe(keys, [{ kinds: [9, 7, 5, 9005], "#h": ids, since }], (e: NostrEvent) => {
                chain = chain.then(async () => {
                  const item = await s.liveItem(keys, rooms, e);
                  if (item) write(`id: ${e.created_at}\nevent: ${item.type}\ndata: ${JSON.stringify(item.data)}\n\n`);
                }).catch(() => {});
              }, (reason) => {
                if (reason !== "client closed") write(`event: relay\ndata: ${JSON.stringify({ state: "down" })}\n\n`);
                close();
              }, () => write(`event: live\ndata: {}\n\n`))
              : () => {};
          },
          cancel() { stop(); },
        });
        return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
      });

      app.get(`${BASE}/health`, async (c: Ctx) => {
        if (!svc) return c.json({ status: "unconfigured" }, 503);
        return (await svc.relay.ready()) ? c.json({ status: "ok" }) : c.json({ status: "relay_down" }, 503);
      });
    },
  });
}

/** The factory under the name every base block uses (create<Id>Block), so a generic host finds it. */
export const createChatBlock = chatBlock;
