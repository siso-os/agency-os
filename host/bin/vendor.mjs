#!/usr/bin/env node
// A partner's own copy of the SISO blocks: the full source of every block it pins, as plain files in its own git repo
// (blocks/<id>), which it runs and edits like any file of its own. blocks/RELEASE.json is the base marker: the release
// the copy came from, with the sha256 of every file as released. Plain Node, git and the system tar; no npm packages,
// so it runs before any install. Run it from the partner repo's root (or pass --root).
//
//   node blocks/host/bin/vendor.mjs init <tag>             the pinned blocks of <tag> into blocks/<id>, to commit
//   node blocks/host/bin/vendor.mjs upgrade <tag> [--pr]   a three-way merge: base (the marker's release), the partner's
//                                                         copy, and <tag>. An edit survives; an edit that collides
//                                                         with a base change is a conflict, never an overwrite.
//                                                         --pr: on a new branch siso-upgrade/<tag>, committed, pushed
//                                                         and opened as a PR (a draft while it holds a conflict).
//   node blocks/host/bin/vendor.mjs check                  offline: the copy against its marker; lists the partner's
//                                                         edits, fails on an unresolved conflict
//   node blocks/host/bin/vendor.mjs diff [<block>...]      the partner's edits as one patch from the release root, for a
//                                                         PR to base with an origin line
//   node blocks/host/bin/vendor.mjs lock [--check]         package-lock.json and every package.json that names a block,
//                                                         in step with the versions in blocks/ (upgrade runs it)
//
// Built files the partner's .gitignore covers (a block's dist/, say) stay out of the copy: init and upgrade never write
// them, an upgrade never merges them, and check never counts them as removed. The partner's own build makes them.
// An upgrade is landed by the target release's own vendor.mjs when it differs from this one (it knows how its release
// lands); from v0.1.30, run the new release's tool once yourself, since v0.1.30's cannot hand over.
//
// The pin is siso-blocks.json at the root: {"release": "vX.Y.Z", "blocks": ["host", "docs", ...]}.
//
// White-label mode (v2): a blocks.json at the root instead of siso-blocks.json,
//   {"schema_version": 2, "release": "vX.Y.Z", "namespace": {"scope": "@partner", "prefix": "block-", "overrides": {"ui": "@partner/ui-base"},
//    "branch_prefix": "blocks/upgrade-", "commit_prefix": "blocks: upgrade"}, "blocks": ["host", ...], "packs": ["dispensary"]}
// renders every pinned file into the partner's own namespace (host/bin/namespace.mjs: @siso-blocks/<id> <-> @partner/block-<id>,
// bijective), keeps the marker as blocks/LOCK.json (the sha256 of each file as rendered AND as released, no source paths, no
// unpinned block, no other pack, no proof log), merges an upgrade in the partner's rendered space (every conflict hunk is the
// partner's own TypeScript), unrenders the partner's edits before `diff` and runs the tenant guard over the patch, and fails
// `check` when a rendered file names the upstream (the reverse brand guard; --no-brand-guard to switch it off) or when
// the copy drifted from its release by more than --max-drift <N> files. Without blocks.json nothing above applies.
// A release is fetched from siso-os/siso-blocks (SISO_BLOCKS_REPO) with SISO_BLOCKS_TOKEN, else `gh auth token`; the
// token goes to GitHub in a request header only and is never printed or written. SISO_BLOCKS_FROM=<dir> reads
// <dir>/<tag>/siso-blocks-<tag>.tar.gz and SHA256SUMS instead (a mirror, or a test). Every release is checked as
// install.sh checks it: the tarball against SHA256SUMS, then every file against its RELEASE.json.
// What came home: home.sums at the root of the new release lists the sha256 of each file a partner had made or changed whose
// change is in that release already (bin/home.mjs writes it: hashes and paths, no names; it stays in the release). An upgrade takes the release's own
// version for a file of exactly that content; one changed since then is merged like any other.
// What moved: the report names each setting that is something else now when nobody sets it, and what the release asks of a
// partner's own code (moved.txt at its root, a line per version), so an upgrade never changes an app behind its back.
// Exit: 0 done, 1 failed, 3 the upgrade left conflicts (listed in blocks/CONFLICTS.md, marked in each file).
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BLOCKS = "blocks";
const MARKER = `${BLOCKS}/RELEASE.json`;
const LOCK = `${BLOCKS}/LOCK.json`;
const CONFLICTS = `${BLOCKS}/CONFLICTS.md`;
const REPO = process.env.SISO_BLOCKS_REPO || "siso-os/siso-blocks";
const TAG_RE = /^v\d+\.\d+\.\d+$/;

class Fail extends Error {}
const fail = (msg) => {
  throw new Fail(msg);
};
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const git = (cwd, args, opts = {}) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28, ...opts });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "siso-blocks-vendor-"));

// ---------- the pin and the marker ----------

function readPin(root) {
  const v2 = fs.existsSync(path.join(root, "blocks.json"));
  const name = v2 ? "blocks.json" : "siso-blocks.json";
  const file = path.join(root, name);
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    fail("siso-blocks.json is missing at the repo root: write {\"release\": \"vX.Y.Z\", \"blocks\": [\"host\", ...]}");
  }
  let pin;
  try {
    pin = JSON.parse(text);
  } catch {
    fail(`${name} is not JSON`);
  }
  if (!Array.isArray(pin.blocks) || !pin.blocks.length || !pin.blocks.every((b) => typeof b === "string" && /^[a-z][a-z0-9-]*$/.test(b))) {
    fail(`${name}: blocks must be a list of block ids`);
  }
  const out = { text, name, v2, release: pin.release, blocks: [...new Set(pin.blocks)], packs: pin.packs, ns: pin.namespace };
  if (v2) {
    if (pin.schema_version !== 2) fail("blocks.json: schema_version must be 2");
    if (fs.existsSync(path.join(root, "siso-blocks.json"))) fail("blocks.json and siso-blocks.json are both here: keep one (blocks.json is the white-label pin)");
    if (pin.packs !== undefined && !(Array.isArray(pin.packs) && pin.packs.every((p) => typeof p === "string" && /^[a-z][a-z0-9-]*$/.test(p)))) fail("blocks.json: packs must be a list of pack names");
    out.packs = pin.packs ?? [];
    out.brandAllow = Array.isArray(pin.namespace?.brand_allow) ? pin.namespace.brand_allow : [];
  }
  return out;
}

/** What stands beside this file is read when it is needed: a house may keep this one file alone, and `check` has to answer there. */
const beside = (file) => import(path.join(path.dirname(SELF), file));
/** The notes a release carries. Alone, this file upgrades without them. */
const notes = () => (fs.existsSync(path.join(path.dirname(SELF), "release-meta.mjs")) ? beside("release-meta.mjs") : { homeOf: () => ({}), movedSince: () => [] });

