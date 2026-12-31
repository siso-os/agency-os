// The spend block's test bench: a fresh Postgres DATABASE per test file (the block owns a fixed schema, `spend`), a
// fixed clock, a fake FX source, and a minimal host the way any host would be: a session guard in front of /api/*,
// a soft session on /b/* (the page redirects to sign-in itself), and role → capability mapping.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import pg from "pg";
import { migrateBlock, type BlockHost, type BlockUser, type ServerBlock } from "@siso-blocks/host";
import { everyoneLeft } from "@siso-blocks/host/testkit";
import { createSpendBlock, type SpendBlock, type SpendBlockOptions } from "../src/server.ts";
import type { FxFetch } from "../src/fx.ts";

export const ADMIN_URL = process.env.DATABASE_URL_TEST?.trim() || "postgres://localhost:5432/postgres";
export const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url);
export const readFixture = (name: string) => readFileSync(fixture(name), "utf8");

export type FreshDb = { pool: pg.Pool; name: string; url: string; drop(): Promise<void> };

const MIGRATION_FILE = /^\d{4}_[a-z0-9_]+\.sql$/;
const TEMPLATE_SEED = "none";
const templateMetrics = { hits: 0, builds: 0, quarantined: 0, lastQuarantineReason: "" as string | null };

let adminPool: pg.Pool | null = null;
function getAdminPool(): pg.Pool {
  if (!adminPool) {
    const admin = new URL(ADMIN_URL);
    if (!["localhost", "127.0.0.1", "::1"].includes(admin.hostname)) throw new Error("SPEND_TEST_REFUSES_REMOTE_DATABASE");
    adminPool = new pg.Pool({ connectionString: ADMIN_URL, max: 2, idleTimeoutMillis: 1_000, allowExitOnIdle: true });
    adminPool.on("error", () => undefined);
  }
  return adminPool;
}

function makeFreshDbHandle(name: string): FreshDb {
  const url = new URL(ADMIN_URL);
  url.pathname = "/" + name;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 10, options: "-c TimeZone=UTC" });
  pool.on("error", () => undefined); // an idle client killed by drop()'s FORCE is expected
  return {
    pool, name, url: url.toString(),
    async drop() {
      await pool.end().catch(() => undefined);
      await everyoneLeft(getAdminPool(), name);
      await getAdminPool().query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(name)} WITH (FORCE)`);
    },
  };
}

/** CREATE DATABASE spend_test_<random>; drop() removes it. Always cold/empty for migration & CLI tests. */
export async function freshDatabase(): Promise<FreshDb> {
  const admin = new URL(ADMIN_URL);
  if (!["localhost", "127.0.0.1", "::1"].includes(admin.hostname)) throw new Error("SPEND_TEST_REFUSES_REMOTE_DATABASE");
  const name = `spend_test_${randomBytes(5).toString("hex")}`;
  await getAdminPool().query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`);
  return makeFreshDbHandle(name);
}

type TemplateMeta = {
  digest: string;
  blockId: string;
  expectedOwner: string;
  blockRoles: boolean;
  migrations: string[];
  seed: string;
  schemaHash: string;
};

async function terminateAndDrain(admin: pg.PoolClient, dbName: string): Promise<void> {
  for (let i = 0; i < 40; i++) {
    const active = await admin.query<{ pid: number }>(
      "SELECT pid FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [dbName],
    );
    if (active.rowCount === 0) return;
    await admin.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [dbName],
    );
    await new Promise((r) => setTimeout(r, 5));
  }
}

