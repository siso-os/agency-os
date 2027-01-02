#!/usr/bin/env node
// Outbound client copy guard: fail-closed, zero-dependency ESM library and CLI
// for checking client-facing messages before delivery.
//
// Enforces:
//   1. Plain-human jargon gate (PR numbers, raw git SHAs, stack traces, file paths,
//      loopback/localhost, raw HTTP/runtime errors, internal engineering/infra terms).
//   2. URL, secret, IP, internal-host, allowlist & partner-brand leak guard.
//   3. Length and readability caps (--max-chars, --max-lines, non-empty check).
//   4. Timezone-aware quiet-hours gate using built-in Intl.DateTimeFormat, with
//      deterministic --now <ISO> and auditable --override-quiet bypass.
//
// Exit codes:
//   0 — pass (copy cleared for outbound delivery)
//   1 — blocked (one or more policy rules violated)
//   2 — invalid CLI usage, invalid option, unreadable file, or invalid timezone

import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const SCHEMA = "agency-os.client-copy-guard/1";
export const DEFAULT_MAX_CHARS = 1200;
export const DEFAULT_MAX_LINES = 20;
export const DEFAULT_QUIET_START = "21:00";
export const DEFAULT_QUIET_END = "08:00";

export class ClientCopyGuardError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "ClientCopyGuardError";
    this.code = code;
  }
}

export const INTERNAL_JARGON_TERMS = Object.freeze([
  "worktree",
  "worktrees",
  "vitest",
  "playwright",
  "eslint",
  "tsconfig",
  "tailscale",
  "tailnet",
  "systemd",
  "systemctl",
  "journalctl",
  "launchd",
  "wrangler",
  "cloudflared",
  "caddyfile",
  "dockerfile",
  "docker-compose",
  "kubernetes",
  "kubectl",
  "kubeconfig",
  "helm chart",
  "merge queue",
  "pull request",
  "cherry-pick",
  "force-push",
  "rebase",
  "rebasing",
  "git push",
  "git pull",
  "git commit",
  "git diff",
  "git merge",
  "origin/main",
  "monorepo",
  "subagent",
  "sub-agent",
  "mcp server",
  "system prompt",
  "llm prompt",
  "token budget",
  "context window",
  "ci pipeline",
  "ci check",
  "ci runner",
  "github actions",
  "workflow run",
  "stdout",
  "stderr",
  "exit code",
  "segfault",
  "stack trace",
  "stacktrace",
  "hotfix branch",
  "feature branch",
  "staging db",
  "prod db",
  "migration script",
  "sql migration",
  "cron job",
  "crontab",
  "ssh tunnel",
  "reverse proxy",
  "pnpm",
  "npm ci",
  "node_modules",
  "package.json",
  "lockfile",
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

const escRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Case- and diacritic-insensitive normalization (including Vietnamese đ/Đ -> d).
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

const IANA_TZ_SHAPE = /^(?:UTC|GMT|[A-Za-z_][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+)$/;

/**
 * Validates an IANA timezone name strictly using built-in Intl.DateTimeFormat.
 * Rejects empty values, whitespace, raw numeric offsets, and unknown zones.
 * @param {unknown} timeZone
 * @returns {boolean}
 */
export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== "string" || timeZone.length === 0 || timeZone !== timeZone.trim()) {
    return false;
  }
  if (!IANA_TZ_SHAPE.test(timeZone)) return false;
  try {
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Parses an "HH:MM" 24-hour clock string into minutes since midnight.
 * @param {unknown} value
 * @param {string} label
 * @returns {{ text: string, minutes: number }}
 */
function parseClockTime(value, label) {
  if (typeof value !== "string") {
    throw new ClientCopyGuardError("INVALID_QUIET_HOURS", `${label} must be in HH:MM format`);
  }
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    throw new ClientCopyGuardError("INVALID_QUIET_HOURS", `${label} "${value}" must be in 24-hour HH:MM format`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new ClientCopyGuardError("INVALID_QUIET_HOURS", `${label} "${value}" is out of range (00:00-23:59)`);
  }
  return { text: `${match[1]}:${match[2]}`, minutes: hours * 60 + minutes };
}

const ISO_WITH_OFFSET_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Parses a deterministic ISO-8601 timestamp with explicit offset (Z or ±HH:MM) or Date instance.
 * Rejects ambiguous offset-less timestamps and calendar rollovers like 2026-02-31.
 * @param {unknown} value
 * @returns {Date}
 */
function parseNowTimestamp(value) {
  if (value === undefined) return new Date();
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new ClientCopyGuardError("INVALID_TIME", "now Date instance is invalid");
    }
    return value;
  }
  if (typeof value !== "string") {
    throw new ClientCopyGuardError("INVALID_TIME", "now must be an ISO-8601 string with timezone offset or Date");
  }
  const trimmed = value.trim();
  const match = ISO_WITH_OFFSET_RE.exec(trimmed);
  if (!match) {
    throw new ClientCopyGuardError(
      "INVALID_TIME",
      `--now "${value}" must be an ISO-8601 timestamp with explicit offset (e.g. 2026-07-15T14:00:00Z)`,
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");
  const offset = match[8];
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    throw new ClientCopyGuardError("INVALID_TIME", `--now "${value}" contains an out-of-range date or time component`);
  }
  if (offset !== "Z") {
    const offH = Number(offset.slice(1, 3));
    const offM = Number(offset.slice(4, 6));
    if (offH > 23 || offM > 59) {
      throw new ClientCopyGuardError("INVALID_TIME", `--now "${value}" contains an invalid timezone offset`);
    }
  }
  // Verify the calendar day actually exists (prevents JS Date silently rolling Feb 31 -> Mar 3).
  const calCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calCheck.getUTCFullYear() !== year
    || calCheck.getUTCMonth() !== month - 1
    || calCheck.getUTCDate() !== day
  ) {
    throw new ClientCopyGuardError("INVALID_TIME", `--now "${value}" is not a valid calendar date`);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new ClientCopyGuardError("INVALID_TIME", `--now "${value}" could not be parsed as a valid timestamp`);
  }
  return parsed;
}

/**
 * Evaluates timezone-aware quiet hours using built-in Intl.DateTimeFormat.
 * Default window is 21:00-08:00 (half-open: 21:00 is blocked, 08:00 is allowed).
 * @param {object} [options]
 * @param {string} [options.timeZone]
 * @param {string | Date} [options.now]
 * @param {string} [options.quietStart]
 * @param {string} [options.quietEnd]
 * @param {boolean} [options.overrideQuiet]
 */
export function checkQuietHours(options = {}) {
  const {
    timeZone,
    now,
    quietStart,
    quietEnd,
    overrideQuiet = false,
  } = options;

  if (typeof overrideQuiet !== "boolean") {
    throw new ClientCopyGuardError("INVALID_OPTION", "overrideQuiet must be a boolean");
  }

  if (timeZone === undefined) {
    if (now !== undefined || quietStart !== undefined || quietEnd !== undefined) {
      throw new ClientCopyGuardError(
        "INVALID_OPTION",
        "--now, --quiet-start, and --quiet-end require --tz <IANA-timezone>",
      );
    }
    return {
      checked: false,
      timeZone: null,
      now: null,
      localTime: null,
      window: { start: DEFAULT_QUIET_START, end: DEFAULT_QUIET_END },
      inQuietHours: false,
      quietHoursOverridden: false,
      blocked: false,
    };
  }

  if (!isValidTimeZone(timeZone)) {
    throw new ClientCopyGuardError(
      "INVALID_TIMEZONE",
      `Invalid IANA timezone "${String(timeZone)}" (example: Asia/Ho_Chi_Minh, Europe/London, UTC)`,
    );
  }

  const start = parseClockTime(quietStart ?? DEFAULT_QUIET_START, "quietStart");
  const end = parseClockTime(quietEnd ?? DEFAULT_QUIET_END, "quietEnd");
  if (start.minutes === end.minutes) {
    throw new ClientCopyGuardError(
      "INVALID_QUIET_HOURS",
      `Quiet-hours start (${start.text}) and end (${end.text}) cannot be identical`,
    );
  }

  const nowDate = parseNowTimestamp(now);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(nowDate);

  let hour = Number(parts.find((p) => p.type === "hour")?.value ?? NaN);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? NaN);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) {
    throw new ClientCopyGuardError("INVALID_TIMEZONE", `Failed to format local time for timezone "${timeZone}"`);
  }
  if (hour === 24) hour = 0;

  const localMinutes = hour * 60 + minute;
  const localTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const inQuietHours = start.minutes > end.minutes
    ? (localMinutes >= start.minutes || localMinutes < end.minutes)
    : (localMinutes >= start.minutes && localMinutes < end.minutes);
  const quietHoursOverridden = inQuietHours && overrideQuiet;

  return {
    checked: true,
    timeZone,
    now: nowDate.toISOString(),
    localTime,
    window: { start: start.text, end: end.text },
    inQuietHours,
    quietHoursOverridden,
    blocked: inQuietHours && !overrideQuiet,
  };
}

