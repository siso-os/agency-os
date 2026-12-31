// scripts/import.mjs against a fresh database: it migrates, prints the preview table, then PREVIEW n (nothing
// written) or IMPORTED n; the same file committed twice writes nothing the second time.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { counts, fixture, freshDatabase, type FreshDb } from "./helpers.ts";

const run = promisify(execFile);
const SCRIPT = fileURLToPath(new URL("../scripts/import.mjs", import.meta.url));

describe("import script", () => {
  let db: FreshDb;
  // The runner's own environment goes through (USER, HOME, PG*: a DATABASE_URL_TEST without a user connects as $USER),
  // but no SPEND_* setting of the machine it runs on.
  const env = () => ({
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("SPEND_"))),
    DATABASE_URL: db.url,
    SPEND_FX_URL: "off",
  });
  const cli = async (...args: string[]) => {
    try {
      const r = await run(process.execPath, [SCRIPT, ...args], { env: env() });
      return { code: 0, out: r.stdout, err: r.stderr };
    } catch (e) {
      const x = e as { code: number; stdout: string; stderr: string };
      return { code: x.code, out: x.stdout, err: x.stderr };
    }
  };
  beforeAll(async () => {
    db = await freshDatabase();
  });
  afterAll(async () => {
    await db?.drop();
  });

  it("previews, commits, and a second commit of the same file changes nothing", async () => {
    const file = fileURLToPath(fixture("charges.csv"));
    const preview = await cli("charge", file);
    expect(preview.code).toBe(0);
    expect(preview.out).toMatch(/^ROW +STATUS +WHAT +DETAIL$/m);
    expect(preview.out).toMatch(/^1 +new +2026-11-05 · Domain Co · example\.org renewal$/m);
    expect(preview.out.trimEnd().split("\n").at(-1)).toBe("PREVIEW 3 (nothing written)");
    expect((await counts(db.pool)).charge).toBe(0);
    const first = await cli("charge", file, "--commit", "--as", "test run");
    expect(first.out.trimEnd().split("\n").at(-1)).toBe("IMPORTED 3");
    expect((await counts(db.pool)).charge).toBe(3);
    const audit = (await db.pool.query("SELECT count(*)::int AS n FROM spend.audit WHERE actor = 'test run' AND action = 'import'")).rows[0].n;
    expect(audit).toBe(3);
    const second = await cli("charge", file, "--commit");
    expect(second.out).toContain("3 rows: 0 new, 3 same, 0 changed, 0 error");
    expect(second.out.trimEnd().split("\n").at(-1)).toBe("IMPORTED 0");
    const after = await counts(db.pool);
    expect(after.charge).toBe(3);
    expect(after.audit).toBe(3 + 0);
  });

  it("bifrost and token-ledger files go in as usage days; an empty Bifrost log says so", async () => {
    const bifrost = await cli("bifrost", fileURLToPath(fixture("bifrost-logs.json")), "--commit");
    expect(bifrost.out).toContain("3 rows: 3 new, 0 same, 0 changed, 0 error; 1 log lines skipped");
    expect(bifrost.out.trimEnd().split("\n").at(-1)).toBe("IMPORTED 3");
    const ledger = await cli("token-ledger", fileURLToPath(fixture("token-ledger-rows.json")));
    expect(ledger.out.trimEnd().split("\n").at(-1)).toBe("PREVIEW 3 (nothing written)");
    const empty = await cli("bifrost", fileURLToPath(fixture("bifrost-empty.json")));
    expect(empty.out).toContain("Bifrost: no requests in this file");
    expect(empty.out.trimEnd().split("\n").at(-1)).toBe("PREVIEW 0 (nothing written)");
    const billed = (await db.pool.query("SELECT count(*)::int AS n FROM spend.charge WHERE source = 'usage'")).rows[0].n;
    expect(billed).toBe(2);
  });

  it("token-ledger-hours: one machine's hours, previewed, then committed, then the same", async () => {
    const file = fileURLToPath(fixture("waste-hours.json"));
    const preview = await cli("token-ledger-hours", file);
    expect(preview.code).toBe(0);
    expect(preview.out).toContain("laptop-test 2026-11-14T08:30:00.000Z .. 2026-11-14T11:30:00.000Z: 8 rows, $12.33 at list price");
    expect(preview.out).toContain("hours: 4 added, 0 replaced, 0 same, 0 kept");
    expect(preview.out.trimEnd().split("\n").at(-1)).toBe("PREVIEW 4 (nothing written)");
    expect((await counts(db.pool)).waste_hour).toBe(0);
    const commit = await cli("token-ledger-hours", file, "--commit", "--as", "spend feed");
    expect(commit.out.trimEnd().split("\n").at(-1)).toBe("IMPORTED 4");
    expect((await counts(db.pool)).waste_hour).toBe(8);
    const again = await cli("token-ledger-hours", file, "--commit");
    expect(again.out).toContain("hours: 0 added, 0 replaced, 3 same, 1 kept");
    expect(again.out.trimEnd().split("\n").at(-1)).toBe("IMPORTED 0");
    const notJson = await cli("token-ledger-hours", fileURLToPath(fixture("charges.csv")));
    expect(notJson.code).toBe(1);
  });

  it("refuses a file with a bad row, writing nothing, and says how to call it", async () => {
    const before = await counts(db.pool);
    const bad = await cli("commitment", fileURLToPath(fixture("charges.csv")), "--commit");
    expect(bad.code).toBe(1);
    expect(bad.out).toMatch(/REFUSED 3 rows have an error; nothing was written/);
    expect(await counts(db.pool)).toEqual(before);
    const usage = await cli("invoice", "x.csv");
    expect(usage.code).toBe(2);
    expect(usage.err).toMatch(/^usage: import\.mjs/);
    const missing = await cli("charge", "/nonexistent/spend.csv");
    expect(missing.code).toBe(1);
    expect(missing.err).toMatch(/no such file/);
  });
});