/** The v2 toolkit: the namespace and tenant modules beside this file (loaded only in white-label mode, so a v1 run needs neither). */
let KIT = null;
async function kit(pin, ids = []) {
  if (!pin.v2) return null;
  const dir = path.dirname(SELF);
  for (const f of ["namespace.mjs", "tenant-words.mjs"]) if (!fs.existsSync(path.join(dir, f))) fail(`blocks.json needs ${f} beside vendor.mjs (it ships with the host block)`);
  const ns = await import(path.join(dir, "namespace.mjs"));
  const tw = await import(path.join(dir, "tenant-words.mjs"));
  let profile;
  try {
    profile = ns.makeProfile(pin.ns, ids);
  } catch (e) {
    if (e instanceof ns.NamespaceError) fail(`blocks.json: ${e.message}`);
    throw e;
  }
  KIT = { ns, tw, profile };
  return KIT;
}

/** The pin with its release set to `tag`, keeping the file's own layout. */
function writePin(root, pin, tag) {
  const next = /"release"\s*:\s*"[^"]*"/.test(pin.text)
    ? pin.text.replace(/("release"\s*:\s*")[^"]*(")/, `$1${tag}$2`)
    : `${JSON.stringify({ release: tag, blocks: pin.blocks })}\n`;
  fs.writeFileSync(path.join(root, pin.name), next);
}

/** The base marker: blocks/RELEASE.json (files: path -> sha256), or in white-label mode blocks/LOCK.json, read as the same
 * shape: files = the sha256 of each file as the partner holds it (rendered), upstream = as released. */
function readMarker(root, pin) {
  const file = pin?.v2 ? LOCK : MARKER;
  let m;
  try {
    m = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  } catch (e) {
    fail(`${file}: ${e.code === "ENOENT" ? "missing (run init <tag> first)" : "not JSON"}`);
  }
  if (!pin?.v2) return m;
  const files = {}, upstream = {};
  for (const [f, h] of Object.entries(m.files || {})) {
    files[f] = h.rendered_sha256;
    upstream[f] = h.upstream_sha256;
  }
  return { tag: m.tag, files, upstream, namespace: m.namespace };
}

/** What a white-label copy keeps of a release: no proof log, and a pack only when blocks.json lists it. */
function vendored(f, pin) {
  if (!pin?.v2) return true;
  const parts = f.split("/");
  if (parts.includes("proof") && f.endsWith(".log")) return false;
  if (parts[0] === "packs" && parts.length > 2 && !pin.packs.includes(parts[1])) return false;
  return true;
}

/** The bytes a partner holds for the released bytes `buf` (rendered in white-label mode), and the way back. */
const NO_RENDER = new Set(["host/bin/vendor.mjs", "host/bin/namespace.mjs", "host/bin/tenant-words.mjs", "host/bin/leak-guard.mjs", "host/bin/release-meta.mjs"]); // the tool is the release's, byte for byte
function toPartner(buf, pin, f, label = f) {
  if (!pin.v2 || NO_RENDER.has(f)) return buf;
  try {
    return KIT.ns.renderBuffer(buf, KIT.profile);
  } catch (e) {
    if (e instanceof KIT.ns.NamespaceError) fail(`${label}: ${e.message}`);
    throw e;
  }
}
const toUpstream = (buf, pin, f) => (pin.v2 && !NO_RENDER.has(f) ? KIT.ns.unrenderBuffer(buf, KIT.profile) : buf);

/** The marker text for `tag`: RELEASE.json as released, or LOCK.json (both hashes of every vendored file, nothing about the source). */
function markerText(pin, tag, rel, relDir, files, renderedHash) {
  if (!pin.v2) return fs.readFileSync(path.join(relDir, "RELEASE.json"));
  const out = {};
  for (const f of [...files].sort()) out[f] = { rendered_sha256: renderedHash.get(f), upstream_sha256: rel.files[f] };
  const { scope, prefix, overrides, branch_prefix, commit_prefix } = KIT.profile;
  return `${JSON.stringify({ schema_version: 2, tag, namespace: { scope, prefix, overrides, branch_prefix, commit_prefix }, blocks: pin.blocks, files: out }, null, 2)}\n`;
}

/** The block ids a release holds: its top folders. */
const blockIds = (files) => [...new Set(Object.keys(files || {}).filter((f) => f.includes("/")).map((f) => f.split("/")[0]))];

// ---------- files ----------

/** Every file under `dir` (relative, with /), skipping node_modules and .git. */
function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    if (n.name === "node_modules" || n.name === ".git") continue;
    const p = path.join(dir, n.name);
    if (n.isDirectory()) walk(p, base, out);
    else if (n.isFile()) out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
}

function isGit(root) {
  try {
    return git(root, ["rev-parse", "--show-toplevel"]).trim().length > 0;
  } catch {
    return false;
  }
}

/** The partner's copy of one block: its files in git, plus new ones git does not ignore (never node_modules). */
function partnerFiles(root, block) {
  const rel = `${BLOCKS}/${block}`;
  if (!isGit(root)) return walk(path.join(root, rel)).map((f) => `${block}/${f}`);
  const out = git(root, ["ls-files", "-co", "--exclude-standard", "-z", "--", rel]).split("\0").filter(Boolean);
  return out
    .filter((f) => !f.split("/").includes("node_modules") && fs.existsSync(path.join(root, f)))
    .map((f) => f.slice(BLOCKS.length + 1));
}

/**
 * The paths among `files` (under blocks/) that the partner's git ignores, as a Set. Tracked files are never ignored, and
 * a path need not exist yet. Empty outside git.
 */
function ignoredPaths(root, files) {
  if (!files.length || !isGit(root)) return new Set();
  let out;
  try {
    out = git(root, ["check-ignore", "--stdin", "-z"], { input: `${files.map((f) => `${BLOCKS}/${f}`).join("\0")}\0`, stdio: ["pipe", "pipe", "pipe"] });
  } catch (e) {
    if (e.status === 1) return new Set(); // none ignored
    throw e;
  }
  return new Set(out.split("\0").filter(Boolean).map((f) => f.slice(BLOCKS.length + 1)));
}

/** "N file(s) under blocks/chat/dist/, blocks/docs/dist/" for the report. */
function underDirs(files) {
  const dirs = [...new Set(files.map((f) => `${BLOCKS}/${f.split("/").slice(0, 2).join("/")}/`))].sort();
  return `${files.length} file(s)${dirs.length ? ` under ${dirs.slice(0, 4).join(", ")}${dirs.length > 4 ? ", ..." : ""}` : ""}`;
}

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to); // keeps the mode, so a script stays executable
}

// ---------- a release, fetched and checked ----------

