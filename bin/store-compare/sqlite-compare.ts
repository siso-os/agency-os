import { DatabaseSync } from "node:sqlite";
import { hash, type Objects } from "./object-compare.ts";
import { ident } from "./psql.ts";
import { makeTable, Snapshot, type Data, type Row } from "./snapshot.ts";

export function sqlite(path: string, objects: Objects = new Map()) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("PRAGMA query_only=ON; BEGIN");
    if (db.prepare("PRAGMA encoding").get()?.encoding !== "UTF-8") throw Error("UNSUPPORTED_ENCODING");
    const schema = db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name").all();
    const structure = schema.map(row => row.type === "table" ? [row.type, row.name] : row);
    const data: Data = { structure: hash(JSON.stringify(structure)), permissions: hash("sqlite"),
      tables: new Map(), sequences: new Map(), issues: [], objects };
    for (const row of db.prepare("PRAGMA foreign_key_check").all()) {
      data.issues.push({ category: "orphan", table: String(row.table) });
    }
    for (const item of schema) {
      if (item.type !== "table") continue;
      const table = String(item.name);
      if (table === "sqlite_sequence") {
        const stmt = db.prepare("SELECT name,seq FROM sqlite_sequence");
        stmt.setReadBigInts(true);
        for (const entry of stmt.iterate()) data.sequences.set(String(entry.name), hash(String(entry.seq)));
      }
      if (table.startsWith("sqlite_")) continue;
      const info = db.prepare("SELECT * FROM pragma_table_xinfo(?) ORDER BY cid").all(table);
      const columns = info.map(c => ({ name: String(c.name), type: String(c.type), definition: JSON.stringify(c) }));
      const pk = info.filter(c => c.pk).sort((a, b) => Number(a.pk) - Number(b.pk)).map(c => String(c.name));
      const order = pk.length ? " ORDER BY " + pk.map(ident).join(",") : "";
      // sqlite3_column_text consumers may truncate embedded NUL. Transfer text
      // and blobs through hex, integers through int64, floats as IEEE doubles.
      const fields = columns.map(({ name }, i) => {
        const col = ident(name);
        return `typeof(${col}) AS t${i}, CASE WHEN typeof(${col}) IN ('text','blob')
          THEN hex(${col}) ELSE ${col} END AS v${i}`;
      });
      const stmt = db.prepare(`SELECT ${fields.join(",")} FROM ${ident(table)}${order}`);
      stmt.setReadBigInts(true);
      function* rows(): Generator<Row> {
        for (const record of stmt.iterate()) {
          yield Object.fromEntries(columns.map(({ name, type }, i) => {
            const kind = String(record["t" + i]);
            const raw = record["v" + i];
            const value = kind === "text" ? new TextDecoder("utf8", { fatal: true, ignoreBOM: true })
              .decode(Buffer.from(String(raw), "hex")) : raw === null ? null : Object.is(raw, -0) ? "-0" : String(raw);
            return [name, { type: type + ":" + kind, value }];
          }));
        }
      }
      data.tables.set(table, { ...makeTable({ pk, columns }, rows()), ddl: String(item.sql) });
    }
    return new Snapshot(data);
  } finally {
    db.close();
  }
}
