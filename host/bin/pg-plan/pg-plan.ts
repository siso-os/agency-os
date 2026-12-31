import { catalog } from "../../../bin/store-compare/catalog.ts";
import { literal, session, type Session } from "../../../bin/store-compare/psql.ts";
import {
  checkpoint, digest, history, Hold, loadBlock, loadErp, name, prepare, requirePlan, sha, tables,
  type RecordDigest, type Runner, type Step,
} from "./ledger.ts";

type Probe = { table: string; row: Record<string, string | null> };
export interface Options {
  database: string;
  run: string;
  sourcePlanDigest: string;
  release: string;
  runner: Runner;
  runtimeRole: string;
  reader: Probe;
  pkce?: Probe & { challenge: string; method: string };
  currency?: { table: string; column: string };
  attestations?: RecordDigest[];
  lockTimeoutMs?: number;
}
export type Mode = "apply" | "plan" | "verify-ledger";
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
}

// The pending language is deliberately small. Never pass arbitrary script text,
// procedural code, transaction control or psql commands through to the session.
function expand(step: Step, runner: Runner) {
  const statements = step.sql.replace(/--[^\r\n]*/g, " ").split(";").map(s => s.trim()).filter(Boolean);
  requirePlan(statements.length, "EMPTY_STEP");
  const id = "[a-z_][a-z_0-9]*";
  const type = "(?:text|boolean|bigint|integer|int|uuid|date|timestamptz|timestamp|jsonb|bytea|numeric(?:\\(\\d+(?:,\\d+)?\\))?|varchar\\(\\d+\\))";
  const column = id + "\\s+" + type;
  const table = "(?:(" + id + ")\\.)?(" + id + ")";
  const prefix = "(?:if not exists )?";
  const create = new RegExp("^create table " + prefix + table + " *\\((.+)\\)$", "i");
  const add = new RegExp("^alter table " + table + " add column " + prefix + column + "$", "i");
  const index = new RegExp("^create index " + prefix + id + " on " + table +
    " *\\(" + id + "(?: *, *" + id + ")*\\)$", "i");
  const definition = column + "(?: primary key| not null| unique)?";
  const columns = new RegExp("^ *" + definition + "(?: *, *" + definition + ")* *$", "i");
  for (const sql of statements) {
    requirePlan(/^[a-zA-Z0-9_.,() \r\t\n]+$/.test(sql), "NOT_EXPAND_ONLY");
    const s = sql.replace(/\s+/g, " ");
    const match = create.exec(s) ?? add.exec(s) ?? index.exec(s);
    requirePlan(match && (!match[1] || match[1].toLowerCase() === runner.schema) &&
      (!match[3] || columns.test(match[3])), "NOT_EXPAND_ONLY");
    const { native, ledger, schema } = tables(runner);
    const target = schema + "." + name(match[2]!.toLowerCase());
    const switchControl = name("public") + "." + name("bedrock_switch_control");
    requirePlan(target !== native && target !== ledger && target !== switchControl, "LEDGER_TARGET");
  }
  return statements.join(";\n");
}

async function fingerprint(db: Session, runner: Runner) {
  return sha(canonical(await catalog(db, runner.schema)));
}
async function roles(db: Session, options: Options) {
  const { runner, runtimeRole, reader } = options;
  const { native, ledger, schema } = tables(runner);
  const role = literal(runtimeRole);
  const table = literal(schema + "." + name(reader.table));
  requirePlan(await db.scalar(`SELECT EXISTS(SELECT FROM pg_roles WHERE rolname=${role})`) === "t", "RUNTIME_GRANT_LOST");
  const ddl = await db.scalar(`SELECT EXISTS(SELECT FROM pg_roles r
    WHERE (r.rolname=${role} OR pg_has_role(${role}, r.oid, 'MEMBER')) AND
      (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolbypassrls OR r.rolreplication
       OR EXISTS(SELECT FROM pg_namespace n WHERE n.nspname !~ '^pg_' AND has_schema_privilege(r.oid,n.oid,'CREATE'))
       OR has_database_privilege(r.oid,current_database(),'CREATE')
       OR EXISTS(SELECT FROM pg_class WHERE relnamespace=${literal(schema)}::regnamespace AND relowner=r.oid)
       OR has_table_privilege(r.oid,${literal(ledger)},'INSERT,UPDATE,DELETE,TRUNCATE')
       OR has_table_privilege(r.oid,${literal(native)},'INSERT,UPDATE,DELETE,TRUNCATE')))`);
  requirePlan(ddl === "f", "RUNTIME_DDL");
  requirePlan(await db.scalar(`SELECT has_schema_privilege(${role},${literal(runner.schema)},'USAGE')
    AND has_table_privilege(${role},${table},'SELECT') AND has_table_privilege(${role},${table},'INSERT')
    AND has_table_privilege(${role},${table},'UPDATE')`) === "t", "RUNTIME_GRANT_LOST");
}

