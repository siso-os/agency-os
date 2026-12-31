import { readFileSync } from "node:fs";
import { objects, compareObjects } from "./object-compare.ts";
import { postgres } from "./pg-compare.ts";
import { textReport, type Row, type Transform } from "./snapshot.ts";
import type { Policy } from "./invariants.ts";

type Input = { database: string; objects?: string };
type Rule = { table: string; keyPredicate: Row; changedFields: string[]; expectedTransform: Row };
type Config = { kind: "postgres" | "sqlite" | "objects"; before: Input; after: Input; policy?: Policy; allow?: Rule[] };

async function compare(config: Config) {
  const { kind, before, after, policy, allow } = config;
  if (kind === "objects") {
    const issues = compareObjects(await objects(before.objects!), await objects(after.objects!));
    return { ok: !issues.length, issues };
  }
  if (kind !== "postgres" && kind !== "sqlite") throw Error("STORE_KIND");
  async function read(input: Input) {
    const blobs = input.objects ? await objects(input.objects) : undefined;
    return kind === "postgres" ? postgres(input.database, blobs) : (await import("./sqlite-compare.ts")).sqlite(input.database, blobs);
  }
  const rules: Transform[] = (allow ?? []).map(rule => ({
    table: rule.table, changedFields: rule.changedFields,
    keyPredicate: key => Object.keys(key).length === Object.keys(rule.keyPredicate).length &&
      Object.entries(key).every(([k, v]) => v.type === rule.keyPredicate[k]?.type && v.value === rule.keyPredicate[k]?.value),
    expectedTransform: () => rule.expectedTransform,
  }));
  return (await read(before)).compare(await read(after), policy, rules);
}
try {
  const [config, format, extra] = process.argv.slice(2);
  if (!config || extra || (format && format !== "--text" && format !== "--json")) throw Error("INVALID_ARGUMENT");
  const report = await compare(JSON.parse(readFileSync(config, "utf8")));
  console.log(format === "--text" ? textReport(report) : JSON.stringify(report));
  if (!report.ok) process.exitCode = 1;
} catch {
  console.error(JSON.stringify({ ok: false, issues: [{ category: "comparison-refused" }] }));
  process.exitCode = 1;
}
