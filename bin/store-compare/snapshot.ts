import { createHash } from "node:crypto";
import { compareObjects, hash, type Objects } from "./object-compare.ts";
import { invariants, type Policy } from "./invariants.ts";
import type { Relation } from "./catalog.ts";

export type Cell = Readonly<{ type: string; value: string | null }>;
export type Row = Readonly<Record<string, Cell>>;
export type Issue = { category: string; table?: string; column?: string; keyHash?: string };
export type Transform = {
  table: string;
  keyPredicate: (key: Row) => boolean;
  changedFields: string[];
  expectedTransform: (before: Row) => Row;
};
type Entry = { keyHash: string; digest: string; row: Row };
export type Table = Pick<Relation, "pk" | "columns"> & { ddl?: string; rows: Entry[]; chunks: string[]; root: string };
export type Data = {
  tables: Map<string, Table>;
  structure: string;
  permissions: string;
  sequences: Map<string, string>;
  issues: Issue[];
  objects: Objects;
};
export const chunkSize = 256;

// Frame UTF-8 bytes, not JS code units. The explicit tag distinguishes NULL
// from every possible non-null payload, including zero bytes of text.
function rowDigest(fields: string[], row: Row) {
  const h = createHash("sha256");
  function frame(s: string) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(Buffer.byteLength(s));
    h.update(length).update(s);
  }
  for (const key of fields) {
    const { type, value } = row[key]!;
    frame(key);
    frame(type);
    frame(value === null ? "null" : "value");
    if (value !== null) frame(value);
  }
  return h.digest("hex");
}

export function makeTable(meta: Pick<Relation, "pk" | "columns">, input: Iterable<Row>): Table {
  const { pk, columns } = meta;
  const fields = columns.map(c => c.name);
  const rows: Entry[] = [];
  const seen = new Set<string>();
  for (const row of input) {
    const digest = rowDigest(fields, row);
    const keyHash = pk.length ? rowDigest(pk, row) : digest;
    if (pk.length && seen.has(keyHash)) throw Error("AMBIGUOUS_KEY");
    if (pk.length) seen.add(keyHash);
    rows.push({ keyHash, digest, row });
  }
  if (!pk.length) rows.sort((a, b) => a.digest < b.digest ? -1 : a.digest === b.digest ? 0 : 1);
  const chunks: string[] = [];
  for (let i = 0; i < rows.length; i += chunkSize) {
    chunks.push(hash(rows.slice(i, i + chunkSize).map(r => r.digest).join("")));
  }
  return { pk, columns, rows, chunks, root: hash(chunks.join("")) };
}

function allowed(table: string, pk: string[], before: Row, after: Row, fields: string[], rules: Transform[]) {
  const key = Object.fromEntries(pk.map(k => [k, before[k]!]));
  return rules.some(rule => {
    if (rule.table !== table || !rule.keyPredicate(key) ||
      JSON.stringify([...rule.changedFields].sort()) !== JSON.stringify(fields.slice().sort())) return false;
    const expected = rule.expectedTransform(before);
    return fields.every(f => expected[f] && expected[f].value === after[f]?.value && expected[f].type === after[f]?.type);
  });
}

// SQLite stores table constraints in the original CREATE statement. Compare
// that statement too, allowing only a literal append of plain nullable columns.
function sameDdl(before: Table, after: Table) {
  if (before.ddl === after.ddl) return true;
  if (!before.ddl || !after.ddl) return false;
  const close = before.ddl.lastIndexOf(")");
  const prefix = before.ddl.slice(0, close);
  const suffix = before.ddl.slice(close);
  if (close < 0 || !after.ddl.startsWith(prefix) || !after.ddl.endsWith(suffix)) return false;
  const added = after.ddl.slice(prefix.length, -suffix.length).split(",").map(s => s.trim());
  const columns = after.columns.slice(before.columns.length);
  return added.shift() === "" && added.length === columns.length && columns.every((column, i) =>
    /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column.name) && /^(TEXT|INTEGER|BLOB|REAL|NUMERIC)$/i.test(column.type) &&
    added[i]!.replace(/\s+/g, " ").toUpperCase() === (column.name + " " + column.type).toUpperCase());
}

