// The block's architecture, as a test: three rules the README stated in prose, now checked on every run. Each failure
// names the file, the import and the fix, so the next change fixes the cause instead of working around it.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SRC = new URL("../src/", import.meta.url);
const PKG = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { dependencies: Record<string, string> };
/** The files allowed to touch the disk or the process: everything else is pure, so a driver or a test runs it with no folder. */
const IMPURE = new Set(["read.ts", "settings.ts", "server.ts"]);

const imports = (file: string): string[] =>
  [...readFileSync(new URL(file, SRC), "utf8").matchAll(/(?:^|\n)\s*(?:import|export)\b[^"'\n]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)].map((m) => (m[1] ?? m[2])!);
const files = readdirSync(SRC).filter((f) => f.endsWith(".ts"));

function problems(): string[] {
  const out: string[] = [];
  for (const file of files) {
    for (const spec of imports(file)) {
      if (spec.startsWith("./")) continue;
      if (spec.startsWith("../")) out.push(`src/${file} imports "${spec}": a block imports nothing outside its own src/ and the blocks package. Copy what it needs into src/ (as the run view was lifted from apps/projects) instead.`);
      else if (spec.startsWith("node:")) {
        if (!IMPURE.has(file)) out.push(`src/${file} imports "${spec}": only ${[...IMPURE].join(", ")} touch the disk or the process. Read the value in read.ts or settings.ts and pass it in instead.`);
      } else {
        const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]!;
        if (!(name in PKG.dependencies)) out.push(`src/${file} imports "${spec}": atlas depends only on ${Object.keys(PKG.dependencies).join(" and ")} (package.json). Use those or the platform instead, or add it to package.json with the reason in the commit.`);
      }
    }
  }
  for (const file of files) {
    const text = readFileSync(new URL(file, SRC), "utf8");
    for (const call of text.match(/\b(writeFile|appendFile|mkdir|rmSync|rm|unlink|rename|createWriteStream|copyFile|truncate)(Sync)?\s*\(/g) ?? [])
      out.push(`src/${file} calls ${call.replace(/\s*\($/, "")}: the block only reads the house's folder; the house keeps it. Draw from what read.ts reads instead.`);
  }
  return out;
}

describe("the block's boundaries", () => {
  it("finds the imports it checks", () => {
    expect(files).toContain("view.ts");
    expect(imports("read.ts")).toContain("node:fs");
  });

  it("imports nothing outside the block, only its declared packages, touches the disk only in read, settings and server, and never writes", () => {
    expect(problems()).toEqual([]);
  });
});
