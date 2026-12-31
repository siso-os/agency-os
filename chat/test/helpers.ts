// The chat block on the SISO test host (@siso-blocks/host/testkit): a fresh database per file, the host's 1 MB body
// limit and session guard on /api/*, roles -> capabilities, and one signed-in person per role. The rooms and bots are
// test/pack.json, a made-up company's layout (it is also the CHAT_PACK example in API.md).
// Relay tests need the Buzz relay test/global-setup.ts starts (Docker) or CHAT_TEST_RELAY_URL names; without one,
// `relay` is false and those files skip with that reason. The block then mounts against an unreachable relay address,
// which is enough for every check that never reaches the relay (the session guard, capabilities, config).
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type pg from "pg";
import { createS3Storage, migrateBlock, s3ConfigFromEnv, type BlockHost } from "@siso-blocks/host";
import { blockHost, freshDatabase, onError, person, requireSession, SESSION_COOKIE, type Person, type TestDb } from "@siso-blocks/host/testkit";
import { checkPack } from "../src/rooms.ts";
import { chatBlock } from "../src/server.ts";

export const ROLES = ["CEO", "SUPPORT", "SALES", "PRODUCT", "MARKETING"] as const;
export type Role = (typeof ROLES)[number];
const RW = ["chat.read", "chat.write"];
/** The CEO manages chat; every staff role reads and writes; a bot account gets nothing. */
export const CHAT_ROLES = { CEO: [...RW, "chat.manage"], SUPPORT: RW, SALES: RW, PRODUCT: RW, MARKETING: RW, BOT: [] };
export const USERNAMES: Record<Role | "BOT", string> = { CEO: "ceo", SUPPORT: "support", SALES: "sales", PRODUCT: "product", MARKETING: "mkt", BOT: "api-bot" };
export const TEST_PACK = checkPack(JSON.parse(readFileSync(new URL("./pack.json", import.meta.url), "utf8")), "test/pack.json");

/** A relay to test against (global-setup put it in this worker's env), or none. */
export const relay = Boolean(process.env.CHAT_RELAY_URL);
export const NO_RELAY = "needs the Buzz relay: Docker for test/global-setup.ts, or CHAT_TEST_RELAY_URL + CHAT_TEST_SECRET";

export type Client = {
  get(path: string, query?: Record<string, string | number>): Promise<Response>;
  post(path: string, body?: unknown): Promise<Response>;
  request(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Response>;
};

export function client(app: Hono, base: Record<string, string> = {}): Client {
  const request = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const h = new Headers({ ...base, ...headers });
    let payload: string | undefined;
    if (body !== undefined) {
      payload = typeof body === "string" ? body : JSON.stringify(body);
      if (!h.has("content-type")) h.set("content-type", "application/json");
    }
    return app.request(path, { method, headers: h, body: payload });
  };
  return {
    request,
    get: (path, query) => request("GET", query ? `${path}?${new URLSearchParams(Object.entries(query).map(([k, v]): [string, string] => [k, String(v)]))}` : path),
    post: (path, body) => request("POST", path, body ?? {}),
  };
}

