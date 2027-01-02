#!/usr/bin/env node
// Knowledge OS vault validator & deterministic guide index compiler:
// fail-closed, zero-dependency native ESM library and CLI (Node stdlib only).
//
// Enforces:
//   1. Strict YAML frontmatter schema (id, title, space, visibility/roles, status,
//      updated_at), kebab-case id uniqueness, real ISO-8601 dates, known statuses.
//   2. Non-widening space ACL wall (doc visibility/roles cannot widen parent space
//      policy; cost/margin/payroll-tagged docs cannot be marked public).
//   3. Live @[fact:...] anchor syntax & symmetry (supports named keys and Agency OS
//      row/person/rule/house mentions, registry existence, ACL scope & value check,
//      and blocks restricted financial facts in public docs).
//   4. Content-addressed asset:<sha256> verification against assets/ with SHA-256
//      digest validation, plus raw external tokenized URL, secret, PII & partner-brand
//      leak detection.
//   5. Deterministic sorted JSON guide index compiler (--write-index / --check-index)
//      that fails closed on drift.
//
// Exit codes:
//   0 — pass (vault valid, and index written or verified without drift)
//   1 — failed validation or index drift
//   2 — invalid CLI usage, unreadable vault/config, or invalid option

import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const SCHEMA = "agency-os.knowledge-vault-guard/1";
export const INDEX_SCHEMA = "agency-os.knowledge-index/1";

export class KnowledgeVaultGuardError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "KnowledgeVaultGuardError";
    this.code = code;
  }
}

export const VALID_STATUSES = Object.freeze([
  "draft",
  "active",
  "review",
  "deprecated",
  "archived",
]);
const VALID_STATUS_SET = new Set(VALID_STATUSES);

// Ordered from narrowest (0) to broadest (4). Lower rank = more restricted.
export const VISIBILITY_RANKS = Object.freeze({
  "owner-only": 0,
  managers: 1,
  team: 2,
  "all-staff": 3,
  public: 4,
});

const VISIBILITY_ALIASES = new Map([
  ["owner-only", "owner-only"],
  ["owner", "owner-only"],
  ["private", "owner-only"],
  ["restricted", "owner-only"],
  ["managers", "managers"],
  ["manager", "managers"],
  ["management", "managers"],
  ["leadership", "managers"],
  ["finance", "managers"],
  ["team", "team"],
  ["department", "team"],
  ["internal", "team"],
  ["all-staff", "all-staff"],
  ["staff", "all-staff"],
  ["workspace", "all-staff"],
  ["company", "all-staff"],
  ["public", "public"],
  ["external", "public"],
  ["customer", "public"],
]);

const ROLE_TO_VISIBILITY = new Map([
  ["owner", "owner-only"],
  ["founder", "owner-only"],
  ["executive", "owner-only"],
  ["admin", "managers"],
  ["finance", "managers"],
  ["hr", "managers"],
  ["manager", "managers"],
  ["managers", "managers"],
  ["lead", "team"],
  ["team", "team"],
  ["ops", "team"],
  ["support", "team"],
  ["warehouse", "team"],
  ["cashier", "all-staff"],
  ["staff", "all-staff"],
  ["all-staff", "all-staff"],
  ["public", "public"],
  ["customer", "public"],
  ["guest", "public"],
]);

const DEFAULT_SPACE_VISIBILITY = new Map([
  ["owner", "owner-only"],
  ["owner-only", "owner-only"],
  ["private", "owner-only"],
  ["executive", "owner-only"],
  ["payroll", "owner-only"],
  ["finance", "managers"],
  ["costing", "managers"],
  ["margins", "managers"],
  ["hr", "managers"],
  ["managers", "managers"],
  ["leadership", "managers"],
  ["internal", "team"],
  ["team", "team"],
  ["operations", "all-staff"],
  ["ops", "all-staff"],
  ["staff", "all-staff"],
  ["handbook", "all-staff"],
  ["public", "public"],
  ["help", "public"],
  ["customers", "public"],
]);

const SENSITIVE_TOPIC_TOKENS = new Set([
  "cost",
  "costs",
  "costing",
  "cogs",
  "margin",
  "margins",
  "markup",
  "payroll",
  "salary",
  "salaries",
  "wage",
  "wages",
  "compensation",
  "commission",
  "commissions",
  "profit",
  "profits",
  "pnl",
  "buy-price",
  "purchase-cost",
  "purchase-price",
  "supplier-cost",
  "landed-cost",
  "unit-cost",
  "net-margin",
  "gross-margin",
]);

const RESTRICTED_FACT_TOKENS = new Set([
  "cost",
  "costs",
  "costing",
  "cogs",
  "margin",
  "margins",
  "markup",
  "payroll",
  "salary",
  "salaries",
  "wage",
  "wages",
  "compensation",
  "commission",
  "commissions",
  "profit",
  "profits",
  "pnl",
  "buy_price",
  "purchase_cost",
  "purchase_price",
  "supplier_cost",
  "landed_cost",
  "unit_cost",
  "net_margin",
  "gross_margin",
  "bank_account",
  "iban",
  "tax_id",
  "ssn",
]);

const SENSITIVE_QUERY_KEYS = new Set([
  "token",
  "access_token",
  "refresh_token",
  "id_token",
  "auth_token",
  "api_token",
  "session_token",
  "key",
  "api_key",
  "apikey",
  "secret",
  "client_secret",
  "password",
  "passwd",
  "pwd",
  "auth",
  "authorization",
  "bearer",
  "jwt",
  "sig",
  "signature",
  "credential",
  "credentials",
  "private_key",
  "x-api-key",
  "x-amz-signature",
  "x-amz-security-token",
  "x-amz-credential",
  "x-goog-signature",
  "x-goog-credential",
]);

const INTERNAL_HOST_SUFFIXES = Object.freeze([
  ".local",
  ".internal",
  ".localhost",
  ".ts" + ".net",
  ".home.arpa",
  ".lan",
  ".corp",
  ".intranet",
]);

const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const ISO_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2}))?$/;
const NAMED_FACT_KEY_RE = /^[a-z][a-z0-9_-]*(?:[./:][a-z0-9][a-z0-9_-]*)*$/;
const LIVE_FACT_RE =
  /^(row|person|rule|house)\/([^/=\s\]]+)\/([^=\s\]]+)=([^;\]]*)(?:;([^\]]*))?$/;

const SAMPLE_EMAIL_HOST_RE =
  /(?:^|\.)(?:example\.(?:com|org|net)|example|test|invalid|localhost)$/i;
const SAMPLE_PHONE_RE =
  /^(?:1?[2-9]\d{2}55501\d{2}|440?(?:2079460|1134960|1632960)\d{3}|447700900\d{3})$/;

const SKIP_DIRS = new Set([".git", "node_modules", ".cache", ".next", "dist"]);

const escRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Deterministic codepoint comparator (locale-independent).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function cmp(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Case- and diacritic-insensitive normalization (including Vietnamese d/D).
 * @param {string} text
 * @returns {string}
 */
export function normalizeForMatch(text) {
  return String(text)
    .normalize("NFD")
    .replace(/\p{Mark}+/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

/**
 * Normalize line endings to LF for deterministic hashing and parsing.
 * @param {string} text
 * @returns {string}
 */
function normalizeLf(text) {
  return String(text).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/**
 * Canonicalize a visibility label or return null if invalid.
 * @param {unknown} raw
 * @returns {keyof typeof VISIBILITY_RANKS | null}
 */
export function normalizeVisibility(raw) {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase();
  return VISIBILITY_ALIASES.get(key) ?? null;
}

/**
 * Validate a real ISO-8601 calendar date or timestamp.
 * @param {unknown} raw
 * @returns {boolean}
 */
export function isValidIsoDate(raw) {
  if (typeof raw !== "string") return false;
  const m = ISO_DATE_RE.exec(raw.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return false;
  }
  if (m[4] !== undefined) {
    const hour = Number(m[4]);
    const minute = Number(m[5]);
    const second = Number(m[6]);
    if (hour > 23 || minute > 59 || second > 59) return false;
    const tz = m[8];
    if (tz && tz !== "Z") {
      const tzHour = Number(tz.slice(1, 3));
      const tzMin = Number(tz.slice(4, 6));
      if (tzHour > 23 || tzMin > 59) return false;
    }
  }
  return true;
}

/**
 * Parse a YAML scalar token.
 * @param {string} raw
 * @returns {string | number | boolean | null}
 */
function parseYamlScalar(raw) {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "null" || trimmed === "~") return null;
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed.startsWith('"')) {
    if (!trimmed.endsWith('"') || trimmed.length < 2) {
      throw new KnowledgeVaultGuardError(
        "FRONTMATTER_SYNTAX",
        "Unterminated double-quoted string in frontmatter",
      );
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new KnowledgeVaultGuardError(
        "FRONTMATTER_SYNTAX",
        "Invalid escape sequence in double-quoted frontmatter string",
      );
    }
  }
  if (trimmed.startsWith("'")) {
    if (!trimmed.endsWith("'") || trimmed.length < 2) {
      throw new KnowledgeVaultGuardError(
        "FRONTMATTER_SYNTAX",
        "Unterminated single-quoted string in frontmatter",
      );
    }
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  // Strip unquoted trailing inline comment (` # ...`).
  const commentIdx = trimmed.indexOf(" #");
  const clean = (commentIdx >= 0 ? trimmed.slice(0, commentIdx) : trimmed).trim();
  if (clean === "true") return true;
  if (clean === "false") return false;
  if (clean === "null" || clean === "~") return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(clean)) return Number(clean);
  return clean;
}

/**
 * Split a YAML inline array `[a, "b, c", d]` respecting quotes.
 * @param {string} raw
 * @returns {Array<string | number | boolean | null>}
 */
function parseInlineArray(raw) {
  const inner = raw.slice(1, -1).trim();
  if (!inner) return [];
  const items = [];
  let buf = "";
  let quote = null;
  let escape = false;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escape) {
      buf += ch;
      escape = false;
      continue;
    }
    if (quote === '"' && ch === "\\") {
      buf += ch;
      escape = true;
      continue;
    }
    if (quote) {
      buf += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === ",") {
      items.push(parseYamlScalar(buf));
      buf = "";
      continue;
    }
    buf += ch;
  }
  if (quote) {
    throw new KnowledgeVaultGuardError(
      "FRONTMATTER_SYNTAX",
      "Unterminated quoted string inside inline array",
    );
  }
  items.push(parseYamlScalar(buf));
  return items;
}

/**
 * Parse YAML frontmatter from a Markdown document.
 * @param {string} content
 * @returns {{ data: Record<string, unknown>, body: string, bodyStartLine: number }}
 */
export function parseFrontmatter(content) {
  const normalized = normalizeLf(content);
  const lines = normalized.split("\n");
  if (lines[0]?.trim() !== "---") {
    throw new KnowledgeVaultGuardError(
      "FRONTMATTER_MISSING",
      "Document must begin with YAML frontmatter delimited by ---",
    );
  }
  let endLine = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      endLine = i;
      break;
    }
  }
  if (endLine === -1) {
    throw new KnowledgeVaultGuardError(
      "FRONTMATTER_UNCLOSED",
      "YAML frontmatter is missing closing --- delimiter",
    );
  }

  /** @type {Record<string, unknown>} */
  const data = {};
  let currentListKey = null;

  for (let i = 1; i < endLine; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const listMatch = /^[ \t]+-\s+(.*)$/.exec(rawLine) ?? /^-\s+(.*)$/.exec(rawLine);
    if (listMatch) {
      if (!currentListKey) {
        throw new KnowledgeVaultGuardError(
          "FRONTMATTER_SYNTAX",
          `Unexpected list item on frontmatter line ${i + 1}`,
        );
      }
      const list = /** @type {unknown[]} */ (data[currentListKey]);
      list.push(parseYamlScalar(listMatch[1]));
      continue;
    }

    currentListKey = null;
    const kvMatch = /^([A-Za-z_][A-Za-z0-9_-]*):(.*)$/.exec(rawLine);
    if (!kvMatch) {
      throw new KnowledgeVaultGuardError(
        "FRONTMATTER_SYNTAX",
        `Malformed frontmatter line ${i + 1}`,
      );
    }
    const key = kvMatch[1];
    const rest = kvMatch[2].trim();
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      throw new KnowledgeVaultGuardError(
        "FRONTMATTER_DUPLICATE_KEY",
        `Duplicate frontmatter key "${key}" on line ${i + 1}`,
      );
    }
    if (rest === "") {
      // Check if following non-empty, non-comment line is a block list item.
      let nextIdx = i + 1;
      while (
        nextIdx < endLine &&
        (!lines[nextIdx].trim() || lines[nextIdx].trim().startsWith("#"))
      ) {
        nextIdx++;
      }
      if (nextIdx < endLine && /^[ \t]*-\s+/.test(lines[nextIdx])) {
        data[key] = [];
        currentListKey = key;
      } else {
        data[key] = null;
      }
      continue;
    }
    if (rest.startsWith("[")) {
      if (!rest.endsWith("]")) {
        throw new KnowledgeVaultGuardError(
          "FRONTMATTER_SYNTAX",
          `Unclosed inline array for key "${key}" on line ${i + 1}`,
        );
      }
      data[key] = parseInlineArray(rest);
      continue;
    }
    data[key] = parseYamlScalar(rest);
  }

  return {
    data,
    body: lines.slice(endLine + 1).join("\n"),
    bodyStartLine: endLine + 2,
  };
}

/**
 * Extract and parse @[fact:...] anchors from text, flagging malformed or unclosed syntax.
 * @param {string} text
 * @returns {{
 *   anchors: Array<{ raw: string, expr: string, key: string, kind: "live" | "named", of?: string, id?: string, field?: string, was?: string, is?: string, line: number }>,
 *   errors: Array<{ code: string, reason: string, line: number, match?: string }>
 * }}
 */
export function extractFactAnchors(text) {
  const anchors = [];
  const errors = [];
  const lines = normalizeLf(text).split("\n");

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    const lineNo = lineIdx + 1;
    let cursor = 0;
    while (cursor < line.length) {
      const start = line.indexOf("@[fact:", cursor);
      if (start === -1) break;
      const close = line.indexOf("]", start + 7);
      const nextOpen = line.indexOf("@[", start + 2);
      if (close === -1 || (nextOpen !== -1 && nextOpen < close)) {
        errors.push({
          code: "FACT_SYNTAX_INVALID",
          reason: "Unclosed or nested @[fact:...] anchor",
          line: lineNo,
          match: line.slice(start, Math.min(line.length, start + 40)),
        });
        cursor = start + 7;
        continue;
      }
      const raw = line.slice(start, close + 1);
      const expr = line.slice(start + 7, close);
      cursor = close + 1;

      if (!expr || /\s/.test(expr) || expr.includes("..")) {
        errors.push({
          code: "FACT_SYNTAX_INVALID",
          reason: "Empty, whitespace-containing, or invalid @[fact:...] key",
          line: lineNo,
          match: raw,
        });
        continue;
      }

      if (expr.includes("=")) {
        const live = LIVE_FACT_RE.exec(expr);
        if (!live) {
          errors.push({
            code: "FACT_SYNTAX_INVALID",
            reason: "Malformed live @[fact:...] mention (expected row|person|rule|house/<id>/<field>=<was>[;<is>])",
            line: lineNo,
            match: raw,
          });
          continue;
        }
        try {
          const of = live[1];
          const id = decodeURIComponent(live[2]);
          const field = decodeURIComponent(live[3]);
          const was = decodeURIComponent(live[4]);
          const is = live[5] === undefined ? undefined : decodeURIComponent(live[5]);
          if (!id || !field || id.includes("..") || field.includes("..")) {
            errors.push({
              code: "FACT_SYNTAX_INVALID",
              reason: "Invalid id or field in live @[fact:...] mention",
              line: lineNo,
              match: raw,
            });
            continue;
          }
          anchors.push({
            raw,
            expr,
            key: `${of}/${id}/${field}`,
            kind: "live",
            of,
            id,
            field,
            was,
            is,
            line: lineNo,
          });
        } catch {
          errors.push({
            code: "FACT_SYNTAX_INVALID",
            reason: "Invalid percent-encoding in live @[fact:...] mention",
            line: lineNo,
            match: raw,
          });
        }
        continue;
      }

      if (!NAMED_FACT_KEY_RE.test(expr)) {
        errors.push({
          code: "FACT_SYNTAX_INVALID",
          reason: "Invalid @[fact:...] key format (use lowercase dot/slash/colon segments)",
          line: lineNo,
          match: raw,
        });
        continue;
      }

      anchors.push({
        raw,
        expr,
        key: expr,
        kind: "named",
        line: lineNo,
      });
    }
  }

  return { anchors, errors };
}

/**
 * Determine whether a fact key or field name is inherently financial/HR restricted.
 * @param {string} key
 * @param {string} [field]
 * @returns {boolean}
 */
