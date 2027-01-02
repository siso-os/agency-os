#!/usr/bin/env node
// Client intent ledger & deliverable drift gate: fail-closed, zero-dependency
// native ESM library and CLI for tracking cross-channel customer asks in an
// append-only JSONL ledger with built-in PII/secret scrubbing, SLA overdue
// checks, and bidirectional deliverable drift auditing.
//
// Exit codes:
//   0 — pass (clean audit, successful sync, or --help)
//   1 — blocked (one or more ledger/SLA/drift/PII violations)
//   2 — invalid CLI usage, invalid option, unreadable/unwritable file, or invalid registry

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const SCHEMA = "agency-os.intent-ledger/1";
export const DEFAULT_SLA_HOURS = 24;

export const CHANNELS = Object.freeze(["dm", "group", "poll", "feedback"]);
export const INTENT_STATUSES = Object.freeze([
  "open",
  "in_progress",
  "answered",
  "shipped",
  "deferred",
  "dropped",
]);
export const DELIVERABLE_STATUSES = Object.freeze([
  "not_started",
  "in_progress",
  "blocked",
  "shipped",
  "live",
  "cancelled",
]);

const CHANNEL_SET = new Set(CHANNELS);
const INTENT_STATUS_SET = new Set(INTENT_STATUSES);
const DELIVERABLE_STATUS_SET = new Set(DELIVERABLE_STATUSES);
const SHIPPED_DELIVERABLE_SET = new Set(["shipped", "live"]);

export class IntentLedgerError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "IntentLedgerError";
    this.code = code;
  }
}

const ISO_TIMESTAMP_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Validates and canonicalizes an ISO-8601 timestamp with timezone offset or Z.
 * @param {unknown} value
 * @param {string} label
 * @returns {string}
 */
export function parseIsoTimestamp(value, label = "timestamp") {
  if (typeof value !== "string" || !ISO_TIMESTAMP_RE.test(value.trim())) {
    throw new IntentLedgerError("INVALID_TIMESTAMP", `${label} must be a valid ISO-8601 timestamp with timezone`);
  }
  const trimmed = value.trim();
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    throw new IntentLedgerError("INVALID_TIMESTAMP", `${label} is not a valid calendar timestamp`);
  }
  return new Date(ms).toISOString();
}

/**
 * Validates and returns a positive finite SLA hour threshold.
 * @param {unknown} value
 * @returns {number}
 */
function parseSlaHours(value) {
  if (value === undefined) return DEFAULT_SLA_HOURS;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new IntentLedgerError("INVALID_SLA_HOURS", "slaHours must be a positive finite number");
  }
  return num;
}

const INTERNAL_HOST_SUFFIXES = [
  ".local",
  ".internal",
  ".localhost",
  ".ts" + ".net",
  ".home.arpa",
  ".lan",
  ".corp",
  ".intranet",
];

const INTERNAL_HOST_RE = new RegExp(
  `\\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*(?:${INTERNAL_HOST_SUFFIXES.map((s) => s.replace(/\./g, "\\.")).join("|")})(?::\\d{1,5})?\\b`,
  "gi",
);

const PII_RULES = [
  {
    kind: "private_key",
    placeholder: "[REDACTED:PRIVATE_KEY]",
    re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  },
  {
    kind: "jwt",
    placeholder: "[REDACTED:JWT]",
    re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  },
  {
    kind: "secret",
    placeholder: "[REDACTED:SECRET]",
    re: new RegExp(
      [
        "(?<![A-Za-z0-9])(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{12,}(?![A-Za-z0-9])",
        "(?<![A-Za-z0-9])(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}(?![A-Za-z0-9])",
        "(?<![A-Za-z0-9])github_pat_[A-Za-z0-9_]{20,}(?![A-Za-z0-9])",
        "(?<![A-Za-z0-9])glpat-[A-Za-z0-9_-]{16,}(?![A-Za-z0-9])",
        "(?<![A-Za-z0-9])xox[baprs]-[A-Za-z0-9-]{12,}(?![A-Za-z0-9])",
        "(?<![A-Za-z0-9])AIza[0-9A-Za-z_-]{20,}(?![A-Za-z0-9])",
        "(?<![A-Za-z0-9])A(?:KIA|SIA|ROA|IDA)[0-9A-Z]{16}(?![A-Za-z0-9])",
        "(?<![A-Za-z0-9])whsec_[A-Za-z0-9]{16,}(?![A-Za-z0-9])",
        "(?<![A-Za-z0-9])sb_(?:secret|publishable)_[A-Za-z0-9_-]{12,}(?![A-Za-z0-9])",
      ].join("|"),
      "g",
    ),
  },
  {
    kind: "token",
    placeholder: "Bearer [REDACTED:TOKEN]",
    re: /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/gi,
  },
  {
    kind: "secret",
    placeholder: "$1=[REDACTED:SECRET]",
    re: /\b(api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|private[_-]?key|secret[_-]?key|password|passwd|token)\s*[:=]\s*["']?(?!\[REDACTED:[A-Z_]+\])([^\s"',;]{8,})["']?/gi,
  },
  {
    kind: "email",
    placeholder: "[REDACTED:EMAIL]",
    re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g,
  },
  {
    kind: "phone",
    placeholder: "[REDACTED:PHONE]",
    re: /(?<![A-Za-z0-9.+_-])(?:\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?\d(?:[\s.-]?\d){6,13}|\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}|\b0\d{2,3}[\s.-]\d{3}[\s.-]\d{3,4}\b)(?!\d)/g,
  },
  {
    kind: "internal_ip",
    placeholder: "[REDACTED:INTERNAL_IP]",
    re: /(?<![.\d])(?:127\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)|10\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)|172\.(?:1[6-9]|2\d|3[01])\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)|192\.168\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)|169\.254\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))(?::\d{1,5})?(?![.\d])/g,
  },
  {
    kind: "internal_host",
    placeholder: "[REDACTED:INTERNAL_HOST]",
    re: INTERNAL_HOST_RE,
  },
  {
    kind: "internal_host",
    placeholder: "[REDACTED:INTERNAL_HOST]",
    re: /\blocalhost(?::\d{1,5})?\b/gi,
  },
];

/**
 * Detects PII and secret patterns without exposing raw matched secret values.
 * @param {string} text
 * @returns {Array<{ kind: string, count: number }>}
 */
export function detectPii(text) {
  if (typeof text !== "string" || text.length === 0) return [];
  const counts = new Map();
  let remaining = text;
  for (const rule of PII_RULES) {
    const re = new RegExp(rule.re.source, rule.re.flags);
    let hits = 0;
    remaining = remaining.replace(re, (...args) => {
      hits += 1;
      if (rule.placeholder.includes("$1")) {
        return rule.placeholder.replace("$1", String(args[1] ?? ""));
      }
      return rule.placeholder;
    });
    if (hits > 0) {
      counts.set(rule.kind, (counts.get(rule.kind) ?? 0) + hits);
    }
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([kind, count]) => ({ kind, count }));
}