function parsePositiveInt(value, label) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new ClientCopyGuardError("INVALID_OPTION", `${label} must be a positive integer (>= 1)`);
  }
  return value;
}

function isIpv4Host(host) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  return [match[1], match[2], match[3], match[4]].every((octet) => Number(octet) <= 255);
}

function isIpv6Host(host) {
  return (host.startsWith("[") && host.endsWith("]")) || host.includes(":");
}

function isInternalHostname(rawHost) {
  const host = rawHost.toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (host === "localhost") return true;
  if (INTERNAL_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  if (!isIpv6Host(host) && !isIpv4Host(host) && !host.includes(".")) return true;
  return false;
}

function isPrivateOrInternalIpv4(a, b, c, d) {
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  if (a === 0 || a === 127) return true; // unspecified / loopback
  if (a === 10) return true; // RFC 1918
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC 1918
  if (a === 192 && b === 168) return true; // RFC 1918
  if (a === 169 && b === 254) return true; // link-local
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / tailnet range
  return false;
}

const PUBLIC_HOST_LABEL_RE = /^(?:\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

function normalizeAllowedHosts(allowedHosts) {
  if (allowedHosts === undefined) return undefined;
  if (!Array.isArray(allowedHosts)) {
    throw new ClientCopyGuardError("INVALID_OPTION", "allowedHosts must be an array of public hostnames");
  }
  const normalized = [];
  for (const raw of allowedHosts) {
    if (typeof raw !== "string") {
      throw new ClientCopyGuardError("INVALID_OPTION", "Each allowed host must be a string");
    }
    const host = raw.trim().toLowerCase().replace(/\.$/, "");
    if (!host || !PUBLIC_HOST_LABEL_RE.test(host)) {
      throw new ClientCopyGuardError(
        "INVALID_OPTION",
        `Invalid allowed host "${raw}" (must be a public hostname like portal.example.com or *.example.com)`,
      );
    }
    const base = host.startsWith("*.") ? host.slice(2) : host;
    if (isIpv4Host(base) || isIpv6Host(base) || isInternalHostname(base)) {
      throw new ClientCopyGuardError(
        "INVALID_OPTION",
        `Allowed host "${raw}" cannot be a raw IP or internal hostname`,
      );
    }
    normalized.push(host);
  }
  return normalized;
}

function hostMatchesAllowlist(host, allowlist) {
  const target = host.toLowerCase().replace(/\.$/, "");
  for (const entry of allowlist) {
    if (entry.startsWith("*.")) {
      const suffix = entry.slice(1); // ".example.com"
      if (target.endsWith(suffix) && target.length > suffix.length) return true;
    } else if (target === entry) {
      return true;
    }
  }
  return false;
}

function normalizeForbiddenTerms(forbiddenTerms) {
  if (forbiddenTerms === undefined) return [];
  if (!Array.isArray(forbiddenTerms)) {
    throw new ClientCopyGuardError("INVALID_OPTION", "forbiddenTerms must be an array of non-empty strings");
  }
  const out = [];
  for (const raw of forbiddenTerms) {
    if (typeof raw !== "string" || !raw.trim()) {
      throw new ClientCopyGuardError("INVALID_OPTION", "Each forbidden term must be a non-empty string");
    }
    const norm = normalizeForMatch(raw).trim().replace(/\s+/g, " ");
    if (!norm) {
      throw new ClientCopyGuardError("INVALID_OPTION", `Forbidden term "${raw}" has no matchable characters`);
    }
    out.push({ raw: raw.trim(), norm });
  }
  return out;
}

function trimUrlTrailingPunctuation(raw) {
  let s = raw;
  const pairs = { ")": "(", "]": "[", "}": "{" };
  while (s.length > 0) {
    const last = s[s.length - 1];
    if (last === "." || last === "," || last === ";" || last === ":" || last === "!" || last === "?") {
      s = s.slice(0, -1);
      continue;
    }
    if (last in pairs) {
      const open = pairs[last];
      let openCount = 0;
      let closeCount = 0;
      for (const ch of s) {
        if (ch === open) openCount += 1;
        else if (ch === last) closeCount += 1;
      }
      if (closeCount > openCount) {
        s = s.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return s;
}

const HTTP_URL_RE = /https?:\/\/[^\s<>"'`]+/gi;
const DISALLOWED_SCHEME_RE = /\b(?:file|ftp|ftps|ssh|sftp|ws|wss|telnet|redis|postgres|postgresql|mysql|mongodb|ldap|ldaps):\/\/[^\s<>"'`]+|\b(?:javascript|vbscript|data):[^\s<>"'`]+/gi;

function extractHttpUrls(text) {
  const urls = [];
  for (const m of text.matchAll(HTTP_URL_RE)) {
    const raw = trimUrlTrailingPunctuation(m[0]);
    if (raw.length > 0) {
      urls.push({ raw, start: m.index, end: m.index + raw.length });
    }
  }
  return urls;
}

function maskSpans(text, spans) {
  if (spans.length === 0) return text;
  let out = "";
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) out += text.slice(cursor, span.start);
    out += " ".repeat(Math.max(0, span.end - Math.max(cursor, span.start)));
    cursor = Math.max(cursor, span.end);
  }
  if (cursor < text.length) out += text.slice(cursor);
  return out;
}

function redactUrlForReport(parsed) {
  return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function checkUrlsAndSecrets(text, urls, allowedHosts, addFinding) {
  // 1. Disallowed / dangerous URI schemes
  for (const m of text.matchAll(DISALLOWED_SCHEME_RE)) {
    const scheme = m[0].split(":")[0].toLowerCase();
    addFinding({
      code: "URL_DISALLOWED_SCHEME",
      category: "url",
      reason: `Disallowed URL scheme "${scheme}:" is not permitted in client-facing text`,
      match: `${scheme}:***`,
    });
  }

  // 2. Inspect every http/https URL
  for (const item of urls) {
    let parsed;
    try {
      parsed = new URL(item.raw);
    } catch {
      addFinding({
        code: "URL_INVALID",
        category: "url",
        reason: "Malformed URL cannot be verified for client safety",
        match: item.raw.slice(0, 64),
      });
      continue;
    }

    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    const safeUrl = redactUrlForReport(parsed);

    if (parsed.username || parsed.password) {
      addFinding({
        code: "SECRET_IN_URL",
        category: "secret",
        reason: "URL embeds credentials in userinfo",
        match: `${parsed.protocol}//***@${parsed.host}`,
      });
    }

    const rawIp = isIpv4Host(host) || isIpv6Host(host);
    if (rawIp) {
      addFinding({
        code: "URL_RAW_IP",
        category: "url",
        reason: `Raw IP URL (${host}) is not allowed in client-facing text`,
        match: safeUrl,
      });
    } else if (isInternalHostname(host)) {
      addFinding({
        code: "URL_INTERNAL_HOST",
        category: "url",
        reason: `Internal or non-public host "${host}" is not allowed in client-facing text`,
        match: safeUrl,
      });
    } else if (allowedHosts !== undefined && !hostMatchesAllowlist(host, allowedHosts)) {
      addFinding({
        code: "URL_HOST_NOT_ALLOWED",
        category: "url",
        reason: `URL host "${host}" is outside the approved public host allowlist`,
        match: safeUrl,
      });
    }

    // Check query parameters and fragment key=value pairs for leaked secrets
    const seenParams = new Set();
    for (const [k] of parsed.searchParams.entries()) {
      const key = k.toLowerCase();
      if (SENSITIVE_QUERY_KEYS.has(key) && !seenParams.has(key)) {
        seenParams.add(key);
        addFinding({
          code: "SECRET_QUERY_PARAM",
          category: "secret",
          reason: `URL leaks a sensitive query parameter "${k}"`,
          match: `?${k}=***`,
        });
      }
    }
    if (parsed.hash && parsed.hash.includes("=")) {
      const hashBody = parsed.hash.slice(1).replace(/^\?/, "");
      for (const pair of hashBody.split("&")) {
        const eq = pair.indexOf("=");
        if (eq <= 0) continue;
        const rawKey = safeDecode(pair.slice(0, eq));
        const key = rawKey.toLowerCase();
        if (SENSITIVE_QUERY_KEYS.has(key) && !seenParams.has(key)) {
          seenParams.add(key);
          addFinding({
            code: "SECRET_QUERY_PARAM",
            category: "secret",
            reason: `URL fragment leaks a sensitive parameter "${rawKey}"`,
            match: `#${rawKey}=***`,
          });
        }
      }
    }

    // Check for raw git commit or GitHub PR paths inside URLs
    if (/\/(?:pull|issues)\/\d+(?:[/?#]|$)/i.test(parsed.pathname)) {
      addFinding({
        code: "JARGON_PR_NUMBER",
        category: "jargon",
        reason: "Internal pull request or issue URL is not allowed in client-facing text",
        match: safeUrl,
      });
    }
    if (/\/commits?\/[0-9a-f]{7,40}(?:[/?#]|$)/i.test(parsed.pathname)) {
      addFinding({
        code: "JARGON_GIT_SHA",
        category: "jargon",
        reason: "Internal git commit URL is not allowed in client-facing text",
        match: safeUrl,
      });
    }
  }
}

const PRIVATE_KEY_HEADER_RE = new RegExp("-----BEGIN [A-Z ]*" + "PRIVATE KEY-----");
const INLINE_SECRET_DETECTORS = [
  {
    label: "Authorization header",
    redacted: "Authorization: ***",
    re: /\bAuthorization\s*:\s*(?:Bearer|Basic|Token)\s+\S+/gi,
  },
  {
    label: "Bearer token",
    redacted: "Bearer ***",
    re: /\bBearer\s+(?=[A-Za-z0-9._~+/=-]{8,}\b)(?:[A-Za-z0-9._~+/=-]{20,}|[A-Za-z0-9._~+/=-]*[0-9._~+/=-][A-Za-z0-9._~+/=-]*)\b/gi,
  },
  {
    label: "JWT token",
    redacted: "eyJ***.eyJ***.***",
    re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  },
  {
    label: "sk- API secret key",
    redacted: "sk-***",
    re: /\bsk-(?:(?:live|test|proj|ant|svcacct)-[A-Za-z0-9_-]{4,}|(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{8,}|[A-Za-z0-9_-]{16,})\b/g,
  },
  {
    label: "sk_/rk_ API secret key",
    redacted: "sk_***",
    re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{8,}\b/g,
  },
  {
    label: "GitHub token",
    redacted: "gh*_***",
    re: /\b(?:gh[pousr]_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{16,})\b/g,
  },
  {
    label: "Cloud access key ID",
    redacted: "AKIA***",
    re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  },
  {
    label: "Google API key",
    redacted: "AIza***",
    re: /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  },
  {
    label: "Slack token",
    redacted: "xox*-***",
    re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  },
  {
    label: "Private key block",
    redacted: "PRIVATE KEY ***",
    re: PRIVATE_KEY_HEADER_RE,
  },
  {
    label: "Secret query string",
    redacted: "?secret=***",
    re: /[?&#](token|access_token|refresh_token|auth_token|api_token|api_key|apikey|key|secret|client_secret|password|passwd|private_key)=[^&\s"'`]{4,}/gi,
  },
  {
    label: "Inline secret assignment",
    redacted: "secret=***",
    re: /\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|private[_-]?key|auth[_-]?token|session[_-]?token)\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,}["']?/gi,
  },
];

function checkInlineSecrets(text, proseOnly, addFinding) {
  for (const detector of INLINE_SECRET_DETECTORS) {
    // Query-string secret detector runs on proseOnly because full http(s) URLs already report SECRET_QUERY_PARAM.
    const haystack = detector.label === "Secret query string" ? proseOnly : text;
    detector.re.lastIndex = 0;
    const match = detector.re.exec(haystack);
    if (!match) continue;
    if (detector.label === "Secret query string") {
      addFinding({
        code: "SECRET_QUERY_PARAM",
        category: "secret",
        reason: `Sensitive query parameter "${match[1]}" is not allowed in client-facing text`,
        match: `?${match[1]}=***`,
      });
    } else {
      addFinding({
        code: "SECRET_TOKEN",
        category: "secret",
        reason: `Leaked ${detector.label} detected in client-facing text`,
        match: detector.redacted,
      });
    }
  }
}

const BUSINESS_REF_NOUN_RE = /(?:^|[^\p{L}\p{N}])(?:order|invoice|receipt|booking|reservation|quote|quotation|estimate|shipment|delivery|parcel|package|tracking|ticket|case|ref|reference|bill|account|table|room|appointment|voucher|coupon|member|membership|don|don\s+hang|hoa\s+don|phieu|ma\s+don|ma\s+van\s+don|ban|phong)\s*(?:no\.?|num\.?|number|id|so)?\s*$/u;

const EXPLICIT_PR_RE = /\b(?:PR|pull\s+request|MR|merge\s+request|issue|merged|fixes|fixed|closes|closed|reverted|reverts|shipped|rebased|cherry-picked)\s*#\d+\b|\b(?:PR|MR)#\d+\b/gi;
const STANDALONE_HASH_NUM_RE = /(?<![\p{L}\p{N}_/])#(\d{3,})\b/gu;

const FULL_SHA_RE = /\b[0-9a-f]{40}\b/gi;
const SHORT_SHA_RE = /\b(?=[0-9a-f]{7,39}\b)(?=[0-9a-f]*[a-f])(?=[0-9a-f]*[0-9])[0-9a-f]{7,39}\b/g;
const EXPLICIT_SHA_RE = /\b(?:commit|sha|rev(?:ision)?|head)\s*[:@#=]?\s*[0-9a-f]{7,40}\b/gi;

const STACK_TRACE_PATTERNS = [
  /^\s*at\s+(?:async\s+)?(?:[\w$.<>[\] ]+\s+\()?[^\s():]+:\d+(?::\d+)?\)?/m,
  /\bTraceback \(most recent call last\):/i,
  /^\s*File\s+"[^"]+",\s+line\s+\d+/m,
  /\bCaused by:\s+[A-Z][\w.]+Exception\b/,
  /\bpanic:\s+runtime error:/i,
  /\bgoroutine\s+\d+\s+\[/i,
];

const FILE_PATH_PATTERNS = [
  /(?:^|[\s"'`(\[{=:])\/(?:home|Users|var|etc|opt|srv|tmp|usr|root|proc|sys|Volumes)\/[A-Za-z0-9._-]+(?:\/[^\s"'`<>)\]}]*)?/g,
  /(?:^|[\s"'`(\[{=:])~\/[A-Za-z0-9._-]+(?:\/[^\s"'`<>)\]}]*)?/g,
  /(?:^|[\s"'`(\[{=:])[A-Za-z]:\\(?:[^\s"'`<>)\]}]+)/g,
  /(?:^|[\s"'`(\[{=:])(?:\.{1,2}\/)?(?:src|packages|apps|bin|lib|dist|build|node_modules|scripts|tests?|spec|cmd|internal|pkg|server|client|host|bos)\/[A-Za-z0-9._/@-]+\.(?:[cm]?[jt]sx?|json|ya?ml|toml|sql|sh|py|go|rs|rb|java|php|css|scss|lock|env|log|map|md)\b/gi,
  /(?:^|[\s"'`(\[{=:])[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+\.(?:[cm]?[jt]sx?|sql|sh|py|go|rs|rb|java|toml|ya?ml|lock|env|map)\b/gi,
];

const LOCALHOST_RE = /\blocalhost\b(?::\d+)?|\b127\.0\.0\.\d{1,3}\b(?::\d+)?|\b0\.0\.0\.0\b(?::\d+)?|\[::1\](?::\d+)?|(?<![:\w])::1(?![:\w])/gi;

const BARE_INTERNAL_HOST_RE = new RegExp(
  "(?:^|[\\s\"'`(\\[{=:/@])([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\\.(?:local|internal|localhost|home\\.arpa|lan|corp|intranet|ts" + "\\.net))(?::\\d+)?(?=$|[\\s\"'`)\\]},;!?/]|\\.(?![a-z0-9-]))",
  "gi",
);

const BARE_IPV4_RE = /(?<![.\d/-])\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b(?::\d+)?(?!(?:\.\d|\d))/g;

const RAW_ERROR_PATTERNS = [
  /\bHTTP(?:\/\d(?:\.\d)?)?\s*[45]\d\d\b/i,
  /\bstatus\s*(?:code\s*)?[:=]?\s*[45]\d\d\b/i,
  /\b(?:TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|AggregateError|AssertionError|NullPointerException|Segmentation fault|SIGSEGV|SIGKILL|SIGTERM|OOMKilled|UnhandledPromiseRejection)\b/,
  /\b(?:ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EADDRINUSE|EACCES|ENOENT|EPIPE|EHOSTUNREACH|ERR_MODULE_NOT_FOUND|ERR_INVALID_ARG_TYPE|ERR_UNHANDLED_REJECTION|SQLITE_BUSY|SQLITE_CORRUPT|PG_ERROR)\b/,
];

const INTERNAL_JARGON_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(${INTERNAL_JARGON_TERMS.map((t) => escRegExp(t).replace(/\s+/g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`,
  "giu",
);

function checkJargonAndBareInternals(proseOnly, addFinding) {
  // 1. PR / issue numbers
  EXPLICIT_PR_RE.lastIndex = 0;
  const explicitPr = EXPLICIT_PR_RE.exec(proseOnly);
  if (explicitPr) {
    addFinding({
      code: "JARGON_PR_NUMBER",
      category: "jargon",
      reason: "Internal pull request or issue reference is not allowed in client-facing text",
      match: explicitPr[0],
    });
  } else {
    for (const m of proseOnly.matchAll(STANDALONE_HASH_NUM_RE)) {
      const before = normalizeForMatch(proseOnly.slice(Math.max(0, m.index - 40), m.index));
      if (!BUSINESS_REF_NOUN_RE.test(before)) {
        addFinding({
          code: "JARGON_PR_NUMBER",
          category: "jargon",
          reason: "Internal pull request or issue number is not allowed in client-facing text",
          match: m[0],
        });
        break;
      }
    }
  }

  // 2. Raw git SHAs
  FULL_SHA_RE.lastIndex = 0;
  SHORT_SHA_RE.lastIndex = 0;
  EXPLICIT_SHA_RE.lastIndex = 0;
  const shaMatch = FULL_SHA_RE.exec(proseOnly) ?? EXPLICIT_SHA_RE.exec(proseOnly) ?? SHORT_SHA_RE.exec(proseOnly);
  if (shaMatch) {
    addFinding({
      code: "JARGON_GIT_SHA",
      category: "jargon",
      reason: "Raw git commit SHA is not allowed in client-facing text",
      match: shaMatch[0],
    });
  }

  // 3. Stack traces
  for (const re of STACK_TRACE_PATTERNS) {
    const m = re.exec(proseOnly);
    if (m) {
      addFinding({
        code: "JARGON_STACK_TRACE",
        category: "jargon",
        reason: "Runtime stack trace is not allowed in client-facing text",
        match: m[0].trim().slice(0, 80),
      });
      break;
    }
  }

  // 4. Internal file paths
  for (const re of FILE_PATH_PATTERNS) {
    re.lastIndex = 0;
    const m = re.exec(proseOnly);
    if (m) {
      addFinding({
        code: "JARGON_FILE_PATH",
        category: "jargon",
        reason: "Internal filesystem or source code path is not allowed in client-facing text",
        match: m[0].trim().replace(/^["'`(\[{=:]+/, "").slice(0, 80),
      });
      break;
    }
  }

  // 5. Localhost / loopback references
  LOCALHOST_RE.lastIndex = 0;
  const localMatch = LOCALHOST_RE.exec(proseOnly);
  if (localMatch) {
    addFinding({
      code: "JARGON_LOCALHOST",
      category: "jargon",
      reason: "Localhost or loopback address is not allowed in client-facing text",
      match: localMatch[0],
    });
  }

  // 6. Bare internal hostnames (outside http/https URLs)
  BARE_INTERNAL_HOST_RE.lastIndex = 0;
  const bareHost = BARE_INTERNAL_HOST_RE.exec(proseOnly);
  if (bareHost) {
    addFinding({
      code: "INTERNAL_HOST",
      category: "url",
      reason: `Internal hostname "${bareHost[1]}" is not allowed in client-facing text`,
      match: bareHost[1],
    });
  }

  // 7. Bare private/internal IPv4 addresses (outside http/https URLs; skip 127.x/0.0.0.0 already caught by JARGON_LOCALHOST)
  for (const m of proseOnly.matchAll(BARE_IPV4_RE)) {
    const [a, b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    if (a === 127 || (a === 0 && b === 0 && c === 0 && d === 0)) continue;
    if (isPrivateOrInternalIpv4(a, b, c, d)) {
      addFinding({
        code: "INTERNAL_IP",
        category: "url",
        reason: `Private or internal IP address (${m[0]}) is not allowed in client-facing text`,
        match: m[0],
      });
      break;
    }
  }

  // 8. Raw HTTP / runtime error codes
  for (const re of RAW_ERROR_PATTERNS) {
    const m = re.exec(proseOnly);
    if (m) {
      addFinding({
        code: "JARGON_RAW_ERROR",
        category: "jargon",
        reason: "Raw HTTP status code or technical runtime error is not allowed in client-facing text",
        match: m[0],
      });
      break;
    }
  }

  // 9. Internal agent / engineering / infra terms
  const seenTerms = new Set();
  for (const m of proseOnly.matchAll(INTERNAL_JARGON_RE)) {
    const term = m[1].toLowerCase().replace(/\s+/g, " ");
    if (seenTerms.has(term)) continue;
    seenTerms.add(term);
    addFinding({
      code: "JARGON_INTERNAL_TERM",
      category: "jargon",
      reason: `Internal engineering term "${m[1]}" is not allowed in client-facing text`,
      match: m[1],
    });
  }
}

function checkForbiddenTerms(text, terms, addFinding) {
  if (terms.length === 0) return;
  const normalizedText = normalizeForMatch(text);
  for (const term of terms) {
    const pattern = escRegExp(term.norm).replace(/\s+/g, "\\s+");
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(${pattern})(?![\\p{L}\\p{N}])`, "u");
    if (re.test(normalizedText)) {
      addFinding({
        code: "FORBIDDEN_TERM",
        category: "brand",
        reason: `Message contains forbidden partner/brand term "${term.raw}"`,
        match: term.raw,
      });
    }
  }
}

/**
 * Evaluates outbound client-facing copy against all guard policies (fail-closed).
 * @param {string} rawText
 * @param {object} [options]
 * @param {number} [options.maxChars]
 * @param {number} [options.maxLines]
 * @param {string[]} [options.allowedHosts]
 * @param {string[]} [options.forbiddenTerms]
 * @param {string} [options.timeZone]
 * @param {string | Date} [options.now]
 * @param {string} [options.quietStart]
 * @param {string} [options.quietEnd]
 * @param {boolean} [options.overrideQuiet]
 */
export function guardClientCopy(rawText, options = {}) {
  if (typeof rawText !== "string") {
    throw new ClientCopyGuardError("INVALID_INPUT", "Message text must be a string");
  }
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new ClientCopyGuardError("INVALID_OPTION", "Options must be an object");
  }

  const maxChars = parsePositiveInt(options.maxChars ?? DEFAULT_MAX_CHARS, "maxChars");
  const maxLines = parsePositiveInt(options.maxLines ?? DEFAULT_MAX_LINES, "maxLines");
  const allowedHosts = normalizeAllowedHosts(options.allowedHosts);
  const forbiddenTerms = normalizeForbiddenTerms(options.forbiddenTerms);
  const quiet = checkQuietHours({
    timeZone: options.timeZone,
    now: options.now,
    quietStart: options.quietStart,
    quietEnd: options.quietEnd,
    overrideQuiet: options.overrideQuiet ?? false,
  });

  // Normalize line endings and NFC so decomposed Vietnamese/Unicode counts fairly.
  const unixText = rawText.replace(/\r\n?/g, "\n");
  const body = unixText.endsWith("\n") ? unixText.slice(0, -1) : unixText;
  const nfcBody = body.normalize("NFC");
  const chars = Array.from(nfcBody).length;
  const lines = body.length === 0 ? 0 : body.split("\n").length;

  const findings = [];
  const addFinding = (finding) => findings.push(finding);

  if (nfcBody.trim().length === 0) {
    addFinding({
      code: "EMPTY_MESSAGE",
      category: "readability",
      reason: "Outbound client message cannot be empty",
    });
  }

  if (chars > maxChars) {
    addFinding({
      code: "MAX_CHARS_EXCEEDED",
      category: "readability",
      reason: `Message length (${chars} chars) exceeds maximum allowed (${maxChars} chars)`,
      actual: chars,
      limit: maxChars,
    });
  }

  if (lines > maxLines) {
    addFinding({
      code: "MAX_LINES_EXCEEDED",
      category: "readability",
      reason: `Message line count (${lines} lines) exceeds maximum allowed (${maxLines} lines)`,
      actual: lines,
      limit: maxLines,
    });
  }

  const urls = extractHttpUrls(nfcBody);
  const proseOnly = maskSpans(nfcBody, urls);

  checkUrlsAndSecrets(nfcBody, urls, allowedHosts, addFinding);
  checkInlineSecrets(nfcBody, proseOnly, addFinding);
  checkJargonAndBareInternals(proseOnly, addFinding);
  checkForbiddenTerms(nfcBody, forbiddenTerms, addFinding);

  if (quiet.blocked) {
    addFinding({
      code: "QUIET_HOURS",
      category: "quiet-hours",
      reason: `Local time ${quiet.localTime} in ${quiet.timeZone} is inside quiet hours (${quiet.window.start}-${quiet.window.end}); wait until ${quiet.window.end} or pass --override-quiet`,
      detail: {
        timeZone: quiet.timeZone,
        localTime: quiet.localTime,
        window: quiet.window,
      },
    });
  }

  const ok = findings.length === 0;
  return {
    schema: SCHEMA,
    ok,
    blocked: !ok,
    quietHoursOverridden: quiet.quietHoursOverridden,
    stats: {
      chars,
      lines,
      maxChars,
      maxLines,
      urlsChecked: urls.length,
    },
    quietHours: {
      checked: quiet.checked,
      timeZone: quiet.timeZone,
      now: quiet.now,
      localTime: quiet.localTime,
      window: quiet.window,
      inQuietHours: quiet.inQuietHours,
      quietHoursOverridden: quiet.quietHoursOverridden,
    },
    findings,
  };
}

const USAGE = `Usage: node bin/client-copy-guard.mjs [options] [text]

Check outbound client-facing copy before delivery (fail-closed).
Reads message text from positional argument, --file <path>, or piped stdin.

Options:
  -f, --file <path>        Read message text from a UTF-8 file
      --stdin              Read message text explicitly from stdin
      --allow-host <host>  Approved public hostname (repeatable or comma-separated)
      --forbid-word <word> Forbidden partner/brand term, case/diacritic-insensitive (repeatable)
      --max-chars <n>      Maximum character cap (default: ${DEFAULT_MAX_CHARS})
      --max-lines <n>      Maximum line cap (default: ${DEFAULT_MAX_LINES})
      --tz <IANA>          IANA timezone for quiet-hours check (e.g. Asia/Ho_Chi_Minh, Europe/London)
      --now <ISO>          Deterministic ISO-8601 timestamp with offset (requires --tz)
      --quiet-start <HH:MM> Quiet hours start in 24h local time (default: ${DEFAULT_QUIET_START})
      --quiet-end <HH:MM>   Quiet hours end in 24h local time (default: ${DEFAULT_QUIET_END})
      --override-quiet     Bypass quiet-hours block and record quietHoursOverridden: true
      --json               Emit structured JSON report
  -h, --help               Show this help text

Exit codes:
  0  Pass
  1  Blocked by one or more policy rules
  2  Invalid usage, option, file, or timezone`;

function parseIntFlag(raw, flag) {
  if (!/^\d+$/.test(raw)) {
    throw new ClientCopyGuardError("INVALID_OPTION", `${flag} expects a positive integer, got "${raw}"`);
  }
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new ClientCopyGuardError("INVALID_OPTION", `${flag} expects a positive integer >= 1, got "${raw}"`);
  }
  return n;
}

/**
 * Parses CLI argv into structured flags and input spec.
 * @param {string[]} argv
 */
export function parseCliArgs(argv) {
  const opts = {
    help: false,
    json: false,
    stdin: false,
    file: undefined,
    positional: [],
    allowedHosts: undefined,
    forbiddenTerms: [],
    maxChars: DEFAULT_MAX_CHARS,
    maxLines: DEFAULT_MAX_LINES,
    timeZone: undefined,
    now: undefined,
    quietStart: undefined,
    quietEnd: undefined,
    overrideQuiet: false,
  };

  let afterDoubleDash = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (afterDoubleDash) {
      opts.positional.push(arg);
      continue;
    }
    if (arg === "--") {
      afterDoubleDash = true;
      continue;
    }
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
      continue;
    }
    if (arg === "--json") {
      opts.json = true;
      continue;
    }
    if (arg === "--stdin") {
      opts.stdin = true;
      continue;
    }
    if (arg === "--override-quiet") {
      opts.overrideQuiet = true;
      continue;
    }

    const eqIdx = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const takeValue = () => {
      if (eqIdx >= 0) return arg.slice(eqIdx + 1);
      if (i + 1 >= argv.length) {
        throw new ClientCopyGuardError("INVALID_OPTION", `Missing value for ${flag}`);
      }
      i += 1;
      return argv[i];
    };

    if (flag === "-f" || flag === "--file") {
      if (opts.file !== undefined) {
        throw new ClientCopyGuardError("INVALID_OPTION", "--file may only be specified once");
      }
      const value = takeValue();
      if (!value) throw new ClientCopyGuardError("INVALID_OPTION", "--file requires a path");
      opts.file = value;
      continue;
    }
    if (flag === "--allow-host") {
      const value = takeValue();
      if (!opts.allowedHosts) opts.allowedHosts = [];
      const parts = value.split(",");
      for (const part of parts) opts.allowedHosts.push(part);
      continue;
    }
    if (flag === "--forbid-word") {
      const value = takeValue();
      opts.forbiddenTerms.push(value);
      continue;
    }
    if (flag === "--max-chars") {
      opts.maxChars = parseIntFlag(takeValue(), "--max-chars");
      continue;
    }
    if (flag === "--max-lines") {
      opts.maxLines = parseIntFlag(takeValue(), "--max-lines");
      continue;
    }
    if (flag === "--tz") {
      opts.timeZone = takeValue();
      continue;
    }
    if (flag === "--now") {
      opts.now = takeValue();
      continue;
    }
    if (flag === "--quiet-start") {
      opts.quietStart = takeValue();
      continue;
    }
    if (flag === "--quiet-end") {
      opts.quietEnd = takeValue();
      continue;
    }
    if (arg === "-") {
      opts.stdin = true;
      continue;
    }
    if (arg.startsWith("-")) {
      throw new ClientCopyGuardError("INVALID_OPTION", `Unknown option "${arg}"`);
    }
    opts.positional.push(arg);
  }

  return opts;
}

/**
 * Runs the CLI and returns exit code (0 pass, 1 blocked, 2 invalid usage/config).
 * @param {string[]} argv
 * @param {{ stdinText?: string | null, stdout?: (s: string) => void, stderr?: (s: string) => void }} [io]
 * @returns {number}
 */
export function runCli(argv, io = {}) {
  const stdout = io.stdout ?? ((s) => process.stdout.write(s));
  const stderr = io.stderr ?? ((s) => process.stderr.write(s));
  const dashDash = argv.indexOf("--");
  const flagSlice = dashDash >= 0 ? argv.slice(0, dashDash) : argv;
  const wantJson = flagSlice.includes("--json");

  try {
    const opts = parseCliArgs(argv);
    if (opts.help) {
      stdout(`${USAGE}\n`);
      return 0;
    }

    const inputSources = [
      opts.file !== undefined,
      opts.positional.length > 0,
      opts.stdin,
    ].filter(Boolean).length;

    if (inputSources > 1) {
      throw new ClientCopyGuardError(
        "INVALID_USAGE",
        "Provide only one input source: positional text, --file <path>, or stdin",
      );
    }

    let text;
    if (opts.file !== undefined) {
      try {
        text = readFileSync(opts.file, "utf8");
      } catch (err) {
        throw new ClientCopyGuardError(
          "FILE_READ_ERROR",
          `Could not read file "${opts.file}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } else if (opts.positional.length > 0) {
      text = opts.positional.join(" ");
    } else if (io.stdinText !== undefined) {
      if (io.stdinText === null) {
        throw new ClientCopyGuardError("INVALID_USAGE", "No message text provided (pass text, --file, or pipe stdin)");
      }
      text = io.stdinText;
    } else if (opts.stdin || !process.stdin.isTTY) {
      text = readFileSync(0, "utf8");
    } else {
      throw new ClientCopyGuardError("INVALID_USAGE", "No message text provided (pass text, --file, or pipe stdin)");
    }

    const result = guardClientCopy(text, {
      maxChars: opts.maxChars,
      maxLines: opts.maxLines,
      allowedHosts: opts.allowedHosts,
      forbiddenTerms: opts.forbiddenTerms,
      timeZone: opts.timeZone,
      now: opts.now,
      quietStart: opts.quietStart,
      quietEnd: opts.quietEnd,
      overrideQuiet: opts.overrideQuiet,
    });

    if (opts.json) {
      stdout(`${JSON.stringify(result)}\n`);
    } else if (result.ok) {
      const overrideNote = result.quietHoursOverridden
        ? ` (quiet hours overridden in ${result.quietHours.timeZone} at ${result.quietHours.localTime})`
        : "";
      stdout(`PASS client-copy-guard: ${result.stats.chars} chars, ${result.stats.lines} lines${overrideNote}\n`);
    } else {
      const lines = [
        `FAIL client-copy-guard: ${result.findings.length} issue(s) blocked outbound message`,
        ...result.findings.map((f) => `  [${f.code}] ${f.reason}${f.match ? ` (${f.match})` : ""}`),
      ];
      stderr(`${lines.join("\n")}\n`);
    }

    return result.ok ? 0 : 1;
  } catch (err) {
    const code = err instanceof ClientCopyGuardError ? err.code : "INTERNAL_ERROR";
    const message = err instanceof Error ? err.message : String(err);
    if (wantJson) {
      stdout(`${JSON.stringify({ schema: SCHEMA, ok: false, blocked: true, error: { code, message } })}\n`);
    }
    stderr(`ERROR client-copy-guard [${code}]: ${message}\n`);
    return 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = runCli(process.argv.slice(2));
}