function token() {
  if (process.env.SISO_BLOCKS_TOKEN) return process.env.SISO_BLOCKS_TOKEN.trim();
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

async function download(tag) {
  const name = `siso-blocks-${tag}.tar.gz`;
  if (process.env.SISO_BLOCKS_FROM) {
    const dir = path.join(process.env.SISO_BLOCKS_FROM, tag);
    if (!fs.existsSync(path.join(dir, name))) fail(`no release ${tag} in ${process.env.SISO_BLOCKS_FROM}`);
    return { tgz: fs.readFileSync(path.join(dir, name)), sums: fs.readFileSync(path.join(dir, "SHA256SUMS"), "utf8"), name };
  }
  const tok = token();
  if (!tok) fail(`set SISO_BLOCKS_TOKEN (read access to ${REPO}) or sign in with gh`);
  const get = async (url, accept) => {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${tok}`, Accept: accept, "User-Agent": "siso-blocks-vendor" } });
    if (!r.ok) fail(`${r.status} from ${url.replace(/\?.*/, "")}`);
    return Buffer.from(await r.arrayBuffer());
  };
  const release = JSON.parse((await get(`https://api.github.com/repos/${REPO}/releases/tags/${tag}`, "application/vnd.github+json")).toString("utf8"));
  const asset = (n) => (release.assets || []).find((a) => a.name === n)?.url || fail(`release ${tag} has no ${n}`);
  const tgz = await get(asset(name), "application/octet-stream");
  const sums = (await get(asset("SHA256SUMS"), "application/octet-stream")).toString("utf8");
  return { tgz, sums, name };
}

/** Unpack release `tag` into a fresh folder under `work`, checked byte for byte. Returns { dir, rel }. */
async function release(tag, work) {
  if (!TAG_RE.test(tag)) fail(`'${tag}' is not a release tag (vX.Y.Z)`);
  const { tgz, sums, name } = await download(tag);
  const want = sums.split("\n").map((l) => l.trim().split(/\s+\*?/)).find((p) => p[1] === name)?.[0];
  if (!want) fail(`SHA256SUMS of ${tag} has no line for ${name}`);
  if (sha256(tgz) !== want) fail(`${name} does not match SHA256SUMS`);
  const dir = path.join(work, tag);
  fs.mkdirSync(dir);
  const tgzPath = path.join(work, name);
  fs.writeFileSync(tgzPath, tgz);
  execFileSync("tar", ["-xzf", tgzPath, "-C", dir], { stdio: ["ignore", "ignore", "inherit"] });
  const rel = JSON.parse(fs.readFileSync(path.join(dir, "RELEASE.json"), "utf8"));
  if (rel.tag !== tag) fail(`the RELEASE.json of ${tag} says ${rel.tag}`);
  const files = rel.files || {};
  for (const [f, h] of Object.entries(files)) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p) || sha256(fs.readFileSync(p)) !== h) fail(`${tag}: ${f} differs from its RELEASE.json`);
  }
  for (const f of walk(dir)) if (f !== "RELEASE.json" && !(f in files)) fail(`${tag}: ${f} is not in its RELEASE.json`);
  return { dir, rel, tgzPath, sums: `${want}  ${name}\n` };
}

const blockFiles = (rel, block, pin) => Object.keys(rel.files || {}).filter((f) => f.startsWith(`${block}/`) && vendored(f, pin));

// ---------- init ----------

