import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { cluster } from "../../host/bin/pg-plan/cluster.ts";
import { postgres } from "./pg-compare.ts";
import { sqlite } from "./sqlite-compare.ts";
import { hash, objects } from "./object-compare.ts";
import { textReport, type Snapshot, type Transform } from "./snapshot.ts";

const { sql, root, stop } = cluster();
after(stop);
const sentinel = "SENTINEL_SECRET_VALUE_991827";
const dir = join(root, "objects");
const path = join(dir, sentinel);
const policy = {
  documents: { table: "app.documents", key: "object_key", sha256: "digest" },
  rooms: ["app.membership"],
  ledger: { table: "app.legs", transfer: "transfer", leg: "leg", account: "account",
    currency: "currency", period: "period", debit: "debit", credit: "credit" },
};
const capture = async () => postgres("postgres", await objects(dir));
type Report = ReturnType<Snapshot["compare"]>;
function fails(report: Report, ...categories: string[]) {
  assert.equal(report.ok, false);
  for (const c of categories) assert.ok(report.issues.some(issue => issue.category === c), c);
  for (const output of [textReport(report), JSON.stringify(report)]) {
    assert.ok(!output.includes(sentinel));
    assert.ok(!output.includes("918273645546372819"));
  }
}
sql("CREATE ROLE viewer");
beforeEach(() => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path, "contents");
  sql(`DROP SCHEMA IF EXISTS app CASCADE; CREATE SCHEMA app;
    CREATE TABLE app.accounts (id int PRIMARY KEY, body text, amount numeric, status text, deleted_at timestamptz,
      details jsonb, data bytea);
    INSERT INTO app.accounts VALUES (1,'${sentinel}',100.00,'deleted','2020-01-01 01:00:00+01',
      '{"n":90071992547409931234.000}',decode('00ff','hex')),(2,NULL,1,'open',NULL,NULL,NULL);
    CREATE TABLE app.membership(room int, account int REFERENCES app.accounts, PRIMARY KEY(room,account));
    INSERT INTO app.membership VALUES(1,1);
    CREATE TABLE app.documents(id int PRIMARY KEY,object_key text,digest text);
    INSERT INTO app.documents VALUES(1,'${sentinel}','${hash("contents")}');
    CREATE TABLE app.legs(id int PRIMARY KEY,transfer int,leg int,account int,currency text,period int,debit numeric,credit numeric);
    INSERT INTO app.legs VALUES(1,1,1,1,'EUR',1,918273645546372819.01,0),
      (2,1,2,1,'EUR',1,0,918273645546372819.010);
    CREATE SEQUENCE app.ticket START 42;
    CREATE TABLE app.bag(v text);
    INSERT INTO app.bag VALUES(NULL),(''),('x'),('x');
    CREATE TABLE app.events(id int PRIMARY KEY) PARTITION BY RANGE(id);
    CREATE TABLE app.events_1 PARTITION OF app.events FOR VALUES FROM (1) TO (1000);
    INSERT INTO app.events SELECT generate_series(1,301)`);
});

test("stable roots include partitions, join tables, ordered chunks and exact unused sequence state", async () => {
  const before = await capture();
  assert.equal(before.toJSON().tables["app.events_1"]?.chunks.length, 2);
  assert.ok(before.toJSON().tables["app.membership"]);
  assert.ok(before.toJSON().tables["app.events"]);
  assert.ok(!JSON.stringify(before).includes(sentinel));
  sql(`UPDATE app.accounts SET deleted_at='2020-01-01 00:00:00+00' WHERE id=1;
    TRUNCATE app.bag; INSERT INTO app.bag VALUES ('x'),(''),('x'),(NULL)`);
  assert.deepEqual(before.compare(await capture(), policy), { ok: true, issues: [] });
  assert.equal(sql("SELECT last_value,is_called FROM app.ticket"), "42|f");
  sql("SELECT setval('app.ticket',42,true)");
  fails(before.compare(await capture()), "sequence");
  assert.equal(sql("SELECT last_value,is_called FROM app.ticket"), "42|t");
  sql("SELECT setval('app.ticket',77,true)");
  fails(before.compare(await capture()), "sequence");
  assert.equal(sql("SELECT last_value,is_called FROM app.ticket"), "77|t");
});

