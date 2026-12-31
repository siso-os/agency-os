#!/usr/bin/env node
// Bump one borrowed engine in one block to a new upstream tag, by digest, with no patches. Then run that block's tests.
//   DATABASE_URL_TEST=postgres://… node bin/bump.mjs <block> <app | upstream> <tag> [--no-test]
// 1. Ask the image's registry (no docker needed) for the digest of <tag>. It must be a multi-arch index with linux/amd64.
// 2. Write the new version and digest into <block>/block.json, and swap the old digest in every file of the block.
// 3. Run <block>/test/ on real Postgres. The last line is PASS or FAIL; a failed test leaves the edit in place, so the
//    caller can still open the PR and show the failure.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const PKG = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const [block, app, wanted] = args.filter((a) => !a.startsWith("--"));
const noTest = args.includes("--no-test");
const fail = (msg) => {
  console.error(`FAIL bump: ${msg}`);
  process.exit(1);
};
if (!block || !app || !wanted) fail("usage: node bin/bump.mjs <block> <app | upstream> <tag> [--no-test]");

const blockFile = join(PKG, block, "block.json");
let meta;
try {
  meta = JSON.parse(readFileSync(blockFile, "utf8"));
} catch {
  fail(`no ${block}/block.json`);
}
const entry = app === "upstream" ? meta.origin?.upstream : meta.origin?.tools?.find((t) => t.app === app);
if (!entry?.image || !entry.digest) fail(`${block}/block.json has no image for '${app}'`);

// --- 1. the registry: image "ghcr.io/x/y:stable" or "listmonk/listmonk" -> host + repository
function parseImage(image) {
  const ref = image.replace(/@.*$/, "").replace(/:[^/:]+$/, "");
  const parts = ref.split("/");
  const isHost = parts.length > 1 && /[.:]|^localhost$/.test(parts[0]);
  const host = isHost ? parts.shift() : "registry-1.docker.io";
  const repo = parts.join("/");
  return { host, repo: !isHost && parts.length === 1 ? `library/${repo}` : repo };
}
const ACCEPT = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");
const tokens = new Map();
async function registryGet(host, repo, path) {
  const url = `https://${host}/v2/${repo}/${path}`;
  const headers = { Accept: ACCEPT };
  if (tokens.has(host)) headers.Authorization = `Bearer ${tokens.get(host)}`;
  let res = await fetch(url, { headers });
  if (res.status === 401) {
    // Anonymous pull token, from the realm the registry names (ghcr.io, Docker Hub, quay.io all work this way).
    const how = res.headers.get("www-authenticate") ?? "";
    const field = (k) => new RegExp(`${k}="([^"]*)"`).exec(how)?.[1];
    const realm = field("realm");
    if (!realm) fail(`${host} wants a sign-in this script cannot give`);
    const q = new URLSearchParams({ scope: `repository:${repo}:pull` });
    if (field("service")) q.set("service", field("service"));
    const t = await (await fetch(`${realm}?${q}`)).json();
    tokens.set(host, t.token ?? t.access_token);
    headers.Authorization = `Bearer ${tokens.get(host)}`;
    res = await fetch(url, { headers });
  }
  return res;
}
const { host, repo } = parseImage(entry.image);
const candidates = [...new Set([wanted, wanted.startsWith("v") ? wanted.slice(1) : `v${wanted}`])];
let tag, digest, index;
for (const t of candidates) {
  const res = await registryGet(host, repo, `manifests/${t}`);
  if (res.status === 404) continue;
  if (!res.ok) fail(`${host}/${repo}:${t} answered ${res.status}`);
  tag = t;
  digest = res.headers.get("docker-content-digest");
  index = await res.json();
  break;
}
if (!tag) fail(`${host}/${repo} has no tag ${candidates.join(" or ")}`);
if (!/^sha256:[0-9a-f]{64}$/.test(digest ?? "")) fail(`${host}/${repo}:${tag} gave no digest`);
const platforms = (index.manifests ?? [])
  .map((m) => m.platform)
  .filter((p) => p && p.os !== "unknown")
  .map((p) => `${p.os}/${p.architecture}${p.variant ? `/${p.variant}` : ""}`);
if (!index.manifests) fail(`${host}/${repo}:${tag} is a single-platform image; a block pins a multi-arch index`);
if (!platforms.includes("linux/amd64")) fail(`${host}/${repo}:${tag} has no linux/amd64 (${platforms.join(", ")})`);

const from = { version: entry.version, digest: entry.digest };
if (from.digest === digest) {
  console.log(`PASS bump: ${block} ${app} already at ${tag} ${digest}`);
  process.exit(0);
}

// --- 2. the edit: block.json, then the old digest everywhere else in the block (compose files, docs)
entry.version = tag;
entry.digest = digest;
writeFileSync(blockFile, JSON.stringify(meta, null, 2) + "\n");
const touched = [`${block}/block.json`];
const stale = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      walk(p);
      continue;
    }
    if (p === blockFile || /\.(png|jpe?g|gif|webp|ico|woff2?|gz|zip|pdf)$/i.test(name)) continue;
    const text = readFileSync(p, "utf8");
    if (text.includes(from.digest)) {
      writeFileSync(p, text.split(from.digest).join(digest));
      touched.push(relative(PKG, p));
    }
    const bare = String(from.version).replace(/^v/, "");
    if (new RegExp(`(?<![\\d.])v?${bare.replace(/\./g, "\\.")}(?![\\d.])`).test(text)) stale.push(relative(PKG, p));
  }
})(join(PKG, block));
console.log(`${block} ${app}: ${from.version} -> ${tag}`);
console.log(`  digest ${digest} (${host}/${repo}, ${platforms.join(", ")})`);
console.log(`  changed: ${touched.join(", ")}`);
if (stale.length) console.log(`  still says ${from.version} (read and update by hand if it describes the image): ${stale.join(", ")}`);

// --- 3. the block's own tests
const summary = `${block} ${app} ${from.version} -> ${tag} ${digest}`;
if (noTest) {
  console.log(`PASS bump: ${summary} (tests not run)`);
  process.exit(0);
}
if (!process.env.DATABASE_URL_TEST) fail(`${summary}: DATABASE_URL_TEST is not set; the block's tests need a real Postgres 16`);
try {
  execFileSync("npx", ["vitest", "run", `${block}/test/`], { cwd: PKG, stdio: "inherit" });
} catch {
  fail(`${summary}: the ${block} block's tests failed (the edit is left in place)`);
}
console.log(`PASS bump: ${summary}; the ${block} block's tests pass`);
