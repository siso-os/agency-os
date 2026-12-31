import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import pg from "pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { blockDatabaseHealth, blockPool, migrateBlock, restoreBlockOwner, withBlockDatabase, type ServerBlock } from "../src/index.ts";
import { blockHost, freshDatabase } from "../testkit/index.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
const ids = ["sso", "docs", "chat", "sheets", "people", "atlas", "spend", "paperclip"];
const allInstalled = ids.every((id) => existsSync(join(root, id, "block.json")));
function probe(id: string, pools: Map<string, pg.Pool>): ServerBlock {
  const dir = join(root, id, "migrations");
  return { id, migrationsDir: existsSync(dir) ? dir : null, mount(_app, host) { pools.set(id, host.pool); } };
}

// Logins belong to the whole cluster and their passwords to this run: a folder of its own, and no login left from a run before or after it.
let logins = "";
const before = process.env.BLOCK_SECRETS_DIR;
const dropLogins = async () => {
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL_TEST || "postgres://localhost:5432/postgres" });
  await admin.connect();
  try { for (const id of ids) await admin.query(`DROP ROLE IF EXISTS blk_${id}`); } finally { await admin.end(); }
};
beforeAll(async () => {
  logins = mkdtempSync(join(tmpdir(), "bos-block-logins-"));
  process.env.BLOCK_SECRETS_DIR = logins;
  await dropLogins();
});
afterAll(async () => {
  if (before === undefined) delete process.env.BLOCK_SECRETS_DIR;
  else process.env.BLOCK_SECRETS_DIR = before;
  rmSync(logins, { recursive: true, force: true });
  await dropLogins();
});

const denied = async (pool: pg.Pool, sql: string) => {
  await expect(pool.query(sql), sql).rejects.toMatchObject({ code: "42501" });
};

it.skipIf(!allInstalled)("mounts eight distinct logins and rejects all four operations in all 56 directions", async () => {
  const db = await freshDatabase();
  try {
    const pools = new Map<string, pg.Pool>();
    const host = blockHost(db.pool);
    const app = new Hono();
    for (const id of ids) {
      const block = probe(id, pools);
      await migrateBlock(db.pool, block);
      block.mount(app, host);
      const pool = pools.get(id)!;
      expect(pool).not.toBe(db.pool);
      expect(pool.options.connectionString).toBeUndefined();
      const login = await pool.query("SELECT session_user, current_user");
      expect(login.rows[0]).toEqual({ session_user: "blk_" + id, current_user: "blk_" + id });
      await pool.query(`CREATE TABLE ${id}.private_rows(n int); INSERT INTO ${id}.private_rows VALUES (1)`);
      expect((await pool.query(`SELECT n FROM ${id}.private_rows`)).rows).toEqual([{ n: 1 }]);
      await denied(pool, "SELECT * FROM public.sessions");
      await denied(pool, "SET ROLE postgres");
      await denied(pool, "SET SESSION AUTHORIZATION postgres");
    }
    expect(await (await app.request("/health")).json()).toMatchObject({ blockDatabase: { isolation: "per-block" } });
    expect(new Set(pools.values()).size).toBe(ids.length);
    for (const [id, pool] of pools) {
      await pool.query("RESET ROLE");
      for (const other of ids.filter((name) => name !== id)) {
        await denied(pool, `SELECT * FROM ${other}.private_rows`);
        await denied(pool, `INSERT INTO ${other}.private_rows VALUES (2)`);
        await denied(pool, `SET ROLE blk_${other}`);
        await denied(pool, `CREATE FUNCTION ${other}.bad() RETURNS int LANGUAGE SQL AS 'SELECT 1'`);
      }
    }
  } finally {
    await db.drop();
  }
});

async function snapshot(pool: pg.Pool) {
  const { rows } = await pool.query("SELECT schemaname, tablename FROM pg_tables WHERE schemaname = ANY($1) ORDER BY 1,2", [ids]);
  const result = [];
  for (const { schemaname, tablename } of rows) {
    const table = pg.escapeIdentifier(schemaname) + "." + pg.escapeIdentifier(tablename);
    result.push([table, (await pool.query(`SELECT to_jsonb(t) FROM ${table} t ORDER BY 1`)).rows]);
  }
  return result;
}

