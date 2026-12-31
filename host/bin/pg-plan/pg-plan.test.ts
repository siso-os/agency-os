import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { cluster } from "./cluster.ts";
import { sha, loadBlock } from "./ledger.ts";
import { pgPlan, type Options } from "./pg-plan.ts";

const { sql, root, stop } = cluster();
after(stop);
const directory = join(root, "steps");
const config = join(root, "options.json");
const options: Options = {
  database: "postgres", run: "run-1", release: "r1", sourcePlanDigest: sha("source"),
  runner: { schema: "app", kind: "block", directory }, runtimeRole: "reader_a",
  reader: { table: "notes", row: { id: "1", body: "probe" } },
};
const file = (filename: string, text = "ALTER TABLE app.notes ADD COLUMN hint text;") =>
  writeFileSync(join(directory, filename), text);
const cli = (...args: string[]) => spawnSync(process.execPath, [join(import.meta.dirname, "cli.ts"), ...args, config], { encoding: "utf8" });
sql("CREATE ROLE reader_a LOGIN");
beforeEach(() => {
  rmSync(directory, { force: true, recursive: true });
  mkdirSync(directory);
  writeFileSync(config, JSON.stringify(options));
  sql(`DROP SCHEMA IF EXISTS app CASCADE; CREATE SCHEMA app;
       CREATE TABLE app.notes(id integer PRIMARY KEY, body text);
       GRANT USAGE ON SCHEMA app TO reader_a;
       GRANT SELECT, INSERT, UPDATE ON app.notes TO reader_a`);
});

test("canonical plan, dry run, apply, ledger verification and immutable history", async () => {
  file("0005_person_rooms.sql");
  const dry = cli("--dry-run");
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(dry.stdout, cli("plan").stdout);
  assert.equal(dry.stdout, cli("apply", "--dry-run").stdout);
  assert.equal(sql("SELECT to_regclass('app.block_migrations') IS NULL"), "t");
  const plan = JSON.parse(dry.stdout);
  assert.equal(plan.schema, "StorePlan.v1");
  assert.deepEqual(plan.compatiblePrefixes, [0, 1]);
  assert.notEqual(plan.schemaBefore, plan.schemaAfter);
  assert.equal(cli("apply").stdout, dry.stdout);
  assert.deepEqual(JSON.parse(cli("verify-ledger").stdout).appliedDigests, plan.orderedSteps);
  assert.equal(sql("SELECT count(*) FROM app.notes"), "0");
  for (const cmd of ["TRUNCATE app.block_migrations_digests", "DELETE FROM app.block_migrations_digests",
    "UPDATE app.block_migrations_digests SET release='r2'"]) assert.throws(() => sql(cmd));
});

test("same filename with byte-only drift refuses even when trimmed SQL agrees", async () => {
  const filename = "0005_person_rooms.sql";
  file(filename);
  await pgPlan(options, "apply");
  const original = loadBlock(options.runner)[0]!;
  file(filename, "  " + original.sql + "\n");
  assert.equal(loadBlock(options.runner)[0]!.trimmed, original.trimmed);
  await assert.rejects(pgPlan(options, "apply"), /MIGRATION_BYTES_CHANGED/);
  assert.equal(cli("verify-ledger").status, 1);
  file(filename, "ALTER TABLE app.notes ADD COLUMN other text;");
  await assert.rejects(pgPlan(options), /MIGRATION_BYTES_CHANGED/);
});

test("duplicate historical numbers hold before execution", async () => {
  file("0004_alpha.sql");
  file("0004_beta.sql");
  await assert.rejects(pgPlan(options), /DUPLICATE_PREFIX/);
});

test("ERP prefix adapter refuses lexical inversion and records full filename", async () => {
  const erp: Options = { ...options, runner: { ...options.runner, kind: "erp", version: "prefix" } };
  file("10_later.sql");
  file("2_first.sql");
  await assert.rejects(pgPlan(erp), /FILENAME_ORDER/);
  rmSync(join(directory, "2_first.sql"));
  await pgPlan(erp, "apply");
  assert.equal(sql("SELECT version FROM app.schema_migrations"), "10");
  assert.equal((await pgPlan(erp)).appliedDigests[0]?.filename, "10_later.sql");
});

