// Every block's server entry loads in plain Node, as a host loads it: Node's own type stripping, no bundler. Vitest
// transforms TypeScript itself, so a block's suite can pass while Node refuses the file (v0.1.10: a constructor
// parameter property in paperclip/src/server.ts stopped the box's migrations; ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX).
// tsconfig.json's erasableSyntaxOnly catches the same at typecheck; this proves the load itself.
import { execFileSync } from "node:child_process";
import { readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const entries = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(root, d.name, "src", "server.ts")))
  .map((d) => d.name);
// Node 22.18+ strips types by default; from 22.6 it needs the flag (package.json engines: >=22.6).
const flags = (process.features as { typescript?: string | false }).typescript ? [] : ["--experimental-strip-types"];

describe("every block's server entry loads in plain Node", () => {
  it("finds the blocks", () => {
    // A partner's checkout holds only the blocks it pins (often no paperclip): there, any one entry is enough.
    if (!existsSync(join(root, "paperclip"))) {
      expect(entries.length).toBeGreaterThanOrEqual(1);
      return;
    }
    expect(entries).toContain("paperclip");
    expect(entries.length).toBeGreaterThanOrEqual(5);
  });
  for (const block of entries) {
    it(`${block}/src/server.ts`, () => {
      const url = pathToFileURL(join(root, block, "src", "server.ts")).href;
      let err = "";
      try {
        execFileSync(process.execPath, [...flags, "--no-warnings", "--input-type=module", "-e", "await import(process.argv[1])", url], {
          cwd: root,
          stdio: ["ignore", "ignore", "pipe"],
          timeout: 30_000,
        });
      } catch (e) {
        err = String((e as { stderr?: Buffer }).stderr ?? e).split("\n").filter((l) => /Error|ERR_/.test(l)).slice(0, 3).join("\n");
      }
      expect(err).toBe("");
    });
  }
});