/**
 * Scrubs emails, phone numbers, JWTs, API keys/tokens, private keys, and internal
 * IPs/hosts before persisting any ask into the ledger.
 * @param {string} text
 * @returns {{ text: string, redactedCount: number, kinds: string[] }}
 */
export function scrubPii(text) {
  if (typeof text !== "string" || text.length === 0) {
    return { text: typeof text === "string" ? text : "", redactedCount: 0, kinds: [] };
  }
  let scrubbed = text;
  let redactedCount = 0;
  const kinds = new Set();
  for (const rule of PII_RULES) {
    const re = new RegExp(rule.re.source, rule.re.flags);
    scrubbed = scrubbed.replace(re, (...args) => {
      redactedCount += 1;
      kinds.add(rule.kind);
      if (rule.placeholder.includes("$1")) {
        return rule.placeholder.replace("$1", String(args[1] ?? ""));
      }
      return rule.placeholder;
    });
  }
  return {
    text: scrubbed,
    redactedCount,
    kinds: [...kinds].sort(),
  };
}

/**
 * Normalizes ask text for deterministic content hashing.
 * @param {string} text
 * @returns {string}
 */
export function normalizeAskText(text) {
  return String(text).normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Computes a deterministic 12-hex-char content-hashed intent ID from channel,
 * canonical source timestamp, and normalized text.
 * @param {string} channel
 * @param {string} sourceTs
 * @param {string} text
 * @returns {string}
 */
export function computeIntentId(channel, sourceTs, text) {
  const canonicalChannel = normalizeChannel(channel);
  const canonicalTs = parseIsoTimestamp(sourceTs, "sourceTs");
  const normalized = normalizeAskText(text);
  if (normalized.length === 0) {
    throw new IntentLedgerError("INVALID_ASK", "Ask text must not be empty");
  }
  return createHash("sha256")
    .update(`${canonicalChannel}|${canonicalTs}|${normalized}`)
    .digest("hex")
    .slice(0, 12);
}

/**
 * Validates and normalizes a channel name.
 * @param {unknown} value
 * @returns {"dm" | "group" | "poll" | "feedback"}
 */
function normalizeChannel(value) {
  if (typeof value !== "string") {
    throw new IntentLedgerError("INVALID_CHANNEL", `Channel must be one of: ${CHANNELS.join(", ")}`);
  }
  const normalized = value.trim().toLowerCase();
  if (!CHANNEL_SET.has(normalized)) {
    throw new IntentLedgerError(
      "INVALID_CHANNEL",
      `Unsupported channel "${value}"; expected one of: ${CHANNELS.join(", ")}`,
    );
  }
  return /** @type {"dm" | "group" | "poll" | "feedback"} */ (normalized);
}

/**
 * Validates and normalizes an intent status.
 * @param {unknown} value
 * @returns {"open" | "in_progress" | "answered" | "shipped" | "deferred" | "dropped"}
 */
function normalizeStatus(value) {
  if (value === undefined || value === null || value === "") return "open";
  if (typeof value !== "string") {
    throw new IntentLedgerError("INVALID_STATUS", `Status must be one of: ${INTENT_STATUSES.join(", ")}`);
  }
  const normalized = value.trim().toLowerCase();
  if (!INTENT_STATUS_SET.has(normalized)) {
    throw new IntentLedgerError(
      "INVALID_STATUS",
      `Unsupported status "${value}"; expected one of: ${INTENT_STATUSES.join(", ")}`,
    );
  }
  return /** @type {"open" | "in_progress" | "answered" | "shipped" | "deferred" | "dropped"} */ (normalized);
}

/**
 * Maps markdown heading text to a canonical channel when recognizable.
 * @param {string} heading
 * @returns {"dm" | "group" | "poll" | "feedback" | null}
 */
function channelFromHeading(heading) {
  const lower = heading.trim().toLowerCase();
  const explicit = /^(?:channel\s*:\s*)?(dm|group|poll|feedback)\b/.exec(lower);
  if (explicit) return /** @type {"dm" | "group" | "poll" | "feedback"} */ (explicit[1]);
  if (/\b(?:direct\s+messages?|dm\s+asks?|dms)\b/.test(lower)) return "dm";
  if (/\b(?:group\s+chat|group\s+asks?|groups)\b/.test(lower)) return "group";
  if (/\b(?:polls?|poll\s+responses?|surveys?)\b/.test(lower)) return "poll";
  if (/\b(?:voice\s+feedback|feedback|voice\s+notes?)\b/.test(lower)) return "feedback";
  return null;
}

/**
 * Sanitizes an optional nullable string field.
 * @param {unknown} value
 * @returns {string | null}
 */
function cleanOptionalString(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new IntentLedgerError("INVALID_ASK", "Optional string fields must be strings or null");
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Sanitizes an optional tag array.
 * @param {unknown} value
 * @returns {string[]}
 */
function cleanTags(value) {
  if (value === undefined || value === null) return [];
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : null;
  if (!raw) {
    throw new IntentLedgerError("INVALID_ASK", "tags must be an array of strings or comma-separated string");
  }
  const out = new Set();
  for (const item of raw) {
    if (typeof item !== "string") {
      throw new IntentLedgerError("INVALID_ASK", "Each tag must be a string");
    }
    const clean = item.trim().toLowerCase();
    if (clean.length > 0) out.add(clean);
  }
  return [...out].sort();
}

/**
 * Normalizes a raw parsed ask object into a canonical ask input.
 * @param {Record<string, unknown>} raw
 * @param {string} contextLabel
 */
function normalizeRawAsk(raw, contextLabel) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new IntentLedgerError("INVALID_DIGEST", `${contextLabel}: expected an object`);
  }
  const channel = normalizeChannel(raw.channel);
  const rawTs = raw.sourceTs ?? raw.createdAt ?? raw.timestamp ?? raw.ts;
  const sourceTs = parseIsoTimestamp(rawTs, `${contextLabel}.sourceTs`);
  if (typeof raw.text !== "string" || raw.text.trim().length === 0) {
    throw new IntentLedgerError("INVALID_DIGEST", `${contextLabel}: text must be a non-empty string`);
  }
  const status = normalizeStatus(raw.status);
  const owner = cleanOptionalString(raw.owner);
  const deliverableId = cleanOptionalString(raw.deliverableId ?? raw.deliverable);
  const rawDue = raw.dueAt ?? raw.due;
  const dueAt =
    rawDue === undefined || rawDue === null || rawDue === ""
      ? null
      : parseIsoTimestamp(rawDue, `${contextLabel}.dueAt`);
  const rawUpdated = raw.updatedAt;
  const updatedAt =
    rawUpdated === undefined || rawUpdated === null || rawUpdated === ""
      ? null
      : parseIsoTimestamp(rawUpdated, `${contextLabel}.updatedAt`);
  const tags = cleanTags(raw.tags);

  return {
    channel,
    sourceTs,
    text: raw.text.trim(),
    status,
    owner,
    deliverableId,
    dueAt,
    updatedAt,
    tags,
  };
}