async function inspectTemplateSchema(client: pg.Client | pg.PoolClient, blockId: string): Promise<{
  schemaOwner: string | null;
  pubExposed: boolean;
  relations: Array<{ relname: string; relkind: string; owner: string }>;
  migrations: string[];
  dirtySequences: string[];
  schemaHash: string;
}> {
  const { rows: [row] } = await client.query<{
    snap: {
      schemaOwner: string | null;
      pubExposed: boolean;
      relations: Array<{ relname: string; relkind: string; owner: string }>;
      columns: Array<{ table_name: string; column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null }>;
      constraints: Array<{ conname: string; contype: string; rel: string }>;
      dirtySequences: string[];
    };
  }>(
    `SELECT json_build_object(
       'schemaOwner', (SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = $1),
       'pubExposed', COALESCE((SELECT EXISTS (SELECT 1 FROM aclexplode(nspacl) WHERE grantee = 0) FROM pg_namespace WHERE nspname = $1), false),
       'relations', COALESCE((
         SELECT json_agg(json_build_object('relname', c.relname, 'relkind', c.relkind, 'owner', pg_get_userbyid(c.relowner)) ORDER BY c.relname)
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = $1 AND c.relkind IN ('r','p','v','m','S')
       ), '[]'::json),
       'columns', COALESCE((
         SELECT json_agg(json_build_object(
           'table_name', table_name, 'column_name', column_name, 'data_type', data_type,
           'udt_name', udt_name, 'is_nullable', is_nullable, 'column_default', column_default
         ) ORDER BY table_name, ordinal_position)
         FROM information_schema.columns WHERE table_schema = $1
       ), '[]'::json),
       'constraints', COALESCE((
         SELECT json_agg(json_build_object('conname', con.conname, 'contype', con.contype, 'rel', con.conrelid::regclass::text) ORDER BY con.conname)
         FROM pg_constraint con JOIN pg_namespace n ON n.oid = con.connamespace
         WHERE n.nspname = $1
       ), '[]'::json),
       'dirtySequences', COALESCE((
         SELECT json_agg(sequencename ORDER BY sequencename)
         FROM pg_sequences WHERE schemaname = $1 AND last_value IS NOT NULL
       ), '[]'::json)
     ) AS snap`,
    [blockId],
  );
  const snap = row!.snap;
  let migrations: string[] = [];
  if (snap.schemaOwner) {
    const m = await client.query<{ version: string }>(
      `SELECT version FROM ${pg.escapeIdentifier(blockId)}.block_migrations ORDER BY version`,
    );
    migrations = m.rows.map((r) => r.version);
  }
  const schemaHash = createHash("sha256")
    .update(JSON.stringify({ relations: snap.relations, columns: snap.columns, constraints: snap.constraints }))
    .digest("hex");
  return {
    schemaOwner: snap.schemaOwner,
    pubExposed: snap.pubExposed,
    relations: snap.relations,
    migrations,
    dirtySequences: snap.dirtySequences,
    schemaHash,
  };
}

async function validateTemplate(
  dbName: string,
  meta: TemplateMeta,
  expectedDigest: string,
  expectedOwner: string,
  blockRoles: boolean,
  expectedMigrations: string[],
): Promise<string | null> {
  if (meta.digest !== expectedDigest || meta.expectedOwner !== expectedOwner || meta.blockRoles !== blockRoles || meta.seed !== TEMPLATE_SEED) {
    return "metadata_digest_mismatch";
  }
  const url = new URL(ADMIN_URL);
  url.pathname = "/" + dbName;
  const probe = new pg.Client({ connectionString: url.toString(), options: "-c TimeZone=UTC" });
  try {
    await probe.connect();
    const info = await inspectTemplateSchema(probe, meta.blockId);
    if (info.schemaOwner !== expectedOwner) return `schema_owner_drift:${info.schemaOwner ?? "missing"}`;
    if (blockRoles && info.pubExposed) return "public_privilege_drift";
    if (info.relations.some((r) => r.owner !== expectedOwner)) return "relation_owner_drift";
    if (info.schemaHash !== meta.schemaHash) return "schema_structure_drift";
    if (JSON.stringify(info.migrations) !== JSON.stringify(expectedMigrations)) return "migrations_ledger_drift";
    if (info.dirtySequences.length > 0) return `sequence_drift:${info.dirtySequences.join(",")}`;
    const dataTables = info.relations.filter((r) => (r.relkind === "r" || r.relkind === "p") && r.relname !== "block_migrations");
    if (dataTables.length > 0) {
      const union = dataTables
        .map((r) => `SELECT ${pg.escapeLiteral(r.relname)} AS tbl WHERE EXISTS (SELECT 1 FROM ${pg.escapeIdentifier(meta.blockId)}.${pg.escapeIdentifier(r.relname)} LIMIT 1)`)
        .join(" UNION ALL ");
      const dirty = await probe.query<{ tbl: string }>(union);
      if (dirty.rows.length > 0) return `row_data_drift:${dirty.rows.map((r) => r.tbl).join(",")}`;
    }
    return null;
  } catch (error) {
    return `probe_error:${error instanceof Error ? error.message : String(error)}`;
  } finally {
    await probe.end().catch(() => undefined);
  }
}