async function probe(db: Session, options: Options) {
  await roles(db, options);
  const { schema } = tables(options.runner);
  const { reader, pkce, currency } = options;
  if (currency) {
    const c = name(currency.column);
    const ok = await db.scalar(`SELECT count(*)=0 OR (count(${c})=count(*) AND
      bool_and(${c}::text ~ '^[A-Z]{3}$') AND count(DISTINCT ${c})=1)
      FROM ${schema}.${name(currency.table)}`);
    requirePlan(ok === "t", "CURRENCY_AMBIGUOUS");
  }
  for (const p of pkce ? [reader, pkce] : [reader]) {
    const table = schema + "." + name(p.table);
    const keys = Object.keys(p.row);
    requirePlan(keys.length, "EMPTY_READER");
    // Rollback cannot undo a sequence advance. Refuse probes with omitted
    // sequence defaults, identity generation, or user trigger side effects.
    requirePlan(await db.scalar(`SELECT NOT EXISTS(SELECT FROM pg_attribute a
      LEFT JOIN pg_attrdef d ON a.attrelid=d.adrelid AND a.attnum=d.adnum
      WHERE a.attrelid=${literal(table)}::regclass AND a.attnum>0 AND NOT a.attisdropped
        AND a.attname NOT IN (${keys.map(literal).join(",")}) AND
        (a.attidentity<>'' OR (d.oid IS NOT NULL AND a.attgenerated='')))
      AND NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid=${literal(table)}::regclass AND NOT tgisinternal)`)
      === "t", "UNSAFE_PROBE_DEFAULT");
    const fields = keys.map(name).join(",");
    const values = (row: Probe["row"]) => keys.map(k => row[k] == null ? "NULL" : literal(row[k])).join(",");
    const insert = (row: Probe["row"]) => `INSERT INTO ${table} (${fields}) VALUES (${values(row)})`;
    const where = keys.map(k => `${name(k)} IS NOT DISTINCT FROM ${p.row[k] === null ? "NULL" : literal(p.row[k]!)}`).join(" AND ");
    const field = name(keys[0]!);
    try {
      await db.query(`SAVEPOINT reader_a; SET LOCAL row_security=on; SET LOCAL ROLE ${name(options.runtimeRole)};
        ${insert(p.row)}; SET CONSTRAINTS ALL IMMEDIATE`);
      requirePlan(await db.scalar(`SELECT count(*)=1 FROM ${table} WHERE ${where}`) === "t", "READER_A_READ");
      requirePlan(await db.scalar(`WITH writes AS (UPDATE ${table} SET ${field}=${field} WHERE ${where} RETURNING 1)
        SELECT count(*)=1 FROM writes`) === "t", "READER_A_WRITE");
      await db.query("ROLLBACK TO reader_a; RELEASE reader_a");
    } catch {
      throw new Hold("READER_A_INCOMPATIBLE");
    }
    if (p === pkce) {
      requirePlan(pkce.row[pkce.method] === "S256" && pkce.row[pkce.challenge], "INVALID_PKCE_FIXTURE");
      for (const invalid of [{ [pkce.challenge]: null }, { [pkce.method]: "plain" }, { [pkce.method]: null }]) {
        const statement = insert({ ...pkce.row, ...invalid });
        requirePlan(!statement.includes("$probe$"), "INVALID_PKCE_FIXTURE");
        try {
          await db.query(`SAVEPOINT invalid_challenge; SET LOCAL row_security=on; SET LOCAL ROLE ${name(options.runtimeRole)};
            DO $probe$ BEGIN
              ${statement};
              RAISE EXCEPTION 'accepted';
            EXCEPTION WHEN not_null_violation OR check_violation THEN NULL;
            END $probe$; ROLLBACK TO invalid_challenge; RELEASE invalid_challenge`);
        } catch {
          throw new Hold("PKCE_REGRESSION");
        }
      }
    }
  }
}