function isRestrictedFinancialFactKey(key, field) {
  const candidates = [key, field ?? ""];
  for (const raw of candidates) {
    if (!raw) continue;
    const lowered = raw.toLowerCase();
    const parts = lowered.split(/[./:-]+/).filter(Boolean);
    for (const part of parts) {
      if (RESTRICTED_FACT_TOKENS.has(part)) return true;
    }
    const underscoreParts = lowered.split(/[./:]+/).filter(Boolean);
    for (const part of underscoreParts) {
      if (RESTRICTED_FACT_TOKENS.has(part.replace(/-/g, "_"))) return true;
    }
  }
  return false;
}

/**
 * Determine whether a document's tags or metadata mark it as sensitive financial/HR.
 * @param {string[]} tags
 * @param {string} id
 * @param {string} space
 * @param {unknown} restrictedFlag
 * @returns {string | null}
 */
function sensitiveTopicHit(tags, id, space, restrictedFlag) {
  if (restrictedFlag === true) return "restricted=true";
  for (const tag of tags) {
    const norm = tag.toLowerCase().trim();
    if (SENSITIVE_TOPIC_TOKENS.has(norm)) return `tag:${norm}`;
    for (const seg of norm.split(/[-_]+/)) {
      if (SENSITIVE_TOPIC_TOKENS.has(seg)) return `tag:${norm}`;
    }
  }
  if (SENSITIVE_TOPIC_TOKENS.has(space.toLowerCase())) return `space:${space}`;
  for (const seg of id.toLowerCase().split("-")) {
    if (SENSITIVE_TOPIC_TOKENS.has(seg)) return `id:${seg}`;
  }
  return null;
}

/**
 * Extract asset:<ref> tokens from text.
 * @param {string} text
 * @returns {Array<{ raw: string, ref: string, line: number }>}
 */
export function extractAssetRefs(text) {
  const refs = [];
  const lines = normalizeLf(text).split("\n");
  const re = /(?<![A-Za-z0-9_-])asset:([^\s)\]"'<>`]+)/g;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const m of line.matchAll(re)) {
      const ref = m[1].replace(/[.,;:!?]+$/, "");
      refs.push({ raw: `asset:${ref}`, ref, line: i + 1 });
    }
  }
  return refs;
}

/**
 * Build a lookup index of content-addressed files inside assetsDir.
 * Supports <sha256>, <sha256>.<ext>, and <2-hex>/<sha256>[.<ext>].
 * @param {string} assetsDir
 * @param {string} vaultReal
 * @returns {{ byHash: Map<string, string[]>, escapeErrors: Array<{ path: string, reason: string }> }}
 */
function indexAssetsDir(assetsDir, vaultReal) {
  /** @type {Map<string, string[]>} */
  const byHash = new Map();
  const escapeErrors = [];
  if (!existsSync(assetsDir)) return { byHash, escapeErrors };

  let assetsStat;
  try {
    assetsStat = statSync(assetsDir);
  } catch {
    return { byHash, escapeErrors };
  }
  if (!assetsStat.isDirectory()) return { byHash, escapeErrors };

  const assetsReal = realpathSync(assetsDir);

  /** @param {string} dir */
  function walk(dir) {
    const entries = readdirSync(dir).sort(cmp);
    for (const name of entries) {
      const full = join(dir, name);
      const lst = lstatSync(full);
      if (lst.isSymbolicLink()) {
        let targetReal;
        try {
          targetReal = realpathSync(full);
        } catch {
          escapeErrors.push({ path: full, reason: "Broken symlink in assets/" });
          continue;
        }
        const allowedBase =
          targetReal === assetsReal ||
          targetReal.startsWith(assetsReal + sep) ||
          targetReal === vaultReal ||
          targetReal.startsWith(vaultReal + sep);
        if (!allowedBase) {
          escapeErrors.push({ path: full, reason: "Symlink in assets/ escapes vault root" });
          continue;
        }
      }
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
        continue;
      }
      const ext = extname(name);
      const stem = ext ? name.slice(0, -ext.length) : name;
      if (SHA256_HEX_RE.test(stem)) {
        const list = byHash.get(stem) ?? [];
        list.push(full);
        byHash.set(stem, list);
      }
    }
  }

  walk(assetsDir);
  return { byHash, escapeErrors };
}

/**
 * Redact a secret match so raw credentials never appear in findings or logs.
 * @param {string} value
 * @returns {string}
 */
function redact(value) {
  const s = String(value);
  if (s.length <= 8) return "[redacted]";
  return `${s.slice(0, 4)}…[redacted]`;
}

/**
 * Check if a hostname is internal, loopback, or raw IP.
 * @param {string} hostname
 * @returns {boolean}
 */
function isInternalOrIpHost(hostname) {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "localhost" || h === "0.0.0.0" || h === "::1") return true;
  if (INTERNAL_HOST_SUFFIXES.some((suffix) => h.endsWith(suffix))) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)) return true;
  if (/^0x[0-9a-f]+$/i.test(h) || /^\d+$/.test(h)) return true;
  if (h.includes(":")) return true; // IPv6 literal
  if (!h.includes(".")) return true; // single-label internal host
  return false;
}

/**
 * Scan document text for tokenized URLs, secrets, unredacted PII, and partner brands.
 * @param {string} text
 * @param {string[]} forbiddenTerms
 * @param {string} filePath
 * @returns {Array<{ code: string, file: string, line: number, reason: string, match?: string }>}
 */
