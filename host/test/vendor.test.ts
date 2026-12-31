// host/bin/vendor.mjs on made-up releases in a temp folder (SISO_BLOCKS_FROM, no network, no database): a partner's
// repo keeps the full source of its pinned blocks in git, edits a file like any other, and an upgrade is a three-way
// merge that keeps every edit and shows a collision as a conflict, never as a silent overwrite. Every run of the tool
// sets diff.mnemonicPrefix (a partner's git may, and one partner's does), so nothing here leans on git's a/ b/ default.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TOOL = fileURLToPath(new URL("../bin/vendor.mjs", import.meta.url));
const HOME = join(fileURLToPath(new URL("../../bin/", import.meta.url)), "home.mjs");
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const lines = (n: number, tag = "") => Array.from({ length: n }, (_, i) => `line ${i + 1}${tag}`).join("\n") + "\n";

let dir = "";
let from = "";

/** A release folder <from>/<tag>/ with its tarball and SHA256SUMS, as the release repo ships them. */
function release(tag: string, files: Record<string, string>) {
  const tree = join(dir, "trees", tag);
  const all: Record<string, string> = {};
  for (const [f, body] of Object.entries(files)) {
    mkdirSync(dirname(join(tree, f)), { recursive: true });
    writeFileSync(join(tree, f), body);
    all[f] = sha(body);
  }
  chmodSync(join(tree, "alpha/bin/run.sh"), 0o755);
  writeFileSync(join(tree, "RELEASE.json"), JSON.stringify({ tag, files: all }));
  const out = join(from, tag);
  mkdirSync(out, { recursive: true });
  const name = `siso-blocks-${tag}.tar.gz`;
  execFileSync("tar", ["-czf", join(out, name), "-C", tree, "."]);
  writeFileSync(join(out, "SHA256SUMS"), `${sha(readFileSync(join(out, name)))}  ${name}\n`);
}

const MNEMONIC = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "diff.mnemonicPrefix", GIT_CONFIG_VALUE_0: "true" };