test("equal counts do not excuse a deleted and replaced row", async () => {
  const before = await capture();
  sql("DELETE FROM app.accounts WHERE id=2; INSERT INTO app.accounts(id) VALUES(3)");
  fails(before.compare(await capture(), policy), "row-removed", "row-added");
});

test("flipped tombstone and keyless duplicate multiplicity", async () => {
  const before = await capture();
  sql("UPDATE app.accounts SET deleted_at=NULL,status='open' WHERE id=1; UPDATE app.bag SET v='' WHERE v IS NULL");
  fails(before.compare(await capture(), policy), "tombstone", "multiset");
});

test("numeric value, trailing scale, JSONB digits, BYTEA, NULL and empty are distinct", async () => {
  const before = await capture();
  for (const change of ["amount=100.0", "amount=10.00", "amount=1000",
    "details='{\"n\":90071992547409931235.000}'", "data=decode('00fe','hex')"]) {
    sql(`UPDATE app.accounts SET ${change} WHERE id=1`);
    fails(before.compare(await capture()), "row-changed");
    sql(`UPDATE app.accounts SET amount=100.00,details='{"n":90071992547409931234.000}',data=decode('00ff','hex') WHERE id=1`);
  }
  sql("UPDATE app.accounts SET body='' WHERE id=2");
  fails(before.compare(await capture()), "row-changed");
});

test("orphan from a bulk load is found even comparing a snapshot to itself", async () => {
  sql("SET session_replication_role=replica; INSERT INTO app.membership VALUES (2,999)");
  const broken = await capture();
  fails(broken.compare(broken, policy), "orphan");
});

test("committed document cannot lose its blob or point to changed bytes", async () => {
  const before = await capture();
  rmSync(path);
  fails(before.compare(await capture(), policy), "object-missing", "document-missing");
  writeFileSync(path, "changed");
  fails(before.compare(await capture(), policy), "object-changed", "document-digest");
});

test("widened grants, role membership and private room access", async () => {
  const before = await capture();
  sql("GRANT SELECT ON app.accounts TO viewer");
  fails(before.compare(await capture()), "permissions");
  const granted = await capture();
  sql("GRANT pg_read_all_data TO viewer; INSERT INTO app.membership VALUES(1,2)");
  fails(granted.compare(await capture(), policy), "permissions", "room-access");
});

test("extra duplicate leg and one-cent imbalance above JS safe integer range", async () => {
  const before = await capture();
  sql("INSERT INTO app.legs VALUES(3,1,1,1,'EUR',1,0.01,0)");
  fails(before.compare(await capture(), policy), "duplicate-leg", "unbalanced");
  sql("DELETE FROM app.legs WHERE id=3; UPDATE app.legs SET period=2 WHERE id=2");
  fails(before.compare(await capture(), policy), "unbalanced");
});

test("index or constraint drift is independently visible", async () => {
  const before = await capture();
  sql("CREATE INDEX by_amount ON app.accounts(amount)");
  fails(before.compare(await capture()), "structure");
  sql("DROP INDEX app.by_amount; ALTER TABLE app.accounts ADD CHECK (amount>0)");
  fails(before.compare(await capture()), "structure");
});

test("only exact declared additions on matching keys are authorized", async () => {
  const before = await capture();
  sql("ALTER TABLE app.accounts ADD COLUMN label text; UPDATE app.accounts SET label='ok' WHERE id=1");
  const rules: Transform[] = [{ table: "app.accounts", keyPredicate: k => ["1","2"].includes(k.id!.value!),
    changedFields: ["label"], expectedTransform: row => ({ label: { type: "text", value: row.id!.value === "1" ? "ok" : null } }) }];
  const next = await capture();
  fails(before.compare(next, policy), "column-added");
  assert.equal(before.compare(next, policy, rules).ok, true);
  sql("UPDATE app.accounts SET label='wrong' WHERE id=2");
  fails(before.compare(await capture(), policy, rules), "row-changed");
  sql("UPDATE app.accounts SET label=NULL,body='changed' WHERE id=2");
  fails(before.compare(await capture(), policy, rules), "row-changed");
  sql("DELETE FROM app.accounts WHERE id=2");
  fails(before.compare(await capture(), policy, rules), "row-removed");
});

