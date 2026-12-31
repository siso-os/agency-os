import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync,
  symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { canonical, digest, sha256 } from "../../../bin/upgrade-contracts/canonical.ts";
import { validate, type Change } from "../../../bin/upgrade-contracts/schemas.ts";
import { verifySignature } from "../../../bin/upgrade-contracts/sign.ts";
import { planSource, sourceReceipt, type Input, type Snapshot } from "./source-plan.ts";
import { report, vendorEnv, vendorLook } from "./vendor.ts";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");

function put(root: string, file: string, bytes: string | Buffer, mode = 0o644) {
  const dest = join(root, file);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, bytes);
  chmodSync(dest, mode);
  return dest;
}

function trees(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "source-test-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const base = join(dir, "base"), installed = join(dir, "installed"), target = join(dir, "target");
  const input: Input = {
    run: "upgrade-1", baseTree: base, installedTree: installed, targetTree: target,
    ownerRules: { owned: [], homed: [] },
  };
  const all = (name: string, text: string) => {
    for (const root of [base, installed, target]) put(root, name, text);
  };
  all("entry.txt", "initial\n");
  function cli(extra: string[] = [], env = process.env) {
    const rules = put(dir, "rules.json", canonical(input.ownerRules));
    return spawnSync(process.execPath, [join(import.meta.dirname, "cli.ts"), "--dry-run", "--run", input.run,
      "--base", base, "--installed", installed, "--target", target, "--rules", rules, ...extra],
    { encoding: "utf8", env });
  }
  function held(reason: string, path: string) {
    const result = sourceReceipt(input, privateKey);
    assert.equal(result.receipt, null);
    assert.deepEqual(result.plan.allowedChanges, []);
    assert.ok(result.plan.unresolved.some(h => h.reason === reason && h.path === path),
      canonical(result.plan.unresolved));
    assert.equal(validate(result.plan), result.plan);
    return result.plan;
  }
  return { base, installed, target, dir, input, all, held, cli };
}

function contents(root: string) {
  return readdirSync(root, { recursive: true, encoding: "utf8" }).sort().flatMap(path => {
    const file = join(root, path);
    const info = statSync(file);
    return info.isFile() ? [{ path, mode: info.mode & 0o7777, bytes: readFileSync(file) }] : [];
  });
}

test("signed dry run preserves ignored edits and untracked files, exact inverse restores binary and mode", t => {
  const { base, installed, target, all, input } = trees(t);
  all(".gitignore", "ignored/\n");
  all("ignored/existing.txt", "upstream");
  put(installed, "ignored/existing.txt", "private-edit");
  put(installed, "own/template.txt", "private-template");
  put(installed, "untracked.bin", Buffer.from([0, 255, 42]), 0o600);
  put(target, "entry.txt", "updated");
  put(target, "added.bin", Buffer.from([0, 254, 0]), 0o755);
  for (const root of [base, installed]) put(root, "old.bin", Buffer.from([0, 1, 255]), 0o755);
  const before = contents(installed);
  const { plan, receipt, digest: hash } = sourceReceipt(input, privateKey);
  assert.deepEqual(plan.unresolved, []);
  assert.deepEqual(contents(installed), before);
  assert.equal(hash, digest(plan));
  verifySignature(plan, receipt, publicKey, { run: input.run, artifact: plan.targetArtifact });
  assert.deepEqual(plan.allowedChanges.map(c => c.path), ["added.bin", "entry.txt", "old.bin"]);
  for (const path of ["ignored/existing.txt", "own/template.txt", "untracked.bin"]) {
    const kept = plan.reverseProof.preserved.find(p => p.path === path);
    assert.equal(kept?.file.rawDigest, sha256(readFileSync(join(installed, path))));
  }
  assert.doesNotMatch(canonical(plan), /private-edit|private-template/);
  // Replay only on the test tree, sourcing the preimages from the pinned base.
  function replay(steps: Change[], from: string) {
    for (const { path, before, after } of steps) {
      const file = join(installed, path);
      assert.equal(existsSync(file), !!before);
      if (before) {
        assert.equal(sha256(readFileSync(file)), before.rawDigest);
        assert.equal(statSync(file).mode & 0o7777, before.mode);
      }
      if (!after) unlinkSync(file);
      else {
        const bytes = readFileSync(join(from, path));
        assert.equal(sha256(bytes), after.rawDigest);
        put(installed, path, bytes, after.mode);
      }
    }
  }
  replay(plan.allowedChanges, target);
  replay(plan.reverseProof.inverse, base);
  assert.deepEqual(contents(installed), before);
  assert.equal(digest(planSource(input)), hash);
  plan.reverseProof.inverse.pop();
  assert.throws(() => validate(plan));
});