function run(root: string, ...args: string[]) {
  const r = spawnSync(process.execPath, [TOOL, ...args, "--root", root], { encoding: "utf8", env: { ...process.env, ...MNEMONIC, SISO_BLOCKS_FROM: from, SISO_BLOCKS_NPM: "0" } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const git = (root: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@invalid", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8" });

/** A partner repo pinned to v0.0.1's alpha, vendored and committed. */
function partner(name: string) {
  const root = join(dir, name);
  mkdirSync(root, { recursive: true });
  git(root, "init", "-q", "-b", "main");
  writeFileSync(join(root, "siso-blocks.json"), '{"release": "v0.0.1", "blocks": ["alpha"]}\n');
  writeFileSync(join(root, ".gitignore"), "node_modules/\ndist/\n");
  const r = run(root, "init", "v0.0.1");
  expect(r.code, r.err).toBe(0);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "vendor alpha v0.0.1");
  return root;
}

const edit = (root: string, f: string, fn: (s: string) => string) => writeFileSync(join(root, "blocks", f), fn(readFileSync(join(root, "blocks", f), "utf8")));

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "siso-blocks-vendor-test-"));
  from = join(dir, "releases");
  const v1 = {
    "alpha/src/kept.ts": lines(10),
    "alpha/src/merged.ts": lines(30),
    "alpha/src/clash.ts": lines(10),
    "alpha/src/gone.ts": "export const gone = 1;\n",
    "alpha/bin/run.sh": "#!/bin/sh\necho run\n",
    "alpha/dist/index.html": "<p>v1</p>\n",
    "alpha/dist/assets/a-1.js": "1\n",
    "beta/src/index.ts": "export const beta = 1;\n",
    "install.sh": "#!/bin/sh\n",
  };
  release("v0.0.1", v1);
  // v0.0.2 changes merged.ts near its end and clash.ts at line 5, drops gone.ts and adds new.ts.
  const v2: Record<string, string> = {
    ...v1,
    "alpha/src/merged.ts": lines(30).replace("line 28\n", "line 28 (base 0.0.2)\n"),
    "alpha/src/clash.ts": lines(10).replace("line 5\n", "line 5 (base 0.0.2)\n"),
    "alpha/src/new.ts": "export const fresh = 2;\n",
    "alpha/dist/index.html": "<p>v2</p>\n",
    "alpha/dist/assets/a-2.js": "2\n",
  };
  delete v2["alpha/src/gone.ts"];
  delete v2["alpha/dist/assets/a-1.js"];
  release("v0.0.2", v2);
  // v0.0.3 brings a vendor.mjs of its own (a stand-in that says how it was run); v0.0.4 brings this very one.
  release("v0.0.3", {
    ...v2,
    "host/bin/vendor.mjs": 'import fs from "node:fs";\nconsole.log(`handed over: ${process.argv.slice(2).join(" ")} | ${process.env.SISO_BLOCKS_VENDOR_HANDOFF} | ${fs.readdirSync(process.env.SISO_BLOCKS_FROM).sort().join(",")}`);\nprocess.exit(5);\n',
  });
  release("v0.0.4", { ...v2, "host/bin/vendor.mjs": readFileSync(TOOL, "utf8") });
  // Two blocks that name each other by version, for the lock: v0.2.0 moves both, v0.3.0 gives lib a dependency that is no block.
  const pkgs = (v: string, extra: object = {}) => ({
    "alpha/bin/run.sh": "#!/bin/sh\n",
    "lib/package.json": JSON.stringify({ name: "@t/lib", version: v, ...extra }, null, 2) + "\n",
    "app/package.json": JSON.stringify({ name: "@t/app", version: v, dependencies: { "@t/lib": v } }, null, 2) + "\n",
  });
  release("v0.1.0", pkgs("0.1.0"));
  release("v0.2.0", pkgs("0.2.0"));
  release("v0.3.0", pkgs("0.3.0", { dependencies: { "left-pad": "1.3.0" } }));
});

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("a partner's own copy of the blocks (host/bin/vendor.mjs)", () => {
  it("init puts the full source of each pinned block in blocks/<id>, with the base marker, and nothing else", () => {
    const root = partner("init");
    expect(git(root, "ls-files", "blocks").trim().split("\n").sort()).toEqual([
      "blocks/RELEASE.json",
      "blocks/alpha/bin/run.sh",
      "blocks/alpha/src/clash.ts",
      "blocks/alpha/src/gone.ts",
      "blocks/alpha/src/kept.ts",
      "blocks/alpha/src/merged.ts",
    ]);
    expect(statSync(join(root, "blocks/alpha/bin/run.sh")).mode & 0o111).not.toBe(0);
    expect(JSON.parse(readFileSync(join(root, "blocks/RELEASE.json"), "utf8")).tag).toBe("v0.0.1");
    const c = run(root, "check");
    expect(c.code, c.err).toBe(0);
    expect(c.out).toContain("PASS blocks: alpha on base v0.0.1; 0 edited, 0 added, 0 removed here");
  });

  it("an edit is a plain file edit: check lists it and passes", () => {
    const root = partner("edit");
    edit(root, "alpha/src/kept.ts", (s) => s.replace("line 3\n", "line 3 (ours)\n"));
    writeFileSync(join(root, "blocks/alpha/src/ours.ts"), "export const ours = 1;\n");
    const c = run(root, "check");
    expect(c.code, c.err).toBe(0);
    expect(c.out).toContain("blocks/alpha/src/kept.ts");
    expect(c.out).toContain("1 edited, 1 added, 0 removed here");
  });

  it("an upgrade keeps every edit, takes base's changes, and merges both in one file", () => {
    const root = partner("upgrade");
    edit(root, "alpha/src/kept.ts", (s) => s.replace("line 3\n", "line 3 (ours)\n"));
    edit(root, "alpha/src/merged.ts", (s) => s.replace("line 2\n", "line 2 (ours)\n"));
    writeFileSync(join(root, "blocks/alpha/src/ours.ts"), "export const ours = 1;\n");
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "our edits");
    const u = run(root, "upgrade", "v0.0.2");
    expect(u.code, u.out + u.err).toBe(0);
    expect(u.out).toContain("conflicts: 0");
    const read = (f: string) => readFileSync(join(root, "blocks", f), "utf8");
    expect(read("alpha/src/kept.ts")).toContain("line 3 (ours)");
    expect(read("alpha/src/merged.ts")).toContain("line 2 (ours)");
    expect(read("alpha/src/merged.ts")).toContain("line 28 (base 0.0.2)");
    expect(read("alpha/src/clash.ts")).toContain("line 5 (base 0.0.2)");
    expect(read("alpha/src/new.ts")).toBe("export const fresh = 2;\n");
    expect(read("alpha/src/ours.ts")).toBe("export const ours = 1;\n");
    expect(existsSync(join(root, "blocks/alpha/src/gone.ts"))).toBe(false);
    expect(existsSync(join(root, "blocks/beta"))).toBe(false);
    expect(statSync(join(root, "blocks/alpha/bin/run.sh")).mode & 0o111).not.toBe(0);
    expect(readFileSync(join(root, "siso-blocks.json"), "utf8")).toBe('{"release": "v0.0.2", "blocks": ["alpha"]}\n');
    const c = run(root, "check");
    expect(c.code, c.err).toBe(0);
    expect(c.out).toContain("on base v0.0.2; 2 edited, 1 added, 0 removed here");
  });

  it("an edit that collides with base's change is a conflict: both sides in the file, listed, and check fails", () => {
    const root = partner("conflict");
    edit(root, "alpha/src/clash.ts", (s) => s.replace("line 5\n", "line 5 (ours)\n"));
    edit(root, "alpha/src/kept.ts", (s) => s.replace("line 3\n", "line 3 (ours)\n"));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "our edits");
    const u = run(root, "upgrade", "v0.0.2");
    expect(u.code, u.out + u.err).toBe(3);
    expect(u.out).toContain("CONFLICTS 1");
    const clash = readFileSync(join(root, "blocks/alpha/src/clash.ts"), "utf8");
    expect(clash).toContain("<<<<<<< yours\nline 5 (ours)\n||||||| v0.0.1\nline 5\n=======\nline 5 (base 0.0.2)\n>>>>>>> v0.0.2\n");
    expect(readFileSync(join(root, "blocks/alpha/src/kept.ts"), "utf8")).toContain("line 3 (ours)");
    expect(readFileSync(join(root, "blocks/CONFLICTS.md"), "utf8")).toContain("`blocks/alpha/src/clash.ts` (content)");
    const c = run(root, "check");
    expect(c.code).toBe(1);
    expect(c.err).toContain("blocks/alpha/src/clash.ts: an unresolved conflict");
    expect(c.err).toContain("blocks/CONFLICTS.md");
    // Resolved by hand: the file keeps both changes, the list goes, check passes.
    writeFileSync(join(root, "blocks/alpha/src/clash.ts"), clash.replace(/<<<<<<< yours\n[\s\S]*?>>>>>>> v0\.0\.2\n/, "line 5 (ours and base 0.0.2)\n"));
    rmSync(join(root, "blocks/CONFLICTS.md"));
    expect(run(root, "check").code).toBe(0);
  });

  it("an edit to a file base deletes is kept and shown as a conflict", () => {
    const root = partner("modify-delete");
    edit(root, "alpha/src/gone.ts", (s) => `${s}export const still = 1;\n`);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "keep gone.ts");
    const u = run(root, "upgrade", "v0.0.2");
    expect(u.code, u.out + u.err).toBe(3);
    expect(readFileSync(join(root, "blocks/alpha/src/gone.ts"), "utf8")).toContain("export const still = 1;");
    expect(readFileSync(join(root, "blocks/CONFLICTS.md"), "utf8")).toContain("`blocks/alpha/src/gone.ts` (modify/delete)");
  });

  // bin/home.mjs stays with the releases' maker, so a partner's copy of this file has nothing to run here.
  it.skipIf(!existsSync(HOME))("a change that came home gives way to the release's own version; one changed since then merges, and nothing else is lost", () => {
    const root = partner("home");
    edit(root, "alpha/src/kept.ts", (s) => s.replace("line 3\n", "line 3 (ours)\n"));
    edit(root, "alpha/src/clash.ts", (s) => s.replace("line 5\n", "line 5 (ours)\n"));
    edit(root, "alpha/src/merged.ts", (s) => s.replace("line 2\n", "line 2 (ours)\n"));
    writeFileSync(join(root, "blocks/alpha/src/ours.ts"), "export const ours = 1;\n");
    mkdirSync(join(root, "blocks/alpha/kit"));
    renameSync(join(root, "blocks/alpha/src/gone.ts"), join(root, "blocks/alpha/kit/gone.ts"));
    // The home side: the tool beside its own list, told of three files by name.
    const home = join(dir, "home/bin/home.mjs"), base = join(dir, "home/base");
    mkdirSync(dirname(home), { recursive: true });
    copyFileSync(HOME, home);
    mkdirSync(base);
    execFileSync("tar", ["-xzf", join(from, "v0.0.1/siso-blocks-v0.0.1.tar.gz"), "-C", base]);
    execFileSync(process.execPath, [home, join(root, "blocks"), base, "alpha/src/kept.ts", "alpha/src/clash.ts", "alpha/src/merged.ts", "alpha/src/ours.ts"]);
    const sums = readFileSync(join(dir, "home/home.sums"), "utf8");
    expect(sums).toContain(`${sha("export const ours = 1;\n")}  -\n`);
    expect(sums).toContain("  alpha/src/clash.ts\n");
    expect(sums).not.toContain("(ours)");
    // The release has each of them, clash.ts and ours.ts in words of its own.
    release("v0.0.5", {
      "alpha/src/kept.ts": lines(10).replace("line 3\n", "line 3 (ours)\n"),
      "alpha/src/merged.ts": lines(30).replace("line 2\n", "line 2 (ours)\n").replace("line 28\n", "line 28 (base)\n"),
      "alpha/src/clash.ts": lines(10).replace("line 5\n", "line 5 (told better)\n"),
      "alpha/src/ours.ts": "export const ours = 2;\n",
      "alpha/src/gone.ts": "export const gone = 1;\n",
      "alpha/bin/run.sh": "#!/bin/sh\necho run\n",
      "home.sums": sums,
    });
    // After the list was written they went on with one of the files.
    edit(root, "alpha/src/merged.ts", (s) => s.replace("line 15\n", "line 15 (since)\n"));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "our edits");
    const u = run(root, "upgrade", "v0.0.5");
    expect(u.code, u.out + u.err).toBe(0);
    expect(u.out).toContain("conflicts: 0");
    expect(u.out).toContain("your changes that are in v0.0.5 itself now, so its version is used: 3");
    const read = (f: string) => readFileSync(join(root, "blocks", f), "utf8");
    expect(read("alpha/src/kept.ts")).toContain("line 3 (ours)");
    expect(read("alpha/src/clash.ts")).toContain("line 5 (told better)");
    expect(read("alpha/src/clash.ts")).not.toContain("(ours)");
    expect(read("alpha/src/ours.ts")).toBe("export const ours = 2;\n");
    for (const said of ["line 2 (ours)", "line 15 (since)", "line 28 (base)"]) expect(read("alpha/src/merged.ts")).toContain(said);
    // A folder of their own name is theirs until it is written down too.
    expect(read("alpha/kit/gone.ts")).toBe("export const gone = 1;\n");
    const c = run(root, "check");
    expect(c.code, c.err).toBe(0);
  });

  it("the report names a setting that moved while nobody had set it, and what the release asks of the partner's own code", () => {
    const root = partner("moved");
    const src = (name: string, lang: string) => `const v = (n: string, d: string) => process.env[n] ?? d;\nexport const a = v("ALPHA_PREFIX", "${name}"), b = process.env.ALPHA_LANG || "${lang}", c = v("ALPHA_SAME", "same");\n`;
    const files = { "alpha/bin/run.sh": "#!/bin/sh\n", "moved.txt": "# notes\nv0.0.5  An old one.\nv0.0.7  Say where you are.\n" };
    release("v0.0.6", { ...files, "alpha/src/set.ts": src("old", "vi") });
    release("v0.0.7", { ...files, "alpha/src/set.ts": src("new", "en") });
    expect(run(root, "upgrade", "v0.0.6").code).toBe(0);
    writeFileSync(join(root, "settings.ts"), 'export const ours = { ALPHA_PREFIX: "ours" };\n');
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "on 0.0.6");
    const u = run(root, "upgrade", "v0.0.7");
    expect(u.code, u.out + u.err).toBe(0);
    expect(u.out).toContain('ALPHA_PREFIX: was "old", is "new" (you name it in settings.ts)');
    expect(u.out).toContain('ALPHA_LANG: was "vi", is "en" (not named in your code: set it to "vi" to keep what you have)');
    expect(u.out).not.toContain("ALPHA_SAME");
    expect(u.out).toContain("for your own code to answer: 1\n  - Say where you are.");
  });

  it("a database step that lies here has run: an upgrade never changes it, and says when the release has other SQL in it", () => {
    const root = partner("steps"), step = (f: string) => readFileSync(join(root, "blocks/alpha/migrations", f), "utf8"), notes = { "alpha/bin/run.sh": "#!/bin/sh\n" };
    release("v0.0.8", { ...notes, "alpha/migrations/0001_a.sql": "-- Old words.\nCREATE TABLE a (id int);\n", "alpha/migrations/0002_b.sql": "CREATE TABLE b (id int);\n", "alpha/migrations/0003_c.sql": "CREATE TABLE c (id int);\n" });
    expect(run(root, "upgrade", "v0.0.8").code).toBe(0);
    const ours = "-- Our own step.\nCREATE TABLE room (id int);\n";
    writeFileSync(join(root, "blocks/alpha/migrations/0004_room.sql"), ours);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "a step of our own");
    release("v0.0.9", { ...notes, "alpha/migrations/0001_a.sql": "-- New words.\nCREATE TABLE a (id int);\n", "alpha/migrations/0002_b.sql": "CREATE TABLE b (id bigint);\n",
      "alpha/migrations/0004_room.sql": "-- The same step, come home.\nCREATE TABLE room (id int);\n", "alpha/migrations/0005_new.sql": "CREATE TABLE d (id int);\n",
      "home.sums": `${createHash("sha256").update(ours).digest("hex")}  alpha/migrations/0004_room.sql\n` });
    const u = run(root, "upgrade", "v0.0.9");
    expect(u.code, u.out + u.err).toBe(0);
    expect([step("0001_a.sql"), step("0002_b.sql"), step("0003_c.sql"), step("0004_room.sql")]).toEqual(["-- Old words.\nCREATE TABLE a (id int);\n", "CREATE TABLE b (id int);\n", "CREATE TABLE c (id int);\n", ours]);
    expect(step("0005_new.sql")).toBe("CREATE TABLE d (id int);\n");
    expect(u.out).toContain("for your own code to answer: 1\n  - blocks/alpha/migrations/0002_b.sql has run here and stays as it is, but v0.0.9 has other SQL in it");
    expect(run(root, "check").code).toBe(0);
  });

  it("diff gives the partner's edits as one patch from the release root, with an origin line", () => {
    const root = partner("diff");
    edit(root, "alpha/src/kept.ts", (s) => s.replace("line 3\n", "line 3 (ours)\n"));
    const d = run(root, "diff");
    expect(d.code, d.err).toBe(0);
    expect(d.out).toContain("--- a/alpha/src/kept.ts\n+++ b/alpha/src/kept.ts");
    expect(d.out).toContain("+line 3 (ours)");
    expect(d.err).toContain("Origin: ");
    expect(d.err).toContain("blocks/alpha/src/kept.ts");
  });

  it("diff refuses keys, emails, phones, IBANs and private addresses with file and line on old pins (siso-blocks.json)", () => {
    const root = partner("diff-leaks");
    const key = `gh${"p_"}${"a1B2".repeat(9)}`;
    const cases: [string, string][] = [
      [`const k = "${key}";\n`, "holds a key"],
      ["// contact nilo@inbox.local\n", "email address"],
      ["// call +44 113 496 0000\n", "phone number"],
      ["// GB29 NWBK 6016 1331 9268 19\n", "bank account"],
      ["// host 192.168.10.42\n", "private address"],
      ["// host db.internal\n", "private address"],
    ];
    for (const [bad, label] of cases) {
      writeFileSync(join(root, "blocks/alpha/src/kept.ts"), `${lines(10)}${bad}`);
      const d = run(root, "diff");
      expect(d.code, bad).toBe(1);
      expect(d.out, bad).toBe("");
      expect(d.err, bad).toContain("alpha/src/kept.ts:11");
      expect(d.err, bad).toContain(label);
      expect(d.err, bad).not.toContain(key);
    }
  });

  it("built files the partner's .gitignore covers are its build's: never written, never merged, never counted removed", () => {
    const root = partner("ignored");
    expect(existsSync(join(root, "blocks/alpha/dist"))).toBe(false);
    // An older tool wrote v0.0.1's build in; the partner's build added a file of its own.
    mkdirSync(join(root, "blocks/alpha/dist/assets"), { recursive: true });
    writeFileSync(join(root, "blocks/alpha/dist/index.html"), "<p>v1</p>\n");
    writeFileSync(join(root, "blocks/alpha/dist/assets/a-1.js"), "1\n");
    writeFileSync(join(root, "blocks/alpha/dist/own.js"), "built here\n");
    expect(run(root, "check").out).toContain("0 edited, 0 added, 0 removed here");
    const u = run(root, "upgrade", "v0.0.2");
    expect(u.code, u.out + u.err).toBe(0);
    expect(u.out).toContain("- conflicts: 0");
    expect(u.out).toContain("- left to your build (your .gitignore covers them): 3 file(s) under blocks/alpha/dist/; 2 stale copy(ies) of v0.0.1's build removed");
    expect(existsSync(join(root, "blocks/alpha/dist/index.html"))).toBe(false);
    expect(existsSync(join(root, "blocks/alpha/dist/assets/a-1.js"))).toBe(false);
    expect(existsSync(join(root, "blocks/alpha/dist/assets/a-2.js"))).toBe(false);
    expect(readFileSync(join(root, "blocks/alpha/dist/own.js"), "utf8")).toBe("built here\n");
    const c = run(root, "check");
    expect(c.code, c.err).toBe(0);
    expect(c.out).toContain("0 edited, 0 added, 0 removed here");
    expect(run(root, "diff").out).not.toContain("dist/");
  });

  it("an upgrade moves package-lock.json and the partner's workspaces to the new block versions, so npm ci installs", () => {
    const root = join(dir, "lock");
    mkdirSync(join(root, "apps/api"), { recursive: true });
    git(root, "init", "-q", "-b", "main");
    writeFileSync(join(root, ".gitignore"), "node_modules/\n");
    writeFileSync(join(root, "siso-blocks.json"), '{"release": "v0.1.0", "blocks": ["lib", "app"]}\n');
    expect(run(root, "init", "v0.1.0").code).toBe(0);
    const json = (f: string) => JSON.parse(readFileSync(join(root, f), "utf8"));
    const put = (f: string, v: object) => writeFileSync(join(root, f), JSON.stringify(v, null, 2) + "\n");
    const api = { name: "api", private: true, dependencies: { "@t/app": "0.1.0", "@t/lib": "^0.1.0" } };
    put("package.json", { name: "partner", private: true, workspaces: ["blocks/lib", "blocks/app", "blocks/desk", "apps/api"] });
    put("apps/api/package.json", api);
    // A block of the partner's own, beside the pinned ones, builds on one of them.
    mkdirSync(join(root, "blocks/desk"));
    put("blocks/desk/package.json", { name: "@p/desk", version: "1.0.0", private: true, dependencies: { "@t/lib": "0.1.0" } });
    put("package-lock.json", {
      name: "partner", lockfileVersion: 3, requires: true,
      packages: {
        "": { name: "partner", workspaces: ["blocks/lib", "blocks/app", "blocks/desk", "apps/api"] },
        "apps/api": { name: "api", dependencies: api.dependencies },
        "blocks/app": { name: "@t/app", version: "0.1.0", dependencies: { "@t/lib": "0.1.0" } },
        "blocks/desk": { name: "@p/desk", version: "1.0.0", dependencies: { "@t/lib": "0.1.0" } },
        "blocks/lib": { name: "@t/lib", version: "0.1.0" },
        "node_modules/@p/desk": { resolved: "blocks/desk", link: true },
        "node_modules/@t/app": { resolved: "blocks/app", link: true },
        "node_modules/@t/lib": { resolved: "blocks/lib", link: true },
        "node_modules/api": { resolved: "apps/api", link: true },
      },
    });
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "partner on v0.1.0");
    expect(run(root, "lock", "--check").out).toContain("PASS lock");

    const u = run(root, "upgrade", "v0.2.0");
    expect(u.code, u.out + u.err).toBe(0);
    expect(u.out).toContain("- versions moved to match: 9");
    expect(u.out).toContain("apps/api/package.json: @t/lib ^0.1.0 -> ^0.2.0");
    expect(u.out).toMatch(/review and commit blocks, siso-blocks\.json, apps\/api\/package\.json, blocks\/desk\/package\.json, package-lock\.json$/m);
    expect(json("apps/api/package.json").dependencies).toEqual({ "@t/app": "0.2.0", "@t/lib": "^0.2.0" });
    const lock = json("package-lock.json").packages;
    expect(lock["apps/api"].dependencies).toEqual({ "@t/app": "0.2.0", "@t/lib": "^0.2.0" });
    expect(lock["blocks/app"]).toEqual({ name: "@t/app", version: "0.2.0", dependencies: { "@t/lib": "0.2.0" } });
    expect(lock["blocks/lib"].version).toBe("0.2.0");
    expect(json("blocks/desk/package.json").dependencies).toEqual({ "@t/lib": "0.2.0" });
    expect(lock["blocks/desk"]).toEqual({ name: "@p/desk", version: "1.0.0", dependencies: { "@t/lib": "0.2.0" } });
    expect(run(root, "lock", "--check").code).toBe(0);
    // npm agrees: a clean install reads the lock as in step (offline: nothing here comes from a registry).
    const ci = spawnSync("npm", ["ci", "--dry-run", "--ignore-scripts", "--offline", "--no-audit", "--no-fund"], { cwd: root, encoding: "utf8" });
    expect(ci.status, ci.stdout + ci.stderr).toBe(0);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "v0.2.0");

    // A dependency that is no block needs npm to resolve it: with npm off, the upgrade says the command and fails.
    const n = run(root, "upgrade", "v0.3.0");
    expect(n.code).toBe(1);
    expect(n.out).toContain("- versions moved to match: not done:");
    expect(n.err).toContain("npm install --package-lock-only");
    expect(n.err).toContain("blocks/lib/package.json dependencies");
  });

  it("a release that brings a different vendor.mjs lands its own upgrade, on the tarballs already checked", () => {
    const root = partner("handoff");
    const u = run(root, "upgrade", "v0.0.3");
    expect(u.code, u.out + u.err).toBe(5);
    expect(u.out).toContain("upgrade: v0.0.3 brings its own host/bin/vendor.mjs; it lands the upgrade");
    expect(u.out).toContain(`handed over: upgrade v0.0.3 --root ${root} | v0.0.3 | v0.0.1,v0.0.3`);
    expect(JSON.parse(readFileSync(join(root, "blocks/RELEASE.json"), "utf8")).tag).toBe("v0.0.1");
    // The same tool: no hand-over, this one merges.
    const same = run(root, "upgrade", "v0.0.4");
    expect(same.code, same.out + same.err).toBe(0);
    expect(same.out).not.toContain("brings its own");
    expect(same.out).toContain("SISO base v0.0.1 -> v0.0.4 for alpha.");
  });

  it("a release whose tarball does not match SHA256SUMS is refused", () => {
    const root = join(dir, "bad");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "siso-blocks.json"), '{"release": "v0.0.9", "blocks": ["alpha"]}\n');
    mkdirSync(join(from, "v0.0.9"), { recursive: true });
    writeFileSync(join(from, "v0.0.9", "siso-blocks-v0.0.9.tar.gz"), "not a tarball");
    writeFileSync(join(from, "v0.0.9", "SHA256SUMS"), `${"0".repeat(64)}  siso-blocks-v0.0.9.tar.gz\n`);
    const r = run(root, "init", "v0.0.9");
    expect(r.code).toBe(1);
    expect(r.err).toContain("does not match SHA256SUMS");
    expect(existsSync(join(root, "blocks"))).toBe(false);
  });
});

it('answers alone: a house may keep this one file and nothing beside it', () => {
  const root = mkdtempSync(join(tmpdir(), 'vendor-alone-'))
  try {
    mkdirSync(join(root, 'blocks/host/bin'), { recursive: true })
    copyFileSync(TOOL, join(root, 'blocks/host/bin/vendor.mjs'))
    const run = spawnSync(process.execPath, [join(root, 'blocks/host/bin/vendor.mjs'), 'check'], { cwd: root, encoding: 'utf8' })
    expect(run.stderr).not.toMatch(/ERR_MODULE_NOT_FOUND/)
    expect(run.stderr).toMatch(/^FAIL /m)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