it.skipIf(!allInstalled)("takes over the old schemas and ledger in place, preserves all rows on restart and reverses ownership", async () => {
  const db = await freshDatabase();
  const again = new pg.Pool({ connectionString: db.url });
  try {
    const blocks = ids.map((id) => probe(id, new Map()));
    const old = await db.pool.connect();
    try {
      for (const { id, migrationsDir } of blocks) {
        await old.query(`CREATE SCHEMA ${id}; SET search_path = ${id}, public;
          GRANT ALL ON SCHEMA ${id} TO PUBLIC;
          CREATE TABLE sample(n bigserial PRIMARY KEY, value text);
          INSERT INTO sample(value) VALUES ('one'), ('two');
          GRANT ALL ON sample TO PUBLIC`);
        if (!migrationsDir) continue;
        await old.query("CREATE TABLE block_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
        for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
          await old.query(readFileSync(join(migrationsDir, file), "utf8"));
          await old.query("INSERT INTO block_migrations(version) VALUES ($1)", [file]);
        }
      }
    } finally {
      old.release(true);
    }
    const before = await snapshot(db.pool);
    for (const owner of [db.pool, again]) {
      for (const b of blocks) expect((await migrateBlock(owner, b)).applied).toEqual([]);
      expect(await snapshot(owner)).toEqual(before);
      const wrong = await owner.query(`SELECT relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ANY($1) AND pg_get_userbyid(c.relowner) <> 'blk_' || n.nspname`, [ids]);
      expect(wrong.rows).toEqual([]);
    }
    await denied(await blockPool(again, "sso"), "SELECT * FROM docs.sample");
    expect((await (await blockPool(again, "docs")).query("INSERT INTO docs.sample(value) VALUES ('three') RETURNING n")).rows[0].n).toBe("3");
    for (const id of ids) await restoreBlockOwner(db.pool, id);
    expect((await db.pool.query("SELECT nspname FROM pg_namespace WHERE nspname = ANY($1) AND pg_get_userbyid(nspowner) <> current_user", [ids])).rows).toEqual([]);
    expect((await db.pool.query("SELECT value FROM docs.sample ORDER BY n")).rows.map((r) => r.value)).toEqual(["one", "two", "three"]);
  } finally {
    await again.end();
    await db.drop();
  }
});

it("drops a test database only when the last connection has left it, whoever opened that one", async () => {
  const db = await freshDatabase();
  const late = new pg.Client({ connectionString: db.url });
  const killed: unknown[] = [];
  late.on("error", (error) => killed.push(error));
  await late.connect();
  setTimeout(() => void late.end(), 100);
  await db.drop();
  expect(killed).toEqual([]);
});

it("serializes two cold starts, runs SQL under the login and leaves its password and ledger alone", async () => {
  const db = await freshDatabase();
  const other = new pg.Pool({ connectionString: db.url });
  const id = "race_" + randomBytes(6).toString("hex");
  const dir = mkdtempSync(join(tmpdir(), "block-race-"));
  const previous = process.env.BLOCK_SECRETS_DIR;
  process.env.BLOCK_SECRETS_DIR = dir;
  try {
    writeFileSync(join(dir, "0001_who.sql"), "CREATE TABLE who AS SELECT current_user AS actor, session_user AS login");
    const block = { id, migrationsDir: dir, mount() {} };
    const runs = await Promise.all([migrateBlock(db.pool, block), migrateBlock(other, block)]);
    expect(runs.flatMap((r) => r.applied)).toEqual(["0001_who.sql"]);
    const role = "blk_" + id;
    expect((await db.pool.query(`SELECT * FROM ${id}.who`)).rows).toEqual([{ actor: role, login: role }]);
    const stamp = async () => (await db.pool.query("SELECT xmin::text AS stamp FROM pg_authid WHERE rolname = $1", [role])).rows;
    const original = await stamp();
    expect(original).toHaveLength(1);
    expect((await migrateBlock(other, block)).applied).toEqual([]);
    expect(await stamp()).toEqual(original);
    await db.pool.query(`DROP SCHEMA ${id} CASCADE`);
    expect((await migrateBlock(db.pool, block)).applied).toEqual(["0001_who.sql"]);
  } finally {
    if (previous === undefined) delete process.env.BLOCK_SECRETS_DIR;
    else process.env.BLOCK_SECRETS_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
    await other.end();
    await db.drop();
    const admin = new pg.Client({ connectionString: process.env.DATABASE_URL_TEST || "postgres://localhost:5432/postgres" });
    await admin.connect();
    try { await admin.query(`DROP ROLE IF EXISTS blk_${id}`); } finally { await admin.end(); }
  }
});