/**
 * Parses a markdown table block into normalized ask inputs.
 * @param {string[]} lines
 * @param {number} startIndex
 * @param {"dm" | "group" | "poll" | "feedback" | null} sectionChannel
 * @returns {{ asks: Array<ReturnType<typeof normalizeRawAsk>>, nextIndex: number }}
 */
function parseMarkdownTable(lines, startIndex, sectionChannel) {
  const splitRow = (line) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const headers = splitRow(lines[startIndex]).map((h) => h.toLowerCase().replace(/[\s_-]+/g, ""));
  const sepLine = lines[startIndex + 1] ?? "";
  if (!/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(sepLine)) {
    return { asks: [], nextIndex: startIndex + 1 };
  }

  const colMap = new Map();
  headers.forEach((h, idx) => {
    if (h === "channel") colMap.set("channel", idx);
    else if (h === "sourcets" || h === "createdat" || h === "timestamp" || h === "ts") colMap.set("sourceTs", idx);
    else if (h === "text" || h === "ask" || h === "message" || h === "intent") colMap.set("text", idx);
    else if (h === "status") colMap.set("status", idx);
    else if (h === "owner") colMap.set("owner", idx);
    else if (h === "deliverable" || h === "deliverableid") colMap.set("deliverableId", idx);
    else if (h === "due" || h === "dueat") colMap.set("dueAt", idx);
    else if (h === "updatedat") colMap.set("updatedAt", idx);
    else if (h === "tags") colMap.set("tags", idx);
  });

  if (!colMap.has("text") || !colMap.has("sourceTs")) {
    throw new IntentLedgerError(
      "INVALID_DIGEST",
      `Markdown table at line ${startIndex + 1} must include at least sourceTs and text columns`,
    );
  }

  const asks = [];
  let idx = startIndex + 2;
  while (idx < lines.length && lines[idx].trim().startsWith("|")) {
    const cells = splitRow(lines[idx]);
    const cell = (key) => {
      const pos = colMap.get(key);
      if (pos === undefined) return undefined;
      const val = cells[pos];
      return val === "" || val === "-" || val === "—" ? undefined : val;
    };
    asks.push(
      normalizeRawAsk(
        {
          channel: cell("channel") ?? sectionChannel,
          sourceTs: cell("sourceTs"),
          text: cell("text"),
          status: cell("status"),
          owner: cell("owner"),
          deliverableId: cell("deliverableId"),
          dueAt: cell("dueAt"),
          updatedAt: cell("updatedAt"),
          tags: cell("tags"),
        },
        `markdown table row ${idx + 1}`,
      ),
    );
    idx += 1;
  }
  return { asks, nextIndex: idx };
}

/**
 * Parses a single markdown bullet ask line.
 * Supports leading bracket tags and optional trailing `(key: value, ...)` metadata:
 *   - [2027-01-01T09:00:00Z] [dm] Add CSV export (owner: ops-lead, deliverable: deliv-1, status: open, due: 2027-01-03T09:00:00Z)
 * @param {string} body
 * @param {"dm" | "group" | "poll" | "feedback" | null} sectionChannel
 * @param {number} lineNumber
 */
function parseMarkdownBullet(body, sectionChannel, lineNumber) {
  let rest = body.trim();
  /** @type {Record<string, unknown>} */
  const meta = { channel: sectionChannel ?? undefined };

  while (rest.startsWith("[")) {
    const closeIdx = rest.indexOf("]");
    if (closeIdx === -1) break;
    const token = rest.slice(1, closeIdx).trim();
    const after = rest.slice(closeIdx + 1).trim();

    if (ISO_TIMESTAMP_RE.test(token)) {
      meta.sourceTs = token;
      rest = after;
      continue;
    }
    const lowerToken = token.toLowerCase();
    if (CHANNEL_SET.has(lowerToken)) {
      meta.channel = lowerToken;
      rest = after;
      continue;
    }
    const kv = /^(channel|status|owner|deliverable|deliverableId|due|dueAt|updatedAt|tags)\s*[:=]\s*(.+)$/i.exec(token);
    if (kv) {
      const key = kv[1].toLowerCase();
      const val = kv[2].trim();
      if (key === "channel") meta.channel = val;
      else if (key === "status") meta.status = val;
      else if (key === "owner") meta.owner = val;
      else if (key === "deliverable" || key === "deliverableid") meta.deliverableId = val;
      else if (key === "due" || key === "dueat") meta.dueAt = val;
      else if (key === "updatedat") meta.updatedAt = val;
      else if (key === "tags") meta.tags = val;
      rest = after;
      continue;
    }
    break;
  }

  // Optional trailing parenthetical metadata block: (owner: ops-lead, deliverable: deliv-1, status: open, due: ...)
  const trailingMeta = /\s+\(([^()]+)\)\s*$/.exec(rest);
  if (trailingMeta) {
    const pairs = trailingMeta[1].split(",").map((p) => p.trim()).filter(Boolean);
    const recognized = [];
    for (const pair of pairs) {
      const kv = /^(channel|status|owner|deliverable|deliverableId|due|dueAt|updatedAt|tags)\s*[:=]\s*(.+)$/i.exec(pair);
      if (kv) recognized.push([kv[1].toLowerCase(), kv[2].trim()]);
    }
    if (recognized.length === pairs.length && recognized.length > 0) {
      for (const [key, val] of recognized) {
        if (key === "channel") meta.channel = val;
        else if (key === "status") meta.status = val;
        else if (key === "owner") meta.owner = val;
        else if (key === "deliverable" || key === "deliverableid") meta.deliverableId = val;
        else if (key === "due" || key === "dueat") meta.dueAt = val;
        else if (key === "updatedat") meta.updatedAt = val;
        else if (key === "tags") meta.tags = val;
      }
      rest = rest.slice(0, trailingMeta.index).trim();
    }
  }

  meta.text = rest;
  return normalizeRawAsk(meta, `markdown line ${lineNumber}`);
}

/**
 * Parses a structured markdown digest or JSON array/object/JSONL feed into normalized ask records.
 * @param {string | Array<Record<string, unknown>>} input
 * @param {{ format?: "auto" | "json" | "markdown" }} [options]
 */