export async function pgPlan(options: Options, mode: Mode = "plan", onCommit?: (filename: string) => void) {
  const { runner, release, sourcePlanDigest, run } = options;
  requirePlan(["plan", "apply", "verify-ledger"].includes(mode) && ["erp", "block"].includes(runner.kind)
    && /^[a-zA-Z0-9._-]+$/.test(run) && /^[a-zA-Z0-9._-]+$/.test(release)
    && digest(sourcePlanDigest), "INVALID_PLAN");
  const files = runner.kind === "block" ? loadBlock(runner) : loadErp(runner);
  requirePlan(!files.some(f => f.filename.endsWith("_oidc_shared.sql")) || options.pkce, "PKCE_PROBE_REQUIRED");
  requirePlan(!files.some(f => f.filename.endsWith("_currency_recorded.sql")) || options.currency, "CURRENCY_PROBE_REQUIRED");
  const timeout = options.lockTimeoutMs ?? 3000;
  requirePlan(Number.isSafeInteger(timeout) && timeout > 0 && timeout <= 60000, "INVALID_TIMEOUT");
  const { schema } = tables(runner);
  return session(options.database, async db => {
    try {
      await db.query(`SET lock_timeout='${timeout}ms'; SELECT pg_advisory_lock(hashtext(${literal(runner.kind + ":" + runner.schema)})); BEGIN`);
    } catch {
      throw new Hold("AUTHORITY_UNAVAILABLE");
    }
    await prepare(db, runner, mode === "verify-ledger");
    const appliedDigests = await history(db, runner, files, options.attestations);
    const schemaBefore = await fingerprint(db, runner);
    await probe(db, options);
    requirePlan(!appliedDigests.length || appliedDigests.at(-1)!.postcondition === schemaBefore, "SCHEMA_DRIFT");
    const pending = mode === "verify-ledger" ? [] : files.slice(appliedDigests.length);
    const orderedSteps: RecordDigest[] = [];
    async function execute(file: Step): Promise<RecordDigest> {
      const sql = expand(file, runner);
      await db.query(`SET LOCAL search_path=${schema}; ${sql}; SET LOCAL search_path=pg_catalog`);
      await probe(db, options);
      const { filename, version, raw, trimmed } = file;
      return { filename, version, raw, trimmed, release, sourcePlanDigest, postcondition: await fingerprint(db, runner) };
    }
    // Rehearse every prefix before committing even the first file.
    await db.query("SAVEPOINT rehearsal");
    for (const file of pending) orderedSteps.push(await execute(file));
    await db.query("ROLLBACK TO rehearsal");
    if (mode === "apply") {
      await db.query("COMMIT");
      for (const [i, file] of pending.entries()) {
        await db.query("BEGIN");
        const result = await execute(file);
        requirePlan(result.postcondition === orderedSteps[i]!.postcondition, "POSTCONDITION_CHANGED");
        await checkpoint(db, runner, result);
        await db.query("COMMIT");
        onCommit?.(file.filename);
      }
    } else await db.query("ROLLBACK");
    return {
      schema: "StorePlan.v1", run, sourcePlanDigest,
      stores: [{ kind: runner.kind, schema: runner.schema }],
      schemaBefore, schemaAfter: orderedSteps.at(-1)?.postcondition ?? schemaBefore,
      appliedDigests, orderedSteps,
      compatiblePrefixes: [appliedDigests.length, ...orderedSteps.map((_, i) => appliedDigests.length + i + 1)],
      invariants: ["expand-only", "reader-a", "runtime-grants", ...(options.pkce ? ["pkce-s256"] : []),
        ...(options.currency ? ["currency"] : [])],
    };
  });
}
