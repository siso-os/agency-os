// host/bin/vendor.mjs in white-label mode (blocks.json): the partner's copy is rendered into its own namespace, the marker is
// blocks/LOCK.json, an upgrade merges in the partner's rendered space, and a patch for the upstream is unrendered and
// tenant-guarded. Made-up releases in a temp folder (SISO_BLOCKS_FROM): no network, no database.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TOOL = fileURLToPath(new URL("../bin/vendor.mjs", import.meta.url));
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
const lines = (n: number, tag = "") => Array.from({ length: n }, (_, i) => `line ${i + 1}${tag}`).join("\n") + "\n";
// The upstream's own words, spelled in halves: this file is a block's test and must survive its own render.
const UP = "@siso" + "-blocks";
const BRAND = ["@siso" + "-blocks", "siso" + "-blocks", "demo" + "/siso-sample", "siso-os" + "/siso-", "siso-upgrade" + "/"];

let dir = "";
let from = "";

function release(tag: string, files: Record<string, string>) {
  const tree = join(dir, "trees", tag);
  const all: Record<string, string> = {};
  for (const [f, body] of Object.entries(files)) {
    mkdirSync(dirname(join(tree, f)), { recursive: true });
    writeFileSync(join(tree, f), body);
    all[f] = sha(body);
  }
  chmodSync(join(tree, "alpha/bin/run.sh"), 0o755);
  // source and commit: what a release says about where it came from, which a white-label marker never keeps
  writeFileSync(join(tree, "RELEASE.json"), JSON.stringify({ tag, source: `demo/siso-sample@abc123${tag}`, commit: "abc123", files: all }));
  const out = join(from, tag);
  mkdirSync(out, { recursive: true });
  const name = `siso-blocks-${tag}.tar.gz`;
  execFileSync("tar", ["-czf", join(out, name), "-C", tree, "."]);
  writeFileSync(join(out, "SHA256SUMS"), `${sha(readFileSync(join(out, name)))}  ${name}\n`);
}

function run(root: string, args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [TOOL, ...args, "--root", root], { encoding: "utf8", env: { ...process.env, SISO_BLOCKS_FROM: from, SISO_BLOCKS_NPM: "0", ...env } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const git = (root: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@invalid", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8" });
const read = (root: string, f: string) => readFileSync(join(root, "blocks", f), "utf8");
const edit = (root: string, f: string, fn: (s: string) => string) => writeFileSync(join(root, "blocks", f), fn(read(root, f)));
const lock = (root: string) => JSON.parse(read(root, "LOCK.json"));

const NS = { scope: "@zz-fixture", prefix: "block-", overrides: { ui: "@zz-fixture/ui-base" }, branch_prefix: "blocks/upgrade-", commit_prefix: "blocks: upgrade" };

function walkFiles(d: string, base = d, out: string[] = []) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    if (e.name === ".git") continue;
    if (e.isDirectory()) walkFiles(join(d, e.name), base, out);
    else out.push(join(d, e.name).slice(base.length + 1));
  }
  return out;
}
const brandTokensIn = (root: string) => walkFiles(join(root, "blocks")).flatMap((f) => BRAND.filter((t) => read(root, f).includes(t)).map((t) => `${f}: ${t}`));