test("local deletion is a hold even if the target made no change", t => {
  const { installed, held } = trees(t);
  unlinkSync(join(installed, "entry.txt"));
  held("localDeletion", "entry.txt");
});

test("an added target cannot overwrite an untracked local file", t => {
  const { installed, target, held } = trees(t);
  put(installed, "new.txt", "local");
  put(target, "new.txt", "release");
  held("localAdditionConflict", "new.txt");
});

test("a conflicting ignored local edit is never filtered from the three-way comparison", t => {
  const { all, installed, target, held } = trees(t);
  all(".gitignore", "cache/\n");
  all("cache/template.txt", "original");
  put(installed, "cache/template.txt", "local");
  put(target, "cache/template.txt", "new");
  held("threeWayConflict", "cache/template.txt");
});

for (const field of ["scripts", "dependencies", "devDependencies", "bin", "exports"]) {
  test("local package.json " + field + " drift requires review", t => {
    const { all, installed, held } = trees(t);
    all("package.json", "{}");
    put(installed, "package.json", JSON.stringify({ [field]: { sample: "next" } }));
    held("package." + field, "package.json");
  });
}

test("upstream package scripts cannot be introduced or executed by dry-run", t => {
  const { all, dir, target, held } = trees(t);
  all("package.json", "{}");
  const marker = join(dir, "executed");
  put(target, "package.json", JSON.stringify({ scripts: { install: "touch " + marker } }));
  held("package.scripts", "package.json");
  assert.equal(existsSync(marker), false);
});

test("a conditional exports order change can redirect imports", t => {
  const { all, target, held } = trees(t);
  all("package.json", '{"exports":{"node":"./node.js","default":"./all.js"}}');
  put(target, "package.json", '{"exports":{"default":"./all.js","node":"./node.js"}}');
  held("package.exports", "package.json");
});

test("a previously homed path stays protected after another local edit", t => {
  const { all, installed, held } = trees(t);
  all("home.sums", sha256("initial\n") + "  entry.txt\n");
  put(installed, "entry.txt", "edited again");
  held("homedEdit", "entry.txt");
});

test("owned and homed edits stay visible despite a matching home.sums hash", t => {
  const { all, installed, target, input, held } = trees(t);
  input.ownerRules.owned.push("custom");
  input.ownerRules.homed.push("former.txt");
  for (const path of ["custom/config", "former.txt", "original.txt"]) {
    all(path, "old");
    put(installed, path, "edit-" + path);
  }
  put(target, "home.sums", sha256("edit-original.txt") + "  original.txt\n");
  const plan = held("owned", "custom/config");
  for (const path of ["former.txt", "original.txt"]) {
    assert.ok(plan.unresolved.some(item => item.reason === "homedEdit" && item.path === path));
  }
});

test("real vendor --look exits zero with clashes, CLI still refuses even on otherwise clean trees", t => {
  const { cli, dir, installed, target } = trees(t);
  const tree = (text: string): Snapshot => new Map([["entry.txt",
    { bytes: Buffer.from(text), mode: 0o644, rawDigest: sha256(text) }]]);
  // execFileSync inside vendorLook throws on any nonzero exit.
  const actual = report(vendorLook(tree("base"), tree("local"), tree("incoming")));
  assert.deepEqual(actual.clashes, ["blocks/tree/entry.txt"]);
  const file = put(dir, "vendor.json", canonical(actual));
  const supplied = cli(["--vendor-report", file]);
  assert.equal(supplied.status, 1);
  assert.equal(JSON.parse(supplied.stdout).plan.unresolved[0].reason, "vendorConflict");
  put(installed, "entry.txt", "local");
  put(target, "entry.txt", "incoming");
  const raw = cli();
  assert.equal(raw.status, 1);
  assert.match(raw.stdout, /vendorConflict/);
  assert.equal(readFileSync(join(installed, "entry.txt"), "utf8"), "local");
});

test("invalid vendor JSON and error notes fail closed without echoing details", t => {
  const { input, held } = trees(t);
  const current = { kind: "blocks", from: "v1.0.0", to: "v1.0.0", replaced: [], merged: [], clashes: [],
    kept: [], homed: [], moved: [], settings: [], lockFiles: [] };
  assert.deepEqual(report(current), current);
  for (const bad of [null, {}, { ...current, clashes: 0 }, { ...current, conflicts: [] }]) {
    input.vendorReport = bad;
    held("vendorFailure", "vendor");
  }
  input.vendorReport = { ...current, lockErr: "private-detail" };
  assert.doesNotMatch(canonical(held("vendorLock", "vendor")), /private-detail/);
});

