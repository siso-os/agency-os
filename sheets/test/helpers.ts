// The block's test bench: a fresh Postgres DATABASE per test file (the block owns a fixed schema, `sheets`, so files
// cannot share one database), and a minimal host that implements @siso-blocks/host the way any host would: a session
// guard in front of /api/*, the signed-in user, role → capability mapping, and an optional ERP lookup.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import pg from "pg";
import { migrateBlock, type BlockHost, type BlockLookup, type BlockUser, type ServerBlock } from "@siso-blocks/host";
import { everyoneLeft } from "@siso-blocks/host/testkit";
import { createSheetsBlock, type SheetsBlock, type SheetsBlockOptions } from "../src/server.ts";

export const ADMIN_URL = process.env.DATABASE_URL_TEST?.trim() || "postgres://localhost:5432/postgres";

export type FreshDb = { pool: pg.Pool; name: string; url: string; drop(): Promise<void> };

const MIGRATION_FILE = /^\d{4}_[a-z0-9_]+\.sql$/;
const TEMPLATE_SEED = "none";
const templateMetrics = { hits: 0, builds: 0, quarantined: 0, lastQuarantineReason: "" as string | null };

let adminPool: pg.Pool | null = null;
function getAdminPool(): pg.Pool {
  if (!adminPool) {
    const admin = new URL(ADMIN_URL);
    if (!["localhost", "127.0.0.1", "::1"].includes(admin.hostname)) throw new Error("SHEETS_TEST_REFUSES_REMOTE_DATABASE");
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

/** CREATE DATABASE sheets_test_<random>; drop() removes it. Always cold/empty for migration & restore tests. */
export async function freshDatabase(): Promise<FreshDb> {
  const admin = new URL(ADMIN_URL);
  if (!["localhost", "127.0.0.1", "::1"].includes(admin.hostname)) throw new Error("SHEETS_TEST_REFUSES_REMOTE_DATABASE");
  const name = `sheets_test_${randomBytes(5).toString("hex")}`;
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

export type TestUser = BlockUser & { workspace?: string; active?: boolean; bot?: boolean };
export const ADMIN: TestUser = { id: "1", username: "tuan", name: "Tuấn Nguyễn", roles: ["CEO"] };
export const STAFF: TestUser = { id: "2", username: "hang", name: "Hằng Trần", roles: ["SUPPORT"] };
export const SALE: TestUser = { id: "3", username: "sale", name: "Sale Lê", roles: ["SALES"] };
export const READER: TestUser = { id: "4", username: "khach", name: "Khách xem", roles: ["VIEWER"] };
export const OTHER_TENANT: TestUser = { id: "1", username: "tuan", name: "Same id, other tenant", roles: ["CEO"], workspace: "other" };

/** The test host's role map: CEO manages, staff read and write, VIEWER reads only. */
export function testCan(user: BlockUser, capability: string): boolean {
  if (user.roles.includes("CEO")) return true;
  const verb = capability.split(".")[1];
  if (user.roles.includes("VIEWER")) return verb === "read";
  return verb === "read" || verb === "write";
}

/** A fake ERP: products by SKU under one lookup kind (default "product", the lookupKind setting's default). */
export function fakeErp(products: Record<string, string>, productKind = "product"): BlockLookup & { calls: number } {
  const lookup = (async (kind, query) => {
    lookup.calls += 1;
    if (kind !== productKind) return [];
    const all = Object.entries(products).map(([id, label]) => ({ id, label, detail: id }));
    if (query.ids) return all.filter((p) => query.ids!.includes(p.id));
    const q = (query.q ?? "").toLowerCase();
    return all.filter((p) => p.id.toLowerCase().includes(q) || p.label.toLowerCase().includes(q)).slice(0, query.limit ?? 20);
  }) as BlockLookup & { calls: number };
  lookup.calls = 0;
  return lookup;
}

export type Bench = {
  db: FreshDb;
  app: Hono<{ Variables: { user: TestUser } }>;
  block: SheetsBlock;
  host: BlockHost;
  /** Sessions: token → user. Tests add, expire and deactivate them. */
  sessions: Map<string, TestUser & { expires: number }>;
  login(user: TestUser): string;
  as(user: TestUser | string | null): Api;
  close(): Promise<void>;
};

export type Api = {
  req(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Response>;
  get(path: string): Promise<Response>;
  post(path: string, body?: unknown, headers?: Record<string, string>): Promise<Response>;
  patch(path: string, body?: unknown, headers?: Record<string, string>): Promise<Response>;
  put(path: string, body?: unknown, headers?: Record<string, string>): Promise<Response>;
  del(path: string, headers?: Record<string, string>, body?: unknown): Promise<Response>;
  /** The `data` of a 200, or throws with the body. */
  data<T = any>(res: Response | Promise<Response>): Promise<T>;
};

export async function bench(options: { lookup?: BlockLookup; datasets?: BlockHost["datasets"]; db?: FreshDb; block?: SheetsBlockOptions } = {}): Promise<Bench> {
  // The machine's own SHEETS_* variables never leak into a test: settings come from options.block only.
  const block = createSheetsBlock({ workspaceOf: (u) => (u as TestUser).workspace ?? "default", env: {}, ...options.block });
  const db = options.db ?? (await templatedDatabase(block));
  const sessions = new Map<string, TestUser & { expires: number }>();
  const app = new Hono<{ Variables: { user: TestUser } }>();
  // The host's guard: no session 401, expired 401, deactivated 401, a bot 403.
  app.use("/api/*", async (c, next) => {
    const token = c.req.header("authorization")?.replace(/^Bearer /, "") ?? "";
    const user = sessions.get(token);
    if (!user || user.expires < Date.now() || user.active === false) return c.json({ detail: "Chưa đăng nhập" }, 401);
    if (user.bot) return c.json({ detail: "bot" }, 403);
    c.set("user", user);
    await next();
  });
  const host: BlockHost = {
    pool: db.pool,
    user: (c) => (c as { get(k: "user"): TestUser | undefined }).get("user") ?? null,
    can: testCan,
    ...(options.lookup ? { lookup: options.lookup } : {}),
    ...(options.datasets ? { datasets: options.datasets } : {}),
  };
  try {
    await migrateBlock(db.pool, block);
    block.mount(app, host);
  } catch (error) {
    if (!options.db) await db.drop();
    throw error;
  }
  app.notFound((c) => c.json({ detail: "Not Found" }, 404));
  const login = (user: TestUser) => {
    const token = randomUUID();
    sessions.set(token, { ...user, expires: Date.now() + 3_600_000 });
    return token;
  };
  const tokens = new Map<string, string>();
  const as = (who: TestUser | string | null): Api => {
    const token = who === null ? "" : typeof who === "string" ? who : tokens.get(who.workspace + "|" + who.id) ?? (() => {
      const t = login(who);
      tokens.set(who.workspace + "|" + who.id, t);
      return t;
    })();
    const req = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
      const h: Record<string, string> = { ...(token ? { authorization: "Bearer " + token } : {}), ...headers };
      if (body !== undefined) h["content-type"] = "application/json";
      return app.request("http://host" + (path.startsWith("/api/") ? path : "/api/b/sheets" + path), {
        method, headers: h, ...(body !== undefined ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
      });
    };
    return {
      req,
      get: (path) => req("GET", path),
      post: (path, body, headers) => req("POST", path, body, headers),
      patch: (path, body, headers) => req("PATCH", path, body, headers),
      put: (path, body, headers) => req("PUT", path, body, headers),
      del: (path, headers, body) => req("DELETE", path, body, headers),
      async data(res) {
        const r = await res;
        const text = await r.text();
        if (r.status !== 200) throw new Error(`HTTP ${r.status}: ${text}`);
        return (JSON.parse(text) as { data: any }).data;
      },
    };
  };
  return {
    db, app, block, host, sessions, login, as,
    async close() {
      await block.close();
      await db.drop();
    },
  };
}

export async function body(res: Response): Promise<{ data?: any; error?: { code: string; message: string }; detail?: unknown }> {
  return res.json() as Promise<{ data?: any; error?: { code: string; message: string }; detail?: unknown }>;
}

/** Counts of every block table for a workspace: proof that a refusal wrote nothing. */
export async function counts(pool: pg.Pool, workspaceId = "default"): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const relation of ["sheet_base", "sheet", "sheet_column", "sheet_row", "sheet_view", "sheet_base_person", "audit_log", "idempotency_receipts", "sheet_change"]) {
    out[relation] = (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM sheets.${relation} WHERE workspace_id=$1`, [workspaceId])).rows[0]!.n;
  }
  return out;
}