function scanContentLeaks(text, forbiddenTerms, filePath) {
  const findings = [];
  const lines = normalizeLf(text).split("\n");

  const secretPatterns = [
    { label: "API secret key", re: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}\b/g },
    { label: "GitHub token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g },
    { label: "AWS access key", re: new RegExp("\\b" + "AK" + "IA[0-9A-Z]{16}\\b", "g") },
    { label: "Slack token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
    { label: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
    { label: "JWT token", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
    { label: "Bearer token", re: /\bBearer\s+(?:[A-Za-z0-9._~+/=-]{12,}|tok_[A-Za-z0-9_-]{6,})\b/g },
    { label: "Private key block", re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g },
    {
      label: "Inline credential assignment",
      re: /\b(?:api_key|apikey|client_secret|access_token|refresh_token|private_key|password|passwd)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}["']?/gi,
    },
  ];

  const homePathRe = new RegExp("(?:^|[^A-Za-z0-9._-])/(?:" + "Users" + "|" + "home" + ")/[A-Za-z0-9._-]+/", "g");
  const emailRe = /([\w.+-]+)@([\w-]+(?:\.[\w-]+)*\.[a-z]{2,})\b/gi;
  const phoneRe = /(?<![\w.])\+\d(?:[ ().-]{0,3}\d){8,14}(?!\d)/g;
  const urlRe = /\b([a-z][a-z0-9+.-]*:\/\/[^\s<>)"'`]+)/gi;

  const compiledForbidden = forbiddenTerms
    .map((t) => String(t).trim())
    .filter(Boolean)
    .map((raw) => ({
      raw,
      re: new RegExp(`(?<![\\p{L}\\p{N}])${escRegExp(normalizeForMatch(raw))}(?![\\p{L}\\p{N}])`, "gu"),
    }));

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;

    // 1. URLs: tokenized query/fragment, embedded credentials, internal/IP hosts, unsafe schemes.
    for (const m of line.matchAll(urlRe)) {
      const rawUrl = m[1].replace(/[.,;:!?]+$/, "");
      let parsed;
      try {
        parsed = new URL(rawUrl);
      } catch {
        findings.push({
          code: "URL_INVALID",
          file: filePath,
          line: lineNo,
          reason: "Malformed URL in document",
          match: rawUrl.slice(0, 60),
        });
        continue;
      }

      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        findings.push({
          code: "URL_DISALLOWED_SCHEME",
          file: filePath,
          line: lineNo,
          reason: `Disallowed URL scheme "${parsed.protocol}"`,
          match: `${parsed.protocol}//[redacted]`,
        });
        continue;
      }

      if (parsed.username || parsed.password) {
        findings.push({
          code: "URL_CREDENTIALS",
          file: filePath,
          line: lineNo,
          reason: "URL contains embedded credentials",
          match: `${parsed.protocol}//[redacted]@${parsed.host}`,
        });
      }

      if (isInternalOrIpHost(parsed.hostname)) {
        findings.push({
          code: "URL_INTERNAL_HOST",
          file: filePath,
          line: lineNo,
          reason: `URL targets internal or raw-IP host "${parsed.hostname}"`,
          match: parsed.hostname,
        });
      }

      const flaggedParams = new Set();
      for (const [k, v] of parsed.searchParams.entries()) {
        if (SENSITIVE_QUERY_KEYS.has(k.toLowerCase()) && v.length > 0) {
          flaggedParams.add(k);
        }
      }
      if (parsed.hash && parsed.hash.length > 1) {
        for (const pair of parsed.hash.slice(1).split("&")) {
          const eq = pair.indexOf("=");
          if (eq <= 0) continue;
          const k = pair.slice(0, eq).toLowerCase();
          const v = pair.slice(eq + 1);
          if (SENSITIVE_QUERY_KEYS.has(k) && v.length > 0) flaggedParams.add(k);
        }
      }
      if (flaggedParams.size > 0) {
        findings.push({
          code: "URL_TOKENIZED",
          file: filePath,
          line: lineNo,
          reason: `Raw external tokenized URL exposes sensitive parameter(s): ${[...flaggedParams].sort(cmp).join(", ")}`,
          match: `${parsed.origin}${parsed.pathname}?[redacted]`,
        });
      }
    }

    // 2. Secrets / credentials.
    for (const { label, re } of secretPatterns) {
      re.lastIndex = 0;
      for (const m of line.matchAll(re)) {
        findings.push({
          code: "SECRET_LEAK",
          file: filePath,
          line: lineNo,
          reason: `Unredacted secret detected (${label})`,
          match: redact(m[0]),
        });
      }
    }

    // 3. Unredacted PII: emails, phone numbers, personal home paths.
    homePathRe.lastIndex = 0;
    if (homePathRe.test(line)) {
      findings.push({
        code: "PII_HOME_PATH",
        file: filePath,
        line: lineNo,
        reason: "Personal home directory path detected",
      });
    }

    emailRe.lastIndex = 0;
    for (const m of line.matchAll(emailRe)) {
      const host = m[2].toLowerCase();
      if (!SAMPLE_EMAIL_HOST_RE.test(host)) {
        findings.push({
          code: "PII_EMAIL",
          file: filePath,
          line: lineNo,
          reason: "Unredacted non-example email address detected",
          match: `[redacted]@${host}`,
        });
      }
    }

    phoneRe.lastIndex = 0;
    for (const m of line.matchAll(phoneRe)) {
      const digits = m[0].replace(/\D/g, "");
      if (!SAMPLE_PHONE_RE.test(digits)) {
        findings.push({
          code: "PII_PHONE",
          file: filePath,
          line: lineNo,
          reason: "Unredacted phone number detected",
          match: `+[redacted:${digits.length}d]`,
        });
      }
    }

    // 4. Partner brands / forbidden terms (case- and diacritic-insensitive).
    if (compiledForbidden.length > 0) {
      const normLine = normalizeForMatch(line);
      for (const { raw, re } of compiledForbidden) {
        re.lastIndex = 0;
        if (re.test(normLine)) {
          findings.push({
            code: "PARTNER_BRAND_LEAK",
            file: filePath,
            line: lineNo,
            reason: `Forbidden partner/brand term matched ("${raw}")`,
            match: raw,
          });
        }
      }
    }
  }

  return findings;
}

/**
 * Load and validate a space policy object.
 * @param {string} spaceName
 * @param {unknown} raw
 * @param {string} sourceLabel
 * @returns {{ visibility: keyof typeof VISIBILITY_RANKS | null, roles: string[] | null, allowFinancialFacts: boolean }}
 */
function normalizeSpacePolicy(spaceName, raw, sourceLabel) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new KnowledgeVaultGuardError(
      "INVALID_SPACE_POLICY",
      `Space policy for "${spaceName}" in ${sourceLabel} must be an object`,
    );
  }
  const obj = /** @type {Record<string, unknown>} */ (raw);
  const rawVis = obj.visibility ?? obj.maxVisibility ?? obj.max_visibility;
  let visibility = null;
  if (rawVis !== undefined && rawVis !== null) {
    visibility = normalizeVisibility(rawVis);
    if (!visibility) {
      throw new KnowledgeVaultGuardError(
        "INVALID_SPACE_POLICY",
        `Invalid visibility "${String(rawVis)}" for space "${spaceName}" in ${sourceLabel}`,
      );
    }
  }
  const rawRoles = obj.roles ?? obj.allowedRoles ?? obj.allowed_roles;
  let roles = null;
  if (rawRoles !== undefined && rawRoles !== null) {
    if (!Array.isArray(rawRoles) || rawRoles.length === 0) {
      throw new KnowledgeVaultGuardError(
        "INVALID_SPACE_POLICY",
        `Space "${spaceName}" roles in ${sourceLabel} must be a non-empty array`,
      );
    }
    roles = [];
    for (const r of rawRoles) {
      if (typeof r !== "string" || !KEBAB_RE.test(r.trim().toLowerCase())) {
        throw new KnowledgeVaultGuardError(
          "INVALID_SPACE_POLICY",
          `Invalid role "${String(r)}" in space "${spaceName}" (${sourceLabel})`,
        );
      }
      roles.push(r.trim().toLowerCase());
    }
    roles = [...new Set(roles)].sort(cmp);
  }
  if (!visibility && roles) {
    let maxRank = 0;
    /** @type {keyof typeof VISIBILITY_RANKS} */
    let derived = "owner-only";
    for (const r of roles) {
      const v = ROLE_TO_VISIBILITY.get(r) ?? "team";
      if (VISIBILITY_RANKS[v] >= maxRank) {
        maxRank = VISIBILITY_RANKS[v];
        derived = v;
      }
    }
    visibility = derived;
  }
  return {
    visibility,
    roles,
    allowFinancialFacts: obj.allowFinancialFacts === true || obj.allow_financial_facts === true,
  };
}

/**
 * Load space policies from options, <vault>/spaces.json, and <vault>/<space>/_space.json.
 * @param {string} vaultDir
 * @param {Record<string, unknown> | undefined} optionSpaces
 * @param {string | undefined} spacesFile
 * @returns {{ policies: Map<string, { visibility: keyof typeof VISIBILITY_RANKS | null, roles: string[] | null, allowFinancialFacts: boolean }>, dirBoundSpaces: Set<string> }}
 */
