// A block's tests write nothing outside the block (host/test/scratch-paths.ts; the rule is in ../../README.md, "Work on
// the blocks"). Fails on a relative path in any block's test file that climbs out of its block to a place the tree does
// not hold: scratch belongs in the system's temp folder.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { scratchPaths } from "./scratch-paths.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

describe("the blocks' tests keep their scratch inside their block", () => {
  // A partner's copy holds the blocks it pins and not their neighbours, so a path to a neighbour leads nowhere there.
  it.skipIf(!existsSync(join(ROOT, "install.sh")))("no relative path in a block's tests climbs out of the block to an untracked place", () => {
    expect(scratchPaths(ROOT)).toEqual([]);
  });

  // A release folder has no git: the tree is the files on disk, and the folder itself is a place it holds (the release
  // stages the package without git and runs this test there; v0.1.25's first run stopped on "../.. -> .").
  const release = mkdtempSync(join(tmpdir(), "blocks-scratch-paths-"));
  afterAll(() => rmSync(release, { recursive: true, force: true }));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(release, path)), { recursive: true });
    writeFileSync(join(release, path), text);
  };
  it("in a release folder (no git): the package root and its files pass, a write beside them fails", () => {
    put("b/package.json", "{}");
    // Built from parts, so this file holds no such path itself (the first test scans it).
    const up = (n: number, rest = "") => [...Array(n).fill(".."), ...(rest ? [rest] : [])].join("/");
    put("a/test/x.test.ts", [
      `const ROOT = new URL("${up(2)}", import.meta.url);`,
      `const sibling = "${up(2, "b/package.json")}";`,
      `const own = "${up(1, "fixtures/one.json")}";`,
      `const scratch = "${up(2, "node_modules/.cache/a")}";`,
    ].join("\n"));
    expect(scratchPaths(release)).toEqual([`a/test/x.test.ts:4: ${up(2, "node_modules/.cache/a")} -> node_modules/.cache/a`]);
  });

  // A partner's copy: the blocks it pins under blocks/ in its own git repo, with the release's RELEASE.json beside them.
  const partner = mkdtempSync(join(tmpdir(), "blocks-scratch-paths-partner-"));
  afterAll(() => rmSync(partner, { recursive: true, force: true }));
  it("in a partner's copy: a file the release lists and a path out of the copy pass, a write in the copy fails", () => {
    const at = (path: string, text: string) => {
      mkdirSync(dirname(join(partner, path)), { recursive: true });
      writeFileSync(join(partner, path), text);
    };
    const up = (n: number, rest = "") => [...Array(n).fill(".."), ...(rest ? [rest] : [])].join("/");
    at("blocks/RELEASE.json", JSON.stringify({ tag: "v0.0.1", files: { "a/test/x.test.ts": "", "people/src/page.ts": "" } }));
    at("blocks/a/test/x.test.ts", [
      `const people = "${up(2, "people/src/page.ts")}";`,
      `const monorepo = "${up(3, "ui/bin/pagecheck.js")}";`,
      `const scratch = "${up(2, "out/a.json")}";`,
    ].join("\n"));
    execFileSync("git", ["init", "-q"], { cwd: partner });
    execFileSync("git", ["add", "-A"], { cwd: partner });
    expect(scratchPaths(join(partner, "blocks"))).toEqual([`a/test/x.test.ts:3: ${up(2, "out/a.json")} -> blocks/out/a.json`]);
  });
});
