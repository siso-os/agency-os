// A reference host for block tests: the smallest host that keeps the contract in ../src/index.ts, on a FRESH Postgres
// database per test file (dropped after). It has a users table, cookie sessions, a session guard for /api/*, roles
// mapped to capabilities, users() and the host error shape {detail}. Written for SISO from the contract; it is no
// partner's host. A real host replaces every piece of it with its own (its users, its sessions, its roles).
import { createHash, randomBytes } from "node:crypto";
import pg from "pg";
import { ACCESS, accessPolicy, blockOf, grantCovers } from "../src/access.ts";
import type { BlockHost, BlockUser } from "../src/index.ts";

/** The test host's session cookie. */
export const SESSION_COOKIE = "blocks_test_session";
const BASE = process.env.DATABASE_URL_TEST?.trim() || "postgres://localhost:5432/postgres";

// The host's own tables: people, sessions (token stored as sha256) and the host's migration ledger, which a block must
// never touch (a block keeps its own ledger in its own schema).
const HOST_SCHEMA = `
CREATE TABLE users (
  id bigserial PRIMARY KEY,
  username text UNIQUE NOT NULL,
  name text NOT NULL,
  role text NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  expires timestamptz NOT NULL
);
CREATE TABLE schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO schema_migrations(version) VALUES ('0001_test_host.sql');
`;

export type TestDb = { pool: pg.Pool; url: string; name: string; drop(): Promise<void> };

/** Wait until nobody is connected to a database. pg-pool's end() resolves before its connections are closed, and a block's own login has a
 *  pool the test never sees: a forced DROP in that moment kills a closing client and raises an unhandled 57P01 in whatever runs next.
 *  Postgres knows them all. After `ms` it returns anyway: a test that leaks a connection must still have its database dropped. */
export async function everyoneLeft(admin: { query(text: string, values: unknown[]): Promise<{ rows: unknown[] }> }, name: string, ms = 3000): Promise<boolean> {
  for (const until = Date.now() + ms; ; await new Promise((r) => setTimeout(r, 10))) {
    if (!(await admin.query("SELECT 1 FROM pg_stat_activity WHERE datname = $1 AND backend_type = 'client backend' LIMIT 1", [name])).rows.length) return true;
    if (Date.now() > until) return false;
  }
}