function loadSpacePolicies(vaultDir, optionSpaces, spacesFile) {
  const policies = new Map();
  const dirBoundSpaces = new Set();

  // 1. Per-directory _space.json inside top-level space folders.
  for (const name of readdirSync(vaultDir).sort(cmp)) {
    if (SKIP_DIRS.has(name) || name === "assets") continue;
    const full = join(vaultDir, name);
    if (!statSync(full).isDirectory()) continue;
    const policyPath = join(full, "_space.json");
    if (existsSync(policyPath)) {
      let parsed;
      try {
        parsed = JSON.parse(readFileSync(policyPath, "utf8"));
      } catch (err) {
        throw new KnowledgeVaultGuardError(
          "INVALID_SPACE_POLICY",
          `Invalid JSON in ${policyPath}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      const slug = typeof parsed?.space === "string" ? parsed.space.trim().toLowerCase() : name;
      policies.set(slug, normalizeSpacePolicy(slug, parsed, `${name}/_space.json`));
      dirBoundSpaces.add(name);
    }
  }

  // 2. Vault-level spaces.json (explicit --spaces or auto-discovered <vault>/spaces.json).
  const autoSpacesPath = join(vaultDir, "spaces.json");
  const resolvedSpacesPath = spacesFile ?? (existsSync(autoSpacesPath) ? autoSpacesPath : undefined);
  if (resolvedSpacesPath) {
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(resolvedSpacesPath, "utf8"));
    } catch (err) {
      throw new KnowledgeVaultGuardError(
        "INVALID_SPACE_POLICY",
        `Could not read spaces policy "${resolvedSpacesPath}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    const mapObj =
      parsed && typeof parsed === "object" && !Array.isArray(parsed) && parsed.spaces && typeof parsed.spaces === "object"
        ? parsed.spaces
        : parsed;
    if (!mapObj || typeof mapObj !== "object" || Array.isArray(mapObj)) {
      throw new KnowledgeVaultGuardError(
        "INVALID_SPACE_POLICY",
        `Spaces policy "${resolvedSpacesPath}" must be a JSON object`,
      );
    }
    for (const [slug, cfg] of Object.entries(mapObj)) {
      policies.set(slug, normalizeSpacePolicy(slug, cfg, resolvedSpacesPath));
    }
  }

  // 3. Explicit JS API option overrides.
  if (optionSpaces) {
    for (const [slug, cfg] of Object.entries(optionSpaces)) {
      policies.set(slug, normalizeSpacePolicy(slug, cfg, "options.spaces"));
    }
  }

  return { policies, dirBoundSpaces };
}

/**
 * Normalize a fact registry from options or JSON file.
 * @param {string} vaultDir
 * @param {unknown} optionFacts
 * @param {string | undefined} factsFile
 * @returns {Map<string, { key: string, value?: string, visibility?: keyof typeof VISIBILITY_RANKS | null, roles?: string[] | null, restricted: boolean }> | null}
 */
function loadFactRegistry(vaultDir, optionFacts, factsFile) {
  let raw = optionFacts;
  let sourceLabel = "options.facts";

  if (raw === undefined) {
    const autoPath = join(vaultDir, "facts.json");
    const target = factsFile ?? (existsSync(autoPath) ? autoPath : undefined);
    if (!target) return null;
    sourceLabel = target;
    try {
      raw = JSON.parse(readFileSync(target, "utf8"));
    } catch (err) {
      throw new KnowledgeVaultGuardError(
        "INVALID_FACT_REGISTRY",
        `Could not read fact registry "${target}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const registry = new Map();
  /** @param {string} key @param {unknown} spec */
  function register(key, spec) {
    const k = String(key).trim();
    if (!k) return;
    if (spec === null || typeof spec !== "object" || Array.isArray(spec)) {
      registry.set(k, {
        key: k,
        value: spec === null || spec === undefined ? undefined : String(spec),
        visibility: null,
        roles: null,
        restricted: isRestrictedFinancialFactKey(k),
      });
      return;
    }
    const obj = /** @type {Record<string, unknown>} */ (spec);
    const sensitivity = typeof obj.sensitivity === "string" ? obj.sensitivity.trim().toLowerCase() : "";
    const restricted =
      obj.restricted === true ||
      ["restricted", "confidential", "financial", "private", "owner-only"].includes(sensitivity) ||
      isRestrictedFinancialFactKey(k);
    const rawVis = obj.visibility ?? obj.maxVisibility;
    const visibility = rawVis ? normalizeVisibility(rawVis) : null;
    if (rawVis && !visibility) {
      throw new KnowledgeVaultGuardError(
        "INVALID_FACT_REGISTRY",
        `Invalid visibility "${String(rawVis)}" for fact "${k}" in ${sourceLabel}`,
      );
    }
    const roles = Array.isArray(obj.roles)
      ? [...new Set(obj.roles.map((r) => String(r).trim().toLowerCase()).filter(Boolean))].sort(cmp)
      : null;
    registry.set(k, {
      key: k,
      value: obj.value !== undefined && obj.value !== null ? String(obj.value) : undefined,
      visibility,
      roles,
      restricted,
    });
  }

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") {
        register(item, {});
      } else if (item && typeof item === "object" && typeof item.key === "string") {
        register(item.key, item);
      } else {
        throw new KnowledgeVaultGuardError(
          "INVALID_FACT_REGISTRY",
          `Invalid entry in fact registry array (${sourceLabel})`,
        );
      }
    }
    return registry;
  }

  if (raw && typeof raw === "object") {
    const obj = /** @type {Record<string, unknown>} */ (raw);
    const mapSource =
      obj.facts && typeof obj.facts === "object" && !Array.isArray(obj.facts) ? obj.facts : obj;
    for (const [k, v] of Object.entries(mapSource)) {
      register(k, v);
    }
    return registry;
  }

  throw new KnowledgeVaultGuardError(
    "INVALID_FACT_REGISTRY",
    `Fact registry in ${sourceLabel} must be an object or array`,
  );
}

/**
 * Extract searchable normalized tokens from title, id, space, tags, and headings.
 * @param {{ id: string, title: string, space: string, tags: string[], body: string }} doc
 * @returns {string[]}
 */
function extractSearchTokens(doc) {
  const headings = normalizeLf(doc.body)
    .split("\n")
    .filter((l) => /^#{1,6}\s+/.test(l))
    .map((l) => l.replace(/^#{1,6}\s+/, ""));
  const source = [doc.id, doc.title, doc.space, ...doc.tags, ...headings].join(" ");
  const normalized = normalizeForMatch(source);
  const tokens = normalized
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && t.length <= 48);
  return [...new Set(tokens)].sort(cmp);
}

/**
 * Deterministically build the searchable JSON guide/handbook index from validated entries.
 * @param {Array<{
 *   id: string,
 *   title: string,
 *   path: string,
 *   space: string,
 *   visibility: string,
 *   roles: string[],
 *   status: string,
 *   updated_at: string,
 *   tags: string[],
 *   facts: string[],
 *   assets: string[],
 *   tokens: string[],
 *   sha256: string,
 * }>} docs
 */
export function buildKnowledgeIndex(docs) {
  const sortedEntries = docs
    .map((d) => ({
      id: d.id,
      title: d.title,
      path: d.path,
      space: d.space,
      visibility: d.visibility,
      roles: [...new Set(d.roles)].sort(cmp),
      status: d.status,
      updated_at: d.updated_at,
      tags: [...new Set(d.tags)].sort(cmp),
      facts: [...new Set(d.facts)].sort(cmp),
      assets: [...new Set(d.assets)].sort(cmp),
      tokens: [...new Set(d.tokens)].sort(cmp),
      sha256: d.sha256,
    }))
    .sort((a, b) => cmp(a.id, b.id) || cmp(a.path, b.path));

  const spaces = [...new Set(sortedEntries.map((e) => e.space))].sort(cmp);
  const indexSha256 = createHash("sha256")
    .update(JSON.stringify(sortedEntries))
    .digest("hex");

  return {
    schema: INDEX_SCHEMA,
    vault: {
      docCount: sortedEntries.length,
      spaces,
    },
    entries: sortedEntries,
    indexSha256,
  };
}

/**
 * Serialize a compiled knowledge index to canonical, deterministic JSON text.
 * @param {ReturnType<typeof buildKnowledgeIndex>} index
 * @returns {string}
 */
export function serializeKnowledgeIndex(index) {
  return `${JSON.stringify(index, null, 2)}\n`;
}

/**
 * Validate a Knowledge OS vault directory and compile its deterministic guide index.
 * @param {string} vaultDir
 * @param {{
 *   spaces?: Record<string, unknown>,
 *   spacesFile?: string,
 *   facts?: unknown,
 *   factsFile?: string,
 *   assetsDir?: string,
 *   forbiddenTerms?: string[],
 *   allowEmpty?: boolean,
 * }} [options]
 */
export function validateKnowledgeVault(vaultDir, options = {}) {
  if (!vaultDir || typeof vaultDir !== "string") {
    throw new KnowledgeVaultGuardError("INVALID_VAULT", "Vault directory path is required");
  }
  const absVault = resolve(vaultDir);
  if (!existsSync(absVault) || !statSync(absVault).isDirectory()) {
    throw new KnowledgeVaultGuardError(
      "INVALID_VAULT",
      `Vault directory does not exist or is not a directory: "${vaultDir}"`,
    );
  }
  const vaultReal = realpathSync(absVault);

  const { policies: spacePolicies, dirBoundSpaces } = loadSpacePolicies(
    absVault,
    options.spaces,
    options.spacesFile,
  );
  const factRegistry = loadFactRegistry(absVault, options.facts, options.factsFile);
  const assetsDir = options.assetsDir ? resolve(options.assetsDir) : join(absVault, "assets");
  const { byHash: assetFiles, escapeErrors: assetEscapes } = indexAssetsDir(assetsDir, vaultReal);
  const forbiddenTerms = Array.isArray(options.forbiddenTerms) ? options.forbiddenTerms : [];

  /** @type {Array<{ code: string, file: string, line?: number, reason: string, match?: string }>} */
  const findings = [];

  for (const esc of assetEscapes) {
    findings.push({
      code: "ASSET_PATH_ESCAPE",
      file: relative(absVault, esc.path).split(sep).join("/"),
      reason: esc.reason,
    });
  }

  /** @type {string[]} */
  const docFiles = [];
  /** @param {string} dir */
  function discoverMarkdown(dir) {
    const names = readdirSync(dir).sort(cmp);
    for (const name of names) {
      if (SKIP_DIRS.has(name)) continue;
      const full = join(dir, name);
      if (resolve(full) === resolve(assetsDir)) continue;
      const lst = lstatSync(full);
      if (lst.isSymbolicLink()) {
        let targetReal;
        try {
          targetReal = realpathSync(full);
        } catch {
          findings.push({
            code: "VAULT_SYMLINK_ESCAPE",
            file: relative(absVault, full).split(sep).join("/"),
            reason: "Broken symlink inside vault",
          });
          continue;
        }
        if (targetReal !== vaultReal && !targetReal.startsWith(vaultReal + sep)) {
          findings.push({
            code: "VAULT_SYMLINK_ESCAPE",
            file: relative(absVault, full).split(sep).join("/"),
            reason: "Symlink inside vault escapes vault root",
          });
          continue;
        }
      }
      const st = statSync(full);
      if (st.isDirectory()) {
        discoverMarkdown(full);
      } else if (name.toLowerCase().endsWith(".md")) {
        docFiles.push(full);
      }
    }
  }
  discoverMarkdown(absVault);

  if (docFiles.length === 0 && !options.allowEmpty) {
    findings.push({
      code: "VAULT_EMPTY",
      file: ".",
      reason: "Vault contains zero Markdown (.md) documents",
    });
  }

  /** @type {Map<string, string>} */
  const seenIds = new Map();
  /** @type {Map<string, string>} */
  const assetDigestCache = new Map();
  const validatedDocs = [];
  let factsChecked = 0;
  let assetsChecked = 0;

  for (const fullPath of docFiles) {
    const relPath = relative(absVault, fullPath).split(sep).join(posix.sep);
    const rawContent = readFileSync(fullPath, "utf8");
    const normalizedContent = normalizeLf(rawContent);
    const docSha256 = createHash("sha256").update(normalizedContent, "utf8").digest("hex");

    // Always scan raw content for leaks (frontmatter + body).
    findings.push(...scanContentLeaks(normalizedContent, forbiddenTerms, relPath));

    let parsed;
    try {
      parsed = parseFrontmatter(normalizedContent);
    } catch (err) {
      findings.push({
        code: err instanceof KnowledgeVaultGuardError ? err.code : "FRONTMATTER_SYNTAX",
        file: relPath,
        line: 1,
        reason: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    const fm = parsed.data;
    const docFindingsBefore = findings.length;

    // 1. Validate required frontmatter fields.
    const id = typeof fm.id === "string" ? fm.id.trim() : "";
    if (!id) {
      findings.push({
        code: "FRONTMATTER_MISSING_FIELD",
        file: relPath,
        reason: 'Required frontmatter field "id" is missing or empty',
      });
    } else if (!KEBAB_RE.test(id) || id.length > 128) {
      findings.push({
        code: "FRONTMATTER_INVALID_ID",
        file: relPath,
        reason: `Frontmatter "id" must be lowercase kebab-case (got "${id}")`,
        match: id,
      });
    } else if (seenIds.has(id)) {
      findings.push({
        code: "DOC_DUPLICATE_ID",
        file: relPath,
        reason: `Duplicate document id "${id}" (already defined in ${seenIds.get(id)})`,
        match: id,
      });
    } else {
      seenIds.set(id, relPath);
    }

    const title = typeof fm.title === "string" ? fm.title.trim() : "";
    if (!title) {
      findings.push({
        code: "FRONTMATTER_MISSING_FIELD",
        file: relPath,
        reason: 'Required frontmatter field "title" is missing or empty',
      });
    }

    const space = typeof fm.space === "string" ? fm.space.trim().toLowerCase() : "";
    if (!space) {
      findings.push({
        code: "FRONTMATTER_MISSING_FIELD",
        file: relPath,
        reason: 'Required frontmatter field "space" is missing or empty',
      });
    } else if (!KEBAB_RE.test(space)) {
      findings.push({
        code: "FRONTMATTER_INVALID_SPACE",
        file: relPath,
        reason: `Frontmatter "space" must be lowercase kebab-case (got "${space}")`,
        match: space,
      });
    } else {
      const topDir = relPath.includes("/") ? relPath.split("/")[0] : "";
      if (topDir && dirBoundSpaces.has(topDir) && topDir !== space) {
        findings.push({
          code: "SPACE_PATH_MISMATCH",
          file: relPath,
          reason: `Document inside space directory "${topDir}/" declares mismatched space "${space}"`,
          match: space,
        });
      }
    }

    const status = typeof fm.status === "string" ? fm.status.trim().toLowerCase() : "";
    if (!status) {
      findings.push({
        code: "FRONTMATTER_MISSING_FIELD",
        file: relPath,
        reason: 'Required frontmatter field "status" is missing or empty',
      });
    } else if (!VALID_STATUS_SET.has(status)) {
      findings.push({
        code: "FRONTMATTER_INVALID_STATUS",
        file: relPath,
        reason: `Unknown status "${status}" (expected one of: ${VALID_STATUSES.join(", ")})`,
        match: status,
      });
    }

    const updatedAt =
      typeof fm.updated_at === "string" ? fm.updated_at.trim() : "";
    if (!updatedAt) {
      findings.push({
        code: "FRONTMATTER_MISSING_FIELD",
        file: relPath,
        reason: 'Required frontmatter field "updated_at" is missing or empty',
      });
    } else if (!isValidIsoDate(updatedAt)) {
      findings.push({
        code: "FRONTMATTER_INVALID_DATE",
        file: relPath,
        reason: `Malformed or invalid ISO-8601 date for "updated_at" ("${updatedAt}")`,
        match: updatedAt,
      });
    }

    // Optional tags validation.
    /** @type {string[]} */
    let tags = [];
    if (fm.tags !== undefined && fm.tags !== null) {
      if (!Array.isArray(fm.tags)) {
        findings.push({
          code: "FRONTMATTER_INVALID_TAGS",
          file: relPath,
          reason: 'Frontmatter "tags" must be an array of kebab-case strings',
        });
      } else {
        for (const t of fm.tags) {
          if (typeof t !== "string" || !KEBAB_RE.test(t.trim().toLowerCase())) {
            findings.push({
              code: "FRONTMATTER_INVALID_TAGS",
              file: relPath,
              reason: `Invalid tag "${String(t)}" (must be lowercase kebab-case)`,
              match: String(t),
            });
          } else {
            tags.push(t.trim().toLowerCase());
          }
        }
        tags = [...new Set(tags)].sort(cmp);
      }
    }

    // Visibility and roles resolution.
    const hasVisibility = fm.visibility !== undefined && fm.visibility !== null;
    const hasRoles = fm.roles !== undefined && fm.roles !== null;
    const spacePolicy = space ? spacePolicies.get(space) : undefined;
    const spaceDeclaredRoles = spacePolicy?.roles ? new Set(spacePolicy.roles) : null;

    /** @type {keyof typeof VISIBILITY_RANKS | null} */
    let docVisibility = null;
    /** @type {string[] | null} */
    let docRoles = null;

    if (!hasVisibility && !hasRoles) {
      findings.push({
        code: "FRONTMATTER_MISSING_FIELD",
        file: relPath,
        reason: 'Required frontmatter field "visibility" or "roles" is missing',
      });
    } else {
      if (hasVisibility) {
        docVisibility = normalizeVisibility(fm.visibility);
        if (!docVisibility) {
          findings.push({
            code: "FRONTMATTER_INVALID_VISIBILITY",
            file: relPath,
            reason: `Unknown visibility "${String(fm.visibility)}"`,
            match: String(fm.visibility),
          });
        }
      }
      if (hasRoles) {
        if (!Array.isArray(fm.roles) || fm.roles.length === 0) {
          findings.push({
            code: "FRONTMATTER_INVALID_ROLE",
            file: relPath,
            reason: 'Frontmatter "roles" must be a non-empty array of role slugs',
          });
        } else {
          const parsedRoles = [];
          for (const r of fm.roles) {
            const slug = typeof r === "string" ? r.trim().toLowerCase() : "";
            if (!slug || !KEBAB_RE.test(slug)) {
              findings.push({
                code: "FRONTMATTER_INVALID_ROLE",
                file: relPath,
                reason: `Invalid role "${String(r)}"`,
                match: String(r),
              });
              continue;
            }
            if (!ROLE_TO_VISIBILITY.has(slug) && !spaceDeclaredRoles?.has(slug)) {
              findings.push({
                code: "FRONTMATTER_INVALID_ROLE",
                file: relPath,
                reason: `Unknown role "${slug}" (not in standard roles or space policy)`,
                match: slug,
              });
              continue;
            }
            parsedRoles.push(slug);
          }
          if (parsedRoles.length > 0) {
            docRoles = [...new Set(parsedRoles)].sort(cmp);
          }
        }
      }
    }

    // Derive effective visibility and roles when only one is supplied, and check consistency when both exist.
    if (docVisibility && !docRoles) {
      docRoles = [docVisibility === "owner-only" ? "owner" : docVisibility];
    } else if (!docVisibility && docRoles && docRoles.length > 0) {
      let broadestRank = 0;
      /** @type {keyof typeof VISIBILITY_RANKS} */
      let broadest = "owner-only";
      for (const r of docRoles) {
        const mapped = ROLE_TO_VISIBILITY.get(r) ?? spacePolicy?.visibility ?? "team";
        if (VISIBILITY_RANKS[mapped] >= broadestRank) {
          broadestRank = VISIBILITY_RANKS[mapped];
          broadest = mapped;
        }
      }
      docVisibility = broadest;
    } else if (docVisibility && docRoles) {
      const docVisRank = VISIBILITY_RANKS[docVisibility];
      for (const r of docRoles) {
        const mapped = ROLE_TO_VISIBILITY.get(r);
        if (mapped && VISIBILITY_RANKS[mapped] > docVisRank) {
          findings.push({
            code: "ACL_ROLE_VISIBILITY_MISMATCH",
            file: relPath,
            reason: `Role "${r}" (${mapped}) widens document visibility "${docVisibility}"`,
            match: r,
          });
        }
      }
    }

    // 2. Non-widening space ACL wall.
    const effectiveSpaceVis =
      spacePolicy?.visibility ?? (space ? DEFAULT_SPACE_VISIBILITY.get(space) ?? null : null);

    if (docVisibility && effectiveSpaceVis) {
      if (VISIBILITY_RANKS[docVisibility] > VISIBILITY_RANKS[effectiveSpaceVis]) {
        findings.push({
          code: "ACL_WIDENING_VISIBILITY",
          file: relPath,
          reason: `Document visibility "${docVisibility}" widens space "${space}" policy "${effectiveSpaceVis}"`,
          match: `${space}:${docVisibility}`,
        });
      }
    }

    if (docRoles && spacePolicy?.roles) {
      const allowedSet = new Set(spacePolicy.roles);
      for (const r of docRoles) {
        if (!allowedSet.has(r)) {
          findings.push({
            code: "ACL_WIDENING_ROLE",
            file: relPath,
            reason: `Document role "${r}" is outside space "${space}" allowed roles [${spacePolicy.roles.join(", ")}]`,
            match: r,
          });
        }
      }
    }

    // Sensitive topic (cost/margin/payroll) public-exposure wall.
    const isPublicDoc =
      docVisibility === "public" ||
      (docRoles?.some((r) => r === "public" || r === "customer" || r === "guest") ?? false);

    const sensitiveHit = sensitiveTopicHit(tags, id, space, fm.restricted);
    if (isPublicDoc && sensitiveHit) {
      findings.push({
        code: "ACL_SENSITIVE_DOC_PUBLIC",
        file: relPath,
        reason: `Sensitive financial/HR document (${sensitiveHit}) cannot be marked public`,
        match: sensitiveHit,
      });
    }

    // 3. Live @[fact:...] anchor symmetry & syntax.
    const { anchors: factAnchors, errors: factErrors } = extractFactAnchors(parsed.body);
    for (const fe of factErrors) {
      findings.push({
        code: fe.code,
        file: relPath,
        line: parsed.bodyStartLine + fe.line - 1,
        reason: fe.reason,
        match: fe.match,
      });
    }

    const docFactKeys = [];
    for (const anchor of factAnchors) {
      factsChecked++;
      docFactKeys.push(anchor.key);
      const absLine = parsed.bodyStartLine + anchor.line - 1;

      if (isPublicDoc && isRestrictedFinancialFactKey(anchor.key, anchor.field)) {
        findings.push({
          code: "FACT_RESTRICTED_IN_PUBLIC",
          file: relPath,
          line: absLine,
          reason: `Public document cannot expose restricted financial/HR fact "${anchor.key}"`,
          match: anchor.key,
        });
      }

      if (factRegistry) {
        const regEntry = factRegistry.get(anchor.key) ?? factRegistry.get(anchor.expr);
        if (!regEntry) {
          findings.push({
            code: "FACT_UNKNOWN_KEY",
            file: relPath,
            line: absLine,
            reason: `Fact anchor "${anchor.key}" does not exist in fact registry`,
            match: anchor.key,
          });
        } else {
          if (isPublicDoc && regEntry.restricted) {
            findings.push({
              code: "FACT_RESTRICTED_IN_PUBLIC",
              file: relPath,
              line: absLine,
              reason: `Public document cannot expose restricted registry fact "${anchor.key}"`,
              match: anchor.key,
            });
          }
          if (
            docVisibility &&
            regEntry.visibility &&
            VISIBILITY_RANKS[docVisibility] > VISIBILITY_RANKS[regEntry.visibility]
          ) {
            findings.push({
              code: "FACT_ACL_VIOLATION",
              file: relPath,
              line: absLine,
              reason: `Document visibility "${docVisibility}" exceeds fact "${anchor.key}" visibility "${regEntry.visibility}"`,
              match: anchor.key,
            });
          }
          if (docRoles && regEntry.roles) {
            const factAllowed = new Set(regEntry.roles);
            const wideningRoles = docRoles.filter((r) => !factAllowed.has(r));
            if (wideningRoles.length > 0) {
              findings.push({
                code: "FACT_ACL_VIOLATION",
                file: relPath,
                line: absLine,
                reason: `Document role(s) [${wideningRoles.join(", ")}] exceed fact "${anchor.key}" allowed roles [${regEntry.roles.join(", ")}]`,
                match: anchor.key,
              });
            }
          }
          if (
            anchor.kind === "live" &&
            regEntry.value !== undefined &&
            anchor.was !== undefined &&
            anchor.was !== "" &&
            anchor.was !== regEntry.value &&
            anchor.is !== regEntry.value
          ) {
            findings.push({
              code: "FACT_VALUE_DRIFT",
              file: relPath,
              line: absLine,
              reason: `Live fact anchor "${anchor.key}" value "${anchor.was}" does not match registry value "${regEntry.value}"`,
              match: anchor.key,
            });
          }
        }
      }
    }

    // 4. Content-addressed asset:<sha256> verification (body + frontmatter string fields).
    const assetRefs = extractAssetRefs(normalizedContent);
    const docAssets = [];
    for (const ref of assetRefs) {
      assetsChecked++;
      if (!SHA256_HEX_RE.test(ref.ref)) {
        findings.push({
          code: "ASSET_INVALID_REF",
          file: relPath,
          line: ref.line,
          reason: `Malformed content-addressed asset reference "${ref.raw}" (expected asset:<64 lowercase hex>)`,
          match: ref.raw,
        });
        continue;
      }
      docAssets.push(ref.ref);
      const matchedFiles = assetFiles.get(ref.ref);
      if (!matchedFiles || matchedFiles.length === 0) {
        findings.push({
          code: "ASSET_MISSING",
          file: relPath,
          line: ref.line,
          reason: `Content-addressed asset "${ref.raw}" not found in assets/`,
          match: ref.raw,
        });
        continue;
      }
      for (const assetPath of matchedFiles) {
        let actualDigest = assetDigestCache.get(assetPath);
        if (!actualDigest) {
          actualDigest = createHash("sha256").update(readFileSync(assetPath)).digest("hex");
          assetDigestCache.set(assetPath, actualDigest);
        }
        if (actualDigest !== ref.ref) {
          findings.push({
            code: "ASSET_DIGEST_MISMATCH",
            file: relPath,
            line: ref.line,
            reason: `Asset "${relative(absVault, assetPath).split(sep).join("/")}" SHA-256 digest (${actualDigest.slice(0, 12)}…) does not match reference (${ref.ref.slice(0, 12)}…)`,
            match: ref.raw,
          });
        }
      }
    }

    if (id && title && space && status && updatedAt && docVisibility && docRoles && findings.length === docFindingsBefore) {
      validatedDocs.push({
        id,
        title,
        path: relPath,
        space,
        visibility: docVisibility,
        roles: docRoles,
        status,
        updated_at: updatedAt,
        tags,
        facts: [...new Set(docFactKeys)].sort(cmp),
        assets: [...new Set(docAssets)].sort(cmp),
        tokens: extractSearchTokens({ id, title, space, tags, body: parsed.body }),
        sha256: docSha256,
      });
    }
  }

  const index = buildKnowledgeIndex(validatedDocs);
  const ok = findings.length === 0;

  return {
    schema: SCHEMA,
    ok,
    blocked: !ok,
    stats: {
      docsScanned: docFiles.length,
      docsValid: validatedDocs.length,
      spaces: index.vault.spaces.length,
      factsChecked,
      assetsChecked,
      findingsCount: findings.length,
    },
    findings,
    index,
  };
}

/**
 * Compare a freshly compiled index against an existing index JSON file on disk.
 * Fails closed if the file is missing, unreadable, invalid JSON, or differs in any way.
 * @param {ReturnType<typeof buildKnowledgeIndex>} compiledIndex
 * @param {string} indexPath
 * @returns {{ ok: boolean, finding?: { code: string, file: string, reason: string } }}
 */
export function checkKnowledgeIndex(compiledIndex, indexPath) {
  if (!existsSync(indexPath)) {
    return {
      ok: false,
      finding: {
        code: "INDEX_MISSING",
        file: indexPath,
        reason: `Compiled knowledge index does not exist at "${indexPath}"`,
      },
    };
  }
  let existingRaw;
  try {
    existingRaw = readFileSync(indexPath, "utf8");
  } catch (err) {
    return {
      ok: false,
      finding: {
        code: "INDEX_UNREADABLE",
        file: indexPath,
        reason: `Could not read knowledge index "${indexPath}": ${err instanceof Error ? err.message : String(err)}`,
      },
    };
  }

  let parsedExisting;
  try {
    parsedExisting = JSON.parse(existingRaw);
  } catch {
    return {
      ok: false,
      finding: {
        code: "INDEX_INVALID",
        file: indexPath,
        reason: `Knowledge index "${indexPath}" is not valid JSON`,
      },
    };
  }

  const expectedText = serializeKnowledgeIndex(compiledIndex);
  const normalizedExisting = normalizeLf(existingRaw);
  if (
    normalizedExisting !== expectedText ||
    parsedExisting?.indexSha256 !== compiledIndex.indexSha256 ||
    parsedExisting?.schema !== INDEX_SCHEMA
  ) {
    return {
      ok: false,
      finding: {
        code: "INDEX_DRIFT",
        file: indexPath,
        reason: `Knowledge index "${indexPath}" is stale or out of sync with vault (expected indexSha256 ${compiledIndex.indexSha256.slice(0, 12)}…)`,
      },
    };
  }

  return { ok: true };
}

const USAGE = [
  "Usage: knowledge-vault-guard.mjs --vault <dir> [options]",
  "",
  "Options:",
  "  --vault <dir>           Path to Knowledge OS vault directory (or positional <dir>)",
  "  --spaces <path>         Path to spaces ACL policy JSON (auto-loads <vault>/spaces.json)",
  "  --facts <path>          Path to fact registry JSON (auto-loads <vault>/facts.json)",
  "  --assets-dir <dir>      Path to content-addressed assets directory (default: <vault>/assets)",
  "  --forbid-word <term>    Repeatable forbidden partner/brand term (diacritic-insensitive)",
  "  --write-index <path>    Compile and write deterministic JSON index when vault passes",
  "  --check-index <path>    Fail closed (exit 1) if existing JSON index drifts from vault",
  "  --allow-empty           Allow an empty vault with 0 markdown documents",
  "  --json                  Emit structured JSON report to stdout",
  "  -h, --help              Show this help text",
].join("\n");

/**
 * Parse CLI arguments.
 * @param {string[]} argv
 */
export function parseCliArgs(argv) {
  const opts = {
    help: false,
    json: false,
    allowEmpty: false,
    /** @type {string | undefined} */
    vault: undefined,
    /** @type {string | undefined} */
    spacesFile: undefined,
    /** @type {string | undefined} */
    factsFile: undefined,
    /** @type {string | undefined} */
    assetsDir: undefined,
    /** @type {string | undefined} */
    writeIndex: undefined,
    /** @type {string | undefined} */
    checkIndex: undefined,
    /** @type {string[]} */
    forbiddenTerms: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
      continue;
    }
    if (arg === "--json") {
      opts.json = true;
      continue;
    }
    if (arg === "--allow-empty") {
      opts.allowEmpty = true;
      continue;
    }

    const eqIdx = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const takeValue = () => {
      if (eqIdx >= 0) return arg.slice(eqIdx + 1);
      if (i + 1 >= argv.length) {
        throw new KnowledgeVaultGuardError("INVALID_OPTION", `${flag} requires a value`);
      }
      return argv[++i];
    };

    if (flag === "--vault") {
      if (opts.vault !== undefined) {
        throw new KnowledgeVaultGuardError("INVALID_OPTION", "--vault may only be specified once");
      }
      opts.vault = takeValue();
      continue;
    }
    if (flag === "--spaces") {
      opts.spacesFile = takeValue();
      continue;
    }
    if (flag === "--facts") {
      opts.factsFile = takeValue();
      continue;
    }
    if (flag === "--assets-dir") {
      opts.assetsDir = takeValue();
      continue;
    }
    if (flag === "--forbid-word") {
      opts.forbiddenTerms.push(takeValue());
      continue;
    }
    if (flag === "--write-index") {
      opts.writeIndex = takeValue();
      continue;
    }
    if (flag === "--check-index") {
      opts.checkIndex = takeValue();
      continue;
    }
    if (arg.startsWith("-")) {
      throw new KnowledgeVaultGuardError("INVALID_OPTION", `Unknown option "${arg}"`);
    }
    if (opts.vault !== undefined) {
      throw new KnowledgeVaultGuardError(
        "INVALID_USAGE",
        `Unexpected positional argument "${arg}" (vault already set to "${opts.vault}")`,
      );
    }
    opts.vault = arg;
  }

  return opts;
}

/**
 * Run the CLI and return exit code (0 pass, 1 failed/drift, 2 invalid usage/config).
 * @param {string[]} argv
 * @param {{ stdout?: (s: string) => void, stderr?: (s: string) => void }} [io]
 * @returns {number}
 */
export function runCli(argv, io = {}) {
  const stdout = io.stdout ?? ((s) => process.stdout.write(s));
  const stderr = io.stderr ?? ((s) => process.stderr.write(s));
  const wantJson = argv.includes("--json");

  try {
    const opts = parseCliArgs(argv);
    if (opts.help) {
      stdout(`${USAGE}\n`);
      return 0;
    }
    if (!opts.vault) {
      throw new KnowledgeVaultGuardError(
        "INVALID_USAGE",
        "Missing required --vault <dir> path",
      );
    }
    if (opts.writeIndex && opts.checkIndex) {
      throw new KnowledgeVaultGuardError(
        "INVALID_USAGE",
        "--write-index and --check-index cannot be combined in the same run",
      );
    }

    const result = validateKnowledgeVault(opts.vault, {
      spacesFile: opts.spacesFile,
      factsFile: opts.factsFile,
      assetsDir: opts.assetsDir,
      forbiddenTerms: opts.forbiddenTerms,
      allowEmpty: opts.allowEmpty,
    });

    let indexChecked = false;
    let indexWritten = false;

    if (result.ok && opts.writeIndex) {
      const target = resolve(opts.writeIndex);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, serializeKnowledgeIndex(result.index), "utf8");
      indexWritten = true;
    }

    if (result.ok && opts.checkIndex) {
      indexChecked = true;
      const check = checkKnowledgeIndex(result.index, resolve(opts.checkIndex));
      if (!check.ok && check.finding) {
        result.ok = false;
        result.blocked = true;
        result.findings.push(check.finding);
        result.stats.findingsCount = result.findings.length;
      }
    }

    const payload = {
      ...result,
      indexChecked,
      indexWritten,
    };

    if (opts.json) {
      stdout(`${JSON.stringify(payload)}\n`);
    } else if (payload.ok) {
      const extra = indexWritten
        ? ` (index written to ${opts.writeIndex})`
        : indexChecked
          ? ` (index verified: ${result.index.indexSha256.slice(0, 12)})`
          : "";
      stdout(
        `PASS knowledge-vault-guard: ${payload.stats.docsValid} doc(s) across ${payload.stats.spaces} space(s)${extra}\n`,
      );
    } else {
      const lines = [
        `FAIL knowledge-vault-guard: ${payload.findings.length} issue(s) found`,
        ...payload.findings.map(
          (f) =>
            `  [${f.code}] ${f.file}${f.line ? `:${f.line}` : ""}: ${f.reason}${f.match ? ` (${f.match})` : ""}`,
        ),
      ];
      stderr(`${lines.join("\n")}\n`);
    }

    return payload.ok ? 0 : 1;
  } catch (err) {
    const code = err instanceof KnowledgeVaultGuardError ? err.code : "INTERNAL_ERROR";
    const message = err instanceof Error ? err.message : String(err);
    if (wantJson) {
      stdout(
        `${JSON.stringify({ schema: SCHEMA, ok: false, blocked: true, error: { code, message } })}\n`,
      );
    }
    stderr(`ERROR knowledge-vault-guard [${code}]: ${message}\n`);
    return 2;
  }
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  process.exitCode = runCli(process.argv.slice(2));
}