async function buildTemplate(
  admin: pg.PoolClient,
  templateName: string,
  block: ServerBlock,
  digest: string,
  expectedOwner: string,
  blockRoles: boolean,
  migrationFiles: string[],
): Promise<void> {
  const staging = `${templateName}_b_${randomBytes(3).toString("hex")}`;
  await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(staging)}`);
  const url = new URL(ADMIN_URL);
  url.pathname = "/" + staging;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 4, options: "-c TimeZone=UTC" });
  pool.on("error", () => undefined);
  let schemaHash = "";
  try {
    await migrateBlock(pool, block);
    await pool.query("VACUUM FREEZE");
    const c = await pool.connect();
    try {
      const info = await inspectTemplateSchema(c, block.id);
      schemaHash = info.schemaHash;
    } finally {
      c.release();
    }
  } catch (error) {
    await pool.end().catch(() => undefined);
    await admin.query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(staging)} WITH (FORCE)`).catch(() => undefined);
    throw error;
  }
  await pool.end();
  await terminateAndDrain(admin, staging);
  const meta: TemplateMeta = {
    digest,
    blockId: block.id,
    expectedOwner,
    blockRoles,
    migrations: migrationFiles,
    seed: TEMPLATE_SEED,
    schemaHash,
  };
  await admin.query(`COMMENT ON DATABASE ${pg.escapeIdentifier(staging)} IS ${pg.escapeLiteral(JSON.stringify(meta))}`);
  await admin.query(`ALTER DATABASE ${pg.escapeIdentifier(staging)} RENAME TO ${pg.escapeIdentifier(templateName)}`);
  await admin.query("CHECKPOINT");
  templateMetrics.builds += 1;
}