test("moved and modified UI source requires review", t => {
  const { installed, base, target, held } = trees(t);
  for (const root of [installed, base]) put(root, "ui/old.tsx", "before");
  put(target, "ui/new.tsx", "after");
  held("movedSource", "ui/old.tsx");
});

test("case, Unicode normalization and file-directory aliases across trees are unsafe", t => {
  const { installed, target, held } = trees(t);
  put(installed, "Report.ts", "first");
  put(target, "report.ts", "second");
  put(installed, "Café/log", "first");
  put(target, "cafe\u0301/log", "second");
  put(installed, "item", "local");
  put(target, "item/data", "target");
  const plan = held("pathCollision", "report.ts");
  assert.ok(plan.unresolved.some(h => h.path === "cafe\u0301" && h.reason === "pathCollision"));
  assert.ok(plan.unresolved.some(h => h.path === "item" && h.reason === "pathCollision"));
});

test("SQL whitespace-only mutation holds even though trimmed digests match", t => {
  const { all, target, held } = trees(t);
  const path = "migrations/01.sql";
  all(path, "SELECT 1;\n");
  put(target, path, " SELECT 1;\r\n");
  const [row] = held("immutableSql", path).immutableSql;
  assert.equal(row?.installed?.trimmedDigest, row?.target?.trimmedDigest);
  assert.notEqual(row?.installed?.rawDigest, row?.target?.rawDigest);
  assert.equal(row?.base?.rawDigest, sha256("SELECT 1;\n"));
});

test("new SQL is allowed with exact inventory, missing or substituted evidence is refused", t => {
  const { input, target, all } = trees(t);
  all("migrations/01.sql", "SELECT 1;");
  put(target, "migrations/02.sql", "SELECT 2;");
  const plan = planSource(input);
  assert.deepEqual(plan.unresolved, []);
  assert.equal(plan.immutableSql.length, 2);
  assert.throws(() => validate({ ...plan, immutableSql: [] }));
  plan.immutableSql[1]!.target!.rawDigest = sha256("substitute");
  assert.throws(() => validate(plan));
});

test("a held immutable migration cannot be made signable by clearing holds", t => {
  const { all, target, held } = trees(t);
  all("migrations/01.sql", "SELECT 1;");
  put(target, "migrations/01.sql", "SELECT 2;");
  const plan = held("immutableSql", "migrations/01.sql");
  assert.throws(() => validate({ ...plan, unresolved: [] }));
});

test("executable mode bit alone triggers a hold", t => {
  const { installed, held } = trees(t);
  chmodSync(join(installed, "entry.txt"), 0o755);
  held("modeChange", "entry.txt");
});

test("internal symlink and outward directory link are refused without following either", t => {
  const { dir, installed, held } = trees(t);
  put(dir, "outside/hidden.txt", "private-input");
  symlinkSync("../outside", join(installed, "escape"));
  symlinkSync("entry.txt", join(installed, "alias"));
  const plan = held("symlink", "escape");
  assert.ok(plan.unresolved.some(h => h.reason === "symlink" && h.path === "alias"));
  assert.doesNotMatch(canonical(plan), /hidden.txt|private-input/);
});

test("CLI uses offline vendor environment, emits an independently verifiable receipt and leaves trees untouched", t => {
  const { dir, installed, cli, input } = trees(t);
  const before = contents(installed);
  const key = put(dir, "key", privateKey.export({ type: "pkcs8", format: "pem" }).toString(), 0o600);
  const git = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
  put(dir, "git", `#!/bin/sh
[ "$${vendorEnv.npm}" = 0 ] && [ -d "$${vendorEnv.mirror}" ] && [ -n "$${vendorEnv.handoff}" ] || exit 9
exec "${git}" "$@"
`, 0o755);
  put(dir, "npm", "#!/bin/sh\nexit 9\n", 0o755);
  const out = cli(["--key", key], { ...process.env, PATH: dir + ":" + process.env.PATH, [vendorEnv.npm]: "1" });
  assert.equal(out.status, 0, out.stderr);
  assert.doesNotMatch(out.stdout, /PRIVATE KEY/);
  const result = JSON.parse(out.stdout);
  assert.equal(result.digest, digest(result.plan));
  verifySignature(result.plan, result.receipt, publicKey, { run: input.run, artifact: result.plan.targetArtifact });
  assert.deepEqual(contents(installed), before);
});
