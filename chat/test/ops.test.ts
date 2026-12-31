// Ops cases: backup + restore of the block's schema AND the relay's database (the messages) with the relay stopped
// and started again (on the relay), and uninstall leaving the host untouched (no relay needed).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { client, json, makeHost, relay, sleep, type Host } from "./helpers.ts";

let h: Host;
beforeAll(async () => { h = await makeHost(); });
afterAll(async () => { await h?.close(); });

const P = "/api/b/chat/rooms/general/messages";
const counts = async (pool: pg.Pool, schema: string) => {
  const tables = (await pool.query<{ t: string }>("SELECT tablename AS t FROM pg_tables WHERE schemaname=$1 ORDER BY 1", [schema])).rows.map((r) => r.t);
  const out: Record<string, number> = {};
  for (const t of tables) out[t] = (await pool.query(`SELECT count(*)::int AS n FROM "${schema}"."${t}"`)).rows[0].n;
  return out;
};
/** pg_dump/pg_restore of the server's major version: PG_BIN, else the usual places. */
function pgBin(serverMajor: number): string | null {
  const dirs = [process.env.PG_BIN, "/opt/homebrew/opt/postgresql@16/bin", "/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/17/bin", "/usr/bin"]
    .filter((d): d is string => !!d && existsSync(`${d}/pg_dump`) && existsSync(`${d}/pg_restore`));
  return dirs.find((d) => Number(/(\d+)\./.exec(execFileSync(`${d}/pg_dump`, ["--version"]).toString())?.[1]) === serverMajor) ?? null;
}

it("uninstall (uninstall.sql) removes only schema chat: every host table, row and the host's migration ledger are as they were", async () => {
  // Without a relay no room is made yet: the room row is put in by hand so the uninstall has chat rows to remove.
  await h.db.pool.query("INSERT INTO chat.rooms (slug, name) VALUES ('general', 'general') ON CONFLICT (slug) DO NOTHING");
  await h.db.pool.query("INSERT INTO chat.reads(user_id, room_slug, read_until) VALUES ($1,'general',now())", [h.users.CEO.id]);
  const hostBefore = await counts(h.db.pool, "public");
  expect(Object.keys(hostBefore)).toEqual(expect.arrayContaining(["users", "sessions", "schema_migrations"]));
  await h.db.pool.query(readFileSync(new URL("../uninstall.sql", import.meta.url), "utf8"));
  expect((await h.db.pool.query("SELECT 1 FROM pg_namespace WHERE nspname='chat'")).rowCount).toBe(0);
  expect(await counts(h.db.pool, "public")).toEqual(hostBefore);
  // the host still signs people in and answers
  expect((await client(h.app, { cookie: h.users.SUPPORT.cookie }).get("/api/me")).status).toBe(200);
});

describe.skipIf(!relay)("backup and restore (on the relay)", () => {
  let other: Host;
  beforeAll(async () => { other = await makeHost(); });
  afterAll(async () => { await other?.close(); });

  it("the chat schema and the relay database come back, and the room reads the same", async (ctx) => {
    const major = Math.floor(Number((await other.db.pool.query<{ server_version_num: string }>("SHOW server_version_num")).rows[0]!.server_version_num) / 10000);
    const bin = pgBin(major);
    if (!bin) return ctx.skip(`needs pg_dump ${major} (set PG_BIN to its bin folder)`);
    const run = (cmd: string, args: string[], input?: Buffer) => execFileSync(`${bin}/${cmd}`, args, { input, maxBuffer: 1 << 28 });
    const marker = `backup ${Date.now()} ✅`;
    await other.as.CEO.post(P, { text: marker });
    await other.as.CEO.post("/api/b/chat/post", { room: "alerts", bot: "backup-bot", text: "before backup", idempotency_key: "bk-1" });
    const url = other.db.url;
    const before = await counts(other.db.pool, "chat");
    const schemaDump = run("pg_dump", ["--format=custom", "--no-owner", "-n", "chat", url]);
    const relayDb = process.env.CHAT_TEST_RELAY_DB, container = process.env.CHAT_TEST_RELAY_CONTAINER;
    const relayDump = relayDb ? run("pg_dump", ["--format=custom", "--no-owner", relayDb]) : null;

    // disaster: the block's schema and (when the relay is ours) the relay's database are gone
    await other.db.pool.query("DROP SCHEMA chat CASCADE");
    if (relayDb && container) {
      const role = process.env.CHAT_TEST_RELAY_ROLE!, name = new URL(relayDb).pathname.slice(1);
      execFileSync("docker", ["stop", "-t", "2", container]);
      const admin = new pg.Client({ connectionString: relayDb.replace(/\/[^/]*$/, "/postgres") });
      await admin.connect();
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.query(`CREATE DATABASE ${name} OWNER ${role}`);
      await admin.end();
      run("pg_restore", ["--no-owner", "--role", role, "--exit-on-error", "-d", relayDb], relayDump!);
      execFileSync("docker", ["start", container]);
    }
    run("pg_restore", ["--no-owner", "--exit-on-error", "-d", url], schemaDump);
    expect(await counts(other.db.pool, "chat")).toEqual(before);
    let page: { status: number; body: any } = { status: 0, body: null };
    for (let i = 0; i < 120; i++) {
      page = await json(await other.as.CEO.get(P, { limit: 200 }));
      if (page.status === 200) break;
      await sleep(500);
    }
    expect(page.status).toBe(200);
    expect(page.body.messages.map((m: any) => m.text)).toContain(marker);
    // the restored idempotency ledger still stops a re-sent bot post
    expect((await json(await other.as.CEO.post("/api/b/chat/post", { room: "alerts", bot: "backup-bot", text: "before backup", idempotency_key: "bk-1" }))).body.duplicate).toBe(true);
    // and new writes work
    expect((await other.as.SALES.post(P, { text: "after restore" })).status).toBe(201);
  });
});