export function parseAsksDigest(input, options = {}) {
  if (Array.isArray(input)) {
    return input.map((item, idx) => normalizeRawAsk(item, `asks[${idx}]`));
  }
  if (typeof input !== "string") {
    throw new IntentLedgerError("INVALID_DIGEST", "Digest input must be a string or array of ask objects");
  }
  const format = options.format ?? "auto";
  if (format !== "auto" && format !== "json" && format !== "markdown") {
    throw new IntentLedgerError("INVALID_OPTION", `Unsupported digest format "${format}"`);
  }

  const trimmed = input.trim();
  if (trimmed.length === 0) return [];

  const looksJson = format === "json" || (format === "auto" && (trimmed.startsWith("[") || trimmed.startsWith("{")));
  if (looksJson) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      // Fall back to JSONL if every non-empty line is a JSON object
      const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const items = [];
      for (let i = 0; i < lines.length; i += 1) {
        try {
          items.push(JSON.parse(lines[i]));
        } catch (err) {
          throw new IntentLedgerError(
            "INVALID_DIGEST",
            `Invalid JSON digest at line ${i + 1}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      return items.map((item, idx) => normalizeRawAsk(item, `jsonl[${idx}]`));
    }

    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray(parsed.asks)
        ? parsed.asks
        : parsed && typeof parsed === "object" && Array.isArray(parsed.items)
          ? parsed.items
          : null;
    if (!list) {
      throw new IntentLedgerError(
        "INVALID_DIGEST",
        "JSON digest must be an array or an object containing an asks/items array",
      );
    }
    return list.map((item, idx) => normalizeRawAsk(item, `json[${idx}]`));
  }

  // Markdown digest parser
  const lines = input.split(/\r?\n/);
  const asks = [];
  /** @type {"dm" | "group" | "poll" | "feedback" | null} */
  let sectionChannel = null;
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const stripped = line.trim();
    if (stripped.startsWith("```")) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence || stripped.length === 0) continue;

    const headingMatch = /^#{1,6}\s+(.+)$/.exec(stripped);
    if (headingMatch) {
      const detected = channelFromHeading(headingMatch[1]);
      if (detected) sectionChannel = detected;
      continue;
    }

    if (stripped.startsWith("|") && i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
      const table = parseMarkdownTable(lines, i, sectionChannel);
      asks.push(...table.asks);
      i = table.nextIndex - 1;
      continue;
    }

    const bulletMatch = /^[-*]\s+(.+)$/.exec(stripped);
    if (bulletMatch) {
      asks.push(parseMarkdownBullet(bulletMatch[1], sectionChannel, i + 1));
    }
  }

  return asks;
}

/**
 * Scrubs PII/secrets from all text-bearing fields of an ask prior to writing.
 * @param {ReturnType<typeof normalizeRawAsk>} ask
 */
function scrubAskFields(ask) {
  let redactedFields = 0;
  const kinds = new Set();

  const apply = (value) => {
    if (value === null) return null;
    const res = scrubPii(value);
    if (res.redactedCount > 0) {
      redactedFields += 1;
      for (const k of res.kinds) kinds.add(k);
    }
    return res.text;
  };

  const text = apply(ask.text) ?? "";
  const owner = apply(ask.owner);
  const deliverableId = apply(ask.deliverableId);
  const tags = ask.tags.map((t) => apply(t) ?? t);

  return {
    ask: {
      ...ask,
      text,
      owner,
      deliverableId,
      tags,
    },
    redactedFields,
    redactedKinds: [...kinds].sort(),
  };
}

/**
 * Validates a single parsed JSONL ledger row object.
 * Returns a list of structural errors (empty when valid).
 * @param {unknown} raw
 * @param {number} lineNumber
 */
function validateLedgerRow(raw, lineNumber) {
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return [`Line ${lineNumber}: expected JSON object`];
  }
  const obj = /** @type {Record<string, unknown>} */ (raw);

  if (typeof obj.id !== "string" || !/^[a-f0-9]{12}$/.test(obj.id)) {
    errors.push(`Line ${lineNumber}: id must be a 12-character lowercase hex hash`);
  }
  if (typeof obj.channel !== "string" || !CHANNEL_SET.has(obj.channel)) {
    errors.push(`Line ${lineNumber}: channel must be one of ${CHANNELS.join(", ")}`);
  }
  if (typeof obj.status !== "string" || !INTENT_STATUS_SET.has(obj.status)) {
    errors.push(`Line ${lineNumber}: status must be one of ${INTENT_STATUSES.join(", ")}`);
  }
  if (typeof obj.text !== "string" || obj.text.trim().length === 0) {
    errors.push(`Line ${lineNumber}: text must be a non-empty string`);
  }

  for (const field of ["sourceTs", "createdAt", "updatedAt"]) {
    if (typeof obj[field] !== "string" || !ISO_TIMESTAMP_RE.test(obj[field]) || !Number.isFinite(Date.parse(obj[field]))) {
      errors.push(`Line ${lineNumber}: ${field} must be a valid ISO-8601 timestamp`);
    }
  }
  if (obj.dueAt !== null && obj.dueAt !== undefined) {
    if (typeof obj.dueAt !== "string" || !ISO_TIMESTAMP_RE.test(obj.dueAt) || !Number.isFinite(Date.parse(obj.dueAt))) {
      errors.push(`Line ${lineNumber}: dueAt must be a valid ISO-8601 timestamp or null`);
    }
  }
  if (obj.owner !== null && obj.owner !== undefined && typeof obj.owner !== "string") {
    errors.push(`Line ${lineNumber}: owner must be a string or null`);
  }
  if (obj.deliverableId !== null && obj.deliverableId !== undefined && typeof obj.deliverableId !== "string") {
    errors.push(`Line ${lineNumber}: deliverableId must be a string or null`);
  }
  if (obj.tags !== undefined && (!Array.isArray(obj.tags) || obj.tags.some((t) => typeof t !== "string"))) {
    errors.push(`Line ${lineNumber}: tags must be an array of strings`);
  }

  if (errors.length === 0) {
    const expectedId = computeIntentId(
      /** @type {string} */ (obj.channel),
      /** @type {string} */ (obj.sourceTs),
      /** @type {string} */ (obj.text),
    );
    if (obj.id !== expectedId) {
      errors.push(`Line ${lineNumber}: id "${obj.id}" does not match content hash "${expectedId}"`);
    }
  }

  return errors;
}

/**
 * Parses raw JSONL ledger content into rows, latest-per-id state, and invalid-row findings.
 * @param {string} rawText
 */
export function parseLedgerJsonl(rawText) {
  const rows = [];
  const invalidRows = [];
  const latestById = new Map();

  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    return { rows, latestById, invalidRows };
  }

  const lines = rawText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim().length === 0) continue;
    const lineNumber = i + 1;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch (err) {
      invalidRows.push({
        line: lineNumber,
        reason: `Corrupt JSONL: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }

    const rowErrors = validateLedgerRow(parsed, lineNumber);
    if (rowErrors.length > 0) {
      invalidRows.push({
        line: lineNumber,
        id: typeof parsed?.id === "string" ? parsed.id : null,
        reason: rowErrors.join("; "),
      });
      continue;
    }

    const record = {
      schema: typeof parsed.schema === "string" ? parsed.schema : SCHEMA,
      id: parsed.id,
      rev: typeof parsed.rev === "number" && Number.isInteger(parsed.rev) && parsed.rev >= 1 ? parsed.rev : 1,
      channel: parsed.channel,
      text: parsed.text,
      status: parsed.status,
      owner: parsed.owner ?? null,
      deliverableId: parsed.deliverableId ?? null,
      sourceTs: parseIsoTimestamp(parsed.sourceTs, "sourceTs"),
      createdAt: parseIsoTimestamp(parsed.createdAt, "createdAt"),
      updatedAt: parseIsoTimestamp(parsed.updatedAt, "updatedAt"),
      dueAt: parsed.dueAt ? parseIsoTimestamp(parsed.dueAt, "dueAt") : null,
      tags: Array.isArray(parsed.tags) ? [...parsed.tags].sort() : [],
      _line: lineNumber,
    };
    rows.push(record);
    latestById.set(record.id, record);
  }

  return { rows, latestById, invalidRows };
}

/**
 * Checks whether two intent entries have identical mutable state.
 * @param {Record<string, unknown>} existing
 * @param {Record<string, unknown>} next
 * @returns {boolean}
 */
function sameMutableState(existing, next) {
  return (
    existing.status === next.status &&
    (existing.owner ?? null) === (next.owner ?? null) &&
    (existing.deliverableId ?? null) === (next.deliverableId ?? null) &&
    (existing.dueAt ?? null) === (next.dueAt ?? null) &&
    JSON.stringify(existing.tags ?? []) === JSON.stringify(next.tags ?? [])
  );
}

/**
 * Idempotently syncs asks (from markdown/JSON string or pre-parsed array) into an
 * append-only JSONL ledger file, automatically scrubbing PII and secrets prior to write.
 * @param {string} ledgerPath
 * @param {string | Array<Record<string, unknown>>} input
 * @param {{ nowIso?: string, format?: "auto" | "json" | "markdown" }} [options]
 */
export function syncLedger(ledgerPath, input, options = {}) {
  if (typeof ledgerPath !== "string" || ledgerPath.trim().length === 0) {
    throw new IntentLedgerError("INVALID_USAGE", "ledgerPath must be a non-empty file path");
  }
  const nowIso = options.nowIso ? parseIsoTimestamp(options.nowIso, "nowIso") : new Date().toISOString();
  const parsedAsks = parseAsksDigest(input, { format: options.format });

  let existingText = "";
  const existed = existsSync(ledgerPath);
  if (existed) {
    try {
      existingText = readFileSync(ledgerPath, "utf8");
    } catch (err) {
      throw new IntentLedgerError(
        "IO_ERROR",
        `Could not read ledger "${ledgerPath}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const { latestById, invalidRows } = parseLedgerJsonl(existingText);
  if (invalidRows.length > 0) {
    throw new IntentLedgerError(
      "INVALID_ROW",
      `Refusing to sync into corrupt ledger "${ledgerPath}": ${invalidRows[0].reason}`,
    );
  }

  const toAppend = [];
  let added = 0;
  let updated = 0;
  let skipped = 0;
  let redactedFields = 0;
  const redactedKinds = new Set();

  for (const rawAsk of parsedAsks) {
    const scrubbed = scrubAskFields(rawAsk);
    redactedFields += scrubbed.redactedFields;
    for (const k of scrubbed.redactedKinds) redactedKinds.add(k);

    const ask = scrubbed.ask;
    const id = computeIntentId(ask.channel, ask.sourceTs, ask.text);
    const existing = latestById.get(id);

    if (!existing) {
      const row = {
        schema: SCHEMA,
        id,
        rev: 1,
        channel: ask.channel,
        text: ask.text,
        status: ask.status,
        owner: ask.owner,
        deliverableId: ask.deliverableId,
        sourceTs: ask.sourceTs,
        createdAt: ask.sourceTs,
        updatedAt: ask.updatedAt ?? ask.sourceTs,
        dueAt: ask.dueAt,
        tags: ask.tags,
      };
      latestById.set(id, row);
      toAppend.push(row);
      added += 1;
      continue;
    }

    if (sameMutableState(existing, ask)) {
      skipped += 1;
      continue;
    }

    const row = {
      schema: SCHEMA,
      id,
      rev: existing.rev + 1,
      channel: existing.channel,
      text: existing.text,
      status: ask.status,
      owner: ask.owner,
      deliverableId: ask.deliverableId,
      sourceTs: existing.sourceTs,
      createdAt: existing.createdAt,
      updatedAt: ask.updatedAt ?? nowIso,
      dueAt: ask.dueAt,
      tags: ask.tags,
    };
    latestById.set(id, row);
    toAppend.push(row);
    updated += 1;
  }

  if (toAppend.length > 0 || !existed) {
    try {
      mkdirSync(dirname(ledgerPath), { recursive: true });
      const payload = toAppend.map((row) => `${JSON.stringify(row)}\n`).join("");
      if (!existed) {
        writeFileSync(ledgerPath, payload, "utf8");
      } else if (payload.length > 0) {
        const needsLeadingNewline = existingText.length > 0 && !existingText.endsWith("\n");
        appendFileSync(ledgerPath, needsLeadingNewline ? `\n${payload}` : payload, "utf8");
      }
    } catch (err) {
      throw new IntentLedgerError(
        "IO_ERROR",
        `Could not write ledger "${ledgerPath}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const entries = [...latestById.values()]
    .map(({ _line: _ignored, ...rest }) => rest)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  return {
    schema: SCHEMA,
    ledgerPath,
    added,
    updated,
    skipped,
    redactedFields,
    redactedKinds: [...redactedKinds].sort(),
    total: entries.length,
    entries,
  };
}

/**
 * Loads a deliverable registry from a JSON or JSONL file or in-memory object/array.
 * @param {string | Array<Record<string, unknown>> | Record<string, unknown> | Map<string, Record<string, unknown>>} source
 * @returns {Map<string, { id: string, status: string, title: string | null, shippedAt: string | null }>}
 */
export function loadDeliverables(source) {
  /** @type {Map<string, { id: string, status: string, title: string | null, shippedAt: string | null }>} */
  const map = new Map();

  const registerItem = (item, label) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new IntentLedgerError("INVALID_DELIVERABLE", `${label}: deliverable entry must be an object`);
    }
    const obj = /** @type {Record<string, unknown>} */ (item);
    if (typeof obj.id !== "string" || obj.id.trim().length === 0) {
      throw new IntentLedgerError("INVALID_DELIVERABLE", `${label}: deliverable id must be a non-empty string`);
    }
    if (typeof obj.status !== "string" || !DELIVERABLE_STATUS_SET.has(obj.status.trim().toLowerCase())) {
      throw new IntentLedgerError(
        "INVALID_DELIVERABLE",
        `${label}: deliverable status "${String(obj.status)}" must be one of: ${DELIVERABLE_STATUSES.join(", ")}`,
      );
    }
    const id = obj.id.trim();
    const status = obj.status.trim().toLowerCase();
    const title = typeof obj.title === "string" && obj.title.trim().length > 0 ? obj.title.trim() : null;
    const shippedAt =
      obj.shippedAt === undefined || obj.shippedAt === null || obj.shippedAt === ""
        ? null
        : parseIsoTimestamp(obj.shippedAt, `${label}.shippedAt`);
    map.set(id, { id, status, title, shippedAt });
  };

  if (source instanceof Map) {
    for (const [key, val] of source.entries()) {
      registerItem({ id: key, ...val }, `deliverables[${key}]`);
    }
    return map;
  }

  if (Array.isArray(source)) {
    source.forEach((item, idx) => registerItem(item, `deliverables[${idx}]`));
    return map;
  }

  if (source && typeof source === "object") {
    const obj = /** @type {Record<string, unknown>} */ (source);
    if (Array.isArray(obj.deliverables)) {
      obj.deliverables.forEach((item, idx) => registerItem(item, `deliverables[${idx}]`));
      return map;
    }
    if (Array.isArray(obj.items)) {
      obj.items.forEach((item, idx) => registerItem(item, `items[${idx}]`));
      return map;
    }
    for (const [id, val] of Object.entries(obj)) {
      if (typeof val === "string") {
        registerItem({ id, status: val }, `deliverables.${id}`);
      } else if (val && typeof val === "object" && !Array.isArray(val)) {
        registerItem({ id, .../** @type {Record<string, unknown>} */ (val) }, `deliverables.${id}`);
      } else {
        throw new IntentLedgerError("INVALID_DELIVERABLE", `deliverables.${id}: expected object or status string`);
      }
    }
    return map;
  }

  if (typeof source !== "string" || source.trim().length === 0) {
    throw new IntentLedgerError("INVALID_DELIVERABLE", "Deliverables source must be a path, array, object, or Map");
  }

  let rawText;
  try {
    rawText = readFileSync(source, "utf8");
  } catch (err) {
    throw new IntentLedgerError(
      "IO_ERROR",
      `Could not read deliverables file "${source}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const trimmed = rawText.trim();
  if (trimmed.length === 0) return map;

  try {
    const parsed = JSON.parse(trimmed);
    return loadDeliverables(parsed);
  } catch {
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length; i += 1) {
      let item;
      try {
        item = JSON.parse(lines[i]);
      } catch (err) {
        throw new IntentLedgerError(
          "INVALID_DELIVERABLE",
          `Invalid JSONL deliverable at line ${i + 1}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      registerItem(item, `deliverables line ${i + 1}`);
    }
    return map;
  }
}

/**
 * Audits an intent ledger for corrupt rows, unredacted PII/secrets, SLA-overdue
 * open asks, bidirectional deliverable drift, and orphan promises.
 * @param {{
 *   ledgerPath?: string,
 *   ledgerText?: string,
 *   deliverables?: string | Array<Record<string, unknown>> | Record<string, unknown> | Map<string, Record<string, unknown>>,
 *   slaHours?: number,
 *   nowIso?: string,
 * }} options
 */
export function auditLedger(options = {}) {
  const slaHours = parseSlaHours(options.slaHours);
  const nowIso = options.nowIso ? parseIsoTimestamp(options.nowIso, "nowIso") : new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const slaMs = slaHours * 3_600_000;

  let rawText;
  if (typeof options.ledgerText === "string") {
    rawText = options.ledgerText;
  } else if (typeof options.ledgerPath === "string" && options.ledgerPath.trim().length > 0) {
    try {
      rawText = readFileSync(options.ledgerPath, "utf8");
    } catch (err) {
      throw new IntentLedgerError(
        "IO_ERROR",
        `Could not read ledger "${options.ledgerPath}": ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  } else {
    throw new IntentLedgerError("INVALID_USAGE", "auditLedger requires either ledgerPath or ledgerText");
  }

  const deliverables =
    options.deliverables !== undefined && options.deliverables !== null
      ? loadDeliverables(options.deliverables)
      : null;

  const { rows, latestById, invalidRows } = parseLedgerJsonl(rawText);
  const findings = [];

  for (const bad of invalidRows) {
    findings.push({
      code: "INVALID_ROW",
      id: bad.id ?? null,
      line: bad.line,
      deliverableId: null,
      reason: bad.reason,
    });
  }

  // Scan ALL persisted rows (full append-only history) for raw PII / secret leaks.
  for (const row of rows) {
    const fieldsToScan = [
      ["text", row.text],
      ["owner", row.owner],
      ["deliverableId", row.deliverableId],
      ["tags", row.tags.join(" ")],
    ];
    const leakedKinds = new Set();
    for (const [, val] of fieldsToScan) {
      if (typeof val !== "string" || val.length === 0) continue;
      for (const hit of detectPii(val)) {
        leakedKinds.add(hit.kind);
      }
    }
    if (leakedKinds.size > 0) {
      findings.push({
        code: "PII_LEAK",
        id: row.id,
        line: row._line,
        deliverableId: row.deliverableId,
        reason: `Unredacted PII/secret detected in persisted ledger row (${[...leakedKinds].sort().join(", ")})`,
      });
    }
  }

  const entries = [...latestById.values()]
    .map(({ _line: _ignored, ...rest }) => rest)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  const overdue = [];
  const drift = [];

  for (const entry of entries) {
    const createdMs = Date.parse(entry.createdAt);
    const ageHours = Math.round(((nowMs - createdMs) / 3_600_000) * 100) / 100;

    // 1. SLA Overdue check on open asks (and explicit dueAt breaches on open asks)
    if (entry.status === "open") {
      const ageExceeded = nowMs - createdMs > slaMs;
      const dueExceeded = entry.dueAt !== null && nowMs > Date.parse(entry.dueAt);
      if (ageExceeded || dueExceeded) {
        const reason = ageExceeded
          ? `Open ask is ${ageHours}h old, exceeding SLA of ${slaHours}h`
          : `Open ask passed dueAt deadline (${entry.dueAt})`;
        const finding = {
          code: "OVERDUE_OPEN",
          id: entry.id,
          line: null,
          deliverableId: entry.deliverableId,
          ageHours,
          slaHours,
          reason,
        };
        findings.push(finding);
        overdue.push({
          id: entry.id,
          channel: entry.channel,
          owner: entry.owner,
          ageHours,
          createdAt: entry.createdAt,
          dueAt: entry.dueAt,
          text: entry.text,
        });
      }
    }

    // 2. Orphan promise checks
    if (entry.status === "shipped" && !entry.deliverableId) {
      findings.push({
        code: "ORPHAN_PROMISE",
        id: entry.id,
        line: null,
        deliverableId: null,
        reason: "Ask is marked shipped without a linked deliverableId",
      });
    }
    if ((entry.status === "open" || entry.status === "in_progress") && entry.dueAt !== null && !entry.owner) {
      findings.push({
        code: "ORPHAN_PROMISE",
        id: entry.id,
        line: null,
        deliverableId: entry.deliverableId,
        reason: `Active ask has dueAt (${entry.dueAt}) without an assigned owner`,
      });
    }

    // 3. Bidirectional Deliverable Drift checks (when deliverables registry is provided)
    if (deliverables && entry.deliverableId) {
      const deliv = deliverables.get(entry.deliverableId);
      if (entry.status === "shipped") {
        if (!deliv) {
          const finding = {
            code: "DELIVERABLE_DRIFT",
            id: entry.id,
            line: null,
            deliverableId: entry.deliverableId,
            reason: `Ask is marked shipped, but deliverable "${entry.deliverableId}" does not exist in registry`,
          };
          findings.push(finding);
          drift.push(finding);
        } else if (!SHIPPED_DELIVERABLE_SET.has(deliv.status)) {
          const finding = {
            code: "DELIVERABLE_DRIFT",
            id: entry.id,
            line: null,
            deliverableId: entry.deliverableId,
            reason: `Ask is marked shipped, but deliverable "${entry.deliverableId}" is still "${deliv.status}"`,
          };
          findings.push(finding);
          drift.push(finding);
        }
      } else if (entry.status === "open" || entry.status === "in_progress") {
        if (!deliv) {
          findings.push({
            code: "ORPHAN_PROMISE",
            id: entry.id,
            line: null,
            deliverableId: entry.deliverableId,
            reason: `Active ask references unknown deliverable "${entry.deliverableId}" not found in registry`,
          });
        } else if (SHIPPED_DELIVERABLE_SET.has(deliv.status)) {
          const finding = {
            code: "DELIVERABLE_DRIFT",
            id: entry.id,
            line: null,
            deliverableId: entry.deliverableId,
            reason: `Deliverable "${entry.deliverableId}" is "${deliv.status}", but ask "${entry.id}" is still "${entry.status}"`,
          };
          findings.push(finding);
          drift.push(finding);
        }
      }
    }
  }

  findings.sort((a, b) => {
    const byCode = a.code.localeCompare(b.code);
    if (byCode !== 0) return byCode;
    const byId = String(a.id ?? "").localeCompare(String(b.id ?? ""));
    if (byId !== 0) return byId;
    return (a.line ?? 0) - (b.line ?? 0);
  });

  overdue.sort((a, b) => b.ageHours - a.ageHours || a.id.localeCompare(b.id));

  const byStatus = Object.fromEntries(INTENT_STATUSES.map((s) => [s, 0]));
  const byChannel = Object.fromEntries(CHANNELS.map((c) => [c, 0]));
  for (const entry of entries) {
    byStatus[entry.status] = (byStatus[entry.status] ?? 0) + 1;
    byChannel[entry.channel] = (byChannel[entry.channel] ?? 0) + 1;
  }

  /** @type {Record<string, number>} */
  const byViolation = {};
  for (const f of findings) {
    byViolation[f.code] = (byViolation[f.code] ?? 0) + 1;
  }

  return {
    schema: SCHEMA,
    ok: findings.length === 0,
    nowIso,
    slaHours,
    counts: {
      total: entries.length,
      rows: rows.length,
      findings: findings.length,
      byStatus,
      byChannel,
      byViolation,
    },
    overdue,
    drift,
    findings,
    entries,
  };
}

/**
 * Renders a deterministic Markdown summary report from an audit result for operator handoffs.
 * @param {ReturnType<typeof auditLedger>} audit
 * @returns {string}
 */
export function renderLedgerSummary(audit) {
  const lines = [
    "# Client Intent Ledger Summary",
    "",
    `- **Status:** ${audit.ok ? "PASS" : "FAIL"}`,
    `- **As of:** \`${audit.nowIso}\``,
    `- **SLA threshold:** ${audit.slaHours}h`,
    `- **Total intents:** ${audit.counts.total} (${audit.counts.rows} ledger rows)`,
    `- **Violations:** ${audit.counts.findings}`,
    "",
    "## Counts by Status",
    "",
    "| Status | Count |",
    "| --- | ---: |",
    ...INTENT_STATUSES.map((s) => `| ${s} | ${audit.counts.byStatus[s] ?? 0} |`),
    "",
    "## Counts by Channel",
    "",
    "| Channel | Count |",
    "| --- | ---: |",
    ...CHANNELS.map((c) => `| ${c} | ${audit.counts.byChannel[c] ?? 0} |`),
    "",
    "## Overdue Open Asks",
    "",
  ];

  if (audit.overdue.length === 0) {
    lines.push("_None._");
  } else {
    lines.push("| ID | Channel | Age (h) | Owner | Ask |");
    lines.push("| --- | --- | ---: | --- | --- |");
    for (const item of audit.overdue) {
      const safeText = item.text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
      lines.push(`| \`${item.id}\` | ${item.channel} | ${item.ageHours} | ${item.owner ?? "-"} | ${safeText} |`);
    }
  }

  lines.push("", "## Deliverable Drift & Gate Violations", "");
  if (audit.findings.length === 0) {
    lines.push("_None._");
  } else {
    lines.push("| Code | ID | Deliverable | Details |");
    lines.push("| --- | --- | --- | --- |");
    for (const f of audit.findings) {
      const safeReason = f.reason.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
      lines.push(
        `| \`${f.code}\` | ${f.id ? `\`${f.id}\`` : f.line ? `line ${f.line}` : "-"} | ${f.deliverableId ? `\`${f.deliverableId}\`` : "-"} | ${safeReason} |`,
      );
    }
  }

  lines.push("");
  return lines.join("\n");
}

function usageText() {
  return [
    "Usage:",
    "  intent-ledger.mjs sync --ledger <intents.jsonl> --input <digest.md|asks.json> [--format auto|json|markdown] [--now <ISO>] [--json]",
    "  intent-ledger.mjs audit --ledger <intents.jsonl> [--deliverables <reg.json|jsonl>] [--sla-hours <N>] [--now <ISO>] [--summary] [--json]",
    "  intent-ledger.mjs --ledger <intents.jsonl> --check-drift [--deliverables <reg.json|jsonl>] [--sla-hours <N>] [--now <ISO>] [--json]",
    "  intent-ledger.mjs summary --ledger <intents.jsonl> [--deliverables <reg.json|jsonl>] [--sla-hours <N>] [--now <ISO>] [--out <summary.md>]",
    "",
    "Exit codes:",
    "  0  Clean pass (or --help)",
    "  1  Gate violations (OVERDUE_OPEN, DELIVERABLE_DRIFT, ORPHAN_PROMISE, PII_LEAK, INVALID_ROW)",
    "  2  Invalid CLI usage, invalid options, or IO/registry error",
    "",
  ].join("\n");
}

/**
 * Parses CLI arguments strictly.
 * @param {string[]} argv
 */
function parseCliArgs(argv) {
  /** @type {{
   *   command: "sync" | "audit" | "summary" | null,
   *   ledger?: string,
   *   input?: string,
   *   deliverables?: string,
   *   slaHours?: number,
   *   nowIso?: string,
   *   format?: "auto" | "json" | "markdown",
   *   out?: string,
   *   checkDrift: boolean,
   *   summary: boolean,
   *   json: boolean,
   *   help: boolean,
   * }} */
  const opts = {
    command: null,
    checkDrift: false,
    summary: false,
    json: false,
    help: false,
  };

  const requireValue = (flag, idx) => {
    const val = argv[idx + 1];
    if (val === undefined || val.startsWith("--")) {
      throw new IntentLedgerError("INVALID_USAGE", `Option ${flag} requires a value`);
    }
    return val;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "sync" || arg === "audit" || arg === "summary") {
      if (opts.command !== null) {
        throw new IntentLedgerError("INVALID_USAGE", `Duplicate command "${arg}"`);
      }
      opts.command = arg;
    } else if (arg === "--ledger") {
      opts.ledger = requireValue(arg, i);
      i += 1;
    } else if (arg === "--input" || arg === "--sync") {
      opts.input = requireValue(arg, i);
      if (arg === "--sync" && opts.command === null) opts.command = "sync";
      i += 1;
    } else if (arg === "--deliverables") {
      opts.deliverables = requireValue(arg, i);
      i += 1;
    } else if (arg === "--sla-hours") {
      const raw = requireValue(arg, i);
      opts.slaHours = parseSlaHours(raw);
      i += 1;
    } else if (arg === "--now") {
      opts.nowIso = parseIsoTimestamp(requireValue(arg, i), "--now");
      i += 1;
    } else if (arg === "--format") {
      const fmt = requireValue(arg, i);
      if (fmt !== "auto" && fmt !== "json" && fmt !== "markdown") {
        throw new IntentLedgerError("INVALID_USAGE", `--format must be one of: auto, json, markdown`);
      }
      opts.format = fmt;
      i += 1;
    } else if (arg === "--out") {
      opts.out = requireValue(arg, i);
      i += 1;
    } else if (arg === "--check-drift") {
      opts.checkDrift = true;
    } else if (arg === "--summary") {
      opts.summary = true;
    } else if (arg === "--json") {
      opts.json = true;
    } else {
      throw new IntentLedgerError("INVALID_USAGE", `Unknown argument "${arg}"`);
    }
  }

  if (opts.command === null) {
    if (opts.checkDrift) opts.command = "audit";
    else if (opts.summary) opts.command = "summary";
  }

  return opts;
}

/**
 * Runs the intent-ledger CLI and returns the numeric exit code (0, 1, or 2).
 * @param {string[]} argv
 * @param {{ stdout?: (text: string) => void, stderr?: (text: string) => void }} [io]
 * @returns {number}
 */
export function runCli(argv, io = {}) {
  const stdout = io.stdout ?? ((text) => process.stdout.write(text));
  const stderr = io.stderr ?? ((text) => process.stderr.write(text));
  const wantJson = argv.includes("--json");

  try {
    const opts = parseCliArgs(argv);
    if (opts.help) {
      stdout(usageText());
      return 0;
    }

    if (!opts.command) {
      throw new IntentLedgerError("INVALID_USAGE", "Missing command: use sync, audit, summary, or --check-drift");
    }
    if (!opts.ledger) {
      throw new IntentLedgerError("INVALID_USAGE", "Missing required --ledger <path>");
    }

    if (opts.command === "sync") {
      if (!opts.input) {
        throw new IntentLedgerError("INVALID_USAGE", "sync requires --input <digest-path>");
      }
      let rawDigest;
      try {
        rawDigest = readFileSync(opts.input, "utf8");
      } catch (err) {
        throw new IntentLedgerError(
          "IO_ERROR",
          `Could not read input "${opts.input}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      const res = syncLedger(opts.ledger, rawDigest, {
        nowIso: opts.nowIso,
        format: opts.format,
      });
      if (opts.json) {
        stdout(`${JSON.stringify(res)}\n`);
      } else {
        stdout(
          `PASS intent-ledger sync: +${res.added} added, ~${res.updated} updated, ${res.skipped} skipped, ${res.redactedFields} redacted field(s) (total ${res.total})\n`,
        );
      }
      return 0;
    }

    const audit = auditLedger({
      ledgerPath: opts.ledger,
      deliverables: opts.deliverables,
      slaHours: opts.slaHours,
      nowIso: opts.nowIso,
    });

    if (opts.command === "summary") {
      const md = renderLedgerSummary(audit);
      if (opts.out) {
        try {
          mkdirSync(dirname(opts.out), { recursive: true });
          writeFileSync(opts.out, md, "utf8");
        } catch (err) {
          throw new IntentLedgerError(
            "IO_ERROR",
            `Could not write summary "${opts.out}": ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      if (opts.json) {
        stdout(`${JSON.stringify({ ...audit, summaryMarkdown: md })}\n`);
      } else {
        stdout(md);
      }
      return audit.ok ? 0 : 1;
    }

    // audit / --check-drift
    if (opts.json) {
      stdout(`${JSON.stringify(audit)}\n`);
    } else if (opts.summary) {
      stdout(renderLedgerSummary(audit));
    } else if (audit.ok) {
      stdout(
        `PASS intent-ledger: ${audit.counts.total} intent(s), 0 violations (SLA ${audit.slaHours}h as of ${audit.nowIso})\n`,
      );
    } else {
      const lines = [
        `FAIL intent-ledger: ${audit.findings.length} violation(s) across ${audit.counts.total} intent(s)`,
        ...audit.findings.map((f) => {
          const target = f.id ? ` id=${f.id}` : f.line ? ` line=${f.line}` : "";
          return `  [${f.code}]${target} ${f.reason}`;
        }),
      ];
      stderr(`${lines.join("\n")}\n`);
    }
    return audit.ok ? 0 : 1;
  } catch (err) {
    const code = err instanceof IntentLedgerError ? err.code : "INTERNAL_ERROR";
    const message = err instanceof Error ? err.message : String(err);
    if (wantJson) {
      stdout(`${JSON.stringify({ schema: SCHEMA, ok: false, error: { code, message } })}\n`);
    }
    stderr(`ERROR intent-ledger [${code}]: ${message}\n`);
    return 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = runCli(process.argv.slice(2));
}
