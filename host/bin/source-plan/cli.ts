import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { canonical } from "../../../bin/upgrade-contracts/canonical.ts";
import { sourceReceipt } from "./source-plan.ts";

function main() {
  const { values: args } = parseArgs({
    options: {
      "dry-run": { type: "boolean" }, run: { type: "string" },
      base: { type: "string" }, installed: { type: "string" }, target: { type: "string" },
      rules: { type: "string" }, key: { type: "string" }, "vendor-report": { type: "string" },
    },
  });
  if (!args.run || !args.base || !args.installed || !args.target || !args.rules || (!args["dry-run"] && !args.key)) {
    throw Error("missing source inputs");
  }
  const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
  const result = sourceReceipt({
    run: args.run, baseTree: args.base, installedTree: args.installed, targetTree: args.target,
    ownerRules: read(args.rules), vendorReport: args["vendor-report"] ? read(args["vendor-report"]) : undefined,
  }, args.key ? readFileSync(args.key) : undefined);
  console.log(canonical(result));
  if (result.plan.unresolved.length) process.exitCode = 1;
}

try {
  main();
} catch {
  console.error("Source planning failed");
  process.exitCode = 1;
}
