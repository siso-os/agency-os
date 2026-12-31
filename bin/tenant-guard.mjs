#!/usr/bin/env node
// Tenant guard: a SISO block names no tenant. Fails (exit 1) on a partner's name, domain, header or package anywhere in
// a file's text or path, so a release can never carry one partner's words to another. In this package PROVENANCE.md, our
// hand-over notes (docs/handoff-…/) and tenants.json, the list itself, may name them, and none of them ships; a folder named
// here (a release, a copy) has no such place.
// Usage: node bin/tenant-guard.mjs [--names] [dir] (default: this package).
// `--names` is for a folder that is no public copy of the source, such as a built site: partner names, home directories
// and machine names. Example contacts in borrowed parts lose their folder in a bundle, so only the source is read for contacts.
// Where the words come from: host/bin/tenant-words.mjs. Without any it says that nothing was looked for, and fails where releases are made.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { loadDictionary, tenantWord } from "../host/bin/tenant-words.mjs";

const home = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2), namesOnly = args[0] === "--names", given = args[namesOnly ? 1 : 0];
const root = given ?? home;
// Public exports are scanned from the private checkout. Installed releases run their
// own guard with an external registry and never receive this policy or dictionary.
const registry = join(home, "tenants.json");
const releasing = existsSync(join(home, "bin/release.mjs"));
if (releasing && !existsSync(registry)) {
  console.error("FAIL tenant-guard: tenants.json is gone from the package releases are made from");
  process.exit(1);
}
const staged = Boolean(given) && existsSync(registry), copy = staged && !namesOnly;
const SKIP_DIRS = new Set(["node_modules", ".git"]);
const SKIP_FILES = new Set(given ? [] : ["package-lock.json", "PROVENANCE.md", "tenants.json"]);
const NOTES = given ? /$^/ : /^docs\/handoff-[^/]+$/;
// Substrings that are never innocent, then whole words (a letter or digit on either side means another word).
const extra = copy ? JSON.parse(readFileSync(registry, "utf8")).publicOnly : undefined;
const dict = loadDictionary(undefined, extra);
if (!dict.anywhere && !dict.words) {
  console.log("tenant-guard: no list of words here (tenants.json, TENANT_GUARD_REGISTRY), so nothing was looked for");
  process.exit(0);
}
const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|pdf|gz|zip)$/i;

const excludeFile = join(home, "public-exclude.txt");
const excluded = copy && existsSync(excludeFile)
  ? readFileSync(excludeFile, "utf8").split("\n").map(line => line.split("#")[0].trim()).filter(Boolean)
  : [];
if (copy && releasing && !excluded.length) {
  throw new Error("Missing or empty public-exclude.txt");
}

function isExcluded(path) {
  return excluded.some(p => p.endsWith("/") ? path.startsWith(p) || path === p.slice(0, -1) : path === p);
}

// Resolve literal imports and document links in the destination tree. A dropped
// directory also covers its children, even when the link has an anchor.
function linksToExcluded(file, line) {
  if (!excluded.length) return false;
  const links = /(?:\]\(\s*<?|\b(?:from|import|require)\s*\(?\s*["']|\b(?:href|src)=["'])([^\s'")?#>]+)/g;
  for (const [, target] of line.matchAll(links)) {
    if (/^(?:\w+:|\/\/)/.test(target)) continue;
    const path = posix.resolve("/", posix.dirname(file), target).slice(1);
    if (isExcluded(path)) return true;
  }
  return false;
}

const sampleHost = /(?:^|\.)(?:example\.(?:com|org|net)|example|test|invalid|localhost)$/i;
const samplePhone = /^(?:1?[2-9]\d{2}55501\d{2}|440?(?:2079460|1134960|1632960)\d{3}|447700900\d{3})$/;
// Made-up contacts in our samples and tests, each read by somebody before it went on the list. One that is not there stops the copy.
const samplesFile = join(home, "public-samples.txt");
const samples = new Set(existsSync(samplesFile) ? readFileSync(samplesFile, "utf8").split("\n").map((line) => line.split("#")[0].trim()).filter(Boolean) : []);
const ADDRESS = /\b\d{1,5}\s+(?:\p{Lu}[\p{L}.-]+\s+){1,4}(?:Street|Road|Lane|Avenue|Boulevard|Drive)\b|\b\d{1,5}\s+(?:[Nn]gõ|[Đđ]ường|[Pp]hố)\s+\p{L}+(?:\s+\p{L}+)?/gu;
/** Every contact in a line that is neither from a range kept for examples nor on the list: `[kind, value]`. */
function contactsIn(text) {
  const out = [];
  for (const [value] of text.matchAll(ADDRESS)) out.push(["street address", value.replace(/\s+/g, " ")]);
  for (const [value, user, host] of text.matchAll(/([\w.+-]+)@([\w-]+(?:\.[\w-]+)*\.[a-z]{2,})\b/gi)) {
    if (host === "s.whatsapp.net") { if (!samplePhone.test(user)) out.push(["phone number", user]); }
    // A non-routable mDNS mailbox exercises the vendor guard’s negative cases.
    else if (!sampleHost.test(host) && !(host === "inbox.local" && user === "nilo")) out.push(["email address", value]);
  }
  for (const [value] of text.matchAll(/(?<![\w.])\+\d(?:[ ().-]{0,3}\d){8,14}(?!\d)/g)) {
    const number = value.replace(/\D/g, "");
    if (!samplePhone.test(number)) out.push(["phone number", number]);
  }
  return out.filter(([, value]) => !samples.has(value));
}
// Sample contacts in shelf/vendor/ came with parts their makers already publish: only our own names and machines count there.
function privateKind(text, borrowed = false) {
  if (/(?:^|[^\w.-])\/(?:Users|home)\/[\w.-]+\//.test(text)) return "home directory";
  if (/\b[\w.-]+\.ts\.net\b/i.test(text)) return "machine name";
  if (/\bhistory_repo\b/.test(text)) return "repository history";
  return borrowed ? "" : contactsIn(text)[0]?.[0] ?? "";
}

const hits = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    const rel = relative(root, path);
    if (statSync(path).isDirectory()) {
      if (NOTES.test(rel)) continue;
      walk(path);
      continue;
    }
    const privatePath = tenantWord(rel, dict) || (staged && privateKind(rel, namesOnly));
    const label = privatePath ? "[private path]" : rel;
    if (privatePath) hits.push("private identifier in file path");
    if (isExcluded(rel)) hits.push(`${label}: excluded file`);
    if (SKIP_FILES.has(name) || BINARY.test(name)) continue;
    readFileSync(path, "utf8").split("\n").forEach((line, i) => {
      const kind = tenantWord(line, dict) ? "private identifier" : staged && privateKind(line, namesOnly || rel.startsWith("shelf/vendor/"));
      if (linksToExcluded(rel, line)) hits.push(`${label}:${i + 1}: reference to excluded file`);
      if (kind) hits.push(`${label}:${i + 1}: ${kind}`);
    });
  }
}
walk(root);
if (hits.length) {
  console.error(`FAIL tenant-guard: ${hits.length} private item(s)\n${hits.slice(0, 50).join("\n")}`);
  process.exit(1);
}
console.log("PASS tenant-guard: no tenant words");
