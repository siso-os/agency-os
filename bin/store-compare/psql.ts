// A single libpq session. SQL and results stay on private pipes, including on error.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";

export const ident = (name: string) => '"' + name.replaceAll('"', '""') + '"';
export const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";

export interface Session {
  query(sql: string): Promise<string[]>;
  scalar(sql: string): Promise<string>;
}

export async function session<T>(database: string, run: (db: Session) => Promise<T>): Promise<T> {
  if (!/^[a-zA-Z_][a-zA-Z_0-9-]*$/.test(database)) throw Error("DATABASE_NAME");
  const child = spawn("psql", ["-XqAtw", "-v", "ON_ERROR_STOP=1", "-d", database], {
    stdio: ["pipe", "pipe", "ignore"],
    env: { ...process.env, PGCLIENTENCODING: "UTF8" },
  });
  const closed = new Promise<void>(resolve => child.once("close", () => resolve()));
  child.on("error", () => child.stdout.destroy());
  child.stdin.on("error", () => child.stdout.destroy());
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
  async function query(sql: string) {
    const end = randomUUID();
    child.stdin.write(sql + ";\n\\echo " + end + "\n");
    const result: string[] = [];
    for (;;) {
      const line = await lines.next();
      if (line.done) throw Error("POSTGRES_REFUSED");
      if (line.value === end) return result;
      result.push(line.value);
    }
  }
  async function scalar(sql: string) {
    const rows = await query(sql);
    if (rows.length !== 1) throw Error("EXPECTED_SCALAR");
    return rows[0]!;
  }
  try {
    await query(`SET search_path = pg_catalog; SET standard_conforming_strings = on;
      SET TIME ZONE 'UTC'; SET DateStyle = 'ISO, YMD'; SET IntervalStyle = 'iso_8601';
      SET bytea_output = 'hex'; SET extra_float_digits = 3; SET row_security = off`);
    return await run({ query, scalar });
  } finally {
    child.stdin.end();
    await closed;
  }
}