function fixture(filename: string, changes = "") {
  const db = new DatabaseSync(filename);
  try {
    db.exec(`PRAGMA foreign_keys=OFF;
      CREATE TABLE parent(id INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT, extra BLOB);
      CREATE TABLE child(id INTEGER PRIMARY KEY, ref INTEGER REFERENCES parent(id));
      CREATE TABLE bag(v);
      INSERT INTO parent VALUES(9007199254740993,'${sentinel}' || char(0) || 'x',x'00ff');
      INSERT INTO child VALUES(1,9007199254740993);
      INSERT INTO bag VALUES(1),(1),(NULL),('');
      ${changes}`);
  } finally {
    db.close();
  }
}

test("real SQLite preserves int64, embedded NUL, storage types, foreign keys and duplicates", () => {
  const a = join(root, "a.sqlite");
  const b = join(root, "b.sqlite");
  fixture(a);
  fixture(b);
  const before = sqlite(a);
  assert.equal(before.compare(sqlite(b)).ok, true);
  const db = new DatabaseSync(b);
  try {
    db.exec(`PRAGMA foreign_keys=OFF; UPDATE parent SET body='${sentinel}' || char(0) || 'y';
      UPDATE child SET ref=9007199254740992; UPDATE bag SET v='1' WHERE rowid=1`);
    fails(before.compare(sqlite(b)), "row-changed", "orphan", "multiset");
    db.exec("UPDATE parent SET id=9007199254740992");
    fails(before.compare(sqlite(b)), "row-removed", "row-added");
  } finally {
    db.close();
  }
});

test("CLI JSON, text and refusal output cannot contain cell or filename sentinels", () => {
  const a = join(root, "first.sqlite");
  const b = join(root, "second.sqlite");
  fixture(a);
  fixture(b, "UPDATE parent SET body='different'");
  const config = join(root, "config.json");
  const cli = (format: string) => spawnSync(process.execPath, [join(import.meta.dirname, "cli.ts"), config, format],
    { encoding: "utf8" });
  for (const database of [b, join(root, sentinel)]) {
    writeFileSync(config, JSON.stringify({ kind: "sqlite", before: { database: a }, after: { database } }));
    for (const format of ["--json", "--text"]) {
      const result = cli(format);
      assert.equal(result.status, 1);
      assert.ok(!(result.stdout + result.stderr).includes(sentinel));
      if (database === b) assert.match(result.stdout, /row-changed/);
      else assert.match(result.stderr, /comparison-refused/);
    }
  }
});

test("SQLite allows an exact additive transformation without masking changed constraints", () => {
  const a = join(root, "source.sqlite");
  const b = join(root, "target.sqlite");
  fixture(a);
  fixture(b, "ALTER TABLE parent ADD COLUMN label TEXT; UPDATE parent SET label='ok'");
  const rules: Transform[] = [{ table: "parent", keyPredicate: k => k.id?.value === "9007199254740993",
    changedFields: ["label"], expectedTransform: () => ({ label: { type: "TEXT:text", value: "ok" } }) }];
  const before = sqlite(a);
  assert.ok(before.compare(sqlite(b), {}, rules).ok);
  const c = join(root, "constrained.sqlite");
  fixture(c, "ALTER TABLE parent ADD COLUMN label TEXT CHECK(length(label)<8); UPDATE parent SET label='ok'");
  fails(before.compare(sqlite(c), {}, rules), "structure");
});

test("CLI compares real PostgreSQL copies and local object directories with opaque reports", () => {
  const config = join(root, "compare.json");
  const other = join(root, "other");
  mkdirSync(other);
  sql("CREATE DATABASE copied TEMPLATE postgres");
  const compare = (kind: string) => {
    writeFileSync(config, JSON.stringify({ kind, before: { database: "postgres", objects: dir },
      after: { database: "copied", objects: other }, policy }));
    return spawnSync(process.execPath, [join(import.meta.dirname, "cli.ts"), config], { encoding: "utf8" });
  };
  for (const kind of ["objects", "postgres"]) {
    writeFileSync(join(other, sentinel), "contents");
    assert.equal(compare(kind).status, 0);
    writeFileSync(join(other, sentinel), "replaced");
    const result = compare(kind);
    assert.equal(result.status, 1);
    assert.ok(!(result.stdout + result.stderr).includes(sentinel));
    fails(JSON.parse(result.stdout), "object-changed");
  }
  writeFileSync(join(other, sentinel), "contents");
  sql("UPDATE app.accounts SET body='changed' WHERE id=1", "copied");
  const changed = compare("postgres");
  assert.equal(changed.status, 1);
  fails(JSON.parse(changed.stdout), "row-changed");
});
