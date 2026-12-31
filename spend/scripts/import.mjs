#!/usr/bin/env node
// Imports a file into the spend ledger on DATABASE_URL, the same way the page's Import does: a preview first, which
// writes nothing, then --commit, which writes every row or none and is audited. The block's settings come from the
// environment (SPEND_*), so on a box run it with the box's env file loaded.
//
//   node spend/scripts/import.mjs <commitment|charge|usage_day|bifrost|token-ledger> <file> [--commit] [--as <name>]
//   node spend/scripts/import.mjs token-ledger-hours <file> [--commit] [--as <name>]
//   node spend/scripts/import.mjs seat-limits <file> [--commit] [--as <name>]
//
// token-ledger-hours is one machine's hour rows ({machine, at, from, to, rows}, from the spend feed): every hour the
// file covers whole replaces that machine's stored rows for it, and its summary says how many hours were added,
// replaced, the same or kept.
//
// seat-limits is one machine's plan-limits file ({machine, written_at, seats}, limits.json): each seat's row is replaced only by a newer read.
//
// Prints the preview table, then IMPORTED n (rows written) or PREVIEW n (nothing written). Exit 0 done, 1 refused or
// failed, 2 usage.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const USAGE = "usage: import.mjs <commitment|charge|usage_day|bifrost|token-ledger|token-ledger-hours|seat-limits> <file> [--commit] [--as <name>]";
const args = process.argv.slice(2);
const commit = args.includes("--commit");
const asAt = args.indexOf("--as");
const actorName = asAt >= 0 ? args[asAt + 1] : "import script";
const positional = args.filter((a, i) => !a.startsWith("--") && (asAt < 0 || i !== asAt + 1));
const [name, file] = positional;

const { IMPORTS, ImportFileError, readRows } = await import("../src/importers.ts");
const { WASTE_IMPORT } = await import("../src/waste.ts");
const { LIMITS_IMPORT } = await import("../src/limits.ts");
const { SpendError, SpendStore } = await import("../src/store.ts");
const { spendSettings } = await import("../src/settings.ts");
const { urlFx } = await import("../src/fx.ts");
const { migrateBlock, blockPool } = await import("@siso-blocks/host");

if (!name || !file || !(IMPORTS.includes(name) || name === WASTE_IMPORT || name === LIMITS_IMPORT) || (asAt >= 0 && !args[asAt + 1])) {
  console.error(USAGE);
  process.exit(2);
}
const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("DATABASE_URL is not set: the ledger's Postgres");
  process.exit(2);
}

const pg = createRequire(import.meta.url)("pg");
const pool = new pg.Pool({ connectionString: url, max: 4 });
pool.on("error", () => undefined);

/** One table row per import line: Row, Status, What, Detail; columns padded, long text cut. */
function table(result) {
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  const lines = result.rows.map((l) => [
    String(l.row), l.status, cut(l.label ?? "", 60),
    cut(l.errors ? l.errors.join("; ") : l.changes ? l.changes.map((c) => `${c.field}: ${c.from ?? "-"} -> ${c.to ?? "-"}`).join("; ") : "", 100),
  ]);
  const head = ["ROW", "STATUS", "WHAT", "DETAIL"];
  const width = head.map((h, i) => Math.max(h.length, ...lines.map((l) => l[i].length)));
  const fmt = (cells) => cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(width[i]))).join("  ").trimEnd();
  const out = [fmt(head), ...lines.map(fmt)];
  const c = result.counts;
  out.push(`${result.rows.length} rows: ${c.new} new, ${c.same} same, ${c.changed} changed, ${c.error} error` + (result.skipped ? `; ${result.skipped} log lines skipped` : ""));
  for (const note of result.notes) out.push(note);
  return out.join("\n");
}

let code = 0;
try {
  const settings = spendSettings({}, process.env);
  await migrateBlock(pool, { id: "spend", migrationsDir: fileURLToPath(new URL("../migrations", import.meta.url)), mount() {} });
  const store = new SpendStore(await blockPool(pool, "spend"), settings, settings.fxUrl ? urlFx(settings.fxUrl) : null);
  const json = () => {
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      if (error?.code === "ENOENT") throw error;
      throw new ImportFileError("the file is not valid JSON");
    }
  };
  if (name === LIMITS_IMPORT) {
    const result = await store.importLimits({ id: null, name: actorName }, json(), commit);
    const c = result.counts;
    console.log(`${result.machine}: ${result.seats} seat${result.seats === 1 ? "" : "s"}`);
    for (const note of result.notes) console.log(note);
    console.log(`seats: ${c.added} added, ${c.updated} updated, ${c.same} same, ${c.older} older (kept out)`);
    console.log(commit ? `IMPORTED ${c.added + c.updated}` : `PREVIEW ${c.added + c.updated} (nothing written)`);
  } else if (name === WASTE_IMPORT) {
    const parsed = json();
    const result = await store.importWaste({ id: null, name: actorName }, parsed, commit);
    const h = result.hours;
    const cents = (BigInt(result.value_micro) + 5_000n) / 10_000n;
    console.log(`${result.machine} ${result.from} .. ${result.to}: ${result.rows} rows, $${cents / 100n}.${String(cents % 100n).padStart(2, "0")} at list price`);
    for (const note of result.notes) console.log(note);
    console.log(`hours: ${h.added} added, ${h.replaced} replaced, ${h.same} same, ${h.kept} kept`);
    console.log(commit ? `IMPORTED ${h.added + h.replaced}` : `PREVIEW ${h.added + h.replaced} (nothing written)`);
  } else {
    const rows = readRows(readFileSync(file, "utf8"));
    const result = await store.importRows({ id: null, name: actorName }, name, rows, commit);
    console.log(table(result));
    const writes = result.counts.new + result.counts.changed;
    console.log(commit ? `IMPORTED ${writes}` : `PREVIEW ${writes} (nothing written)`);
  }
  if (store.fxError) console.error(`note: the FX source failed (${store.fxError.message}); those charges say "no rate yet" until it answers`);
} catch (error) {
  code = 1;
  if (error instanceof SpendError && error.detail && typeof error.detail === "object" && "counts" in error.detail) {
    console.log(table(error.detail));
    console.log(`REFUSED ${error.message}`);
  } else if (error instanceof SpendError || error instanceof ImportFileError) {
    console.error(`REFUSED ${error.message}`);
  } else if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
    console.error(`no such file: ${file}`);
  } else {
    console.error(`FAILED ${String(error?.message ?? error).slice(0, 300)}`);
  }
} finally {
  await pool.end().catch(() => undefined);
}
process.exit(code);