/** A white-label partner pinned to v0.0.1's alpha, ui and the dispensary pack, vendored and committed. */
function partner(name: string, ns: object = NS, extra: object = {}) {
  const root = join(dir, name);
  mkdirSync(root, { recursive: true });
  git(root, "init", "-q", "-b", "main");
  writeFileSync(join(root, "blocks.json"), JSON.stringify({ schema_version: 2, release: "v0.0.1", namespace: ns, blocks: ["alpha", "ui", "packs"], packs: ["dispensary"], ...extra }, null, 2) + "\n");
  writeFileSync(join(root, ".gitignore"), "node_modules/\ndist/\n");
  const r = run(root, ["init", "v0.0.1"]);
  expect(r.code, r.err).toBe(0);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "vendor v0.0.1");
  return root;
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "siso-blocks-vendor-v2-test-"));
  from = join(dir, "releases");
  const pkg = (id: string, v: string, deps: Record<string, string> = {}) => JSON.stringify({ name: `${UP}/${id}`, version: v, dependencies: deps }, null, 2) + "\n";
  const v1 = {
    "alpha/package.json": pkg("alpha", "0.0.1", { [`${UP}/ui`]: "0.0.1" }),
    "alpha/src/index.ts": `import "${UP}/ui/styles.css";\nimport { ui } from "${UP}/ui";\nexport const alpha = ui;\n`,
    "alpha/src/kept.ts": lines(10),
    "alpha/src/merged.ts": `import { ui } from "${UP}/ui";\n` + lines(30),
    "alpha/src/clash.ts": `import { ui } from "${UP}/ui";\n` + lines(10),
    "alpha/bin/run.sh": "#!/bin/sh\necho run\n",
    "alpha/proof/step1.log": "someone@example.test did a thing\n",
    "ui/package.json": pkg("ui", "0.0.1"),
    "ui/src/index.ts": "export const ui = 1;\n",
    "ui/styles.css": "a { color: red; }\n",
    "beta/package.json": pkg("beta", "0.0.1"),
    "packs/README.md": "packs\n",
    "packs/dispensary/pack.json": '{"id": "dispensary"}\n',
    "packs/other/pack.json": '{"id": "other"}\n',
  };
  release("v0.0.1", v1);
  release("v0.0.2", {
    ...v1,
    "alpha/package.json": pkg("alpha", "0.0.2", { [`${UP}/ui`]: "0.0.2" }),
    "alpha/src/merged.ts": v1["alpha/src/merged.ts"].replace("line 28\n", "line 28 (base 0.0.2)\n"),
    "alpha/src/clash.ts": v1["alpha/src/clash.ts"].replace("line 5\n", `line 5 (base 0.0.2) ${UP}/ui\n`),
    "alpha/src/new.ts": `import { ui } from "${UP}/ui";\nexport const fresh = ui;\n`,
    "ui/package.json": pkg("ui", "0.0.2"),
  });
});

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("a white-label copy of the blocks (blocks.json)", () => {
  it("init renders the pinned files into the partner's scope and writes LOCK.json: both hashes, nothing about the source", () => {
    const root = partner("init");
    expect(read(root, "alpha/src/index.ts")).toBe('import "@zz-fixture/ui-base/styles.css";\nimport { ui } from "@zz-fixture/ui-base";\nexport const alpha = ui;\n');
    expect(JSON.parse(read(root, "alpha/package.json"))).toMatchObject({ name: "@zz-fixture/block-alpha", dependencies: { "@zz-fixture/ui-base": "0.0.1" } });
    const l = lock(root);
    expect(l).toMatchObject({ schema_version: 2, tag: "v0.0.1", namespace: NS, blocks: ["alpha", "ui", "packs"] });
    expect(Object.keys(l.files).sort()).toEqual([
      "alpha/bin/run.sh", "alpha/package.json", "alpha/src/clash.ts", "alpha/src/index.ts", "alpha/src/kept.ts", "alpha/src/merged.ts",
      "packs/README.md", "packs/dispensary/pack.json", "ui/package.json", "ui/src/index.ts", "ui/styles.css",
    ]); // no beta (not pinned), no packs/other, no proof log
    const f = l.files["alpha/src/index.ts"];
    expect(f.rendered_sha256).toBe(sha(read(root, "alpha/src/index.ts")));
    expect(f.upstream_sha256).not.toBe(f.rendered_sha256);
    expect(l.files["ui/styles.css"].rendered_sha256).toBe(l.files["ui/styles.css"].upstream_sha256);
    const text = readFileSync(join(root, "blocks/LOCK.json"), "utf8");
    expect(text).not.toMatch(/abc123|"source"|"commit":|siso-sample/);
    expect(existsSync(join(root, "blocks/RELEASE.json"))).toBe(false);
    expect(brandTokensIn(root)).toEqual([]);
    expect(statExec(join(root, "blocks/alpha/bin/run.sh"))).toBe(true);
  });

  it("check is offline and exact: 0 false positives on a fresh copy, then the edit, the drift ratchet and the brand guard", () => {
    const root = partner("check");
    let r = run(root, ["check"]);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toContain("PASS blocks: alpha, ui, packs on base v0.0.1; 0 edited, 0 added, 0 removed here; drift 0");
    edit(root, "alpha/src/kept.ts", (s) => s + "// ours\n");
    writeFileSync(join(root, "blocks/alpha/src/own.ts"), "export const own = 1;\n");
    r = run(root, ["check"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("1 file(s) edited here:");
    expect(r.out).toContain("drift 2");
    r = run(root, ["check", "--max-drift", "1"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("drift: 2 file(s) differ from v0.0.1");
    expect(run(root, ["check", "--max-drift", "2"]).code).toBe(0);
    // the reverse brand guard: a rendered file that names the upstream
    edit(root, "alpha/src/kept.ts", (s) => s + `import "${UP}/ui";\n`);
    r = run(root, ["check"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`blocks/alpha/src/kept.ts:12: names the upstream ("${UP}/ui")`);
    expect(run(root, ["check", "--no-brand-guard"]).code).toBe(0);
    // and brand_allow lets a file keep one
    const allowed = partner("check-allow", NS, {});
    writeFileSync(join(allowed, "blocks.json"), JSON.stringify({ ...JSON.parse(readFileSync(join(allowed, "blocks.json"), "utf8")), namespace: { ...NS, brand_allow: ["alpha/src/kept.ts"] } }));
    edit(allowed, "alpha/src/kept.ts", (s) => s + `// from demo${"/"}siso-sample\n`);
    expect(run(allowed, ["check"]).code).toBe(0);
  });

  it("the brand guard reads code and config; prose (*.md, a comment line, an origin line) may say where code came from, unless brand_strict", () => {
    const root = partner("brand-prose");
    edit(root, "alpha/src/kept.ts", (s) => s + `// see ${UP}/ui in the upstream\n// origin: demo${"/"}siso-sample@abc\n`);
    writeFileSync(join(root, "blocks/alpha/NOTES.md"), `from ${UP}/alpha\n`);
    expect(run(root, ["check"]).code).toBe(0);
    writeFileSync(join(root, "blocks.json"), JSON.stringify({ ...JSON.parse(readFileSync(join(root, "blocks.json"), "utf8")), namespace: { ...NS, brand_strict: true } }));
    const r = run(root, ["check"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("blocks/alpha/NOTES.md:1: names the upstream");
    expect(r.err).toContain("blocks/alpha/src/kept.ts:11: names the upstream"); // the comment line; the origin line still may
    expect(r.err).not.toContain("kept.ts:12");
  });

  it("check fails on an unresolved conflict marker and on a tag that is not the pin's", () => {
    const root = partner("check-marks");
    edit(root, "alpha/src/kept.ts", (s) => `<<<<<<< yours\n${s}`);
    expect(run(root, ["check"]).err).toContain("an unresolved conflict");
    const other = partner("check-tag");
    writeFileSync(join(other, "blocks.json"), readFileSync(join(other, "blocks.json"), "utf8").replace("v0.0.1", "v0.0.2"));
    expect(run(other, ["check"]).err).toContain("pins v0.0.2");
  });

  it("diff unrenders the partner's edits, so the patch is the upstream's own source and names no partner", () => {
    const root = partner("diff");
    edit(root, "alpha/src/kept.ts", (s) => s.replace("line 2\n", 'line 2 changed\nimport { ui } from "@zz-fixture/ui-base";\n'));
    edit(root, "alpha/package.json", (s) => s.replace('"version": "0.0.1"', '"version": "0.0.1", "private": true'));
    const r = run(root, ["diff"]);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toContain(`+import { ui } from "${UP}/ui";`);
    expect(r.out).toContain('"private": true');
    expect(r.out).not.toMatch(/zz-fixture/i);
    // the patch applies to the release's own tree, and nothing but the partner's lines is in it
    const body = r.out.split("\n").filter((l) => /^[+-][^+-]/.test(l));
    expect(body.every((l) => /line 2|ui|private|version/.test(l))).toBe(true);
  });

  it("diff runs the tenant guard on the patch: the partner's scope, and the words of TENANT_GUARD_REGISTRY, never travel upstream", () => {
    const root = partner("diff-guard");
    edit(root, "alpha/src/kept.ts", (s) => s + "// built for zz-fixture\n");
    let r = run(root, ["diff"]);
    expect(r.code).toBe(1);
    expect(r.out).toBe(""); // no patch is written
    expect(r.err).toContain("tenant guard: 1 line(s) of the patch name a tenant");
    edit(root, "alpha/src/kept.ts", (s) => s.replace("// built for zz-fixture\n", "// built for Zorblax Ltd\n"));
    expect(run(root, ["diff"]).code).toBe(0); // a word no list holds passes
    const reg = join(dir, "registry.json");
    writeFileSync(reg, JSON.stringify({ words: ["zorblax"], anywhere: [] }));
    r = run(root, ["diff"], { TENANT_GUARD_REGISTRY: reg });
    expect(r.code).toBe(1);
    expect(r.err).toContain('"Zorblax"');
  });

  it("diff refuses keys, emails, phones, IBANs and private addresses with file and line on new pins (blocks.json)", () => {
    const root = partner("diff-leaks-v2");
    const key = `sk_live_${"a1B2c3D4".repeat(4)}`;
    const cases: [string, string][] = [
      [`const k = "${key}";\n`, "holds a key"],
      ["// mail nilo@inbox.local\n", "email address"],
      ["// tel +44 113 496 0000\n", "phone number"],
      ["// iban GB29 NWBK 6016 1331 9268 19\n", "bank account"],
      ["// ip 10.20.30.40\n", "private address"],
    ];
    for (const [bad, label] of cases) {
      writeFileSync(join(root, "blocks/alpha/src/kept.ts"), `${lines(10)}${bad}`);
      const r = run(root, ["diff"]);
      expect(r.code, bad).toBe(1);
      expect(r.out, bad).toBe("");
      expect(r.err, bad).toContain("alpha/src/kept.ts:11");
      expect(r.err, bad).toContain(label);
      expect(r.err, bad).not.toContain(key);
    }
  });

  it("upgrade merges in the partner's rendered space: edits kept, a clean merge, a conflict whose hunks are the partner's own code", () => {
    const root = partner("upgrade");
    edit(root, "alpha/src/kept.ts", (s) => s.replace("line 3\n", "line 3 ours\n"));
    edit(root, "alpha/src/merged.ts", (s) => s.replace("line 2\n", "line 2 ours\n"));
    edit(root, "alpha/src/clash.ts", (s) => s.replace("line 5\n", "line 5 ours @zz-fixture/ui-base\n"));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "our edits");
    const r = run(root, ["upgrade", "v0.0.2"]);
    expect(r.code, r.err + r.out).toBe(3);
    expect(r.out).toContain("Blocks v0.0.1 -> v0.0.2 for alpha, ui, packs.");
    expect(r.out).toContain("blocks/alpha/src/clash.ts (content)");
    expect(read(root, "alpha/src/kept.ts")).toContain("line 3 ours");
    expect(read(root, "alpha/src/merged.ts")).toContain("line 2 ours");
    expect(read(root, "alpha/src/merged.ts")).toContain("line 28 (base 0.0.2)");
    const clash = read(root, "alpha/src/clash.ts");
    expect(clash).toContain("<<<<<<< yours\nline 5 ours @zz-fixture/ui-base");
    expect(clash).toContain("line 5 (base 0.0.2) @zz-fixture/ui-base"); // the new release's side is the partner's namespace too
    expect(clash).toContain("||||||| v0.0.1");
    expect(clash).not.toContain(UP);
    expect(brandTokensIn(root).filter((t) => !t.startsWith("LOCK"))).toEqual([]);
    expect(read(root, "alpha/src/new.ts")).toBe('import { ui } from "@zz-fixture/ui-base";\nexport const fresh = ui;\n');
    expect(existsSync(join(root, "blocks/CONFLICTS.md"))).toBe(true);
    expect(run(root, ["check"]).code).toBe(1); // until it is resolved
    // resolve: keep ours, drop the markers and the file
    writeFileSync(join(root, "blocks/alpha/src/clash.ts"), 'import { ui } from "@zz-fixture/ui-base";\nline 5 ours @zz-fixture/ui-base\n');
    rmSync(join(root, "blocks/CONFLICTS.md"));
    const c = run(root, ["check"]);
    expect(c.code, c.err).toBe(0);
    expect(lock(root).tag).toBe("v0.0.2");
    expect(JSON.parse(readFileSync(join(root, "blocks.json"), "utf8")).release).toBe("v0.0.2");
  });

  it("an upgrade with no collision is clean: every edit kept, 0 upstream tokens, and check passes at once on the new base", () => {
    const root = partner("upgrade-clean");
    edit(root, "alpha/src/kept.ts", (s) => s.replace("line 3\n", "line 3 ours\n"));
    edit(root, "alpha/src/merged.ts", (s) => s.replace("line 2\n", "line 2 ours\n"));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "our edits");
    const r = run(root, ["upgrade", "v0.0.2"]);
    expect(r.code, r.err + r.out).toBe(0);
    expect(r.out).toContain("conflicts: 0");
    expect(brandTokensIn(root)).toEqual([]);
    const l = lock(root);
    expect(l.tag).toBe("v0.0.2");
    expect(l.files["alpha/src/new.ts"].rendered_sha256).toBe(sha(read(root, "alpha/src/new.ts")));
    expect(l.files["alpha/src/merged.ts"].rendered_sha256).not.toBe(sha(read(root, "alpha/src/merged.ts"))); // ours differs from the base, the lock keeps the base's
    const c = run(root, ["check"]);
    expect(c.code, c.err).toBe(0);
    expect(c.out).toContain("2 edited, 0 added, 0 removed here; drift 2"); // kept.ts and merged.ts; new.ts came with the release, so it is not drift
  });

  it("an upgrade refuses a namespace that is not the one the copy was rendered with", () => {
    const root = partner("upgrade-ns");
    writeFileSync(join(root, "blocks.json"), readFileSync(join(root, "blocks.json"), "utf8").replace('"@zz-fixture"', '"@zeta"'));
    const r = run(root, ["upgrade", "v0.0.2"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("differs from the one blocks/LOCK.json was rendered with");
  });

  it("the full round trip: init, an edit, check, diff and unrender, upgrade: 0 upstream tokens and a clean 3-way merge", () => {
    const root = partner("e2e");
    edit(root, "alpha/src/index.ts", (s) => s + 'export { alpha as renamed } from "@zz-fixture/block-alpha";\n');
    expect(run(root, ["check"]).code).toBe(0);
    const d = run(root, ["diff"]);
    expect(d.code, d.err).toBe(0);
    expect(d.out).toContain(`+export { alpha as renamed } from "${UP}/alpha";`);
    expect(d.out).not.toMatch(/zz-fixture/i);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "edit");
    const u = run(root, ["upgrade", "v0.0.2"]);
    expect(u.code, u.err + u.out).toBe(0);
    expect(read(root, "alpha/src/index.ts")).toContain('export { alpha as renamed } from "@zz-fixture/block-alpha";');
    expect(brandTokensIn(root)).toEqual([]);
    expect(run(root, ["check"]).code).toBe(0);
  });

  it("without blocks.json nothing changes: the pin is siso-blocks.json and the marker blocks/RELEASE.json", () => {
    const root = join(dir, "legacy");
    mkdirSync(root, { recursive: true });
    git(root, "init", "-q", "-b", "main");
    writeFileSync(join(root, "siso-blocks.json"), '{"release": "v0.0.1", "blocks": ["alpha"]}\n');
    expect(run(root, ["init", "v0.0.1"]).code).toBe(0);
    expect(existsSync(join(root, "blocks/RELEASE.json"))).toBe(true);
    expect(existsSync(join(root, "blocks/LOCK.json"))).toBe(false);
    expect(read(root, "alpha/src/index.ts")).toContain(`${UP}/ui`); // not rendered
    expect(existsSync(join(root, "blocks/alpha/proof/step1.log"))).toBe(true); // nor filtered
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "vendor");
    expect(run(root, ["check", "--max-drift", "0"]).out).toContain("PASS blocks: alpha on base v0.0.1; 0 edited, 0 added, 0 removed here");
  });

  it("refuses a bad profile, and a release file that already holds a partner name", () => {
    const root = join(dir, "badprofile");
    mkdirSync(root, { recursive: true });
    git(root, "init", "-q", "-b", "main");
    writeFileSync(join(root, "blocks.json"), JSON.stringify({ schema_version: 2, release: "v0.0.1", namespace: { scope: UP }, blocks: ["alpha"] }));
    expect(run(root, ["init", "v0.0.1"]).err).toContain("upstream scope");
    // a release whose own text already says @zz-fixture/block-alpha could not be unrendered: init stops, naming the file
    const body = 'import "@zz-fixture/block-alpha";\n';
    release("v9.9.9", { "alpha/src/x.ts": body, "alpha/bin/run.sh": "#!/bin/sh\n" });
    writeFileSync(join(root, "blocks.json"), JSON.stringify({ schema_version: 2, release: "v9.9.9", namespace: { scope: "@zz-fixture" }, blocks: ["alpha"] }));
    const r = run(root, ["init", "v9.9.9"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("alpha/src/x.ts: the text already holds a @zz-fixture package name");
  });
});

function statExec(p: string) {
  return (readFileSync(p).length > 0) && (execFileSync("sh", ["-c", `test -x '${p}' && echo y || echo n`], { encoding: "utf8" }).trim() === "y");
}