/** CREATE DATABASE <prefix>_<hex> on DATABASE_URL_TEST with the host's tables; drop() removes it. */
export async function freshDatabase(prefix = "blocks_test"): Promise<TestDb> {
  const name = `${prefix}_${randomBytes(5).toString("hex")}`;
  const admin = new pg.Client({ connectionString: BASE });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE ${name}`);
  } finally {
    await admin.end();
  }
  const url = new URL(BASE);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 10 });
  await pool.query(HOST_SCHEMA);
  return {
    pool,
    url: url.toString(),
    name,
    async drop() {
      await pool.end();
      const c = new pg.Client({ connectionString: BASE });
      await c.connect();
      try {
        await everyoneLeft(c, name);
        await c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      } finally {
        await c.end();
      }
    },
  };
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type Person = { id: string; username: string; role: string; cookie: string };

/**
 * A host user with a live session (or an expired one), and the cookie the guard reads. `reuse`: a suite that runs
 * against a long-lived host (SISO's box) takes the same person every run, active again with this role, instead of
 * leaving one more behind each time.
 */
export async function person(pool: pg.Pool, username: string, role: string, opts: { expired?: boolean; name?: string; reuse?: boolean } = {}): Promise<Person> {
  const id = String((await pool.query<{ id: string }>(
    opts.reuse
      ? "INSERT INTO users (username, name, role, active) VALUES ($1,$2,$3,true) ON CONFLICT (username) DO UPDATE SET name=EXCLUDED.name, role=EXCLUDED.role, active=true RETURNING id"
      : "INSERT INTO users (username, name, role, active) VALUES ($1,$2,$3,true) RETURNING id",
    [username, opts.name ?? `Test ${username}`, role],
  )).rows[0]!.id);
  const token = randomBytes(24).toString("base64url");
  await pool.query(
    "INSERT INTO sessions (token_hash, user_id, expires) VALUES ($1,$2, now() + ($3 || ' seconds')::interval)",
    [hashToken(token), id, opts.expired ? "-60" : "3600"],
  );
  return { id, username, role, cookie: `${SESSION_COOKIE}=${encodeURIComponent(token)}` };
}

function readCookie(header: string | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

type Ctx = { req: { header(name: string): string | undefined }; set(key: string, value: unknown): void; get(key: string): unknown; json(body: unknown, status?: number): Response };

/** The host's session guard for /api/*: a live session of an active person, else 401 {detail}. */
export function requireSession(pool: pg.Pool) {
  return async (c: Ctx, next: () => Promise<void>) => {
    const token = readCookie(c.req.header("cookie"), SESSION_COOKIE);
    if (!token) return c.json({ detail: "Not signed in" }, 401);
    const row = (await pool.query<{ id: string; username: string; name: string; role: string }>(
      `SELECT u.id::text AS id, u.username, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires > now() AND u.active`,
      [hashToken(token)],
    )).rows[0];
    if (!row) return c.json({ detail: "Not signed in" }, 401);
    const user: BlockUser = { id: row.id, username: row.username, name: row.name, roles: [row.role] };
    c.set("blockUser", user);
    await next();
  };
}

/** Roles to block capabilities ("*" = every capability; "<block>.*" and "*.<verb>" as in host/access.json). */
export type RoleCapabilities = Record<string, string[]>;

/** The blocks base's map speaks for: a capability of one of these that the map does not hold is a test failure. */
const BASE_BLOCKS = new Set(Object.keys(ACCESS.capabilities).map(blockOf));

/**
 * The host adapter a block is mounted with: the guard's user, roles -> capabilities, everyone the host knows, and lock.
 * Without `roles` it loads base's own map (host/access.json), as a real host does. Either way, asking for a capability
 * of a base block that the map does not hold throws, so a block test that reaches such a check fails.
 */
export function blockHost(pool: pg.Pool, roles?: RoleCapabilities): BlockHost {
  const policy = accessPolicy({ strict: true });
  const check = (capability: string) => {
    if (BASE_BLOCKS.has(blockOf(capability)) && !policy.known(capability)) policy.can({ roles: [] }, capability);
  };
  return {
    pool,
    user: (c) => ((c as Ctx).get("blockUser") as BlockUser | undefined) ?? null,
    can: (user, capability) => {
      check(capability);
      if (!roles) return policy.can(user, capability);
      return user.roles.some((r) => (roles[r] ?? []).some((cap) => grantCovers(cap, capability)));
    },
    ...(roles ? {} : { access: policy }),
    async users() {
      const rows = (await pool.query<{ id: string; username: string; name: string; role: string; active: boolean }>(
        "SELECT id::text AS id, username, name, role, active FROM users ORDER BY id",
      )).rows;
      return rows.map((r) => ({ id: r.id, username: r.username, name: r.name, roles: [r.role], active: r.active }));
    },
    async setActive(id, active) {
      const r = await pool.query("UPDATE users SET active=$2 WHERE id=$1::bigint", [id, active]);
      if (!active) await pool.query("DELETE FROM sessions WHERE user_id=$1::bigint", [id]);
      return (r.rowCount ?? 0) > 0;
    },
  };
}

/** The host's error shape: a thrown error with a numeric status becomes {detail} with that status. */
export function onError(e: unknown, c: Ctx): Response {
  const status = (e as { status?: number }).status;
  if (typeof status === "number") return c.json({ detail: (e as { detail?: string }).detail ?? (e as Error).message }, status);
  console.error(e);
  return c.json({ detail: "Server error" }, 500);
}
