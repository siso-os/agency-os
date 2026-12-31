import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ident, literal, type Session } from "../../../bin/store-compare/psql.ts";

export class Hold extends Error {}
export function requirePlan(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Hold(reason);
}
export function name(id: string) {
  requirePlan(/^[a-z_][a-z0-9_]{0,62}$/.test(id), "INVALID_IDENTIFIER");
  return ident(id);
}
export const sha = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
export const digest = (s: string) => /^[a-f0-9]{64}$/.test(s);
export type Runner = {
  kind: "block" | "erp";
  schema: string;
  directory: string;
  // ERP adapters may use only the leading number for the native version.
  table?: string;
  version?: "prefix" | "filename";
};
export type Step = { filename: string; version: string; raw: string; trimmed: string; sql: string };
export type RecordDigest = Omit<Step, "sql"> & { release: string; sourcePlanDigest: string; postcondition: string };

function load(runner: Runner, pattern: RegExp, numeric: boolean): Step[] {
  const files = readdirSync(runner.directory).filter(f => /\.sql$/i.test(f)).sort();
  const prefixes = new Set<string>();
  let last = -1n;
  return files.map(filename => {
    const prefix = pattern.exec(filename)?.[1];
    requirePlan(prefix, "INVALID_MIGRATION_FILENAME");
    const number = BigInt(prefix);
    requirePlan(!prefixes.has(String(number)), "DUPLICATE_PREFIX");
    requirePlan(number > last, "FILENAME_ORDER");
    prefixes.add(String(number));
    last = number;
    const bytes = readFileSync(join(runner.directory, filename));
    const sql = new TextDecoder("utf8", { fatal: true }).decode(bytes);
    return { filename, version: numeric ? prefix : filename, sql, raw: sha(bytes), trimmed: sha(sql.trim()) };
  });
}
export function loadBlock(runner: Runner) {
  return load(runner, /^(\d{4})_[a-z0-9_]+\.sql$/, false);
}
export function loadErp(runner: Runner) {
  return load(runner, /^(\d+)_[a-z0-9_]+\.sql$/, runner.version === "prefix");
}

export function tables(runner: Runner) {
  const schema = name(runner.schema);
  const native = runner.kind === "block" ? "block_migrations" : runner.table ?? "schema_migrations";
  return { schema, native: schema + "." + name(native), ledger: schema + "." + name(native + "_digests") };
}

export async function prepare(db: Session, runner: Runner, verify: boolean) {
  const { schema, native, ledger } = tables(runner);
  const exists = (relation: string) => db.scalar(`SELECT to_regclass(${literal(relation)}) IS NOT NULL`);
  const hasLedger = await exists(ledger) === "t";
  if (await exists(native) !== "t") {
    requirePlan(!verify && !hasLedger, "LEDGER_MISSING");
    if (await db.scalar(`SELECT to_regnamespace(${literal(schema)}) IS NULL`) === "t") {
      await db.query(`CREATE SCHEMA ${schema}`);
    }
    await db.query(`CREATE TABLE ${native} (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  }
  // Never repair a missing guard, replace an existing function or silently
  // manufacture evidence while checking an existing deployment.
  const body = "BEGIN RAISE EXCEPTION 'immutable history'; END";
  if (!hasLedger) {
    requirePlan(!verify, "LEDGER_MISSING");
    await db.query(`CREATE TABLE ${ledger} (
        filename text PRIMARY KEY, version text UNIQUE NOT NULL, raw text NOT NULL, trimmed text NOT NULL,
        release text NOT NULL, "sourcePlanDigest" text NOT NULL, postcondition text NOT NULL
      );
      CREATE FUNCTION ${ledger}() RETURNS trigger LANGUAGE plpgsql AS ${literal(body)};
      CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE OR TRUNCATE ON ${ledger}
      FOR EACH STATEMENT EXECUTE FUNCTION ${ledger}()`);
  }
  requirePlan(await db.scalar(`SELECT EXISTS(SELECT FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
    WHERE t.tgrelid=${literal(ledger)}::regclass AND t.tgname='immutable_history'
      AND t.tgenabled='O' AND t.tgtype=58 AND t.tgqual IS NULL AND p.prosrc=${literal(body)})`) === "t",
    "LEDGER_GUARD_MISSING");
}

export async function checkpoint(db: Session, runner: Runner, row: RecordDigest, legacy = false) {
  const { native, ledger } = tables(runner);
  if (!legacy) await db.query(`INSERT INTO ${native}(version) VALUES (${literal(row.version)})`);
  const values = [row.filename, row.version, row.raw, row.trimmed, row.release, row.sourcePlanDigest, row.postcondition];
  await db.query(`INSERT INTO ${ledger}(filename,version,raw,trimmed,release,"sourcePlanDigest",postcondition)
    VALUES (${values.map(literal).join(",")})`);
}

// Legacy evidence comes only from an independently trusted release manifest, never the checkout.
export async function history(db: Session, runner: Runner, files: Step[], attestations: RecordDigest[] = []) {
  const { native, ledger } = tables(runner);
  requirePlan(await db.scalar(`SELECT NOT EXISTS(SELECT FROM ${native} WHERE applied_at IS NULL)`) === "t", "APPLIED_ORDER");
  const versions = await db.query(`SELECT to_json(version::text) FROM ${native} ORDER BY applied_at, version::text COLLATE "C"`);
  const saved: RecordDigest[] = (await db.query(`SELECT row_to_json(d) FROM ${ledger} d`)).map(s => JSON.parse(s));
  const rows: RecordDigest[] = [];
  for (const [i, value] of versions.entries()) {
    const version: string = JSON.parse(value);
    const file = files[i];
    requirePlan(file && file.version === version, "APPLIED_ORDER");
    const stored = saved.find(r => r.version === version);
    const attested = attestations.filter(r => r.version === version);
    requirePlan(attested.length <= 1, "AMBIGUOUS_PROVENANCE");
    const record = stored ?? attested[0];
    requirePlan(record && digest(record.sourcePlanDigest) && digest(record.postcondition) &&
      /^[a-zA-Z0-9._-]+$/.test(record.release), "UNPROVEN_LEGACY");
    requirePlan(record.filename === file.filename && record.raw === file.raw && record.trimmed === file.trimmed,
      "MIGRATION_BYTES_CHANGED");
    if (stored && attested.length) {
      requirePlan(Object.keys(stored).every(k => stored[k as keyof RecordDigest] === attested[0]![k as keyof RecordDigest]),
        "PROVENANCE_CONFLICT");
    }
    if (!stored) await checkpoint(db, runner, record, true);
    const { filename, raw, trimmed, release, sourcePlanDigest, postcondition } = record;
    rows.push({ filename, version, raw, trimmed, release, sourcePlanDigest, postcondition });
  }
  requirePlan(saved.every(r => rows.some(row => row.version === r.version)), "ORPHAN_CHECKPOINT");
  return rows;
}