async function init(root, tag) {
  const pin = readPin(root);
  if (isGit(root)) {
    for (const b of pin.blocks) {
      const tracked = git(root, ["ls-files", "--", `${BLOCKS}/${b}`]).split("\n").find(Boolean);
      if (tracked) fail(`${BLOCKS}/${b} is already in git (${tracked}): use upgrade <tag>`);
    }
  }
  const work = tmp();
  try {
    const { dir, rel } = await release(tag, work);
    await kit(pin, blockIds(rel.files));
    let n = 0;
    for (const b of pin.blocks) if (!blockFiles(rel, b, pin).length) fail(`release ${tag} has no block ${b}`);
    const ignored = ignoredPaths(root, pin.blocks.flatMap((b) => blockFiles(rel, b, pin)));
    const written = new Map(); // path -> sha256 as written (rendered)
    for (const b of pin.blocks) {
      fs.rmSync(path.join(root, BLOCKS, b), { recursive: true, force: true }); // an untracked fetched copy only (checked above)
      for (const f of blockFiles(rel, b, pin)) {
        if (ignored.has(f)) continue;
        if (pin.v2) {
          const buf = toPartner(fs.readFileSync(path.join(dir, f)), pin, f);
          fs.mkdirSync(path.dirname(path.join(root, BLOCKS, f)), { recursive: true });
          fs.writeFileSync(path.join(root, BLOCKS, f), buf, { mode: fs.statSync(path.join(dir, f)).mode & 0o777 });
          written.set(f, sha256(buf));
        } else copy(path.join(dir, f), path.join(root, BLOCKS, f));
        n++;
      }
    }
    fs.writeFileSync(path.join(root, pin.v2 ? LOCK : MARKER), markerText(pin, tag, rel, dir, written.keys(), written));
    writePin(root, pin, tag);
    console.log(`init: ${pin.blocks.join(", ")} from ${pin.v2 ? `release ${tag}` : `${REPO}@${tag}`} into ${BLOCKS}/<id> (${n} files, each checked${pin.v2 ? `, rendered into ${KIT.profile.scope}` : ""}); base marker ${pin.v2 ? LOCK : MARKER}`);
    if (ignored.size) console.log(`init: left to your build (your .gitignore covers them): ${underDirs([...ignored])}`);
    console.log(`next: git add ${BLOCKS} ${pin.name}, and commit. The source is yours to edit from here.`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// ---------- upgrade: a three-way merge in a scratch repo ----------

function scratchRepo(dir) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, ["init", "-q", "-b", "base"]);
  for (const [k, v] of [["user.name", "siso-blocks"], ["user.email", "siso-blocks@invalid"], ["core.autocrlf", "false"], ["commit.gpgsign", "false"]]) git(dir, ["config", k, v]);
}

/** Make `repo`'s tree hold exactly `files` (path under blocks/ -> source file), then commit. */
function commitTree(repo, files, msg) {
  for (const f of walk(repo)) fs.rmSync(path.join(repo, f));
  for (const [f, src] of files) copy(src, path.join(repo, f));
  git(repo, ["add", "-A"]);
  git(repo, ["commit", "-q", "--allow-empty", "--no-verify", "-m", msg]);
}

function hashes(files) {
  const m = new Map();
  for (const [f, src] of files) m.set(f, sha256(fs.readFileSync(src)));
  return m;
}

// How our code reads a setting, with what it is when nobody sets it: v("NAME", "x"), text("NAME") ?? "x", env.NAME || "x", {$NAME:x}, ${NAME:-x}.
const UNSET = [
  /\b(?:v|text|env|str|num|int|bool)\(\s*["']([A-Z][A-Z0-9_]{3,})["']\s*,\s*["']([^"'\n]*)["']/g,
  /\b(?:v|text|env|str)\(\s*["']([A-Z][A-Z0-9_]{3,})["']\s*\)\s*(?:\?\?|\|\|)\s*["']([^"'\n]*)["']/g,
  /\benv\.([A-Z][A-Z0-9_]{3,})(?:\?\.trim\(\))?\s*(?:\?\?|\|\|)\s*["']([^"'\n]*)["']/g,
  /\{\$([A-Z][A-Z0-9_]{3,}):([^}\n]*)\}/g,
  /\$\{([A-Z][A-Z0-9_]{3,}):-([^}\n]*)\}/g,
];
/** Each setting read in these files, and what it is when nobody sets it. */
function unset(files) {
  const found = new Map();
  for (const [f, abs] of files) {
    if (!/\.(?:[cm]?[jt]sx?|sh|caddy|ya?ml)$/.test(f) || /(?:^|\/)(?:dist|test|proof)\//.test(f)) continue;
    const text = fs.readFileSync(abs, "utf8");
    for (const re of UNSET) for (const [, name, value] of text.matchAll(re)) found.set(name, (found.get(name) ?? new Set()).add(value));
  }
  return new Map([...found].map(([name, values]) => [name, [...values].sort().map((one) => JSON.stringify(one)).join(" or ")]));
}
/** The settings an upgrade would move under a partner who never set them, and where the partner does name them. */
function movedSettings(root, before, after) {
  const then = unset(before), now = unset(after);
  return [...then].filter(([name, was]) => now.has(name) && now.get(name) !== was).sort().map(([name, was]) => {
    const said = spawnSync("git", ["grep", "-l", "-w", "-F", name, "--", ".", `:!${BLOCKS}`], { cwd: root, encoding: "utf8" }).stdout?.split("\n").filter(Boolean) ?? [];
    return `${name}: was ${was}, is ${now.get(name)} (${said.length ? `you name it in ${said[0]}` : `not named in your code: set it to ${was} to keep what you have`})`;
  });
}

const SELF = fileURLToPath(import.meta.url);
const TOOL = "host/bin/vendor.mjs";

async function upgrade(root, tag, { pr = false, look = false, json = false } = {}) {
  const pin = readPin(root);
  const marker = readMarker(root, pin);
  const base = marker.tag;
  if (!TAG_RE.test(base || "")) fail(`${MARKER} names no release tag`);
  if (base === tag) {
    if (json) console.log(JSON.stringify({ kind: "blocks", from: base, to: tag, replaced: [], merged: [], clashes: [], kept: [], homed: [], moved: [], settings: [], lockFiles: [] }));
    else console.log(`upgrade: the copy is already on ${tag}; nothing to do`);
    return 0;
  }
  if (fs.existsSync(path.join(root, CONFLICTS))) fail(`${CONFLICTS} is still there: finish the last upgrade first`);
  if (pin.v2 && pin.release !== base) fail(`${pin.name} pins ${pin.release}, ${LOCK} is ${base}: make them agree first`);
  if (pr && look) fail("--pr and --look cannot be used together");
  if (pr) {
    if (!isGit(root)) fail("--pr needs a git repo");
    if (git(root, ["status", "--porcelain"]).trim()) fail("--pr needs a clean working tree (commit your work first)");
  }
  const work = tmp();
  try {
    const from = await release(base, work);
    const to = await release(tag, work);

    // The target release lands itself: when its vendor.mjs differs from this one, it runs instead, on the two tarballs
    // already fetched and checked (a mirror in the scratch folder), so a fix to how a release lands reaches the upgrade
    // that brings it. SISO_BLOCKS_VENDOR_HANDOFF marks the handed-over run, which never hands over again.
    const theirTool = to.rel.files?.[TOOL];
    const sibling = (f) => (fs.existsSync(path.join(path.dirname(SELF), path.basename(f))) ? sha256(fs.readFileSync(path.join(path.dirname(SELF), path.basename(f)))) : "");
    const ownTool = sha256(fs.readFileSync(SELF));
    // The tool's v2 modules count too: a release that changes how a namespace renders lands itself.
    const differs = theirTool && (theirTool !== ownTool || ["host/bin/leak-guard.mjs", "host/bin/release-meta.mjs", ...(pin.v2 ? ["host/bin/namespace.mjs", "host/bin/tenant-words.mjs"] : [])].some((f) => to.rel.files?.[f] && to.rel.files[f] !== sibling(f)));
    // A release from before the tool could look first or answer in JSON cannot be handed such a run: this one lands it.
    const knows = !(look || json) || (theirTool && ["--look", "--json"].every((f) => fs.readFileSync(path.join(to.dir, TOOL), "utf8").includes(`"${f}"`)));
    if (differs && knows && !process.env.SISO_BLOCKS_VENDOR_HANDOFF) {
      const mirror = path.join(work, "mirror");
      for (const [t, r] of [[base, from], [tag, to]]) {
        fs.mkdirSync(path.join(mirror, t), { recursive: true });
        fs.copyFileSync(r.tgzPath, path.join(mirror, t, path.basename(r.tgzPath)));
        fs.writeFileSync(path.join(mirror, t, "SHA256SUMS"), r.sums);
      }
      if (!json) console.log(`upgrade: ${tag} brings its own ${TOOL}; it lands the upgrade`);
      const r = spawnSync(process.execPath, [path.join(to.dir, TOOL), "upgrade", tag, "--root", root, ...(pr ? ["--pr"] : []), ...(look ? ["--look"] : []), ...(json ? ["--json"] : [])], {
        stdio: "inherit",
        env: { ...process.env, SISO_BLOCKS_FROM: mirror, SISO_BLOCKS_VENDOR_HANDOFF: tag },
      });
      if (r.error) fail(`${tag}'s ${TOOL} did not run: ${r.error.message}`);
      return r.status ?? 1;
    }

    await kit(pin, blockIds(to.rel.files));
    if (pin.v2) {
      const ls = marker.namespace ?? {};
      const mine = KIT.profile;
      if (ls.scope !== mine.scope || (ls.prefix ?? "") !== mine.prefix || JSON.stringify(ls.overrides ?? {}) !== JSON.stringify(mine.overrides)) {
        fail(`the namespace in ${pin.name} differs from the one ${LOCK} was rendered with (${ls.scope}): renaming a copy in place is not supported; restore the namespace, or re-vendor`);
      }
    }
    let branch;
    if (pr) {
      branch = pin.v2 ? `${KIT.profile.branch_prefix}${tag}` : `siso-upgrade/${tag}`;
      try {
        git(root, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]);
        fail(`branch ${branch} already exists`);
      } catch (e) {
        if (e instanceof Fail) throw e;
      }
      git(root, ["switch", "-q", "-c", branch]);
    }
    for (const b of pin.blocks) if (!blockFiles(to.rel, b, pin).length) fail(`release ${tag} has no block ${b}`);
    // Files the partner's .gitignore covers (built output such as a block's dist/) are its build's, not the copy's:
    // neither side of the merge holds them, and none is written. A stale copy of the base's build (left by an older
    // init, byte for byte as released and changed since) goes, so nothing serves last release's screens by mistake.
    const baseList = pin.blocks.flatMap((b) => blockFiles(from.rel, b, pin));
    const theirList = pin.blocks.flatMap((b) => blockFiles(to.rel, b, pin));
    const ignored = ignoredPaths(root, [...new Set([...baseList, ...theirList])]);
    // White-label: both releases are rendered into the partner's namespace first, so the merge below runs in the partner's own
    // space and every conflict hunk is the partner's TypeScript. Plain mode merges the files as released.
    let baseDir = from.dir, theirDir = to.dir, baseSha = from.rel.files, theirSha = to.rel.files;
    if (pin.v2) {
      baseDir = path.join(work, "rendered", base);
      theirDir = path.join(work, "rendered", tag);
      baseSha = {};
      theirSha = {};
      for (const [list, src, dst, sums] of [[baseList, from.dir, baseDir, baseSha], [theirList, to.dir, theirDir, theirSha]]) {
        for (const f of list) {
          const buf = toPartner(fs.readFileSync(path.join(src, f)), pin, f, `${f} of ${src === from.dir ? base : tag}`);
          fs.mkdirSync(path.dirname(path.join(dst, f)), { recursive: true });
          fs.writeFileSync(path.join(dst, f), buf, { mode: fs.statSync(path.join(src, f)).mode & 0o777 });
          sums[f] = sha256(buf);
        }
      }
    }
    const stale = [...ignored].filter((f) => {
      const p = path.join(root, BLOCKS, f);
      return baseSha[f] && baseSha[f] !== theirSha[f] && fs.existsSync(p) && sha256(fs.readFileSync(p)) === baseSha[f];
    });
    const baseFiles = baseList.filter((f) => !ignored.has(f)).map((f) => [f, path.join(baseDir, f)]);
    const theirFiles = theirList.filter((f) => !ignored.has(f)).map((f) => [f, path.join(theirDir, f)]);
    const ourList = pin.blocks.flatMap((b) => partnerFiles(root, b));
    // A database step that lies here has run on this partner's data, and its sum was written down when it did: it stays to
    // the letter, whatever the release has under that name, also where the change came home.
    const standing = new Set(ourList.filter((f) => /(^|\/)migrations\/.+\.sql$/.test(f))), otherSql = [];
    const same = (sql) => sql.replace(/--.*$/gm, "").replace(/\s+/g, " ").trim();
    for (const row of theirFiles) {
      const [f, from] = row;
      if (!standing.has(f)) continue;
      const mine = path.join(root, BLOCKS, f), [a, b] = [mine, from].map((p) => fs.readFileSync(p, "utf8"));
      if (a !== b && same(a) !== same(b)) otherSql.push(f);
      row[1] = mine;
    }
    for (const f of standing) if (baseList.includes(f) && !theirList.includes(f)) theirFiles.push([f, path.join(root, BLOCKS, f)]);
    // A file whose change came home goes into the merge as if it had never been changed: as it was in the base, under the
    // name it had there, or not at all when the partner had added it. So the release's version is what is left.
    const { homeOf, movedSince } = await notes(), home = homeOf(to.dir), baseNames = new Map(baseFiles), ourNames = new Set(ourList), homed = [];
    const ourFiles = [];
    for (const f of ourList) {
      const file = path.join(root, BLOCKS, f), sha = sha256(toUpstream(fs.readFileSync(file), pin, f));
      if (standing.has(f) || !Object.hasOwn(home, sha) || sha256(fs.readFileSync(file)) === baseSha[f]) {
        ourFiles.push([f, file]);
        continue;
      }
      homed.push(f);
      const was = home[sha];
      if (baseNames.has(was) && (was === f || !ourNames.has(was))) ourFiles.push([was, baseNames.get(was)]);
    }
    const B = hashes(baseFiles), O = hashes(ourFiles), T = hashes(theirFiles); // before the result overwrites the copy

    // base -> theirs on one branch, base -> ours on the other, then git merges them: renames, deletions and binaries
    // included. diff3 markers show base's lines between the two sides.
    const repo = path.join(work, "merge");
    scratchRepo(repo);
    commitTree(repo, baseFiles, `base ${base}`);
    git(repo, ["switch", "-q", "-c", tag]);
    commitTree(repo, theirFiles, `base ${tag}`);
    git(repo, ["switch", "-q", "-c", "yours", "base"]);
    commitTree(repo, ourFiles, "your copy");
    let mergeOut = "";
    try {
      mergeOut = git(repo, ["-c", "merge.conflictStyle=diff3", "merge", "--no-ff", "--no-commit", "-q", tag]);
    } catch (e) {
      mergeOut = `${e.stdout ?? ""}${e.stderr ?? ""}`;
      if (!/CONFLICT/.test(mergeOut)) fail(`git merge failed: ${mergeOut.trim().split("\n").slice(-3).join(" ")}`);
    }
    const conflicts = git(repo, ["diff", "--name-only", "--diff-filter=U", "-z"]).split("\0").filter(Boolean);
    const kinds = new Map();
    for (const line of mergeOut.split("\n")) {
      const m = /^CONFLICT \(([^)]+)\)/.exec(line.trim());
      if (m) for (const f of conflicts) if (line.includes(f)) kinds.set(f, m[1]);
    }
    // git labels the sides HEAD and the merge base's sha: name them yours, the base tag and the new tag.
    for (const f of conflicts) {
      const p = path.join(repo, f);
      if (!fs.existsSync(p)) continue;
      const buf = fs.readFileSync(p);
      if (buf.includes(0)) continue;
      fs.writeFileSync(p, buf.toString("utf8").replace(/^<<<<<<< HEAD$/gm, "<<<<<<< yours").replace(/^\|\|\|\|\|\|\| .*$/gm, `||||||| ${base}`));
    }

    // The result goes back over the partner's copy: every file of the merge, and none it dropped.
    const result = walk(repo);
    const resultSet = new Set(result);
    if (!look) {
      for (const f of ourList) if (!resultSet.has(f)) fs.rmSync(path.join(root, BLOCKS, f));
      for (const f of stale) fs.rmSync(path.join(root, BLOCKS, f));
      for (const f of result) copy(path.join(repo, f), path.join(root, BLOCKS, f));
      fs.writeFileSync(path.join(root, pin.v2 ? LOCK : MARKER), markerText(pin, tag, to.rel, to.dir, theirList.filter((f) => !ignored.has(f)), new Map(Object.entries(theirSha))));
      writePin(root, pin, tag);
    }

    // What happened to each file, for the report.
    const edited = [...new Set([...B.keys(), ...O.keys()])].filter((f) => B.get(f) !== O.get(f)).sort();
    const changed = [...new Set([...B.keys(), ...T.keys()])].filter((f) => B.get(f) !== T.get(f)).sort();
    const conflictSet = new Set(conflicts);
    const editedSet = new Set(edited);
    const kept = edited.filter((f) => !changed.includes(f));
    const merged = edited.filter((f) => changed.includes(f) && !conflictSet.has(f) && O.get(f) !== T.get(f));
    const replaced = [...new Set([...changed.filter((f) => !editedSet.has(f) && !conflictSet.has(f)), ...homed])].sort();
    // The places that name a block by version follow the new block versions (package-lock.json and the partner's own
    // workspaces), so `npm ci` installs what the merge wrote. A package.json in conflict waits for its owner.
    let lock = null, lockErr = "";
    if (!look && !conflicts.length) {
      try {
        lock = lockStep(root);
      } catch (e) {
        if (!(e instanceof Fail)) throw e;
        lockErr = e.message;
      }
    }
    const settings = movedSettings(root, baseFiles, theirFiles), asks = [...otherSql.map((f) => `${BLOCKS}/${f} has run here and stays as it is, but ${tag} has other SQL in it: a new step of your own brings the difference`), ...movedSince(to.dir, base)];
    const lines = [
      `${pin.v2 ? "Blocks" : "SISO base"} ${base} -> ${tag} for ${pin.blocks.join(", ")}.${look ? " (look only)" : ""}`,
      `${changed.length} file(s) changed in base; ${edited.length} file(s) edited in this copy since ${base}.`,
      ...(homed.length ? [`- your changes that are in ${tag} itself now, so its version is used: ${homed.length}`, ...homed.map((f) => `  - ${BLOCKS}/${f}`)] : []),
      `- kept as edited here (base did not touch them): ${kept.length}`,
      ...kept.map((f) => `  - ${BLOCKS}/${f}`),
      `- edited here and changed in base, merged cleanly: ${merged.length}`,
      ...merged.map((f) => `  - ${BLOCKS}/${f}`),
      ...(ignored.size ? [`- left to your build (your .gitignore covers them): ${underDirs([...ignored])}${stale.length ? `; ${stale.length} stale copy(ies) of ${base}'s build removed` : ""}`] : []),
      ...(lock ? [`- versions moved to match: ${lock.moved.length}${lock.npm ? " (and npm resolved a changed dependency)" : ""}`, ...lock.moved.map((m) => `  - ${m}`)] : []),
      ...(lockErr ? [`- versions moved to match: not done: ${lockErr}`] : []),
      ...(settings.length ? [`- settings that are something else now when nobody sets them: ${settings.length}`, ...settings.map((one) => `  - ${one}`)] : []),
      ...(asks.length ? [`- for your own code to answer: ${asks.length}`, ...asks.map((one) => `  - ${one}`)] : []),
      `- conflicts: ${conflicts.length}`,
      ...conflicts.map((f) => `  - ${BLOCKS}/${f} (${kinds.get(f) || "content"})`),
    ];
    if (!look && conflicts.length) {
      fs.writeFileSync(
        path.join(root, CONFLICTS),
        [
          `# Upgrade ${base} -> ${tag}: ${conflicts.length} conflict(s)`,
          "",
          "Each file below was edited here and changed in base at the same place. The file holds both: your lines after",
          `\`<<<<<<< yours\`, ${base}'s lines after \`||||||| ${base}\`, and the new release's after \`=======\` up to`,
          `\`>>>>>>> ${tag}\`. Keep what is right, remove the markers, then delete this file. \`check\` fails until then.`,
          `Then run \`node ${BLOCKS}/${TOOL} lock\`, so package-lock.json and your package.json files name the new block versions.`,
          "",
          ...conflicts.map((f) => `- \`${BLOCKS}/${f}\` (${kinds.get(f) || "content"})`),
          "",
        ].join("\n"),
      );
    }
    const report = lines.join("\n");
    if (json) {
      console.log(JSON.stringify({
        kind: "blocks",
        from: base,
        to: tag,
        replaced: replaced.map((f) => `${BLOCKS}/${f}`),
        merged: merged.map((f) => `${BLOCKS}/${f}`),
        clashes: conflicts.map((f) => `${BLOCKS}/${f}`),
        kept: kept.map((f) => `${BLOCKS}/${f}`),
        homed: homed.map((f) => `${BLOCKS}/${f}`),
        moved: asks,
        settings,
        lockFiles: lock?.files ?? [],
        lockErr,
      }));
      if (lockErr) return 1;
      return !look && conflicts.length ? 3 : 0;
    }
    console.log(report);
    if (lockErr) fail(`the merge is written, the lock is not: ${lockErr}`);
    if (look) return 0;
    if (!pr) {
      if (conflicts.length) {
        console.log(`CONFLICTS ${conflicts.length}: listed in ${CONFLICTS}; nothing was overwritten`);
        return 3;
      }
      console.log(`upgrade: ${tag} merged into ${BLOCKS}/; review and commit ${[BLOCKS, pin.name, ...(lock?.files ?? [])].join(", ")}`);
      return 0;
    }
    const label = pin.v2 ? `${KIT.profile.commit_prefix} ${tag}` : `SISO base ${tag}`;
    git(root, ["add", "--all", "--", BLOCKS, pin.name, ...(lock?.files ?? [])]);
    git(root, ["commit", "-q", "-m", `${label} (from ${base})${conflicts.length ? `: ${conflicts.length} conflict(s) to resolve` : ""}\n\n${report}`]);
    git(root, ["push", "-q", "-u", "origin", branch], { stdio: ["ignore", "pipe", "inherit"] });
    const body = [
      report,
      "",
      conflicts.length
        ? `**${conflicts.length} conflict(s).** Each is marked in its file and listed in \`${CONFLICTS}\`: resolve them on this branch, delete that file, then mark the PR ready.`
        : "No conflicts: every edit made here is kept.",
      "",
      `Made by \`node ${BLOCKS}/host/bin/vendor.mjs upgrade ${tag} --pr\`. The owner of this repo merges it.`,
    ].join("\n");
    const args = ["pr", "create", "--head", branch, "--title", `${label} (from ${base})${conflicts.length ? `: ${conflicts.length} conflict(s)` : ""}`, "--body", body];
    if (conflicts.length) args.push("--draft");
    const url = execFileSync("gh", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
    console.log(`PR ${url}${conflicts.length ? ` (draft: ${conflicts.length} conflict(s))` : ""}`);
    return 0;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// ---------- lock: the places that name a block by version, in step with blocks/ ----------
// Lifted from a partner's own tools/blocks/lock.mjs (16 Nov 2026): v0.1.29's upgrade moved blocks/<id>/package.json, while
// package-lock.json and the partner's workspaces that depend on a block still named the old versions, and a clean image
// build stopped at `npm ci` with E404.

const KINDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];

/** A version spec moved to `version`, keeping a ^ or ~; null when it already names it or is not a plain version. */
function retarget(spec, version) {
  const m = /^([\^~]?)(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]*)?)$/.exec(String(spec));
  return m && m[2] !== version ? `${m[1]}${version}` : null;
}

/**
 * package-lock.json, and each package.json of the partner's that names a block, moved to the versions blocks/ holds.
 * A block whose other dependencies changed needs npm to resolve them: `npm install --package-lock-only` runs then
 * (SISO_BLOCKS_NPM=0: it does not, and this fails naming the command). check: writes nothing, runs nothing.
 * Returns { moved: lines, stale: why npm is needed, files: the files written, npm: whether npm ran }.
 */
function lockStep(root, { check = false } = {}) {
  const res = { moved: [], stale: [], files: [], npm: false };
  if (!fs.existsSync(path.join(root, "package-lock.json"))) return res;
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
  const write = (f, v) => fs.writeFileSync(path.join(root, f), `${JSON.stringify(v, null, 2)}\n`);
  const blocks = new Map(); // package name -> version, of every block in blocks/
  for (const id of fs.existsSync(path.join(root, BLOCKS)) ? fs.readdirSync(path.join(root, BLOCKS)).sort() : []) {
    const f = `${BLOCKS}/${id}/package.json`;
    if (!fs.existsSync(path.join(root, f))) continue;
    const pkg = read(f);
    if (pkg.name && pkg.version) blocks.set(pkg.name, pkg.version);
  }
  const pinned = new Set(readPin(root).blocks);
  const lock = read("package-lock.json");
  const step = (entry, where) => {
    let changed = false;
    for (const kind of KINDS) {
      for (const [name, spec] of Object.entries(entry?.[kind] ?? {})) {
        const next = blocks.has(name) ? retarget(spec, blocks.get(name)) : null;
        if (!next) continue;
        res.moved.push(`${where}: ${name} ${spec} -> ${next}`);
        entry[kind][name] = next;
        changed = true;
      }
    }
    return changed;
  };
  const others = (deps) => JSON.stringify(Object.entries(deps ?? {}).filter(([n]) => !blocks.has(n)).sort(([a], [b]) => (a < b ? -1 : 1)));
  const pkgs = [];
  for (const ws of Object.keys(lock.packages ?? {}).filter((k) => !k.startsWith("node_modules/") && !k.includes("/node_modules/"))) {
    const file = ws ? `${ws}/package.json` : "package.json";
    if (!fs.existsSync(path.join(root, file))) continue;
    const pkg = read(file);
    const entry = lock.packages[ws];
    if (!ws.startsWith(`${BLOCKS}/`)) {
      // One of the partner's own workspaces (or the root): its package.json and its lock entry follow the blocks.
      if (step(pkg, file)) pkgs.push([file, pkg]);
      step(entry, `package-lock.json ${ws || "(root)"}`);
      continue;
    }
    // A block: its package.json is the source, and the lock entry copies it. One the partner made, beside the pinned ones, is
    // their own code: what it names moves like the rest of theirs.
    if (!pinned.has(ws.slice(BLOCKS.length + 1)) && step(pkg, file)) pkgs.push([file, pkg]);
    if (entry.version !== pkg.version) {
      res.moved.push(`package-lock.json ${ws}: version ${entry.version} -> ${pkg.version}`);
      entry.version = pkg.version;
    }
    for (const kind of KINDS) {
      const want = Object.fromEntries(Object.entries(pkg[kind] ?? {}).filter(([n]) => blocks.has(n)));
      const have = Object.fromEntries(Object.entries(entry[kind] ?? {}).filter(([n]) => blocks.has(n)));
      for (const n of new Set([...Object.keys(want), ...Object.keys(have)])) {
        if (want[n] === have[n]) continue;
        res.moved.push(`package-lock.json ${ws}: ${n} ${have[n] ?? "(none)"} -> ${want[n] ?? "(none)"}`);
        if (want[n] === undefined) delete entry[kind][n];
        else (entry[kind] ??= {})[n] = want[n];
      }
      if (entry[kind] && !Object.keys(entry[kind]).length) delete entry[kind];
      if (others(pkg[kind]) !== others(entry[kind])) res.stale.push(`${file} ${kind}`);
    }
  }
  if (check) return res;
  for (const [file, pkg] of pkgs) {
    write(file, pkg);
    res.files.push(file);
  }
  if (res.moved.length) {
    write("package-lock.json", lock);
    res.files.push("package-lock.json");
  }
  if (res.stale.length) {
    const cmd = "npm install --package-lock-only --ignore-scripts --no-audit --no-fund";
    const why = `a block's own dependencies changed (${res.stale.join(", ")}), which only npm can resolve`;
    if (process.env.SISO_BLOCKS_NPM === "0") fail(`${why}: run \`${cmd}\`, then \`node ${BLOCKS}/${TOOL} lock --check\``);
    const r = spawnSync("npm", cmd.split(" ").slice(1), { cwd: root, stdio: ["ignore", "inherit", "inherit"], shell: process.platform === "win32" });
    if (r.status !== 0) fail(`${why}, and \`${cmd}\` failed (exit ${r.status ?? r.error?.message}): run it where the registry is reachable`);
    res.npm = true;
    if (!res.files.includes("package-lock.json")) res.files.push("package-lock.json");
  }
  return res;
}

function lockCmd(root, { check }) {
  if (!fs.existsSync(path.join(root, "package-lock.json"))) {
    console.log("lock: no package-lock.json here; nothing to keep in step");
    return 0;
  }
  const r = lockStep(root, { check });
  for (const m of r.moved) console.log(`  ${m}`);
  if (check) {
    for (const s of r.stale) console.log(`  ${s}: differs from package-lock.json beyond block versions (npm install --package-lock-only)`);
    const n = r.moved.length + r.stale.length;
    console.log(n ? `FAIL lock: ${n} place(s) out of step with ${BLOCKS}/ (run: node ${BLOCKS}/${TOOL} lock)` : `PASS lock: every place names the versions in ${BLOCKS}/`);
    return n ? 1 : 0;
  }
  console.log(r.files.length ? `lock: moved ${r.moved.length} place(s)${r.npm ? "; npm resolved the changed dependencies" : ""}; commit ${r.files.join(", ")}` : "lock: already in step");
  return 0;
}

// ---------- check (offline) ----------

const MARK_RE = /^(<<<<<<< |>>>>>>> )/m;

// What a rendered file may keep is namespace.mjs's: its small allowlist, the tool's own files, where code came from, and
// (unless namespace.brand_strict is true) prose. A partner adds its own globs to namespace.brand_allow in blocks.json.

/** The reverse brand guard: [{ file, line, token }] for every upstream name in the partner's rendered files and paths. */
function brandHits(root, pin, files) {
  const opts = { strict: pin.ns?.brand_strict === true, allow: pin.brandAllow };
  const hits = [];
  for (const f of files) {
    const buf = fs.readFileSync(path.join(root, BLOCKS, f));
    for (const h of KIT.ns.fileBrandHits(f, buf.includes(0) ? null : buf.toString("latin1"), opts)) hits.push({ file: `${BLOCKS}/${f}`, ...h });
  }
  return hits;
}

async function check(root, opts = {}) {
  const pin = readPin(root);
  const marker = readMarker(root, pin);
  if (pin.v2) await kit(pin, blockIds(marker.files));
  const problems = [];
  if (marker.tag !== pin.release) problems.push(`${pin.v2 ? LOCK : MARKER} is ${marker.tag}, ${pin.name} pins ${pin.release}`);
  const files = marker.files || {};
  const edited = [], added = [], removed = [], held = [];
  const git_ = isGit(root);
  for (const b of pin.blocks) {
    const listed = blockFiles(marker, b, pin);
    if (!listed.length) problems.push(`${b}: not in ${pin.v2 ? LOCK : MARKER}`);
    if (!fs.existsSync(path.join(root, BLOCKS, b))) {
      problems.push(`${BLOCKS}/${b}/: missing`);
      continue;
    }
    if (git_ && !git(root, ["ls-files", "--", `${BLOCKS}/${b}`]).trim()) problems.push(`${BLOCKS}/${b}/: not in git (the source is kept in this repo)`);
    const ours = partnerFiles(root, b);
    held.push(...ours);
    const ourSet = new Set(ours);
    const missing = listed.filter((f) => !ourSet.has(f));
    const ignored = ignoredPaths(root, missing); // built output the partner's build makes: not removed, just not kept
    for (const f of missing) if (!ignored.has(f)) removed.push(f);
    for (const f of ours) {
      const buf = fs.readFileSync(path.join(root, BLOCKS, f));
      if (!(f in files)) added.push(f);
      else if (sha256(buf) !== files[f]) edited.push(f);
      else continue;
      if (!buf.includes(0) && MARK_RE.test(buf.toString("utf8"))) problems.push(`${BLOCKS}/${f}: an unresolved conflict (markers in the file)`);
    }
  }
  if (fs.existsSync(path.join(root, CONFLICTS))) problems.push(`${CONFLICTS}: the last upgrade's conflicts are not resolved`);
  const drift = edited.length + added.length + removed.length;
  if (pin.v2) {
    const max = opts.maxDrift ?? (Number.isInteger(pin.ns?.max_drift) ? pin.ns.max_drift : null);
    if (max !== null && drift > max) problems.push(`drift: ${drift} file(s) differ from ${marker.tag} (${edited.length} edited, ${added.length} added, ${removed.length} removed), more than --max-drift ${max}`);
    if (opts.brandGuard !== false) {
      const hits = brandHits(root, pin, held);
      for (const h of hits.slice(0, 20)) problems.push(`${h.file}${h.line ? `:${h.line}` : ": the path"}: names the upstream ("${h.token}"); a white-label copy says only its own names (namespace.brand_allow lists files that may)`);
      if (hits.length > 20) problems.push(`... and ${hits.length - 20} more upstream name(s)`);
    }
  }
  const list = (word, xs) => (xs.length ? [`${xs.length} file(s) ${word} here:`, ...xs.map((f) => `  ${BLOCKS}/${f}`)] : []);
  const detail = [...list("edited", edited), ...list("added", added), ...list("removed", removed)];
  if (problems.length) {
    for (const p of problems) console.error(`  ${p}`);
    console.error(`FAIL blocks: ${problems.length} problem(s) on base ${marker.tag}`);
    return 1;
  }
  for (const l of detail) console.log(l);
  console.log(`PASS blocks: ${pin.blocks.join(", ")} on base ${marker.tag}; ${edited.length} edited, ${added.length} added, ${removed.length} removed here${pin.v2 ? `; drift ${drift}` : ""}`);
  return 0;
}

// ---------- diff: the partner's edits, from the release root ----------

async function diff(root, only) {
  const pin = readPin(root);
  const marker = readMarker(root, pin);
  if (pin.v2) await kit(pin, blockIds(marker.files));
  const blocks = only.length ? only : pin.blocks;
  for (const b of blocks) if (!pin.blocks.includes(b)) fail(`${b} is not pinned`);
  const work = tmp();
  try {
    const from = await release(marker.tag, work);
    const repo = path.join(work, "diff");
    scratchRepo(repo);
    const baseList = blocks.flatMap((b) => blockFiles(from.rel, b, pin));
    const ignored = ignoredPaths(root, baseList);
    commitTree(repo, baseList.filter((f) => !ignored.has(f)).map((f) => [f, path.join(from.dir, f)]), `base ${marker.tag}`);
    const ours = blocks.flatMap((b) => partnerFiles(root, b));
    for (const f of walk(repo)) fs.rmSync(path.join(repo, f));
    for (const f of ours) {
      // White-label: the partner's own namespace goes back to the upstream's before it is compared, so the patch reads as the
      // upstream's own source and holds only the partner's edits.
      if (pin.v2) {
        fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true });
        fs.writeFileSync(path.join(repo, f), toUpstream(fs.readFileSync(path.join(root, BLOCKS, f)), pin, f), { mode: fs.statSync(path.join(root, BLOCKS, f)).mode & 0o777 });
      } else copy(path.join(root, BLOCKS, f), path.join(repo, f));
    }
    git(repo, ["add", "-A"]);
    // The prefixes are named: a machine whose git sets diff.mnemonicPrefix wrote c/ and i/, and the patch read differently there.
    const patch = git(repo, ["diff", "--cached", "--binary", "--src-prefix=a/", "--dst-prefix=b/"]);
    const names = git(repo, ["diff", "--cached", "--name-only"]).split("\n").filter(Boolean);
    const extraWords = pin.v2 ? [KIT.profile.scope.slice(1)] : [];
    const { loadDictionary } = await beside("tenant-words.mjs"), { scanPatch } = await beside("leak-guard.mjs");
    const dict = loadDictionary(process.env.TENANT_GUARD_REGISTRY, { words: extraWords });
    const hits = scanPatch(patch, dict);
    if (hits.length) {
      console.error(hits.slice(0, 20).map((h) => `  ${h.file}${h.line ? `:${h.line}` : ""}: ${h.why}`).join("\n"));
      const onlyTenant = hits.every((h) => h.tenant);
      fail(
        onlyTenant
          ? `tenant guard: ${hits.length} line(s) of the patch name a tenant; take the partner's words out into settings, then diff again (no patch written)`
          : `leak guard: ${hits.length} line(s) of the patch hold keys, personal data or private addresses; take them out, then diff again (no patch written)`,
      );
    }
    process.stdout.write(patch);
    let origin = "<partner repo>@<sha>";
    if (isGit(root)) {
      try {
        const url = git(root, ["remote", "get-url", "origin"]).trim();
        const repoName = /github\.com[/:](.+?)(?:\.git)?$/.exec(url)?.[1] || url;
        origin = `${repoName}@${git(root, ["rev-parse", "--short=12", "HEAD"]).trim()}`;
      } catch {
        // no origin: the placeholder stays
      }
    }
    console.error(`diff: ${names.length} file(s) differ from ${marker.tag}. In the upstream checkout: git apply --3way --directory=packages/siso-blocks <patch>`);
    if (names.length) console.error(`Origin: ${origin} ${names.map((f) => `${BLOCKS}/${f}`).join(" ")}`);
    return 0;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// ---------- main ----------

const USAGE = "usage: vendor.mjs init <tag> | upgrade <tag> [--pr] [--look] [--json] | check [--max-drift <N>] [--no-brand-guard] | diff [<block>...] | lock [--check]   [--root <repo root>]";
async function main(argv) {
  const flags = new Set(["--pr", "--look", "--json", "--check", "--no-brand-guard"]);
  const valued = new Set(["--root", "--max-drift"]);
  const opt = {}, rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (valued.has(argv[i])) opt[argv[i]] = argv[++i] ?? fail(`${argv[i - 1]} needs a value`);
    else if (flags.has(argv[i])) opt[argv[i]] = true;
    else rest.push(argv[i]);
  }
  const root = path.resolve(opt["--root"] ?? process.cwd());
  const [cmd, ...args] = rest;
  let maxDrift;
  if (opt["--max-drift"] !== undefined) {
    if (!/^\d+$/.test(opt["--max-drift"])) fail("--max-drift needs a whole number of files");
    maxDrift = Number(opt["--max-drift"]);
  }
  if (cmd === "init" && args[0]) return init(root, args[0]).then(() => 0);
  if (cmd === "upgrade" && args[0]) return upgrade(root, args[0], { pr: !!opt["--pr"], look: !!opt["--look"], json: !!opt["--json"] });
  if (cmd === "check") return check(root, { maxDrift, brandGuard: !opt["--no-brand-guard"] });
  if (cmd === "diff") return diff(root, args);
  if (cmd === "lock") return lockCmd(root, { check: !!opt["--check"] });
  fail(USAGE);
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code ?? 0),
  (e) => {
    console.error(`FAIL vendor: ${e instanceof Fail ? e.message : e.stack || e}`);
    process.exit(1);
  },
);
