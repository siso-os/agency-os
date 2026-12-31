// The static build, run as a house runs it: one command, a folder in, a site out.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FIXTURES, HOUSE } from "./helpers.ts";

const BUILD = fileURLToPath(new URL("../scripts/build.mjs", import.meta.url));
/** Scratch in the system's temp folder, removed after the run. Never beside the block: in a partner's tree the folder
 *  that holds the blocks is its blocks/, and a new folder there reads as a block. */
const OUT = join(mkdtempSync(join(tmpdir(), "atlas-")), "atlas-build-test");
const run = (...args: string[]) => spawnSync(process.execPath, [BUILD, ...args], { encoding: "utf8" });
const read = (path: string) => readFileSync(join(OUT, path), "utf8");

describe("the static build", () => {
  let line = "";
  beforeAll(() => {
    rmSync(OUT, { recursive: true, force: true });
    mkdirSync(OUT, { recursive: true });
    line = execFileSync(process.execPath, [BUILD, "--dir", HOUSE, "--out", OUT, "--base", "/atlas/", "--today", "2026-11-15"], { encoding: "utf8" });
  });
  afterAll(() => rmSync(dirname(OUT), { recursive: true, force: true }));

  it("prints one line: pages written, rows drawn, rows left out", () => {
    expect(line.trim().split("\n")).toHaveLength(1);
    expect(line).toMatch(/^atlas: 6 pages written, 42 rows drawn, 3 rows left out \(.+atlas-build-test\)\n$/);
  });

  it("writes the home page, the newest day, a page per day from the first record to today, and the assets", () => {
    expect(readdirSync(join(OUT, "run")).sort()).toEqual(["2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15", "index.html"]);
    for (const day of ["2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"]) expect(existsSync(join(OUT, "run", day, "index.html"))).toBe(true);
    expect(readdirSync(join(OUT, "assets")).sort()).toEqual(["atlas.css", "kit.css", "kit.js"]);
    expect(read("run/index.html")).toContain("Card payments for samples switched to live.");
  });

  it("links every page under its base, with each asset's hash in its URL", () => {
    const home = read("index.html");
    const hash = (name: string) => createHash("sha256").update(read(`assets/${name}`)).digest("hex").slice(0, 10);
    for (const name of ["kit.css", "atlas.css", "kit.js"]) expect(home).toContain(`/atlas/assets/${name}?v=${hash(name)}`);
    expect(home).toContain('href="/atlas/run/2026-11-14/"');
    expect(home).toContain('href="/atlas/run/"');
    expect(read("run/2026-11-14/index.html")).toContain('href="/atlas/run/2026-11-13/"');
  });

  it("draws the tokens from the folder's usage.json, and says nothing of signing in", () => {
    const day = read("run/2026-11-14/index.html");
    expect(day).toContain("<b>€0.40</b><span>billed</span>");
    expect(day).not.toMatch(/href="\/sign-in|Agency OS/);
    expect(day).toMatch(/<div class="k-nav-foot">\s*<span><\/span>/);
    expect(read("index.html")).toContain("<h1>Maple Street Tiles</h1>");
  });

  it("exits 2 with its usage line when asked wrong, and 1 when the folder is not there", () => {
    const usage = run("--dir", HOUSE);
    expect(usage.status).toBe(2);
    expect(usage.stderr).toContain("usage: build.mjs --dir <folder> --out <dir>");
    expect(run("--dir", HOUSE, "--out", OUT, "--today", "15 Nov").status).toBe(2);
    const missing = run("--dir", join(FIXTURES, "no-such-house"), "--out", OUT);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("is not there");
  });
});
