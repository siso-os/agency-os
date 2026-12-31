// Test-only Postgres, private short socket path (also fits Darwin's sockaddr_un).
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";

export function cluster() {
  const root = mkdtempSync("/tmp/store-proof-");
  const data = join(root, "data");
  let launched = false;
  const run = (tool: string, args: string[], input = "") =>
    execFileSync(tool, args, { encoding: "utf8", input, stdio: "pipe" }).trim();
  function stop() {
    if (launched) {
      run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
      launched = false;
    }
    rmSync(root, { force: true, recursive: true });
    process.off("exit", stop);
  }
  process.once("exit", stop);
  try {
    run("initdb", ["-D", data, "-A", "trust", "--no-locale", "-E", "UTF8", "-U", "postgres"]);
    appendFileSync(join(data, "postgresql.conf"), `\nlisten_addresses = ''\nunix_socket_directories = '${root}'\n`);
    run("pg_ctl", ["-D", data, "-l", join(root, "server.log"), "-w", "start"]);
    launched = true;
    // A configured service or host address can override a libpq socket path.
    for (const key of ["PGHOSTADDR", "PGSERVICE", "PGOPTIONS"]) delete process.env[key];
    Object.assign(process.env, { PGHOST: root, PGPORT: "5432", PGUSER: "postgres", PGDATABASE: "postgres" });
    const sql = (input: string, database = "postgres") => run("psql", ["-XqAtw", "-d", database, "-v", "ON_ERROR_STOP=1"], input);
    if (sql("SHOW server_version_num") !== "160016" || sql("SHOW listen_addresses") !== "") {
      throw Error("PostgreSQL 16.16 on a Unix socket required");
    }
    return { sql, root, stop };
  } catch (error) {
    stop();
    throw error;
  }
}