test("inverted applied timestamps hold", async () => {
  file("0001_a.sql");
  file("0002_b.sql", "CREATE INDEX notes_body ON app.notes(body);");
  await pgPlan(options, "apply");
  sql("UPDATE app.block_migrations SET applied_at='2001-01-01' WHERE version='0002_b.sql'");
  await assert.rejects(pgPlan(options), /APPLIED_ORDER/);
});

test("legacy files cannot self-attest, independently pinned history is importable", async () => {
  file("0001_first.sql");
  const expected = (await pgPlan(options)).orderedSteps;
  sql(`ALTER TABLE app.notes ADD COLUMN hint text;
       CREATE TABLE app.block_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
       INSERT INTO app.block_migrations(version) VALUES('0001_first.sql')`);
  await assert.rejects(pgPlan(options, "apply"), /UNPROVEN_LEGACY/);
  assert.equal(sql("SELECT to_regclass('app.block_migrations_digests') IS NULL"), "t");
  await pgPlan({ ...options, attestations: expected }, "apply");
  assert.deepEqual((await pgPlan(options)).appliedDigests, expected);
});

test("lost grant, schema CREATE and ownership via membership hold", async () => {
  sql("REVOKE INSERT ON app.notes FROM reader_a");
  await assert.rejects(pgPlan(options), /RUNTIME_GRANT_LOST/);
  sql("GRANT INSERT ON app.notes TO reader_a; GRANT CREATE ON SCHEMA app TO reader_a");
  await assert.rejects(pgPlan(options), /RUNTIME_DDL/);
  sql("REVOKE CREATE ON SCHEMA app FROM reader_a; CREATE ROLE editor; GRANT editor TO reader_a; ALTER TABLE app.notes OWNER TO editor");
  await assert.rejects(pgPlan(options), /RUNTIME_DDL/);
});

test("null PKCE challenge accepted by SQL three-valued logic holds", async () => {
  file("0002_oidc_shared.sql");
  const pkce = { table: "codes", challenge: "challenge", method: "method",
    row: { id: "1", method: "S256", challenge: "a".repeat(43) } };
  sql(`CREATE TABLE app.codes(id int PRIMARY KEY, method text NOT NULL CHECK(method='S256'),
    challenge text CHECK(length(challenge)=43)); GRANT SELECT, INSERT, UPDATE ON app.codes TO reader_a`);
  await assert.rejects(pgPlan({ ...options, pkce }), /PKCE_REGRESSION/);
  sql("ALTER TABLE app.codes ALTER COLUMN challenge SET NOT NULL");
  await pgPlan({ ...options, pkce }, "apply");
  assert.equal(sql("SELECT count(*) FROM app.codes"), "0");
});

test("no majority currency fallback for mixed, missing or malformed inputs", async () => {
  file("0005_currency_recorded.sql");
  const currency = { table: "entries", column: "currency" };
  sql("CREATE TABLE app.entries(currency text)");
  for (const bad of ["'EUR'", "NULL", "'usd'", "''"]) {
    sql(`TRUNCATE app.entries; INSERT INTO app.entries VALUES ('USD'),('USD'),(${bad})`);
    await assert.rejects(pgPlan({ ...options, currency }, "apply"), /CURRENCY_AMBIGUOUS/);
  }
  sql("UPDATE app.entries SET currency='USD'");
  await pgPlan({ ...options, currency }, "apply");
});

test("bad later step or failed A write leaves no earlier commit", async () => {
  file("0001_first.sql");
  file("0002_later.sql", "ALTER TABLE app.notes ADD COLUMN extra int; COMMIT; DROP TABLE app.notes;");
  await assert.rejects(pgPlan(options, "apply"), /NOT_EXPAND_ONLY/);
  assert.equal(sql("SELECT to_regclass('app.block_migrations') IS NULL"), "t");
  sql("ALTER TABLE app.notes ADD CONSTRAINT incompatible CHECK(id>1)");
  await assert.rejects(pgPlan(options, "apply"), /READER_A_INCOMPATIBLE/);
});

