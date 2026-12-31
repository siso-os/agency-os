import { readFileSync } from "node:fs";
import { Hold } from "./ledger.ts";
import { canonical, pgPlan } from "./pg-plan.ts";

try {
  const args = process.argv.slice(2);
  const dry = args.includes("--dry-run");
  const [command, path, extra] = args.filter(arg => arg !== "--dry-run");
  const mode = dry && !path ? "plan" : command;
  if (extra || (mode !== "plan" && mode !== "verify-ledger" && mode !== "apply")) throw new Hold("INVALID_COMMAND");
  const config = JSON.parse(readFileSync(path ?? command!, "utf8"));
  console.log(canonical(await pgPlan(config, dry && mode === "apply" ? "plan" : mode)));
} catch (err) {
  console.error(JSON.stringify({ hold: err instanceof Hold ? err.message : "PLAN_REFUSED" }));
  process.exitCode = 1;
}