/** Clones an independent per-test database from an advisory-locked, digest-keyed PG16 template DB. */
async function templatedDatabase(block: ServerBlock): Promise<FreshDb> {
  if (!block.migrationsDir) return freshDatabase();
  const migrationFiles = readdirSync(block.migrationsDir).filter((f) => MIGRATION_FILE.test(f)).sort();
  const migrationContents = migrationFiles.map((f) => [f, readFileSync(join(block.migrationsDir!, f), "utf8")] as const);

  const admin = await getAdminPool().connect();
  let lockKey = "";
  try {
    const { rows: [env] } = await admin.query<{
      ver: string;
      user_name: string;
      rolsuper: boolean;
      rolcreaterole: boolean;
    }>(
      `SELECT current_setting('server_version_num') AS ver, current_user AS user_name, rolsuper, rolcreaterole
       FROM pg_roles WHERE rolname = current_user`,
    );
    const serverVersionNum = Number(env!.ver);
    const blockRoles = Boolean(process.env.BLOCK_SECRETS_DIR && (env!.rolsuper || env!.rolcreaterole));
    const expectedOwner = blockRoles ? `blk_${block.id}` : env!.user_name;
    const digest = createHash("sha256")
      .update(JSON.stringify({
        blockId: block.id,
        ver: env!.ver,
        user: env!.user_name,
        expectedOwner,
        blockRoles,
        seed: TEMPLATE_SEED,
        migrations: migrationContents,
      }))
      .digest("hex");
    const templateName = `${block.id}_tmpl_${digest.slice(0, 16)}`;
    lockKey = `test_tmpl:${templateName}`;
    await admin.query("SELECT pg_advisory_lock(hashtext($1))", [lockKey]);

    const existing = await admin.query<{ comment: string | null }>(
      "SELECT shobj_description(oid, 'pg_database') AS comment FROM pg_database WHERE datname = $1",
      [templateName],
    );
    let ready = false;
    if (existing.rowCount && existing.rowCount > 0) {
      let drift: string | null = null;
      let meta: TemplateMeta | null = null;
      try {
        meta = existing.rows[0]!.comment ? (JSON.parse(existing.rows[0]!.comment) as TemplateMeta) : null;
      } catch {
        drift = "invalid_comment_json";
      }
      if (!drift && !meta) drift = "missing_comment_meta";
      if (!drift && meta) {
        drift = await validateTemplate(templateName, meta, digest, expectedOwner, blockRoles, migrationFiles);
      }
      await terminateAndDrain(admin, templateName);
      if (drift) {
        templateMetrics.quarantined += 1;
        templateMetrics.lastQuarantineReason = drift;
        const quarantined = `${templateName}_q_${randomBytes(3).toString("hex")}`;
        try {
          await admin.query(`ALTER DATABASE ${pg.escapeIdentifier(templateName)} RENAME TO ${pg.escapeIdentifier(quarantined)}`);
          await admin.query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(quarantined)} WITH (FORCE)`);
        } catch {
          await admin.query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(templateName)} WITH (FORCE)`);
        }
      } else {
        templateMetrics.hits += 1;
        ready = true;
      }
    }
    if (!ready) {
      await buildTemplate(admin, templateName, block, digest, expectedOwner, blockRoles, migrationFiles);
    }

    const name = `${block.id}_test_${randomBytes(5).toString("hex")}`;
    const strategy = serverVersionNum >= 150000 && !process.env.PG_TEST_TMP ? " STRATEGY = FILE_COPY" : "";
    await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(name)} TEMPLATE ${pg.escapeIdentifier(templateName)}${strategy}`);
    return makeFreshDbHandle(name);
  } finally {
    if (lockKey) await admin.query("SELECT pg_advisory_unlock(hashtext($1))", [lockKey]).catch(() => undefined);
    admin.release();
  }
}

/** Diagnostic counters for template cache hits, builds, and drift quarantines. */
export function templateDiagnostics() {
  return { ...templateMetrics };
}

export const ADMIN: BlockUser = { id: "1", username: "owner", name: "Owner One", roles: ["CEO"] };
export const STAFF: BlockUser = { id: "2", username: "staff", name: "Staff Two", roles: ["SUPPORT"] };
export const READER: BlockUser = { id: "3", username: "reader", name: "Reader Three", roles: ["VIEWER"] };
export const BOT: BlockUser = { id: "4", username: "bot", name: "A Bot", roles: ["BOT"] };

/** The test host's role map: CEO manages, staff read and write, VIEWER reads only, BOT holds nothing. */
export function testCan(user: BlockUser, capability: string): boolean {
  if (user.roles.includes("CEO")) return true;
  if (user.roles.includes("BOT")) return false;
  const verb = capability.split(".")[1];
  if (user.roles.includes("VIEWER")) return verb === "read";
  return verb === "read" || verb === "write";
}

/** 14 Nov 2026, 10:00 UTC: the day the first seat was entered. */
export const NOW = new Date("2026-11-14T10:00:00Z");

export type FakeFx = FxFetch & { calls: Array<[string, string]>; rates: Map<string, string>; fail: Error | null; lag: Map<string, string>; unquoted: Set<string>; delayMs: number };

/**
 * A fake FX source: rates by currency (GBP per unit), the same every day, published on the day asked for unless
 * `lag` names an earlier publication day for that day (a weekend). `fail` makes every call throw; `unquoted` currencies
 * answer as the ECB does for VND ("unquoted"); `delayMs` makes each call that slow.
 */
export function fakeFx(rates: Record<string, string> = { USD: "0.75" }): FakeFx {
  const fx = (async (day: string, currency: string) => {
    fx.calls.push([day, currency]);
    if (fx.delayMs) await new Promise((done) => setTimeout(done, fx.delayMs));
    if (fx.fail) throw fx.fail;
    if (fx.unquoted.has(currency)) return "unquoted";
    const rate = fx.rates.get(currency);
    if (!rate) return null;
    return { rate, on: fx.lag.get(day) ?? day, source: "fx.test" };
  }) as FakeFx;
  fx.calls = [];
  fx.rates = new Map(Object.entries(rates));
  fx.fail = null;
  fx.lag = new Map();
  fx.unquoted = new Set();
  fx.delayMs = 0;
  return fx;
}

export type Bench = {
  db: FreshDb;
  app: Hono;
  block: SpendBlock;
  host: BlockHost;
  fx: FakeFx;
  clock: { now: Date };
  as(user: BlockUser | null): Api;
  page(user: BlockUser | null, path?: string): Promise<Response>;
  close(): Promise<void>;
};

export type Api = {
  req(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Response>;
  get(path: string): Promise<Response>;
  post(path: string, body?: unknown): Promise<Response>;
  patch(path: string, body?: unknown): Promise<Response>;
  /** The `data` of a 2xx, or throws with the body. */
  data<T = any>(res: Response | Promise<Response>): Promise<T>;
};

export async function bench(options: { block?: SpendBlockOptions; fx?: FakeFx | null; db?: FreshDb } = {}): Promise<Bench> {
  const fx = options.fx === undefined ? fakeFx() : options.fx;
  const clock = { now: NOW };
  // The machine's own SPEND_* variables never leak into a test: settings come from options.block only.
  const block = createSpendBlock({ env: {}, fx, now: () => clock.now, ...options.block });
  const db = options.db ?? (await templatedDatabase(block));
  const sessions = new Map<string, BlockUser>();
  const app = new Hono();
  const tokenOf = (c: { req: { header(n: string): string | undefined } }) => c.req.header("authorization")?.replace(/^Bearer /, "") ?? "";
  app.use("/api/*", async (c, next) => {
    const user = sessions.get(tokenOf(c));
    if (!user) return c.json({ detail: "Not signed in" }, 401);
    c.set("user" as never, user as never);
    await next();
  });
  app.use("/b/*", async (c, next) => {
    const user = sessions.get(tokenOf(c));
    if (user) c.set("user" as never, user as never);
    await next();
  });
  const host: BlockHost = {
    pool: db.pool,
    user: (c) => ((c as { get(k: string): BlockUser | undefined }).get("user")) ?? null,
    can: testCan,
  };
  try {
    await migrateBlock(db.pool, block);
    block.mount(app, host);
    await block.ready;
  } catch (error) {
    if (!options.db) await db.drop();
    throw error;
  }
  app.notFound((c) => c.json({ detail: "Not Found" }, 404));
  const tokens = new Map<string, string>();
  const tokenFor = (user: BlockUser) => {
    let t = tokens.get(user.id);
    if (!t) {
      t = randomUUID();
      tokens.set(user.id, t);
      sessions.set(t, user);
    }
    return t;
  };
  const as = (who: BlockUser | null): Api => {
    const token = who ? tokenFor(who) : "";
    const req = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
      const h: Record<string, string> = { ...(token ? { authorization: "Bearer " + token } : {}), ...headers };
      if (body !== undefined) h["content-type"] = "application/json";
      return app.request("http://host" + (path.startsWith("/api/") ? path : "/api/b/spend" + path), {
        method, headers: h, ...(body !== undefined ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
      });
    };
    return {
      req,
      get: (path) => req("GET", path),
      post: (path, body) => req("POST", path, body),
      patch: (path, body) => req("PATCH", path, body),
      async data(res) {
        const r = await res;
        const text = await r.text();
        if (r.status < 200 || r.status > 299) throw new Error(`HTTP ${r.status}: ${text}`);
        return (JSON.parse(text) as { data: any }).data;
      },
    };
  };
  const page = async (who: BlockUser | null, path = "/b/spend") =>
    app.request("http://host" + path, { headers: who ? { authorization: "Bearer " + tokenFor(who) } : {} });
  return {
    db, app, block, host, fx: fx as FakeFx, clock, as, page,
    async close() {
      await block.close();
      await db.drop();
    },
  };
}

export async function body(res: Response): Promise<{ data?: any; error?: { code: string; message: string }; detail?: unknown }> {
  return res.json() as Promise<{ data?: any; error?: { code: string; message: string }; detail?: unknown }>;
}

/** Row counts of every block table: proof that a preview or a refusal wrote nothing. */
export async function counts(pool: pg.Pool): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of ["commitment", "charge", "usage_day", "fx_rate", "waste_hour", "waste_read", "seat_limit", "audit"])
    out[t] = (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM spend.${t}`)).rows[0]!.n;
  return out;
}

/** A plan seat as the page's add form sends it. */
export const SEAT = {
  vendor: "Example AI", item: "Team seat", amount: "200.00", currency: "USD", period: "month",
  started_on: "2026-11-03", anchor_on: "2026-11-03", state: "active",
};
