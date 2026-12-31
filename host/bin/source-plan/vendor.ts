import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { sha256 } from "../../../bin/upgrade-contracts/canonical.ts";
import { isPath } from "../../../bin/upgrade-contracts/schemas.ts";
import type { Snapshot } from "./source-plan.ts";

const from = "v0.0.0";
const to = "v0.0.1";
const block = "tree";
// The vendor's v1 wire names stay fixed even in a rendered copy.
const { UPSTREAM_SCOPE }: { UPSTREAM_SCOPE: string } = await import(new URL("../namespace.mjs", import.meta.url).href);
const releaseName = UPSTREAM_SCOPE.slice(1);
const prefix = releaseName.toUpperCase().replaceAll("-", "_");
export const vendorEnv = Object.freeze({
  npm: prefix + "_NPM", mirror: prefix + "_FROM", handoff: prefix + "_VENDOR_HANDOFF",
});

function stage(dir: string, snapshot: Snapshot) {
  const files: Record<string, string> = {};
  for (const [path, item] of snapshot) {
    if (!isPath(path)) throw Error("unsafe staging path");
    const name = block + "/" + path;
    const file = join(dir, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, item.bytes, { flag: "wx", mode: 0o600 | (item.mode & 0o100) });
    files[name] = item.rawDigest;
  }
  return files;
}

/** Give the real merge helper two local, already rendered releases and a disposable copy.
 * Wrapping every relative path in one block keeps the original tree layout bijective.
 * Never execute a target release's tool, install dependencies or consult a user's Git config. */
export function vendorLook(base: Snapshot, installed: Snapshot, target: Snapshot): unknown {
  const dir = mkdtempSync(join(tmpdir(), "source-look-"));
  const env = {
    PATH: process.env.PATH, HOME: dir, TMPDIR: dir, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0", GIT_ALLOW_PROTOCOL: "", GIT_CEILING_DIRECTORIES: dir,
    [vendorEnv.npm]: "0", [vendorEnv.mirror]: dir, [vendorEnv.handoff]: to,
  };
  try {
    function release(tag: string, snapshot: Snapshot) {
      const mirror = join(dir, tag);
      const contents = join(mirror, "contents");
      mkdirSync(contents, { recursive: true });
      const files = stage(contents, snapshot);
      const marker = JSON.stringify({ tag, files });
      writeFileSync(join(contents, "RELEASE.json"), marker);
      const name = releaseName + "-" + tag + ".tar.gz";
      const archive = join(mirror, name);
      execFileSync("tar", ["-czf", archive, "-C", contents, "."], { env, stdio: "pipe" });
      writeFileSync(join(mirror, "SHA256SUMS"), sha256(readFileSync(archive)) + "  " + name + "\n");
      return marker;
    }
    const root = join(dir, "copy");
    mkdirSync(join(root, "blocks"), { recursive: true });
    stage(join(root, "blocks"), installed);
    writeFileSync(join(root, releaseName + ".json"), JSON.stringify({ release: from, blocks: [block] }));
    writeFileSync(join(root, "blocks/RELEASE.json"), release(from, base));
    release(to, target);
    const tool = join(import.meta.dirname, "../vendor.mjs");
    const output = execFileSync(process.execPath, [tool, "upgrade", to, "--look", "--json", "--root", root],
      { cwd: dir, env, encoding: "utf8", stdio: "pipe", maxBuffer: 1 << 26 });
    return JSON.parse(output);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const paths = ["replaced", "merged", "clashes", "kept", "homed", "lockFiles"] as const;
const notes = ["moved", "settings"] as const;
type Report = Record<typeof paths[number] | typeof notes[number], string[]> & { lockErr?: string };
const tag = /^v\d+\.\d+\.\d+$/;

/** The already-current output has no lockErr. Unknown result fields require review. */
export function report(value: unknown): Report {
  if (!value || typeof value !== "object") throw Error("missing vendor result");
  const r = value as Record<string, unknown>;
  const fields = new Set(["kind", "from", "to", "lockErr", ...paths, ...notes]);
  if (r.kind !== "blocks" || typeof r.from !== "string" || typeof r.to !== "string" ||
      !tag.test(r.from) || !tag.test(r.to) || Object.keys(r).some(k => !fields.has(k)) ||
      (typeof r.lockErr !== "string" && !(r.from === r.to && !Object.hasOwn(r, "lockErr")))) {
    throw Error("invalid vendor result");
  }
  for (const key of [...paths, ...notes]) {
    const items = r[key];
    if (!Array.isArray(items) || !items.every(v => typeof v === "string" &&
        (key === "moved" || key === "settings" || isPath(v)))) throw Error("invalid vendor list");
  }
  return r as Report;
}