test("SIGKILL after a durable checkpoint resumes once without replay", async () => {
  file("0001_first.sql", "CREATE TABLE app.effects (id integer primary key);");
  file("0002_second.sql");
  file("0003_third.sql", "CREATE INDEX note_hint ON app.notes(hint);");
  const module = new URL("./pg-plan.ts", import.meta.url).href;
  const child = spawnSync(process.execPath, ["--input-type=module", "-e",
    `import {pgPlan} from '${module}'; import {readFileSync} from 'node:fs';
     await pgPlan(JSON.parse(readFileSync(process.argv[1])), 'apply', () => process.kill(process.pid, 'SIGKILL'))`, config]);
  assert.equal(child.signal, "SIGKILL");
  assert.equal(sql("SELECT count(*) FROM app.block_migrations_digests"), "1");
  sql("INSERT INTO app.effects VALUES (1)");
  const resumed = await pgPlan(options, "apply");
  assert.equal(resumed.orderedSteps.length, 2);
  assert.equal((await pgPlan(options, "apply")).orderedSteps.length, 0);
  assert.equal(sql("SELECT count(*) FROM app.effects"), "1");
  assert.equal(sql("SELECT count(*) FROM app.block_migrations"), "3");
  assert.equal(sql("SELECT count(*) FROM app.block_migrations_digests"), "3");
});

test("verify refuses an absent ledger and a dismantled guard", async () => {
  await assert.rejects(pgPlan(options, "verify-ledger"), /LEDGER_MISSING/);
  file("0001_setup.sql");
  await pgPlan(options, "apply");
  sql("ALTER TABLE app.block_migrations_digests DISABLE TRIGGER immutable_history");
  await assert.rejects(pgPlan(options, "verify-ledger"), /LEDGER_GUARD_MISSING/);
});

test("real host lock excludes another migration authority and schema drift holds", async () => {
  const { session } = await import("../../../bin/store-compare/psql.ts");
  file("0001_setup.sql");
  await session("postgres", async db => {
    await db.query("SELECT pg_advisory_lock(hashtext('block:app'))");
    await assert.rejects(pgPlan({ ...options, lockTimeoutMs: 50 }, "apply"), /AUTHORITY_UNAVAILABLE/);
    assert.equal(sql("SELECT to_regclass('app.block_migrations') IS NULL"), "t");
  });
  await pgPlan(options, "apply");
  sql("ALTER TABLE app.notes ADD COLUMN extra text");
  await assert.rejects(pgPlan(options, "verify-ledger"), /SCHEMA_DRIFT/);
});

test("holds any migration mutating public.bedrock_switch_control", async () => {
  const pubOptions: Options = {
    ...options,
    runner: { ...options.runner, schema: "public" },
  };
  sql(`DROP TABLE IF EXISTS public.notes, public.bedrock_switch_control, public.block_migrations, public.block_migrations_digests CASCADE;
       CREATE TABLE public.notes(id integer PRIMARY KEY, body text);
       CREATE TABLE public.bedrock_switch_control(singleton boolean PRIMARY KEY DEFAULT true);
       GRANT USAGE ON SCHEMA public TO reader_a;
       GRANT SELECT, INSERT, UPDATE ON public.notes TO reader_a`);
  for (const statement of [
    "ALTER TABLE public.bedrock_switch_control ADD COLUMN stray text;",
    "ALTER TABLE bedrock_switch_control ADD COLUMN stray text;",
    "CREATE INDEX stray_idx ON public.bedrock_switch_control (singleton);",
  ]) {
    file("0001_touch_control.sql", statement);
    await assert.rejects(pgPlan(pubOptions, "apply"), /LEDGER_TARGET/);
  }
  file("0001_touch_control.sql", "ALTER TABLE public.bedrock_switch_control ADD COLUMN stray text;");
  await assert.rejects(pgPlan(options, "apply"), /NOT_EXPAND_ONLY/);
  sql("DROP TABLE IF EXISTS public.notes, public.bedrock_switch_control CASCADE");
});