function compareTable(table: string, a: Table, b: Table, rules: Transform[], policy: Policy): Issue[] {
  const issues: Issue[] = [];
  const rooms = policy.rooms?.includes(table);
  const tombstones = new Set(["deleted_at", "status", ...policy.tombstones ?? []]);
  if (!sameDdl(a, b) || JSON.stringify(a.pk) !== JSON.stringify(b.pk) ||
    JSON.stringify(a.columns) !== JSON.stringify(b.columns.slice(0, a.columns.length))) {
    issues.push({ category: "structure", table });
  }
  for (const col of b.columns.slice(a.columns.length)) {
    if (!a.pk.length || !a.rows.length || !rules.some(r => r.table === table && r.changedFields.includes(col.name))) {
      issues.push({ category: "column-added", table, column: col.name });
    }
  }
  if (a.root === b.root) return issues;
  if (!a.pk.length) return [...issues, { category: rooms ? "room-access" : "multiset", table }];
  const remaining = new Map(b.rows.map(entry => [entry.keyHash, entry]));
  for (const { keyHash, digest, row } of a.rows) {
    const other = remaining.get(keyHash);
    remaining.delete(keyHash);
    if (!other) {
      issues.push({ category: "row-removed", table, keyHash });
      continue;
    }
    if (other.digest === digest) continue;
    const fields = Object.keys(other.row).filter(k =>
      row[k]?.type !== other.row[k]!.type || row[k]?.value !== other.row[k]!.value);
    const protectedField = fields.find(k => tombstones.has(k) && Object.hasOwn(row, k));
    if (rooms || protectedField || !fields.length || !allowed(table, a.pk, row, other.row, fields, rules)) {
      issues.push({ category: rooms ? "room-access" : protectedField ? "tombstone" : "row-changed",
        table, column: protectedField ?? fields[0], keyHash });
    }
  }
  for (const keyHash of remaining.keys()) issues.push({ category: rooms ? "room-access" : "row-added", table, keyHash });
  return issues;
}

// Data and object keys stay local, including if a snapshot is accidentally serialized.
export class Snapshot {
  #data: Data;
  constructor(data: Data) { this.#data = data; }
  toJSON() {
    const d = this.#data;
    const metadata = [...d.tables].map(([t, v]) => [t, v.columns, v.pk, v.ddl]);
    return { structure: hash(JSON.stringify([d.structure, metadata])), permissions: d.permissions,
      sequences: Object.fromEntries(d.sequences),
      tables: Object.fromEntries([...d.tables].map(([t, v]) => [t, { root: v.root, chunks: v.chunks }])) };
  }
  compare(next: Snapshot, policy: Policy = {}, rules: Transform[] = []) {
    const a = this.#data;
    const b = next.#data;
    const issues: Issue[] = [...a.issues, ...b.issues, ...compareObjects(a.objects, b.objects),
      ...invariants(a.tables, a.objects, policy), ...invariants(b.tables, b.objects, policy)];
    if (a.structure !== b.structure) issues.push({ category: "structure" });
    if (a.permissions !== b.permissions) issues.push({ category: "permissions" });
    for (const table of new Set([...a.sequences.keys(), ...b.sequences.keys()])) {
      if (a.sequences.get(table) !== b.sequences.get(table)) issues.push({ category: "sequence", table });
    }
    for (const table of new Set([...a.tables.keys(), ...b.tables.keys()])) {
      const old = a.tables.get(table);
      const current = b.tables.get(table);
      if (!old || !current) issues.push({ category: "table-set", table });
      else issues.push(...compareTable(table, old, current, rules, policy));
    }
    return { ok: issues.length === 0, issues };
  }
}

export function textReport(report: ReturnType<Snapshot["compare"]>) {
  return report.ok ? "OK" : report.issues.map(i =>
    [i.category, i.table, i.column, i.keyHash].filter(Boolean).join(" ")).join("\n");
}
