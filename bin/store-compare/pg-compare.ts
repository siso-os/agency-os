import { catalog, type Relation } from "./catalog.ts";
import { ident, session, type Session } from "./psql.ts";
import { hash, type Objects } from "./object-compare.ts";
import { chunkSize, makeTable, Snapshot, type Data, type Issue, type Row } from "./snapshot.ts";

const qualified = (schema: string, name: string) => ident(schema) + "." + ident(name);
const identifier = (schema: string, name: string) =>
  [schema, name].map(s => s.includes(".") || s.includes('"') ? ident(s) : s).join(".");

async function foreignKeys(db: Session): Promise<Issue[]> {
  // Check actual data even if the constraint is marked valid (e.g. a bulk restore).
  const constraints = await db.query(`SELECT json_build_array(n.nspname,c.relname,pn.nspname,p.relname,x.confmatchtype,
      ARRAY(SELECT json_build_array(a.attname,b.attname)
        FROM unnest(x.conkey,x.confkey) AS k(src,dst)
        JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.src
        JOIN pg_attribute b ON b.attrelid=p.oid AND b.attnum=k.dst))
    FROM pg_constraint x JOIN pg_class c ON x.conrelid=c.oid JOIN pg_namespace n ON c.relnamespace=n.oid
    JOIN pg_class p ON x.confrelid=p.oid JOIN pg_namespace pn ON p.relnamespace=pn.oid
    WHERE x.contype='f' AND n.nspname !~ '^pg_' AND n.nspname<>'information_schema'`);
  const issues: Issue[] = [];
  for (const constraint of constraints) {
    const [ns, child, ps, parent, match, pairs]: [string,string,string,string,string,[string,string][]] = JSON.parse(constraint);
    const present = pairs.map(([a]) => "c." + ident(a) + " IS NOT NULL").join(match === "f" ? " OR " : " AND ");
    const equal = pairs.map(([a, b]) => "p." + ident(b) + "=c." + ident(a)).join(" AND ");
    if (await db.scalar(`SELECT EXISTS(SELECT FROM ${qualified(ns, child)} c WHERE (${present})
        AND NOT EXISTS(SELECT FROM ${qualified(ps, parent)} p WHERE ${equal}))`) === "t") {
      issues.push({ category: "orphan", table: identifier(ns, child) });
    }
  }
  return issues;
}

async function readTable(db: Session, relation: Relation) {
  const { schema, name, columns, pk } = relation;
  const order = pk.length ? " ORDER BY " + pk.map(ident).join(",") : "";
  // PostgreSQL's own text output preserves numeric dscale, JSONB numerics,
  // microseconds and bytea hex. Never let JSON.parse round a database number.
  const fields = columns.map(c => ident(c.name) + "::text").join(",");
  await db.query(`DECLARE snapshot_rows NO SCROLL CURSOR FOR SELECT array_to_json(ARRAY[${fields}]::text[])
    FROM ONLY ${qualified(schema, name)}${order}`);
  const rows: Row[] = [];
  for (;;) {
    const chunk = await db.query("FETCH FORWARD " + chunkSize + " FROM snapshot_rows");
    for (const text of chunk) {
      const cells: (string | null)[] = JSON.parse(text);
      rows.push(Object.fromEntries(columns.map(({ name, type }, i) => [name, { type, value: cells[i]! }])));
    }
    if (chunk.length < chunkSize) break;
  }
  await db.query("CLOSE snapshot_rows");
  return makeTable(relation, rows);
}

export async function postgres(database: string, objects: Objects = new Map()) {
  return session(database, async db => {
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { relations, structure, permissions } = await catalog(db);
    const data: Data = { structure: hash(JSON.stringify(structure)), permissions: hash(JSON.stringify(permissions)),
      tables: new Map(), sequences: new Map(), issues: await foreignKeys(db), objects };
    for (const rel of relations) {
      const label = identifier(rel.schema, rel.name);
      if (rel.kind === "S") {
        // Direct observation only. Like file objects, sequences require quiesced writers.
        const state = await db.scalar(`SELECT json_build_array(last_value::text,is_called)
          FROM ${qualified(rel.schema, rel.name)}`);
        data.sequences.set(label, hash(state));
      } else data.tables.set(label, await readTable(db, rel));
    }
    await db.query("COMMIT");
    return new Snapshot(data);
  });
}
