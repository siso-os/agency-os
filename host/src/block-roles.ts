import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import type { ServerBlock } from "./index.ts";

const quote = pg.escapeIdentifier;
function blockRole(id: string) {
  if (!/^[a-z][a-z0-9_-]{0,58}$/.test(id) || /^(pg_|public$|information_schema$)/.test(id)) {
    throw new Error("Invalid block schema name");
  }
  return "blk_" + id;
}

// PostgreSQL role DDL cannot take a bind parameter. Send only a SCRAM verifier,
// so even a server logging DDL never sees a usable login password.
function verifier(password: string) {
  const salt = randomBytes(16);
  const key = pbkdf2Sync(password, salt, 4096, 32, "sha256");
  const sign = (label: string) => createHmac("sha256", key).update(label).digest();
  const stored = createHash("sha256").update(sign("Client Key")).digest("base64");
  return `SCRAM-SHA-256$4096:${salt.toString("base64")}$${stored}:${sign("Server Key").toString("base64")}`;
}

function credential(role: string, creating: boolean) {
  const dir = process.env.BLOCK_SECRETS_DIR;
  if (!dir) throw new Error(`${role} owns its tables: set BLOCK_SECRETS_DIR to the folder with its login, or run restoreBlockOwner`);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const folder = lstatSync(dir);
  if (!folder.isDirectory() || (folder.mode & 0o022) !== 0) throw new Error("Block secrets need a directory only the host can write");
  const path = join(dir, role);
  if (creating) {
    try {
      writeFileSync(path, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx", flush: true });
    } catch (error) {
      // A rolled back CREATE ROLE can leave its private file behind.
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  const file = lstatSync(path);
  if (!file.isFile() || (file.mode & 0o077) !== 0 || (process.getuid && file.uid !== process.getuid())) throw new Error(`Expected a private file for ${role}`);
  const password = readFileSync(path, "utf8");
  if (!/^[a-f0-9]{64}$/.test(password)) throw new Error(`Invalid credential for ${role}`);
  return password;
}

async function login(db: pg.PoolClient, role: string, owner: string, superuser: boolean) {
  const { rows } = await db.query(
    `SELECT rolcanlogin AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
            AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid)
            AND NOT EXISTS (SELECT FROM pg_database WHERE datdba = r.oid) AS safe
       FROM pg_roles r WHERE rolname = $1`, [role]);
  if (rows.length && !rows[0].safe) throw new Error(`Unsafe privileges for ${role}`);
  const password = credential(role, !rows.length);
  if (!rows.length) {
    await db.query(`CREATE ROLE ${quote(role)} LOGIN NOINHERIT PASSWORD '${verifier(password)}'`);
    // A database owner with CREATEROLE needs to be able to transfer ownership both ways.
    if (!superuser) await db.query(`GRANT ${quote(role)} TO ${quote(owner)} WITH SET TRUE, INHERIT TRUE`);
  }
  return password;
}

// Transfer only the objects in this schema. REASSIGN OWNED would take every other
// block and the host's own tables with it. Table ownership carries identity sequences.
async function transfer(db: pg.PoolClient, id: string, from: string, to: string) {
  const schema = quote(id);
  const { rows } = await db.query(
    `SELECT nspowner = $2::regrole AS ours, nspowner = $3::regrole AS done,
            EXISTS (SELECT FROM aclexplode(nspacl) WHERE grantee = 0) AS exposed
       FROM pg_namespace WHERE nspname = $1`, [id, quote(from), quote(to)]);
  if (rows[0]?.done) {
    if (rows[0].exposed) await db.query(`REVOKE ALL ON SCHEMA ${schema} FROM PUBLIC`);
    return;
  }
  if (rows.length && !rows[0].ours) throw new Error(`Unexpected schema owner for ${id}`);
  if (to === blockRole(id)) {
    await db.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${quote(to)} REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`);
  }
  if (!rows.length) await db.query(`CREATE SCHEMA ${schema}`);
  await db.query(`REVOKE ALL ON SCHEMA ${schema} FROM PUBLIC`);
  await db.query(`REVOKE ALL ON ALL TABLES IN SCHEMA ${schema} FROM PUBLIC`);
  await db.query(`REVOKE ALL ON ALL SEQUENCES IN SCHEMA ${schema} FROM PUBLIC`);
  await db.query(`REVOKE ALL ON ALL ROUTINES IN SCHEMA ${schema} FROM PUBLIC`);
  await db.query(`ALTER SCHEMA ${schema} OWNER TO ${quote(to)}`);
  const objects = await db.query(
    `SELECT CASE relkind WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW'
                WHEN 'S' THEN 'SEQUENCE' ELSE 'TABLE' END AS kind, relname
       FROM pg_class WHERE relnamespace = $1::regnamespace AND relkind IN ('r','p','v','m','S')
       ORDER BY relkind = 'S'`, [schema]);
  for (const { kind, relname } of objects.rows) {
    await db.query(`ALTER ${kind} ${schema}.${quote(relname)} OWNER TO ${quote(to)}`);
  }
}

async function provision(owner: pg.Pool, id: string, undo: boolean) {
  const role = blockRole(id);
  const db = await owner.connect();
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL search_path = pg_catalog");
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["block:" + id]);
    const { rows: [admin] } = await db.query("SELECT current_user AS name, rolsuper, rolcreaterole FROM pg_roles WHERE rolname = current_user");
    if (undo) {
      if ((await db.query("SELECT FROM pg_namespace WHERE nspname = $1", [id])).rowCount) {
        await transfer(db, id, role, admin.name);
        await db.query(`ALTER DEFAULT PRIVILEGES FOR ROLE ${quote(role)} GRANT EXECUTE ON FUNCTIONS TO PUBLIC`);
      }
      await db.query("COMMIT");
      return;
    }
    const apart = process.env.BLOCK_SECRETS_DIR || (await db.query("SELECT FROM pg_namespace WHERE nspname = $1 AND pg_get_userbyid(nspowner) = $2", [id, role])).rowCount;
    if (!apart || (!admin.rolsuper && !admin.rolcreaterole)) {
      await db.query("COMMIT");
      return;
    }
    const password = await login(db, role, admin.name, admin.rolsuper);
    await transfer(db, id, admin.name, role);
    await db.query("COMMIT");
    // Never copy connectionString. pg gives its credentials precedence over user/password.
    return {
      host: db.host, port: db.port, database: db.database, ssl: db.ssl, user: role, password,
      application_name: role, options: "-c jit=off", max: Math.min(owner.options.max, 10),
      connectionTimeoutMillis: owner.options.connectionTimeoutMillis,
      idleTimeoutMillis: owner.options.idleTimeoutMillis,
      statement_timeout: owner.options.statement_timeout,
      idle_in_transaction_session_timeout: owner.options.idle_in_transaction_session_timeout,
    };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

/** Stop all writers first. Run with a fresh owner pool before restarting an older host. */
export async function restoreBlockOwner(owner: pg.Pool, id: string) {
  await provision(owner, id, true);
}

const warning = "Blocks share the host's Postgres login and can read each other's data. For a login per block set BLOCK_SECRETS_DIR and give the host's login CREATEROLE.";
type State = { failed: Set<string>; ready: Map<string, pg.Pool>; pools: Map<string, Promise<pg.Pool>>; shared: boolean };
const states = new WeakMap<pg.Pool, State>();

function stateFor(owner: pg.Pool) {
  const existing = states.get(owner);
  if (existing) return existing;
  const state: State = { ready: new Map(), pools: new Map(), shared: false, failed: new Set() };
  states.set(owner, state);
  // Existing hosts shut down only their original pool. Drain its children too.
  const end = owner.end.bind(owner);
  owner.end = function (callback?: (err?: Error) => void) {
    const closing = Promise.all([...state.pools.values()].map(async (pending) => {
      const pool = await pending.catch(() => null);
      if (pool && pool !== owner && !pool.ending) await pool.end();
    })).then(() => end());
    if (callback) void closing.then(() => callback(), callback);
    return closing;
  };
  return state;
}

export function blockPool(owner: pg.Pool, id: string): Promise<pg.Pool> {
  const state = stateFor(owner);
  const existing = state.pools.get(id);
  if (existing) return existing;
  const pending = provision(owner, id, false).then(async (config) => {
    if (!config) {
      if (!state.shared) console.warn(warning);
      state.shared = true;
      return owner;
    }
    const pool = new pg.Pool(config);
    pool.on("error", () => console.error(`Postgres closed an idle ${id} connection`));
    try {
      const { rows } = await pool.query("SELECT session_user, current_user");
      if (rows[0].session_user !== config.user || rows[0].current_user !== config.user) throw new Error(`Wrong login for ${id}`);
      return pool;
    } catch (error) {
      await pool.end();
      throw error;
    }
  }).then((pool) => {
    state.failed.delete(id);
    state.ready.set(id, pool);
    return pool;
  }).catch((error) => {
    state.failed.add(id);
    state.pools.delete(id);
    throw error;
  });
  state.pools.set(id, pending);
  return pending;
}

// An uninstall can drop a schema while the host and its pools keep running.
export async function migrationPool(owner: pg.Pool, id: string) {
  const ready = states.get(owner)?.ready.get(id);
  if (!ready) return blockPool(owner, id);
  if (ready !== owner) await provision(owner, id, false);
  return ready;
}

export function blockDatabaseHealth(owner: pg.Pool) {
  const state = states.get(owner);
  if (state?.failed.size) return { isolation: "failed" };
  if (!state || !state.pools.size) return { isolation: "unconfigured" };
  if (state.pools.size !== state.ready.size) return { isolation: "starting" };
  return state.shared ? { isolation: "shared", warning } : { isolation: "per-block" };
}

const mountedHealth = new WeakSet<object>();
const scoped = new WeakSet<ServerBlock["mount"]>();

// The normal startup awaits migrateBlock. A synchronous mount in a process
// whose migrations ran elsewhere must also never receive the owner connection.
function mountedPool(owner: pg.Pool, id: string) {
  const ready = states.get(owner)?.ready.get(id);
  if (ready) return ready;
  const pending = blockPool(owner, id);
  void pending.catch(() => console.error(`Could not prepare the ${id} database login`));
  return new Proxy({} as pg.Pool, {
    get(_, key) {
      const pool = states.get(owner)?.ready.get(id);
      if (pool) {
        const value = Reflect.get(pool, key);
        return typeof value === "function" ? value.bind(pool) : value;
      }
      if (key === "query" || key === "connect") {
        return (...args: unknown[]) => pending.then((db) => Reflect.apply(db[key], db, args));
      }
      throw new Error(`Await migrateBlock before using ${id} pool.${String(key)}`);
    },
  });
}

/** Keep the synchronous mount contract, including hosts that recreate a block after migrating. */
export function withBlockDatabase<T extends ServerBlock>(block: T): T {
  const { mount, id } = block;
  if (scoped.has(mount)) return block;
  block.mount = function (app, host) {
    const owner = host.pool;
    if (!owner?.connect) return mount.call(this, app, host);
    const pool = mountedPool(owner, id);
    if (app?.get && !mountedHealth.has(app)) {
      mountedHealth.add(app);
      app.get("/health", (c: { json(value: unknown): Response }) => c.json({ blockDatabase: blockDatabaseHealth(owner) }));
    }
    const scopedHost = Object.create(Object.getPrototypeOf(host), {
      ...Object.getOwnPropertyDescriptors(host), pool: { value: pool, enumerable: true },
    });
    return mount.call(this, app, scopedHost);
  };
  scoped.add(block.mount);
  return block;
}