/** Another live session for a person who already exists (a second tab, a sign-in after a sign-out). */
export async function signIn(pool: pg.Pool, who: Person, app: Hono): Promise<Client> {
  const token = randomBytes(24).toString("base64url");
  await pool.query("INSERT INTO sessions (token_hash, user_id, expires) VALUES ($1,$2, now() + interval '1 hour')", [createHash("sha256").update(token).digest("hex"), who.id]);
  return client(app, { cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` });
}

/** The host's sign-out: every session of that person ends. */
export const signOut = (pool: pg.Pool, who: Person) => pool.query("DELETE FROM sessions WHERE user_id=$1", [who.id]);

export type Host = {
  db: TestDb; app: Hono; block: ReturnType<typeof chatBlock>; host: BlockHost;
  users: Record<Role | "BOT", Person>; as: Record<Role | "BOT", Client>; anon: Client;
  close(): Promise<void>;
};

export async function makeHost(opts: { env?: Record<string, string | undefined> } = {}): Promise<Host> {
  const db = await freshDatabase("blocks_chat_test");
  const env = { ...process.env, ...opts.env };
  if (!env.CHAT_RELAY_URL) Object.assign(env, { CHAT_RELAY_URL: "http://127.0.0.1:9", CHAT_IDENTITY_SECRET: randomBytes(32).toString("hex"), CHAT_TENANT: "chat-test" });
  const block = chatBlock({ ...TEST_PACK, env });
  await migrateBlock(db.pool, block);
  const s3 = s3ConfigFromEnv(env);
  const host: BlockHost = {
    ...blockHost(db.pool, CHAT_ROLES),
    files: s3 ? { storage: createS3Storage(s3), limits: async () => ({ maxBytes: 10 << 20, types: ["image/png", "image/jpeg", "application/pdf"] }) } : undefined,
  };
  const app = new Hono();
  app.use("/api/*", bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ detail: "Payload too large" }, 413) }));
  app.use("/api/*", requireSession(db.pool) as never);
  app.get("/api/me", (c) => c.json(host.user(c)));
  block.mount(app, host);
  app.onError((e, c) => onError(e, c as never));
  const users = {} as Host["users"];
  const as = {} as Host["as"];
  for (const r of [...ROLES, "BOT"] as const) {
    users[r] = await person(db.pool, USERNAMES[r], r, { name: `Test ${USERNAMES[r]}` });
    as[r] = client(app, { cookie: users[r].cookie });
  }
  return { db, app, block, host, users, as, anon: client(app), close: () => db.drop() };
}

export const json = async (r: Response) => ({ status: r.status, body: (await r.json().catch(() => null)) as any });

/** The block's routes as [method, path], from the app's own route list (a new route is covered without a test edit). */
export const routes = (app: Hono) => app.routes.filter((r) => r.path.startsWith("/api/b/chat/") && r.method !== "ALL").map((r) => [r.method, r.path] as const);
/** Fills :params in a route path. */
export const fill = (path: string, params: Record<string, string>) => path.replace(/:([a-z]+)/gi, (_, k: string) => encodeURIComponent(params[k] ?? k));

/** Keys an answer must never carry (secrets, raw keys, password material), at any depth. */
const FORBIDDEN = /^(password|password_hash|secret|secret_key|secretkey|private_key|privkey|nsec|token|token_hash|session|identity_secret)$/i;
export function forbiddenKeys(v: unknown, path = "$"): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => forbiddenKeys(x, `${path}[${i}]`));
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => [...(FORBIDDEN.test(k) ? [`${path}.${k}`] : []), ...forbiddenKeys(x, `${path}.${k}`)]);
  return [];
}

/** Reads an SSE response until `until` returns true for the collected events or the timeout passes. */
export async function readSse(res: Response, until: (evs: Array<{ event: string; data: any; id?: string }>) => boolean, ms = 15_000) {
  const evs: Array<{ event: string; data: any; id?: string }> = [];
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  const deadline = Date.now() + ms;
  let ended = false;
  try {
    while (Date.now() < deadline && !until(evs)) {
      const r = await Promise.race([reader.read(), new Promise<{ done: true; value: undefined; timeout: true }>((res) => setTimeout(() => res({ done: true, value: undefined, timeout: true }), Math.max(1, deadline - Date.now())))]);
      if ((r as { timeout?: boolean }).timeout) break;
      if (r.done) { ended = true; break; }
      buf += dec.decode(r.value, { stream: true });
      let i: number;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const ev: { event: string; data: any; id?: string } = { event: "message", data: null };
        for (const line of chunk.split("\n")) {
          if (line.startsWith("event: ")) ev.event = line.slice(7);
          else if (line.startsWith("data: ")) ev.data = JSON.parse(line.slice(6));
          else if (line.startsWith("id: ")) ev.id = line.slice(4);
        }
        if (ev.data !== null) evs.push(ev);
      }
    }
  } finally {
    if (!ended) await reader.cancel().catch(() => {});
  }
  return { evs, ended };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