it("warns once and exposes shared access in health when the host lacks CREATEROLE", async () => {
  const db = await freshDatabase();
  const name = "limited_" + randomBytes(6).toString("hex");
  const limited = new pg.Pool({ connectionString: db.url, options: "-c role=" + name });
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    await db.pool.query(`CREATE ROLE ${name}; GRANT CREATE ON DATABASE ${db.name} TO ${name}`);
    const app = new Hono();
    const pools = new Map<string, pg.Pool>();
    for (const id of ["docs", "sso"]) {
      await migrateBlock(limited, probe(id, pools));
      withBlockDatabase(probe(id, pools)).mount(app, blockHost(limited));
      expect(pools.get(id)).toBe(limited);
    }
    expect(warning).toHaveBeenCalledTimes(1);
    const health = await (await app.request("/health")).json();
    expect(health).toMatchObject({ blockDatabase: { isolation: "shared", warning: expect.stringContaining("CREATEROLE") } });
  } finally {
    warning.mockRestore();
    await limited.end();
    await db.pool.query(`DROP OWNED BY ${name}; DROP ROLE ${name}`);
    await db.drop();
  }
});

it("isolates a synchronous mount even when another process ran migrations", async () => {
  const db = await freshDatabase();
  const runtime = new pg.Pool({ connectionString: db.url });
  try {
    const pools = new Map<string, pg.Pool>();
    await migrateBlock(db.pool, probe("docs", pools));
    withBlockDatabase(probe("docs", pools)).mount(new Hono(), blockHost(runtime));
    const pool = pools.get("docs")!;
    expect((await pool.query("SELECT current_user")).rows[0].current_user).toBe("blk_docs");
    await denied(pool, "SELECT * FROM public.users");
    expect(blockDatabaseHealth(runtime).isolation).toBe("per-block");
  } finally {
    await runtime.end();
    await db.drop();
  }
});

it("changes nothing until a host names a folder for the logins, and never drops back once it has", async () => {
  const db = await freshDatabase();
  const later = new pg.Pool({ connectionString: db.url });
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const pools = new Map<string, pg.Pool>();
  try {
    delete process.env.BLOCK_SECRETS_DIR;
    await migrateBlock(db.pool, probe("docs", pools));
    expect(await blockPool(db.pool, "docs")).toBe(db.pool);
    expect(blockDatabaseHealth(db.pool).isolation).toBe("shared");
    process.env.BLOCK_SECRETS_DIR = logins;
    expect(await blockPool(later, "docs")).not.toBe(later);
    delete process.env.BLOCK_SECRETS_DIR;
    const third = new pg.Pool({ connectionString: db.url });
    await expect(blockPool(third, "docs")).rejects.toThrow("BLOCK_SECRETS_DIR");
    await third.end();
  } finally {
    process.env.BLOCK_SECRETS_DIR = logins;
    warning.mockRestore();
    await later.end();
    await db.drop();
  }
});

it("refuses unsafe identifiers and elevated roles without falling back to the host", async () => {
  const db = await freshDatabase();
  const id = "untrusted_" + randomBytes(6).toString("hex");
  try {
    await db.pool.query(`CREATE ROLE blk_${id} LOGIN CREATEROLE`);
    for (const name of ["public", "pg_catalog", "information_schema", "a".repeat(60), 'x"; SELECT 1; --']) {
      await expect(blockPool(db.pool, name)).rejects.toThrow("Invalid block schema");
    }
    await expect(blockPool(db.pool, id)).rejects.toThrow("Unsafe privileges");
    expect(blockDatabaseHealth(db.pool).isolation).toBe("failed");
  } finally {
    await db.pool.query(`DROP ROLE IF EXISTS blk_${id}`);
    await db.drop();
  }
});
