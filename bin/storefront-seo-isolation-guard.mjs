#!/usr/bin/env node
// Multi-Brand Static SEO Storefront Isolation, Merchant Feed Parity &
// Progressive-Enhancement Policy Guard: fail-closed, zero-dependency native ESM
// library and CLI (Node stdlib only).
//
// Enforces:
//   A. Multi-brand manifest isolation (valid https origin, brandName, slug,
//      orderingEnabled boolean including showcase/catalog-only mode, locales,
//      publicUrl alignment, zero origin/brand collision with primary brand).
//   B. robots.txt & sitemap.xml isolation (exact brand Sitemap directive, zero
//      primary origin leaks, all <loc> entries on brand origin, every expected
//      locale/product URL present in sitemap.xml).
//   C. Built HTML <head> SEO & JSON-LD isolation (non-empty <title> & meta
//      description, exact <link rel="canonical">, zero primary origin/brand or
//      forbidden term leaks, valid Product/ProductGroup JSON-LD with offer
//      validation and zero internal cost/margin/supplier field leaks).
//   D. Single-source-of-truth merchant feed vs HTML JSON-LD parity (SKU/ID,
//      price, currency, availability, GTIN, MPN, brand, URL, image).
//   E. Hydration anti-gaming (<= 500ms after first paint, <= 2500ms hard upper
//      bound) & mobile ergonomics floor (contrast >= 4.5, tap target >= 44px,
//      text >= 12px, input font >= 16px, 0px horizontal overflow at 390px
//      including 200% zoom).
//   F. Full static dist directory verifier walking robots.txt, sitemap.xml,
//      **/*.html, and optional merchant-feed.json / manifest / metrics.
//
// Exit codes:
//   0 — pass (clean audit or --help)
//   1 — blocked (one or more policy violations)
//   2 — invalid CLI usage, invalid option, or unreadable file/directory

import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const SCHEMA = "agency-os.storefront-seo-isolation-guard/1";

export const DEFAULT_HYDRATION_LIMITS = Object.freeze({
  maxHydrationDelayMs: 500,
  maxTotalHydrationMs: 2500,
});

export const DEFAULT_ERGONOMICS_FLOOR = Object.freeze({
  minContrastRatio: 4.5,
  minTapTargetPx: 44,
  minTextPx: 12,
  minInputFontPx: 16,
  maxHorizontalOverflowPx: 0,
  maxViewportWidthPx: 390,
});

export class StorefrontSeoIsolationError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "StorefrontSeoIsolationError";
    this.code = code;
  }
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCALE_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const CURRENCY_RE = /^[A-Z]{3}$/;
const SKIP_DIRS = new Set([".git", "node_modules", ".cache"]);

const VALID_AVAILABILITY_TOKENS = new Set([
  "in_stock",
  "out_of_stock",
  "preorder",
  "backorder",
  "discontinued",
  "in_store_only",
  "limited_availability",
  "online_only",
  "presale",
  "sold_out",
]);

const AVAILABILITY_ALIASES = new Map([
  ["instock", "in_stock"],
  ["in_stock", "in_stock"],
  ["in stock", "in_stock"],
  ["outofstock", "out_of_stock"],
  ["out_of_stock", "out_of_stock"],
  ["out of stock", "out_of_stock"],
  ["preorder", "preorder"],
  ["pre_order", "preorder"],
  ["pre-order", "preorder"],
  ["pre order", "preorder"],
  ["backorder", "backorder"],
  ["back_order", "backorder"],
  ["back-order", "backorder"],
  ["back order", "backorder"],
  ["discontinued", "discontinued"],
  ["instoreonly", "in_store_only"],
  ["in_store_only", "in_store_only"],
  ["limitedavailability", "limited_availability"],
  ["limited_availability", "limited_availability"],
  ["onlineonly", "online_only"],
  ["online_only", "online_only"],
  ["presale", "presale"],
  ["pre_sale", "presale"],
  ["soldout", "sold_out"],
  ["sold_out", "sold_out"],
]);

const INTERNAL_EXACT_KEYS = new Set([
  "cost",
  "costs",
  "cogs",
  "margin",
  "margins",
  "markup",
  "profit",
  "profits",
  "pnl",
  "supplier",
  "suppliers",
  "wholesale",
  "unitcost",
  "landedcost",
  "purchasecost",
  "purchaseprice",
  "buyprice",
  "buyingprice",
  "suppliercost",
  "supplierprice",
  "supplierid",
  "suppliername",
  "suppliersku",
  "suppliercode",
  "vendorcost",
  "vendorprice",
  "vendorid",
  "vendorname",
  "wholesalecost",
  "wholesaleprice",
  "grossmargin",
  "netmargin",
  "profitmargin",
  "costprice",
  "costofgoods",
  "costofgoodssold",
  "internalcost",
  "internalprice",
  "internalmargin",
  "internalnotes",
  "internalmemo",
  "internalcode",
  "commissionrate",
  "procurementcost",
  "acquisitioncost",
]);

const INTERNAL_KEY_TOKENS = new Set([
  "cost",
  "costs",
  "cogs",
  "margin",
  "margins",
  "markup",
  "profit",
  "profits",
  "pnl",
  "supplier",
  "suppliers",
  "wholesale",
  "procurement",
]);

/**
 * Deterministic codepoint comparator.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function cmp(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Escape a string for literal RegExp usage.
 * @param {string} value
 * @returns {string}
 */
function escRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Case- and diacritic-insensitive normalization (including d/D with stroke).
 * @param {string} text
 * @returns {string}
 */
export function normalizeForMatch(text) {
  return String(text)
    .normalize("NFD")
    .replace(/\p{Mark}+/gu, "")
    .replace(/[đĐ]/g, "d")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Check whether value is a non-null plain object.
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validate and normalize an `https://` origin (no path, query, or hash).
 * @param {unknown} raw
 * @returns {{ ok: true, origin: string, hostname: string } | { ok: false, reason: string }}
 */
export function normalizeOrigin(raw) {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { ok: false, reason: "Origin must be a non-empty https:// URL" };
  }
  const trimmed = raw.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: `Invalid URL "${trimmed}"` };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, reason: `Origin must use https:// protocol (got "${parsed.protocol}")` };
  }
  if (!parsed.hostname || parsed.username || parsed.password) {
    return { ok: false, reason: `Origin must have a valid hostname without credentials` };
  }
  if ((parsed.pathname && parsed.pathname !== "/") || parsed.search || parsed.hash) {
    return {
      ok: false,
      reason: `Origin must not include path, query, or hash (got "${trimmed}")`,
    };
  }
  return {
    ok: true,
    origin: parsed.origin,
    hostname: parsed.hostname.toLowerCase(),
  };
}

/**
 * Normalize an https URL string for equality checks.
 * Preserves path and query, lowercases scheme + host, strips hash.
 * @param {unknown} raw
 * @returns {string | null}
 */
function normalizeHttpsUrl(raw) {
  if (typeof raw !== "string" || raw.trim().length === 0) return null;
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  parsed.hash = "";
  const pathname = parsed.pathname === "" ? "/" : parsed.pathname;
  return `${parsed.origin}${pathname}${parsed.search}`;
}

/**
 * Decode standard XML/HTML character references.
 * @param {string} text
 * @returns {string}
 */
function decodeEntities(text) {
  return String(text).replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos|#39);/g,
    (full, entity) => {
      switch (entity) {
        case "amp":
          return "&";
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "quot":
          return '"';
        case "apos":
        case "#39":
          return "'";
        default: {
          if (entity.startsWith("#x") || entity.startsWith("#X")) {
            const cp = Number.parseInt(entity.slice(2), 16);
            return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
          }
          if (entity.startsWith("#")) {
            const cp = Number.parseInt(entity.slice(1), 10);
            return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
          }
          return full;
        }
      }
    },
  );
}

/**
 * Check whether text contains any reference to a forbidden origin or hostname.
 * @param {string} text
 * @param {string | undefined} forbiddenOrigin
 * @returns {string | null}
 */
function detectOriginLeak(text, forbiddenOrigin) {
  if (!forbiddenOrigin || typeof text !== "string" || text.length === 0) return null;
  const norm = normalizeOrigin(forbiddenOrigin);
  if (!norm.ok) {
    const rawNeedle = forbiddenOrigin.trim().toLowerCase();
    if (rawNeedle && text.toLowerCase().includes(rawNeedle)) return rawNeedle;
    return null;
  }
  const lower = text.toLowerCase();
  if (lower.includes(norm.origin.toLowerCase())) {
    return norm.origin;
  }
  const hostRe = new RegExp(`(?<![a-z0-9-])${escRegExp(norm.hostname)}(?![a-z0-9-])`, "i");
  const match = hostRe.exec(text);
  return match ? match[0] : null;
}

/**
 * Check whether text contains a forbidden brand name or term (case/diacritic insensitive).
 * Uses word boundaries when the term starts/ends with alphanumeric characters.
 * @param {string} text
 * @param {string} term
 * @returns {boolean}
 */
function containsForbiddenTerm(text, term) {
  const normTerm = normalizeForMatch(term);
  if (!normTerm) return false;
  const normText = normalizeForMatch(text);
  const startWord = /^[a-z0-9]/.test(normTerm);
  const endWord = /[a-z0-9]$/.test(normTerm);
  const pattern = `${startWord ? "(?<![a-z0-9])" : ""}${escRegExp(normTerm)}${endWord ? "(?![a-z0-9])" : ""}`;
  return new RegExp(pattern, "i").test(normText);
}

/**
 * Determine if a JSON-LD property key looks like an internal financial/cost/margin/supplier field.
 * @param {string} key
 * @returns {boolean}
 */
function isInternalFieldKey(key) {
  if (typeof key !== "string" || key.length === 0) return false;
  const compact = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (INTERNAL_EXACT_KEYS.has(compact)) return true;
  // Split camelCase, snake_case, and kebab-case tokens.
  const splitTokens = key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  for (const tok of splitTokens) {
    if (INTERNAL_KEY_TOKENS.has(tok)) return true;
  }
  return false;
}

/**
 * Parse a price value from a number or string (including "24.50 USD").
 * @param {unknown} rawPrice
 * @param {unknown} [rawCurrency]
 * @returns {{ amount: number | null, currency: string | null }}
 */
function parsePriceAndCurrency(rawPrice, rawCurrency) {
  let amount = null;
  let currency =
    typeof rawCurrency === "string" && rawCurrency.trim().length > 0
      ? rawCurrency.trim().toUpperCase()
      : null;

  if (typeof rawPrice === "number") {
    if (Number.isFinite(rawPrice) && rawPrice >= 0) amount = rawPrice;
  } else if (typeof rawPrice === "string") {
    const trimmed = rawPrice.trim();
    const numericOnly = /^\d+(?:\.\d+)?$/.exec(trimmed);
    if (numericOnly) {
      amount = Number(trimmed);
    } else {
      const withCurrency = /^(\d+(?:\.\d+)?)\s+([A-Za-z]{3})$/.exec(trimmed);
      if (withCurrency) {
        amount = Number(withCurrency[1]);
        if (!currency) currency = withCurrency[2].toUpperCase();
      } else {
        const leadingCurrency = /^([A-Za-z]{3})\s+(\d+(?:\.\d+)?)$/.exec(trimmed);
        if (leadingCurrency) {
          if (!currency) currency = leadingCurrency[1].toUpperCase();
          amount = Number(leadingCurrency[2]);
        }
      }
    }
  }

  return { amount, currency };
}

/**
 * Normalize Schema.org or Google Merchant availability strings to a canonical token.
 * @param {unknown} raw
 * @returns {string | null}
 */
export function normalizeAvailability(raw) {
  if (typeof raw !== "string" || raw.trim().length === 0) return null;
  let trimmed = raw.trim();
  const schemaPrefix = /^https?:\/\/schema\.org\/(.+)$/i.exec(trimmed);
  if (schemaPrefix) trimmed = schemaPrefix[1];
  const lower = trimmed.toLowerCase();
  const direct = AVAILABILITY_ALIASES.get(lower);
  if (direct) return direct;
  const compact = lower.replace(/[\s_-]+/g, "");
  const byCompact = AVAILABILITY_ALIASES.get(compact);
  if (byCompact) return byCompact;
  return null;
}

/**
 * Normalize GTIN strings by removing spaces and hyphens.
 * @param {unknown} raw
 * @returns {string | null}
 */
function normalizeGtin(raw) {
  if (raw === undefined || raw === null) return null;
  const str = String(raw).trim().replace(/[\s-]+/g, "");
  return str.length > 0 ? str : null;
}

/**
 * Extract brand name string from either a plain string or Schema.org Brand object.
 * @param {unknown} raw
 * @returns {string | null}
 */
function extractBrandName(raw) {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (isPlainObject(raw) && typeof raw.name === "string") {
    const trimmed = raw.name.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

/**
 * Extract image URL list from string, array, or ImageObject(s).
 * @param {unknown} raw
 * @returns {string[]}
 */
function extractImageUrls(raw) {
  if (raw === undefined || raw === null) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  const out = [];
  for (const item of list) {
    if (typeof item === "string" && item.trim().length > 0) {
      out.push(item.trim());
    } else if (isPlainObject(item)) {
      if (typeof item.url === "string" && item.url.trim().length > 0) {
        out.push(item.url.trim());
      } else if (typeof item.contentUrl === "string" && item.contentUrl.trim().length > 0) {
        out.push(item.contentUrl.trim());
      }
    }
  }
  return out;
}

// ============================================================================
// A. Multi-Brand Manifest Isolation
// ============================================================================

/**
 * Validate a brand manifest and enforce strict isolation from a primary brand manifest.
 * @param {unknown} manifest
 * @param {unknown} [primaryManifest]
 */
export function validateBrandManifest(manifest, primaryManifest) {
  /** @type {Array<{ code: string, subsystem: string, target: string, reason: string, detail?: Record<string, unknown> }>} */
  const findings = [];

  if (!isPlainObject(manifest)) {
    findings.push({
      code: "INVALID_MANIFEST",
      subsystem: "manifest",
      target: "manifest",
      reason: "Brand manifest must be a plain JSON object",
    });
    return { ok: false, mode: null, manifest: null, findings };
  }

  const originRes = normalizeOrigin(manifest.origin);
  if (!originRes.ok) {
    findings.push({
      code: "INVALID_ORIGIN",
      subsystem: "manifest",
      target: "manifest.origin",
      reason: originRes.reason,
    });
  }

  const brandName = typeof manifest.brandName === "string" ? manifest.brandName.trim() : "";
  if (!brandName) {
    findings.push({
      code: "INVALID_BRAND_NAME",
      subsystem: "manifest",
      target: "manifest.brandName",
      reason: "manifest.brandName must be a non-empty string",
    });
  }

  const slug = typeof manifest.slug === "string" ? manifest.slug.trim() : "";
  if (!slug || !SLUG_RE.test(slug)) {
    findings.push({
      code: "INVALID_SLUG",
      subsystem: "manifest",
      target: "manifest.slug",
      reason: "manifest.slug must be a non-empty lowercase kebab-case identifier",
    });
  }

  const orderingEnabledValid = typeof manifest.orderingEnabled === "boolean";
  if (!orderingEnabledValid) {
    findings.push({
      code: "INVALID_ORDERING_ENABLED",
      subsystem: "manifest",
      target: "manifest.orderingEnabled",
      reason: "manifest.orderingEnabled must be a boolean (true for commerce, false for showcase/catalog-only)",
    });
  }

  /** @type {string[]} */
  const normalizedLocales = [];
  if (!Array.isArray(manifest.locales) || manifest.locales.length === 0) {
    findings.push({
      code: "INVALID_LOCALES",
      subsystem: "manifest",
      target: "manifest.locales",
      reason: "manifest.locales must be a non-empty array of BCP-47 locale tags",
    });
  } else {
    const seen = new Set();
    for (let i = 0; i < manifest.locales.length; i += 1) {
      const rawLocale = manifest.locales[i];
      if (typeof rawLocale !== "string" || !LOCALE_RE.test(rawLocale.trim())) {
        findings.push({
          code: "INVALID_LOCALES",
          subsystem: "manifest",
          target: `manifest.locales[${i}]`,
          reason: `Invalid locale tag "${String(rawLocale)}"`,
        });
        continue;
      }
      const trimmed = rawLocale.trim();
      const lower = trimmed.toLowerCase();
      if (seen.has(lower)) {
        findings.push({
          code: "INVALID_LOCALES",
          subsystem: "manifest",
          target: `manifest.locales[${i}]`,
          reason: `Duplicate locale "${trimmed}"`,
        });
        continue;
      }
      seen.add(lower);
      normalizedLocales.push(trimmed);
    }
  }

  let normalizedPublicUrl = originRes.ok ? originRes.origin : null;
  if (manifest.publicUrl !== undefined && manifest.publicUrl !== null) {
    const pubOriginRes = normalizeOrigin(manifest.publicUrl);
    if (!pubOriginRes.ok) {
      findings.push({
        code: "PUBLIC_URL_MISMATCH",
        subsystem: "manifest",
        target: "manifest.publicUrl",
        reason: `manifest.publicUrl diverges from origin: ${pubOriginRes.reason}`,
      });
    } else if (originRes.ok && pubOriginRes.origin !== originRes.origin) {
      findings.push({
        code: "PUBLIC_URL_MISMATCH",
        subsystem: "manifest",
        target: "manifest.publicUrl",
        reason: `manifest.publicUrl "${pubOriginRes.origin}" does not match manifest.origin "${originRes.origin}"`,
        detail: { origin: originRes.origin, publicUrl: pubOriginRes.origin },
      });
    } else {
      normalizedPublicUrl = pubOriginRes.origin;
    }
  }

  // Isolation checks against primaryManifest (if provided)
  if (primaryManifest !== undefined && primaryManifest !== null) {
    if (!isPlainObject(primaryManifest)) {
      findings.push({
        code: "INVALID_PRIMARY_MANIFEST",
        subsystem: "manifest",
        target: "primaryManifest",
        reason: "primaryManifest must be a plain JSON object when provided",
      });
    } else {
      const primaryOriginRes = normalizeOrigin(primaryManifest.origin);
      if (!primaryOriginRes.ok) {
        findings.push({
          code: "INVALID_PRIMARY_MANIFEST",
          subsystem: "manifest",
          target: "primaryManifest.origin",
          reason: `Invalid primaryManifest.origin: ${primaryOriginRes.reason}`,
        });
      } else {
        if (originRes.ok && originRes.origin === primaryOriginRes.origin) {
          findings.push({
            code: "ORIGIN_COLLISION",
            subsystem: "manifest",
            target: "manifest.origin",
            reason: `Secondary brand origin "${originRes.origin}" collides with primary origin`,
            detail: { origin: originRes.origin },
          });
        }
        if (
          normalizedPublicUrl &&
          normalizedPublicUrl === primaryOriginRes.origin &&
          (!originRes.ok || originRes.origin !== primaryOriginRes.origin)
        ) {
          findings.push({
            code: "ORIGIN_COLLISION",
            subsystem: "manifest",
            target: "manifest.publicUrl",
            reason: `Secondary brand publicUrl "${normalizedPublicUrl}" collides with primary origin`,
            detail: { publicUrl: normalizedPublicUrl },
          });
        }
      }

      const primaryBrandName =
        typeof primaryManifest.brandName === "string" ? primaryManifest.brandName.trim() : "";
      if (
        brandName &&
        primaryBrandName &&
        normalizeForMatch(brandName) === normalizeForMatch(primaryBrandName)
      ) {
        findings.push({
          code: "BRAND_COLLISION",
          subsystem: "manifest",
          target: "manifest.brandName",
          reason: `Secondary brandName "${brandName}" collides with primary brandName "${primaryBrandName}"`,
          detail: { brandName, primaryBrandName },
        });
      }

      const primarySlug = typeof primaryManifest.slug === "string" ? primaryManifest.slug.trim() : "";
      if (slug && primarySlug && slug.toLowerCase() === primarySlug.toLowerCase()) {
        findings.push({
          code: "SLUG_COLLISION",
          subsystem: "manifest",
          target: "manifest.slug",
          reason: `Secondary slug "${slug}" collides with primary slug "${primarySlug}"`,
          detail: { slug },
        });
      }
    }
  }

  const ok = findings.length === 0;
  const mode = orderingEnabledValid ? (manifest.orderingEnabled ? "commerce" : "showcase") : null;

  return {
    ok,
    mode,
    manifest:
      originRes.ok && brandName && slug && orderingEnabledValid && normalizedLocales.length > 0
        ? {
            origin: originRes.origin,
            publicUrl: normalizedPublicUrl ?? originRes.origin,
            brandName,
            slug,
            orderingEnabled: /** @type {boolean} */ (manifest.orderingEnabled),
            locales: normalizedLocales,
          }
        : null,
    findings,
  };
}

// ============================================================================
// B. robots.txt & sitemap.xml Isolation
// ============================================================================

/**
 * Audit robots.txt for exact brand Sitemap directive and zero primaryOrigin leaks.
 * @param {string} robotsText
 * @param {string} brandOrigin
 * @param {string} [primaryOrigin]
 */
export function auditRobotsTxt(robotsText, brandOrigin, primaryOrigin) {
  /** @type {Array<{ code: string, subsystem: string, target: string, reason: string, detail?: Record<string, unknown> }>} */
  const findings = [];
  /** @type {string[]} */
  const sitemaps = [];

  const brandOriginRes = normalizeOrigin(brandOrigin);
  if (!brandOriginRes.ok) {
    findings.push({
      code: "INVALID_ORIGIN",
      subsystem: "robots",
      target: "robots.txt",
      reason: `Invalid brandOrigin: ${brandOriginRes.reason}`,
    });
    return { ok: false, sitemaps, findings };
  }

  if (typeof robotsText !== "string" || robotsText.trim().length === 0) {
    findings.push({
      code: "EMPTY_ROBOTS_TXT",
      subsystem: "robots",
      target: "robots.txt",
      reason: "robots.txt must be non-empty",
    });
    return { ok: false, sitemaps, findings };
  }

  const expectedSitemap = `${brandOriginRes.origin}/sitemap.xml`;
  const lines = robotsText.replace(/\r\n/g, "\n").split("\n");
  let foundExpectedSitemap = false;

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const leak = detectOriginLeak(rawLine, primaryOrigin);
    if (leak) {
      findings.push({
        code: "PRIMARY_LEAK",
        subsystem: "robots",
        target: `robots.txt:${i + 1}`,
        reason: `Primary origin reference "${leak}" leaked in robots.txt`,
        detail: { line: i + 1, match: leak },
      });
    }

    const stripped = rawLine.replace(/#.*$/, "").trim();
    if (!stripped) continue;
    const smMatch = /^sitemap\s*:\s*(.+)$/i.exec(stripped);
    if (smMatch) {
      const value = smMatch[1].trim();
      sitemaps.push(value);
      if (value === expectedSitemap) {
        foundExpectedSitemap = true;
      } else {
        findings.push({
          code: "SITEMAP_DIRECTIVE_MISMATCH",
          subsystem: "robots",
          target: `robots.txt:${i + 1}`,
          reason: `Sitemap directive "${value}" does not match expected "${expectedSitemap}"`,
          detail: { line: i + 1, expected: expectedSitemap, actual: value },
        });
      }
    }
  }

  if (!foundExpectedSitemap) {
    findings.push({
      code: "MISSING_SITEMAP_DIRECTIVE",
      subsystem: "robots",
      target: "robots.txt",
      reason: `robots.txt is missing required directive "Sitemap: ${expectedSitemap}"`,
      detail: { expected: expectedSitemap },
    });
  }

  return {
    ok: findings.length === 0,
    sitemaps,
    findings,
  };
}

/**
 * Audit sitemap.xml for zero primaryOrigin leaks, strict brandOrigin prefixes,
 * and complete coverage of all expected product/locale URLs.
 * @param {string} sitemapXml
 * @param {string} brandOrigin
 * @param {string} [primaryOrigin]
 * @param {readonly string[]} [expectedUrls]
 */
export function auditSitemapXml(sitemapXml, brandOrigin, primaryOrigin, expectedUrls = []) {
  /** @type {Array<{ code: string, subsystem: string, target: string, reason: string, detail?: Record<string, unknown> }>} */
  const findings = [];
  /** @type {string[]} */
  const urls = [];
  /** @type {string[]} */
  const missingUrls = [];

  const brandOriginRes = normalizeOrigin(brandOrigin);
  if (!brandOriginRes.ok) {
    findings.push({
      code: "INVALID_ORIGIN",
      subsystem: "sitemap",
      target: "sitemap.xml",
      reason: `Invalid brandOrigin: ${brandOriginRes.reason}`,
    });
    return { ok: false, urls, missingUrls, findings };
  }

  if (typeof sitemapXml !== "string" || sitemapXml.trim().length === 0) {
    findings.push({
      code: "EMPTY_SITEMAP_XML",
      subsystem: "sitemap",
      target: "sitemap.xml",
      reason: "sitemap.xml must be non-empty",
    });
    return { ok: false, urls, missingUrls, findings };
  }

  const rawLeak = detectOriginLeak(sitemapXml, primaryOrigin);
  if (rawLeak) {
    findings.push({
      code: "PRIMARY_LEAK",
      subsystem: "sitemap",
      target: "sitemap.xml",
      reason: `Primary origin reference "${rawLeak}" leaked in sitemap.xml`,
      detail: { match: rawLeak },
    });
  }

  if (!/<(?:urlset|sitemapindex)\b/i.test(sitemapXml)) {
    findings.push({
      code: "INVALID_SITEMAP_XML",
      subsystem: "sitemap",
      target: "sitemap.xml",
      reason: "sitemap.xml must contain a <urlset> or <sitemapindex> root element",
    });
  }

  const seenUrls = new Set();
  const locRe = /<loc\b[^>]*>([\s\S]*?)<\/loc>/gi;
  let match;
  while ((match = locRe.exec(sitemapXml)) !== null) {
    const rawLoc = decodeEntities(match[1]).trim();
    if (!rawLoc) {
      findings.push({
        code: "INVALID_SITEMAP_URL",
        subsystem: "sitemap",
        target: "sitemap.xml",
        reason: "Empty <loc> entry in sitemap.xml",
      });
      continue;
    }
    urls.push(rawLoc);

    let parsed;
    try {
      parsed = new URL(rawLoc);
    } catch {
      findings.push({
        code: "INVALID_SITEMAP_URL",
        subsystem: "sitemap",
        target: rawLoc,
        reason: `Invalid URL in sitemap <loc>: "${rawLoc}"`,
      });
      continue;
    }

    if (parsed.protocol !== "https:" || parsed.origin !== brandOriginRes.origin) {
      findings.push({
        code: "FOREIGN_SITEMAP_URL",
        subsystem: "sitemap",
        target: rawLoc,
        reason: `Sitemap <loc> "${rawLoc}" does not belong to brandOrigin "${brandOriginRes.origin}"`,
        detail: { expectedOrigin: brandOriginRes.origin, actualUrl: rawLoc },
      });
    }

    const normalized = normalizeHttpsUrl(rawLoc) ?? rawLoc;
    if (seenUrls.has(normalized)) {
      findings.push({
        code: "DUPLICATE_SITEMAP_URL",
        subsystem: "sitemap",
        target: rawLoc,
        reason: `Duplicate <loc> entry "${rawLoc}" in sitemap.xml`,
      });
    } else {
      seenUrls.add(normalized);
    }
  }

  if (urls.length === 0) {
    findings.push({
      code: "EMPTY_SITEMAP_URLS",
      subsystem: "sitemap",
      target: "sitemap.xml",
      reason: "sitemap.xml contains zero <loc> entries",
    });
  }

  const expectedList = Array.isArray(expectedUrls) ? expectedUrls : [];
  for (const rawExpected of expectedList) {
    if (typeof rawExpected !== "string" || rawExpected.trim().length === 0) continue;
    const trimmed = rawExpected.trim();
    const resolved = trimmed.startsWith("/")
      ? `${brandOriginRes.origin}${trimmed}`
      : trimmed;
    const normalizedExpected = normalizeHttpsUrl(resolved) ?? resolved;
    if (!seenUrls.has(normalizedExpected)) {
      missingUrls.push(resolved);
      findings.push({
        code: "MISSING_SITEMAP_URL",
        subsystem: "sitemap",
        target: resolved,
        reason: `Expected URL "${resolved}" is missing from sitemap.xml`,
        detail: { expectedUrl: resolved },
      });
    }
  }

  return {
    ok: findings.length === 0,
    urls,
    missingUrls,
    findings,
  };
}

// ============================================================================
// C. Built HTML <head> SEO & JSON-LD Isolation
// ============================================================================

/**
 * Parse HTML tag attributes from an opening tag string (excluding tag name).
 * @param {string} attrText
 * @returns {Record<string, string>}
 */
function parseHtmlAttributes(attrText) {
  /** @type {Record<string, string>} */
  const attrs = {};
  const attrRe = /([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = attrRe.exec(attrText)) !== null) {
    const name = m[1].toLowerCase();
    const rawValue = m[2] ?? m[3] ?? m[4] ?? "";
    attrs[name] = decodeEntities(rawValue).trim();
  }
  return attrs;
}

/**
 * Strip HTML comments for tag extraction (raw text is still checked separately for leaks).
 * @param {string} html
 * @returns {string}
 */
function stripHtmlComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

/**
 * Recursively scan a parsed JSON-LD structure for forbidden internal financial/cost/supplier keys.
 * @param {unknown} node
 * @param {string} pathPrefix
 * @param {Array<{ path: string, key: string }>} out
 */
function findInternalFieldKeys(node, pathPrefix, out) {
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      findInternalFieldKeys(node[i], `${pathPrefix}[${i}]`, out);
    }
    return;
  }
  if (!isPlainObject(node)) return;
  for (const key of Object.keys(node).sort(cmp)) {
    const nextPath = pathPrefix ? `${pathPrefix}.${key}` : key;
    if (isInternalFieldKey(key)) {
      out.push({ path: nextPath, key });
    }
    findInternalFieldKeys(node[key], nextPath, out);
  }
}

/**
 * Check if a JSON-LD node's @type contains any of the specified types.
 * @param {Record<string, unknown>} node
 * @param {readonly string[]} types
 * @returns {boolean}
 */
function hasJsonLdType(node, types) {
  const raw = node["@type"];
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  const lowerSet = new Set(list.map((t) => String(t).trim().toLowerCase()));
  return types.some((t) => lowerSet.has(t.toLowerCase()));
}

/**
 * Flatten JSON-LD parsed values (handling arrays and @graph containers) into node objects.
 * @param {unknown} value
 * @returns {Array<Record<string, unknown>>}
 */
function flattenJsonLdNodes(value) {
  /** @type {Array<Record<string, unknown>>} */
  const out = [];
  const visit = (item) => {
    if (Array.isArray(item)) {
      for (const child of item) visit(child);
      return;
    }
    if (!isPlainObject(item)) return;
    if (Array.isArray(item["@graph"])) {
      for (const child of item["@graph"]) visit(child);
    }
    if (item["@type"] !== undefined) {
      out.push(item);
    }
  };
  visit(value);
  return out;
}

/**
 * Validate a single Schema.org Offer or AggregateOffer object.
 * @param {unknown} rawOffer
 * @param {string} target
 * @param {string} offerLabel
 * @param {Array<{ code: string, subsystem: string, target: string, reason: string, detail?: Record<string, unknown> }>} findings
 */
function validateOfferObject(rawOffer, target, offerLabel, findings) {
  if (!isPlainObject(rawOffer)) {
    findings.push({
      code: "INVALID_PRODUCT_OFFER",
      subsystem: "html",
      target,
      reason: `${offerLabel} must be an Offer or AggregateOffer object`,
    });
    return;
  }

  const isAggregate = hasJsonLdType(rawOffer, ["AggregateOffer"]);
  const rawPrice = isAggregate ? (rawOffer.lowPrice ?? rawOffer.price) : rawOffer.price;
  const parsed = parsePriceAndCurrency(rawPrice, rawOffer.priceCurrency);

  if (parsed.amount === null || !Number.isFinite(parsed.amount) || parsed.amount < 0) {
    findings.push({
      code: "INVALID_PRODUCT_OFFER",
      subsystem: "html",
      target,
      reason: `${offerLabel} must include a valid non-negative numeric ${isAggregate ? "lowPrice/price" : "price"}`,
    });
  }
  if (!parsed.currency || !CURRENCY_RE.test(parsed.currency)) {
    findings.push({
      code: "INVALID_PRODUCT_OFFER",
      subsystem: "html",
      target,
      reason: `${offerLabel} must include a valid 3-letter ISO priceCurrency`,
    });
  }

  const availability = normalizeAvailability(rawOffer.availability);
  if (!availability || !VALID_AVAILABILITY_TOKENS.has(availability)) {
    findings.push({
      code: "INVALID_PRODUCT_OFFER",
      subsystem: "html",
      target,
      reason: `${offerLabel} must include a valid Schema.org availability value`,
    });
  }
}

/**
 * Audit a single built HTML page for <head> SEO completeness, canonical URL match,
 * primary-brand / forbidden-term isolation, and Product / ProductGroup JSON-LD validity.
 * @param {string} html
 * @param {string} pageUrl
 * @param {{
 *   brandOrigin?: string,
 *   primaryOrigin?: string,
 *   primaryBrandName?: string,
 *   forbiddenTerms?: readonly string[],
 *   requireProductJsonLd?: boolean,
 *   orderingEnabled?: boolean,
 *   filePath?: string,
 * }} [options]
 */
export function auditHtmlPage(html, pageUrl, options = {}) {
  /** @type {Array<{ code: string, subsystem: string, target: string, reason: string, detail?: Record<string, unknown> }>} */
  const findings = [];
  const target = options.filePath ?? pageUrl;

  if (typeof html !== "string" || html.trim().length === 0) {
    findings.push({
      code: "EMPTY_HTML",
      subsystem: "html",
      target,
      reason: "HTML page content must be non-empty",
    });
    return {
      ok: false,
      title: null,
      description: null,
      canonical: null,
      jsonLdBlocks: [],
      products: [],
      findings,
    };
  }

  const normalizedExpectedUrl = normalizeHttpsUrl(pageUrl);
  if (!normalizedExpectedUrl) {
    findings.push({
      code: "INVALID_PAGE_URL",
      subsystem: "html",
      target,
      reason: `Expected pageUrl must be a valid https:// URL (got "${String(pageUrl)}")`,
    });
  }

  const headMatch = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html);
  const rawHead = headMatch ? headMatch[1] : "";
  if (!headMatch) {
    findings.push({
      code: "MISSING_HEAD",
      subsystem: "html",
      target,
      reason: "HTML document is missing a <head>...</head> section",
    });
  }

  const cleanHead = stripHtmlComments(rawHead);

  // Extract <title>
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(cleanHead);
  const title = titleMatch ? decodeEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : null;
  if (!title) {
    findings.push({
      code: "MISSING_TITLE",
      subsystem: "html",
      target,
      reason: "HTML <head> is missing a non-empty <title>",
    });
  }

  // Extract <meta name="description">
  /** @type {string | null} */
  let description = null;
  const metaRe = /<meta\b([^>]*)\/?>/gi;
  let metaMatch;
  while ((metaMatch = metaRe.exec(cleanHead)) !== null) {
    const attrs = parseHtmlAttributes(metaMatch[1]);
    if (attrs.name && attrs.name.toLowerCase() === "description") {
      if (attrs.content && attrs.content.trim().length > 0) {
        description = attrs.content.trim();
        break;
      }
    }
  }
  if (!description) {
    findings.push({
      code: "MISSING_META_DESCRIPTION",
      subsystem: "html",
      target,
      reason: 'HTML <head> is missing a non-empty <meta name="description">',
    });
  }

  // Extract <link rel="canonical">
  /** @type {string[]} */
  const canonicals = [];
  const linkRe = /<link\b([^>]*)\/?>/gi;
  let linkMatch;
  while ((linkMatch = linkRe.exec(cleanHead)) !== null) {
    const attrs = parseHtmlAttributes(linkMatch[1]);
    const relTokens = (attrs.rel ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (relTokens.includes("canonical")) {
      canonicals.push(attrs.href ?? "");
    }
  }

  const canonical = canonicals.length > 0 ? canonicals[0] : null;
  if (canonicals.length === 0 || !canonical) {
    findings.push({
      code: "MISSING_CANONICAL",
      subsystem: "html",
      target,
      reason: 'HTML <head> is missing <link rel="canonical" href="...">',
    });
  } else {
    if (canonicals.length > 1) {
      findings.push({
        code: "DUPLICATE_CANONICAL",
        subsystem: "html",
        target,
        reason: `HTML <head> contains ${canonicals.length} canonical link tags (expected 1)`,
        detail: { canonicals },
      });
    }
    const normalizedCanonical = normalizeHttpsUrl(canonical);
    const trimmedExpected = typeof pageUrl === "string" ? pageUrl.trim() : "";
    if (!normalizedCanonical || !normalizedExpectedUrl || canonical !== trimmedExpected) {
      findings.push({
        code: "CANONICAL_MISMATCH",
        subsystem: "html",
        target,
        reason: `Canonical href "${canonical}" does not exactly match expected page URL "${trimmedExpected}"`,
        detail: { expected: trimmedExpected, actual: canonical },
      });
    }
    if (options.brandOrigin) {
      const brandOriginRes = normalizeOrigin(options.brandOrigin);
      if (brandOriginRes.ok && normalizedCanonical) {
        const parsedCanonical = new URL(normalizedCanonical);
        if (parsedCanonical.origin !== brandOriginRes.origin) {
          findings.push({
            code: "CANONICAL_MISMATCH",
            subsystem: "html",
            target,
            reason: `Canonical href "${canonical}" does not match brandOrigin "${brandOriginRes.origin}"`,
            detail: { expectedOrigin: brandOriginRes.origin, actual: canonical },
          });
        }
      }
    }
  }

  // Extract every <script type="application/ld+json"> block
  /** @type {unknown[]} */
  const jsonLdBlocks = [];
  /** @type {string[]} */
  const rawJsonLdTexts = [];
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let scriptMatch;
  let jsonLdIdx = 0;
  while ((scriptMatch = scriptRe.exec(stripHtmlComments(html))) !== null) {
    const attrs = parseHtmlAttributes(scriptMatch[1]);
    const scriptType = (attrs.type ?? "").split(";")[0].trim().toLowerCase();
    if (scriptType !== "application/ld+json") continue;
    jsonLdIdx += 1;
    const rawBody = scriptMatch[2].trim();
    rawJsonLdTexts.push(rawBody);
    try {
      const parsed = JSON.parse(rawBody);
      jsonLdBlocks.push(parsed);
    } catch (err) {
      findings.push({
        code: "INVALID_JSON_LD",
        subsystem: "html",
        target,
        reason: `JSON-LD block #${jsonLdIdx} is invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  // Primary origin, primary brand, and forbidden term leak scan inside <head> and JSON-LD
  const leakScopes = [
    { label: "<head>", text: rawHead || html },
    ...rawJsonLdTexts.map((text, idx) => ({ label: `json-ld[${idx}]`, text })),
  ];
  const forbiddenTerms = [
    ...(options.primaryBrandName ? [options.primaryBrandName] : []),
    ...(Array.isArray(options.forbiddenTerms) ? options.forbiddenTerms : []),
  ].filter((t) => typeof t === "string" && t.trim().length > 0);

  const reportedLeakKeys = new Set();
  for (const scope of leakScopes) {
    const originHit = detectOriginLeak(scope.text, options.primaryOrigin);
    if (originHit) {
      const dedupeKey = `origin|${scope.label}|${originHit.toLowerCase()}`;
      if (!reportedLeakKeys.has(dedupeKey)) {
        reportedLeakKeys.add(dedupeKey);
        findings.push({
          code: "PRIMARY_LEAK",
          subsystem: "html",
          target,
          reason: `Primary origin reference "${originHit}" leaked in ${scope.label}`,
          detail: { scope: scope.label, match: originHit },
        });
      }
    }
    for (const term of forbiddenTerms) {
      if (containsForbiddenTerm(scope.text, term)) {
        const dedupeKey = `term|${scope.label}|${normalizeForMatch(term)}`;
        if (!reportedLeakKeys.has(dedupeKey)) {
          reportedLeakKeys.add(dedupeKey);
          findings.push({
            code: "PRIMARY_LEAK",
            subsystem: "html",
            target,
            reason: `Forbidden brand term "${term}" leaked in ${scope.label}`,
            detail: { scope: scope.label, term },
          });
        }
      }
    }
  }

  // Scan ALL parsed JSON-LD blocks for internal financial/cost/margin/supplier keys
  for (let i = 0; i < jsonLdBlocks.length; i += 1) {
    /** @type {Array<{ path: string, key: string }>} */
    const internalHits = [];
    findInternalFieldKeys(jsonLdBlocks[i], `jsonLd[${i}]`, internalHits);
    for (const hit of internalHits) {
      findings.push({
        code: "INTERNAL_FIELD_LEAK",
        subsystem: "html",
        target,
        reason: `Internal financial/supplier key "${hit.key}" leaked at ${hit.path}`,
        detail: { path: hit.path, key: hit.key },
      });
    }
  }

  // Extract Product / ProductGroup nodes
  const allNodes = jsonLdBlocks.flatMap((block) => flattenJsonLdNodes(block));
  const products = allNodes.filter((node) => hasJsonLdType(node, ["Product", "ProductGroup"]));

  const shouldValidateProducts = Boolean(options.requireProductJsonLd) || products.length > 0;
  if (options.requireProductJsonLd && products.length === 0) {
    findings.push({
      code: "MISSING_PRODUCT_JSON_LD",
      subsystem: "html",
      target,
      reason: 'Priced product page requires a valid "@type": "Product" or "ProductGroup" JSON-LD block',
    });
  } else if (shouldValidateProducts) {
    for (let i = 0; i < products.length; i += 1) {
      const product = products[i];
      const label = `product[${i}]`;
      const isGroup = hasJsonLdType(product, ["ProductGroup"]);

      if (typeof product.name !== "string" || product.name.trim().length === 0) {
        findings.push({
          code: "INVALID_PRODUCT_JSON_LD",
          subsystem: "html",
          target,
          reason: `${label} is missing a non-empty name`,
        });
      }

      // Check product url matches pageUrl (required when requireProductJsonLd is true or when url is present)
      const productUrl = typeof product.url === "string" ? product.url.trim() : null;
      const trimmedExpected = typeof pageUrl === "string" ? pageUrl.trim() : "";
      if (options.requireProductJsonLd && !productUrl) {
        findings.push({
          code: "PRODUCT_URL_MISMATCH",
          subsystem: "html",
          target,
          reason: `${label} JSON-LD is missing a url matching pageUrl "${trimmedExpected}"`,
          detail: { expected: trimmedExpected, actual: null },
        });
      } else if (productUrl && trimmedExpected && productUrl !== trimmedExpected) {
        findings.push({
          code: "PRODUCT_URL_MISMATCH",
          subsystem: "html",
          target,
          reason: `${label} JSON-LD url "${productUrl}" does not match pageUrl "${trimmedExpected}"`,
          detail: { expected: trimmedExpected, actual: productUrl },
        });
      }

      // Offer validation (when requireProductJsonLd is true, or whenever offers are present)
      const requireOffers = Boolean(options.requireProductJsonLd) && options.orderingEnabled !== false;
      if (isGroup && Array.isArray(product.hasVariant) && product.hasVariant.length > 0) {
        let variantWithOffer = 0;
        for (let v = 0; v < product.hasVariant.length; v += 1) {
          const variant = product.hasVariant[v];
          if (!isPlainObject(variant)) continue;
          const vOffers = Array.isArray(variant.offers)
            ? variant.offers
            : variant.offers !== undefined
              ? [variant.offers]
              : [];
          if (vOffers.length > 0) {
            variantWithOffer += 1;
            vOffers.forEach((offer, oIdx) =>
              validateOfferObject(offer, target, `${label}.hasVariant[${v}].offers[${oIdx}]`, findings),
            );
          } else if (requireOffers) {
            findings.push({
              code: "INVALID_PRODUCT_OFFER",
              subsystem: "html",
              target,
              reason: `${label}.hasVariant[${v}] is missing offers`,
            });
          }
        }
        if (requireOffers && variantWithOffer === 0 && product.offers === undefined) {
          findings.push({
            code: "INVALID_PRODUCT_OFFER",
            subsystem: "html",
            target,
            reason: `${label} ProductGroup must include offers on the group or on hasVariant entries`,
          });
        }
      } else {
        const offers = Array.isArray(product.offers)
          ? product.offers
          : product.offers !== undefined
            ? [product.offers]
            : [];
        if (offers.length === 0) {
          if (requireOffers) {
            findings.push({
              code: "INVALID_PRODUCT_OFFER",
              subsystem: "html",
              target,
              reason: `${label} JSON-LD is missing required offers with price, priceCurrency, and availability`,
            });
          }
        } else {
          offers.forEach((offer, oIdx) =>
            validateOfferObject(offer, target, `${label}.offers[${oIdx}]`, findings),
          );
        }
      }
    }
  }

  return {
    ok: findings.length === 0,
    title,
    description,
    canonical,
    jsonLdBlocks,
    products,
    findings,
  };
}

// ============================================================================
// D. Single-Source-of-Truth Merchant Feed vs HTML JSON-LD Parity
// ============================================================================

/**
 * Extract normalized comparable product records from a JSON-LD payload.
 * @param {unknown} payload
 * @param {string | null} pageUrlHint
 */
function extractNormalizedHtmlProducts(payload, pageUrlHint) {
  /** @type {Array<{
   *   sku: string | null,
   *   id: string | null,
   *   url: string | null,
   *   price: number | null,
   *   currency: string | null,
   *   availability: string | null,
   *   gtin: string | null,
   *   mpn: string | null,
   *   brand: string | null,
   *   images: string[],
   * }>} */
  const records = [];

  /**
   * @param {Record<string, unknown>} node
   * @param {Record<string, unknown> | null} parent
   */
  const buildRecord = (node, parent) => {
    const offersList = Array.isArray(node.offers)
      ? node.offers
      : isPlainObject(node.offers)
        ? [node.offers]
        : parent && isPlainObject(parent.offers)
          ? [parent.offers]
          : [];
    const primaryOffer = offersList.find((o) => isPlainObject(o)) ?? null;
    const rawPrice = primaryOffer
      ? (primaryOffer.price ?? primaryOffer.lowPrice)
      : undefined;
    const parsedPrice = parsePriceAndCurrency(
      rawPrice,
      primaryOffer ? primaryOffer.priceCurrency : undefined,
    );
    const availability = normalizeAvailability(
      primaryOffer ? primaryOffer.availability : node.availability,
    );
    const sku =
      typeof node.sku === "string" && node.sku.trim().length > 0
        ? node.sku.trim()
        : null;
    const id =
      typeof node.productID === "string" && node.productID.trim().length > 0
        ? node.productID.trim()
        : typeof node.id === "string" && node.id.trim().length > 0
          ? node.id.trim()
          : sku;
    const gtin = normalizeGtin(
      node.gtin ?? node.gtin14 ?? node.gtin13 ?? node.gtin12 ?? node.gtin8,
    );
    const mpn =
      typeof node.mpn === "string" && node.mpn.trim().length > 0
        ? node.mpn.trim()
        : null;
    const brand =
      extractBrandName(node.brand) ??
      (parent ? extractBrandName(parent.brand) : null);
    const nodeImages = extractImageUrls(node.image);
    const parentImages = parent ? extractImageUrls(parent.image) : [];
    const images = nodeImages.length > 0 ? nodeImages : parentImages;
    const url =
      typeof node.url === "string" && node.url.trim().length > 0
        ? node.url.trim()
        : primaryOffer && typeof primaryOffer.url === "string" && primaryOffer.url.trim().length > 0
          ? primaryOffer.url.trim()
          : parent && typeof parent.url === "string" && parent.url.trim().length > 0
            ? parent.url.trim()
            : pageUrlHint;

    return {
      sku,
      id,
      url,
      price: parsedPrice.amount,
      currency: parsedPrice.currency,
      availability,
      gtin,
      mpn,
      brand,
      images,
    };
  };

  const nodes = flattenJsonLdNodes(payload);
  for (const node of nodes) {
    if (hasJsonLdType(node, ["ProductGroup"])) {
      const variants = Array.isArray(node.hasVariant)
        ? node.hasVariant.filter((v) => isPlainObject(v))
        : [];
      if (variants.length > 0) {
        for (const variant of variants) {
          records.push(buildRecord(variant, node));
        }
      } else {
        records.push(buildRecord(node, null));
      }
    } else if (hasJsonLdType(node, ["Product"])) {
      records.push(buildRecord(node, null));
    }
  }

  return records;
}

/**
 * Audit strict parity between merchant feed items and rendered HTML JSON-LD products.
 * @param {readonly Record<string, unknown>[] | { items?: readonly Record<string, unknown>[], products?: readonly Record<string, unknown>[] }} feedItems
 * @param {Map<string, unknown> | Record<string, unknown>} pageJsonLdMap
 */
export function auditFeedHtmlParity(feedItems, pageJsonLdMap) {
  /** @type {Array<{ code: string, subsystem: string, target: string, reason: string, detail?: Record<string, unknown> }>} */
  const findings = [];

  const items = Array.isArray(feedItems)
    ? feedItems
    : isPlainObject(feedItems) && Array.isArray(feedItems.items)
      ? feedItems.items
      : isPlainObject(feedItems) && Array.isArray(feedItems.products)
        ? feedItems.products
        : null;

  if (!items) {
    findings.push({
      code: "INVALID_FEED",
      subsystem: "feed-parity",
      target: "merchant-feed",
      reason: "Merchant feed must be an array of items or an object containing an items/products array",
    });
    return { ok: false, checkedCount: 0, matchedCount: 0, findings };
  }

  const entries =
    pageJsonLdMap instanceof Map
      ? [...pageJsonLdMap.entries()]
      : isPlainObject(pageJsonLdMap)
        ? Object.entries(pageJsonLdMap)
        : null;

  if (!entries) {
    findings.push({
      code: "INVALID_HTML_MAP",
      subsystem: "feed-parity",
      target: "pageJsonLdMap",
      reason: "pageJsonLdMap must be a Map or plain object mapping SKU/URL keys to JSON-LD payloads",
    });
    return { ok: false, checkedCount: 0, matchedCount: 0, findings };
  }

  // Index HTML products by key, SKU, ID, and normalized URL
  /** @type {Map<string, ReturnType<typeof extractNormalizedHtmlProducts>[number]>} */
  const byKey = new Map();
  /** @type {Map<string, ReturnType<typeof extractNormalizedHtmlProducts>[number]>} */
  const bySku = new Map();
  /** @type {Map<string, ReturnType<typeof extractNormalizedHtmlProducts>[number]>} */
  const byUrl = new Map();

  for (const [mapKey, payload] of entries) {
    const urlHint = mapKey.startsWith("https://") ? mapKey : null;
    const records = extractNormalizedHtmlProducts(payload, urlHint);
    for (const rec of records) {
      if (!byKey.has(mapKey)) byKey.set(mapKey, rec);
      if (rec.sku) bySku.set(rec.sku, rec);
      if (rec.id) bySku.set(rec.id, rec);
      if (rec.url) {
        byUrl.set(rec.url, rec);
        const normUrl = normalizeHttpsUrl(rec.url);
        if (normUrl) byUrl.set(normUrl, rec);
      }
      if (urlHint) {
        const normHint = normalizeHttpsUrl(urlHint);
        if (normHint && !byUrl.has(normHint)) byUrl.set(normHint, rec);
      }
    }
  }

  let matchedCount = 0;

  for (let i = 0; i < items.length; i += 1) {
    const rawItem = items[i];
    if (!isPlainObject(rawItem)) {
      findings.push({
        code: "INVALID_FEED_ITEM",
        subsystem: "feed-parity",
        target: `feed[${i}]`,
        reason: `Feed item at index ${i} must be an object`,
      });
      continue;
    }

    const sku = typeof rawItem.sku === "string" && rawItem.sku.trim() ? rawItem.sku.trim() : null;
    const id = typeof rawItem.id === "string" && rawItem.id.trim() ? rawItem.id.trim() : null;
    const keyLabel = sku ?? id ?? `feed[${i}]`;
    const feedUrl =
      typeof rawItem.url === "string" && rawItem.url.trim()
        ? rawItem.url.trim()
        : typeof rawItem.link === "string" && rawItem.link.trim()
          ? rawItem.link.trim()
          : null;

    const normFeedUrl = feedUrl ? normalizeHttpsUrl(feedUrl) : null;
    const htmlProd =
      (sku ? bySku.get(sku) ?? byKey.get(sku) : undefined) ??
      (id ? bySku.get(id) ?? byKey.get(id) : undefined) ??
      (feedUrl ? byUrl.get(feedUrl) ?? byKey.get(feedUrl) : undefined) ??
      (normFeedUrl ? byUrl.get(normFeedUrl) : undefined) ??
      null;

    if (!htmlProd) {
      findings.push({
        code: "MISSING_HTML_PRODUCT",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `Merchant feed item "${keyLabel}" has no matching rendered HTML JSON-LD Product`,
        detail: { id, sku, url: feedUrl },
      });
      continue;
    }

    matchedCount += 1;

    // 1. URL parity
    if (feedUrl && htmlProd.url) {
      const normHtmlUrl = normalizeHttpsUrl(htmlProd.url);
      if (feedUrl !== htmlProd.url && (!normFeedUrl || !normHtmlUrl || normFeedUrl !== normHtmlUrl)) {
        findings.push({
          code: "URL_MISMATCH",
          subsystem: "feed-parity",
          target: keyLabel,
          reason: `URL mismatch for "${keyLabel}": feed="${feedUrl}" vs html="${htmlProd.url}"`,
          detail: { feed: feedUrl, html: htmlProd.url },
        });
      }
    } else if (feedUrl && !htmlProd.url) {
      findings.push({
        code: "URL_MISMATCH",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `HTML JSON-LD for "${keyLabel}" is missing url matching feed "${feedUrl}"`,
        detail: { feed: feedUrl, html: null },
      });
    }

    // 2. Price & Currency parity
    const feedPrice = parsePriceAndCurrency(
      rawItem.price,
      rawItem.currency ?? rawItem.priceCurrency,
    );
    if (
      feedPrice.amount === null ||
      htmlProd.price === null ||
      Math.abs(feedPrice.amount - htmlProd.price) > 1e-6
    ) {
      findings.push({
        code: "PRICE_DRIFT",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `Price drift for "${keyLabel}": feed=${String(feedPrice.amount)} vs html=${String(htmlProd.price)}`,
        detail: { feedPrice: feedPrice.amount, htmlPrice: htmlProd.price },
      });
    } else if (
      feedPrice.currency &&
      htmlProd.currency &&
      feedPrice.currency !== htmlProd.currency
    ) {
      findings.push({
        code: "PRICE_DRIFT",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `Currency drift for "${keyLabel}": feed="${feedPrice.currency}" vs html="${htmlProd.currency}"`,
        detail: { feedCurrency: feedPrice.currency, htmlCurrency: htmlProd.currency },
      });
    } else if ((feedPrice.currency && !htmlProd.currency) || (!feedPrice.currency && htmlProd.currency)) {
      findings.push({
        code: "PRICE_DRIFT",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `Currency missing on one side for "${keyLabel}": feed="${String(feedPrice.currency)}" vs html="${String(htmlProd.currency)}"`,
        detail: { feedCurrency: feedPrice.currency, htmlCurrency: htmlProd.currency },
      });
    }

    // 3. Availability parity
    const feedAvail = normalizeAvailability(rawItem.availability);
    if (!feedAvail || !htmlProd.availability || feedAvail !== htmlProd.availability) {
      findings.push({
        code: "AVAILABILITY_DRIFT",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `Availability drift for "${keyLabel}": feed="${String(rawItem.availability)}" (${String(feedAvail)}) vs html="${String(htmlProd.availability)}"`,
        detail: { feed: feedAvail, html: htmlProd.availability },
      });
    }

    // 4. GTIN parity
    const feedGtin = normalizeGtin(rawItem.gtin);
    if (feedGtin !== htmlProd.gtin) {
      findings.push({
        code: "GTIN_DRIFT",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `GTIN drift for "${keyLabel}": feed="${String(feedGtin)}" vs html="${String(htmlProd.gtin)}"`,
        detail: { feed: feedGtin, html: htmlProd.gtin },
      });
    }

    // 5. MPN parity
    const feedMpn =
      typeof rawItem.mpn === "string" && rawItem.mpn.trim().length > 0
        ? rawItem.mpn.trim()
        : null;
    if (feedMpn !== htmlProd.mpn) {
      findings.push({
        code: "MPN_DRIFT",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `MPN drift for "${keyLabel}": feed="${String(feedMpn)}" vs html="${String(htmlProd.mpn)}"`,
        detail: { feed: feedMpn, html: htmlProd.mpn },
      });
    }

    // 6. Brand parity
    const feedBrand = extractBrandName(rawItem.brand);
    if (
      !feedBrand ||
      !htmlProd.brand ||
      normalizeForMatch(feedBrand) !== normalizeForMatch(htmlProd.brand)
    ) {
      findings.push({
        code: "BRAND_DRIFT",
        subsystem: "feed-parity",
        target: keyLabel,
        reason: `Brand drift for "${keyLabel}": feed="${String(feedBrand)}" vs html="${String(htmlProd.brand)}"`,
        detail: { feed: feedBrand, html: htmlProd.brand },
      });
    }

    // 7. Image parity (when specified in feed)
    const feedImage =
      typeof rawItem.image === "string" && rawItem.image.trim()
        ? rawItem.image.trim()
        : typeof rawItem.image_link === "string" && rawItem.image_link.trim()
          ? rawItem.image_link.trim()
          : typeof rawItem.imageLink === "string" && rawItem.imageLink.trim()
            ? rawItem.imageLink.trim()
            : null;
    if (feedImage) {
      const normFeedImg = normalizeHttpsUrl(feedImage) ?? feedImage;
      const htmlImgSet = new Set(htmlProd.images.map((u) => normalizeHttpsUrl(u) ?? u));
      if (!htmlImgSet.has(normFeedImg)) {
        findings.push({
          code: "IMAGE_DRIFT",
          subsystem: "feed-parity",
          target: keyLabel,
          reason: `Image drift for "${keyLabel}": feed image "${feedImage}" not present in HTML JSON-LD`,
          detail: { feed: feedImage, html: htmlProd.images },
        });
      }
    }
  }

  return {
    ok: findings.length === 0,
    checkedCount: items.length,
    matchedCount,
    findings,
  };
}

// ============================================================================
// E. Hydration Anti-Gaming & Mobile Ergonomics Floor
// ============================================================================

/**
 * Audit progressive-enhancement hydration anti-gaming timing and mobile ergonomics floor.
 * @param {unknown} metrics
 * @param {{
 *   maxHydrationDelayMs?: number,
 *   maxTotalHydrationMs?: number,
 *   minContrastRatio?: number,
 *   minTapTargetPx?: number,
 *   minTextPx?: number,
 *   minInputFontPx?: number,
 *   maxHorizontalOverflowPx?: number,
 *   maxViewportWidthPx?: number,
 * }} [overrides]
 */
export function auditHydrationAndErgonomics(metrics, overrides = {}) {
  /** @type {Array<{ code: string, subsystem: string, target: string, reason: string, detail?: Record<string, unknown> }>} */
  const findings = [];

  const limits = {
    maxHydrationDelayMs: overrides.maxHydrationDelayMs ?? DEFAULT_HYDRATION_LIMITS.maxHydrationDelayMs,
    maxTotalHydrationMs: overrides.maxTotalHydrationMs ?? DEFAULT_HYDRATION_LIMITS.maxTotalHydrationMs,
    minContrastRatio: overrides.minContrastRatio ?? DEFAULT_ERGONOMICS_FLOOR.minContrastRatio,
    minTapTargetPx: overrides.minTapTargetPx ?? DEFAULT_ERGONOMICS_FLOOR.minTapTargetPx,
    minTextPx: overrides.minTextPx ?? DEFAULT_ERGONOMICS_FLOOR.minTextPx,
    minInputFontPx: overrides.minInputFontPx ?? DEFAULT_ERGONOMICS_FLOOR.minInputFontPx,
    maxHorizontalOverflowPx:
      overrides.maxHorizontalOverflowPx ?? DEFAULT_ERGONOMICS_FLOOR.maxHorizontalOverflowPx,
    maxViewportWidthPx: overrides.maxViewportWidthPx ?? DEFAULT_ERGONOMICS_FLOOR.maxViewportWidthPx,
  };

  if (!isPlainObject(metrics)) {
    findings.push({
      code: "INVALID_METRICS",
      subsystem: "hydration-ergonomics",
      target: "metrics",
      reason: "Hydration and ergonomics metrics must be a plain object",
    });
    return { ok: false, limits, findings };
  }

  const hydrationObj = isPlainObject(metrics.hydration) ? metrics.hydration : metrics;
  const ergonomicsObj = isPlainObject(metrics.ergonomics) ? metrics.ergonomics : metrics;

  // --- Hydration anti-gaming checks ---
  /**
   * @param {string} label
   * @param {Record<string, unknown>} source
   */
  const checkHydrationSample = (label, source) => {
    const firstPaintMs =
      typeof source.firstPaintMs === "number" ? source.firstPaintMs : undefined;
    const hydratedAtMs =
      typeof source.hydratedAtMs === "number" ? source.hydratedAtMs : undefined;
    const delayMs =
      typeof source.hydrationDelayMs === "number"
        ? source.hydrationDelayMs
        : firstPaintMs !== undefined && hydratedAtMs !== undefined
          ? hydratedAtMs - firstPaintMs
          : undefined;
    const totalMs =
      typeof source.totalHydrationMs === "number"
        ? source.totalHydrationMs
        : hydratedAtMs;

    if (delayMs === undefined || !Number.isFinite(delayMs) || delayMs < 0) {
      findings.push({
        code: "INVALID_HYDRATION_METRIC",
        subsystem: "hydration-ergonomics",
        target: label,
        reason: `${label} must provide a non-negative finite hydrationDelayMs (or firstPaintMs + hydratedAtMs)`,
      });
    } else if (delayMs > limits.maxHydrationDelayMs) {
      findings.push({
        code: "HYDRATION_DELAY_EXCEEDED",
        subsystem: "hydration-ergonomics",
        target: label,
        reason: `${label} hydration delay ${delayMs}ms after first paint exceeds ${limits.maxHydrationDelayMs}ms anti-gaming floor`,
        detail: { actualMs: delayMs, maxMs: limits.maxHydrationDelayMs },
      });
    }

    if (totalMs === undefined || !Number.isFinite(totalMs) || totalMs < 0) {
      findings.push({
        code: "INVALID_HYDRATION_METRIC",
        subsystem: "hydration-ergonomics",
        target: label,
        reason: `${label} must provide a non-negative finite totalHydrationMs (or hydratedAtMs)`,
      });
    } else if (totalMs > limits.maxTotalHydrationMs) {
      findings.push({
        code: "HYDRATION_HARD_BOUND_EXCEEDED",
        subsystem: "hydration-ergonomics",
        target: label,
        reason: `${label} total hydration time ${totalMs}ms exceeds hard upper bound ${limits.maxTotalHydrationMs}ms`,
        detail: { actualMs: totalMs, maxMs: limits.maxTotalHydrationMs },
      });
    }
  };

  if (Array.isArray(hydrationObj.islands) && hydrationObj.islands.length > 0) {
    hydrationObj.islands.forEach((island, idx) => {
      if (!isPlainObject(island)) {
        findings.push({
          code: "INVALID_HYDRATION_METRIC",
          subsystem: "hydration-ergonomics",
          target: `islands[${idx}]`,
          reason: `Island metric at index ${idx} must be an object`,
        });
        return;
      }
      const label =
        typeof island.name === "string" && island.name.trim()
          ? `island:${island.name.trim()}`
          : `islands[${idx}]`;
      checkHydrationSample(label, island);
    });
  } else {
    checkHydrationSample("hydration", hydrationObj);
  }

  // --- Mobile ergonomics floor checks ---
  const viewportWidthPx =
    typeof ergonomicsObj.viewportWidthPx === "number" ? ergonomicsObj.viewportWidthPx : undefined;
  if (viewportWidthPx !== undefined) {
    if (!Number.isFinite(viewportWidthPx) || viewportWidthPx <= 0 || viewportWidthPx > limits.maxViewportWidthPx) {
      findings.push({
        code: "INVALID_VIEWPORT_WIDTH",
        subsystem: "hydration-ergonomics",
        target: "viewportWidthPx",
        reason: `Mobile ergonomics audit viewportWidthPx (${viewportWidthPx}px) must be <= ${limits.maxViewportWidthPx}px`,
        detail: { actualPx: viewportWidthPx, maxPx: limits.maxViewportWidthPx },
      });
    }
  }

  const contrastRatio =
    typeof ergonomicsObj.contrastRatio === "number"
      ? ergonomicsObj.contrastRatio
      : typeof ergonomicsObj.minContrastRatio === "number"
        ? ergonomicsObj.minContrastRatio
        : undefined;
  if (contrastRatio === undefined || !Number.isFinite(contrastRatio) || contrastRatio < 1) {
    findings.push({
      code: "MISSING_METRIC",
      subsystem: "hydration-ergonomics",
      target: "contrastRatio",
      reason: "contrastRatio must be a finite number >= 1",
    });
  } else if (contrastRatio < limits.minContrastRatio) {
    findings.push({
      code: "CONTRAST_BELOW_FLOOR",
      subsystem: "hydration-ergonomics",
      target: "contrastRatio",
      reason: `Contrast ratio ${contrastRatio} is below WCAG AA floor ${limits.minContrastRatio}`,
      detail: { actual: contrastRatio, min: limits.minContrastRatio },
    });
  }

  const tapTargetPx =
    typeof ergonomicsObj.tapTargetPx === "number"
      ? ergonomicsObj.tapTargetPx
      : typeof ergonomicsObj.minTapTargetPx === "number"
        ? ergonomicsObj.minTapTargetPx
        : undefined;
  if (tapTargetPx === undefined || !Number.isFinite(tapTargetPx) || tapTargetPx < 0) {
    findings.push({
      code: "MISSING_METRIC",
      subsystem: "hydration-ergonomics",
      target: "tapTargetPx",
      reason: "tapTargetPx must be a non-negative finite number",
    });
  } else if (tapTargetPx < limits.minTapTargetPx) {
    findings.push({
      code: "TAP_TARGET_TOO_SMALL",
      subsystem: "hydration-ergonomics",
      target: "tapTargetPx",
      reason: `Minimum tap target ${tapTargetPx}px is below ${limits.minTapTargetPx}px floor`,
      detail: { actualPx: tapTargetPx, minPx: limits.minTapTargetPx },
    });
  }

  const minTextPx =
    typeof ergonomicsObj.minTextPx === "number"
      ? ergonomicsObj.minTextPx
      : typeof ergonomicsObj.textSizePx === "number"
        ? ergonomicsObj.textSizePx
        : undefined;
  if (minTextPx === undefined || !Number.isFinite(minTextPx) || minTextPx < 0) {
    findings.push({
      code: "MISSING_METRIC",
      subsystem: "hydration-ergonomics",
      target: "minTextPx",
      reason: "minTextPx must be a non-negative finite number",
    });
  } else if (minTextPx < limits.minTextPx) {
    findings.push({
      code: "TEXT_TOO_SMALL",
      subsystem: "hydration-ergonomics",
      target: "minTextPx",
      reason: `Minimum text size ${minTextPx}px is below ${limits.minTextPx}px floor`,
      detail: { actualPx: minTextPx, minPx: limits.minTextPx },
    });
  }

  const inputFontPx =
    typeof ergonomicsObj.inputFontPx === "number"
      ? ergonomicsObj.inputFontPx
      : typeof ergonomicsObj.minInputFontPx === "number"
        ? ergonomicsObj.minInputFontPx
        : undefined;
  if (inputFontPx === undefined || !Number.isFinite(inputFontPx) || inputFontPx < 0) {
    findings.push({
      code: "MISSING_METRIC",
      subsystem: "hydration-ergonomics",
      target: "inputFontPx",
      reason: "inputFontPx must be a non-negative finite number",
    });
  } else if (inputFontPx < limits.minInputFontPx) {
    findings.push({
      code: "INPUT_FONT_TOO_SMALL",
      subsystem: "hydration-ergonomics",
      target: "inputFontPx",
      reason: `Input font size ${inputFontPx}px is below ${limits.minInputFontPx}px mobile floor`,
      detail: { actualPx: inputFontPx, minPx: limits.minInputFontPx },
    });
  }

  const horizontalOverflowPx =
    typeof ergonomicsObj.horizontalOverflowPx === "number"
      ? ergonomicsObj.horizontalOverflowPx
      : undefined;
  if (
    horizontalOverflowPx === undefined ||
    !Number.isFinite(horizontalOverflowPx) ||
    horizontalOverflowPx < 0
  ) {
    findings.push({
      code: "MISSING_METRIC",
      subsystem: "hydration-ergonomics",
      target: "horizontalOverflowPx",
      reason: "horizontalOverflowPx must be a non-negative finite number",
    });
  } else if (horizontalOverflowPx > limits.maxHorizontalOverflowPx) {
    findings.push({
      code: "HORIZONTAL_OVERFLOW",
      subsystem: "hydration-ergonomics",
      target: "horizontalOverflowPx",
      reason: `Horizontal overflow ${horizontalOverflowPx}px at 390px viewport exceeds ${limits.maxHorizontalOverflowPx}px`,
      detail: { actualPx: horizontalOverflowPx, maxPx: limits.maxHorizontalOverflowPx },
    });
  }

  const zoom200Obj = isPlainObject(ergonomicsObj.zoom200) ? ergonomicsObj.zoom200 : null;
  const zoom200OverflowPx =
    typeof ergonomicsObj.zoom200HorizontalOverflowPx === "number"
      ? ergonomicsObj.zoom200HorizontalOverflowPx
      : typeof ergonomicsObj.horizontalOverflowZoom200Px === "number"
        ? ergonomicsObj.horizontalOverflowZoom200Px
        : zoom200Obj && typeof zoom200Obj.horizontalOverflowPx === "number"
          ? zoom200Obj.horizontalOverflowPx
          : undefined;
  if (zoom200OverflowPx !== undefined) {
    if (!Number.isFinite(zoom200OverflowPx) || zoom200OverflowPx < 0) {
      findings.push({
        code: "MISSING_METRIC",
        subsystem: "hydration-ergonomics",
        target: "zoom200HorizontalOverflowPx",
        reason: "zoom200HorizontalOverflowPx must be a non-negative finite number",
      });
    } else if (zoom200OverflowPx > limits.maxHorizontalOverflowPx) {
      findings.push({
        code: "ZOOM_200_HORIZONTAL_OVERFLOW",
        subsystem: "hydration-ergonomics",
        target: "zoom200HorizontalOverflowPx",
        reason: `Horizontal overflow at 200% zoom (${zoom200OverflowPx}px) exceeds ${limits.maxHorizontalOverflowPx}px`,
        detail: { actualPx: zoom200OverflowPx, maxPx: limits.maxHorizontalOverflowPx },
      });
    }
  }

  return {
    ok: findings.length === 0,
    limits,
    findings,
  };
}

// ============================================================================
// F. Full Static Dist Directory Verifier
// ============================================================================

/**
 * Recursively list all .html files inside distDir in deterministic order,
 * rejecting symlinks that escape distDir.
 * @param {string} distDir
 * @returns {{ htmlFiles: string[], escapeFindings: Array<{ code: string, subsystem: string, target: string, reason: string }> }}
 */
function walkHtmlFiles(distDir) {
  const distReal = realpathSync(distDir);
  /** @type {string[]} */
  const htmlFiles = [];
  /** @type {Array<{ code: string, subsystem: string, target: string, reason: string }>} */
  const escapeFindings = [];

  /** @param {string} currentDir */
  function walk(currentDir) {
    const entries = readdirSync(currentDir).sort(cmp);
    for (const name of entries) {
      if (SKIP_DIRS.has(name)) continue;
      const full = join(currentDir, name);
      const rel = relative(distDir, full).split(sep).join("/");
      const lst = lstatSync(full);
      if (lst.isSymbolicLink()) {
        let targetReal;
        try {
          targetReal = realpathSync(full);
        } catch {
          escapeFindings.push({
            code: "BROKEN_SYMLINK",
            subsystem: "dist",
            target: rel,
            reason: `Broken symlink "${rel}" inside dist directory`,
          });
          continue;
        }
        if (targetReal !== distReal && !targetReal.startsWith(distReal + sep)) {
          escapeFindings.push({
            code: "SYMLINK_ESCAPE",
            subsystem: "dist",
            target: rel,
            reason: `Symlink "${rel}" escapes dist directory root`,
          });
          continue;
        }
      }
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else if (st.isFile() && name.toLowerCase().endsWith(".html")) {
        htmlFiles.push(rel);
      }
    }
  }

  walk(distDir);
  return { htmlFiles, escapeFindings };
}

/**
 * Derive a public page URL from a relative HTML file path inside distDir.
 * @param {string} relPosixPath
 * @param {string} brandOrigin
 * @param {"never" | "always"} trailingSlash
 * @returns {string}
 */
function pageUrlFromRelHtml(relPosixPath, brandOrigin, trailingSlash) {
  const clean = posix.normalize(relPosixPath).replace(/^\/+/, "");
  if (clean === "index.html") {
    return `${brandOrigin}/`;
  }
  if (clean.endsWith("/index.html")) {
    const dir = clean.slice(0, -"/index.html".length);
    return trailingSlash === "always" ? `${brandOrigin}/${dir}/` : `${brandOrigin}/${dir}`;
  }
  if (clean.endsWith(".html")) {
    const stem = clean.slice(0, -".html".length);
    return trailingSlash === "always" ? `${brandOrigin}/${stem}/` : `${brandOrigin}/${stem}`;
  }
  return `${brandOrigin}/${clean}`;
}

/**
 * Read and parse a JSON file, raising StorefrontSeoIsolationError on IO/syntax error.
 * @param {string} filePath
 * @param {string} label
 * @returns {unknown}
 */
function readJsonFile(filePath, label) {
  let raw;
  try {
    raw = readFileSync(filePath, "utf8");
  } catch (err) {
    throw new StorefrontSeoIsolationError(
      "IO_ERROR",
      `Could not read ${label} "${filePath}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new StorefrontSeoIsolationError(
      "INVALID_JSON",
      `Invalid JSON in ${label} "${filePath}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Walk and audit a built static storefront directory on disk.
 * @param {string} distDir
 * @param {{
 *   brandOrigin: string,
 *   primaryOrigin: string,
 *   primaryBrandName: string,
 *   brandManifest?: Record<string, unknown>,
 *   primaryManifest?: Record<string, unknown>,
 *   forbiddenTerms?: readonly string[],
 *   expectedUrls?: readonly string[],
 *   productUrlPattern?: RegExp | string,
 *   requireProductJsonLdForAll?: boolean,
 *   feedPath?: string,
 *   feedItems?: readonly Record<string, unknown>[],
 *   metricsPath?: string,
 *   metrics?: Record<string, unknown>,
 *   orderingEnabled?: boolean,
 *   trailingSlash?: "never" | "always",
 * }} config
 */
export function auditStaticStorefrontDist(distDir, config) {
  if (typeof distDir !== "string" || distDir.trim().length === 0) {
    throw new StorefrontSeoIsolationError("INVALID_DIST", "distDir must be a non-empty directory path");
  }
  const absDist = resolve(distDir);
  let distStat;
  try {
    distStat = statSync(absDist);
  } catch (err) {
    throw new StorefrontSeoIsolationError(
      "IO_ERROR",
      `distDir "${distDir}" does not exist or is unreadable: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!distStat.isDirectory()) {
    throw new StorefrontSeoIsolationError("INVALID_DIST", `distDir "${distDir}" is not a directory`);
  }
  if (!isPlainObject(config)) {
    throw new StorefrontSeoIsolationError("INVALID_CONFIG", "config must be an object");
  }

  const brandOriginRes = normalizeOrigin(config.brandOrigin);
  if (!brandOriginRes.ok) {
    throw new StorefrontSeoIsolationError(
      "INVALID_CONFIG",
      `Invalid config.brandOrigin: ${brandOriginRes.reason}`,
    );
  }
  const primaryOriginRes = normalizeOrigin(config.primaryOrigin);
  if (!primaryOriginRes.ok) {
    throw new StorefrontSeoIsolationError(
      "INVALID_CONFIG",
      `Invalid config.primaryOrigin: ${primaryOriginRes.reason}`,
    );
  }

  const trailingSlash = config.trailingSlash ?? "never";
  if (trailingSlash !== "never" && trailingSlash !== "always") {
    throw new StorefrontSeoIsolationError(
      "INVALID_CONFIG",
      `config.trailingSlash must be "never" or "always"`,
    );
  }

  /** @type {Array<{ code: string, subsystem: string, target: string, reason: string, detail?: Record<string, unknown> }>} */
  const findings = [];
  let manifestChecked = false;
  let metricsChecked = false;
  let feedItemsChecked = 0;
  let productPagesVerified = 0;
  let sitemapUrlsCount = 0;

  // 1. Optional brand manifest validation (explicit or auto-discovered)
  const autoManifestPath = join(absDist, "brand-manifest.json");
  const brandManifest =
    config.brandManifest ??
    (existsSync(autoManifestPath)
      ? /** @type {Record<string, unknown>} */ (readJsonFile(autoManifestPath, "brand-manifest.json"))
      : undefined);
  if (brandManifest !== undefined) {
    manifestChecked = true;
    const primaryManifest =
      config.primaryManifest ??
      {
        origin: primaryOriginRes.origin,
        brandName: config.primaryBrandName,
      };
    const manifestRes = validateBrandManifest(brandManifest, primaryManifest);
    findings.push(...manifestRes.findings);
  } else if (brandOriginRes.origin === primaryOriginRes.origin) {
    findings.push({
      code: "ORIGIN_COLLISION",
      subsystem: "manifest",
      target: "brandOrigin",
      reason: `brandOrigin "${brandOriginRes.origin}" collides with primaryOrigin`,
    });
  }

  // 2. Load merchant feed if provided or auto-discovered
  const autoFeedPath = join(absDist, "merchant-feed.json");
  let loadedFeedItems = config.feedItems;
  if (loadedFeedItems === undefined) {
    const targetFeedPath = config.feedPath ?? (existsSync(autoFeedPath) ? autoFeedPath : undefined);
    if (targetFeedPath) {
      const parsedFeed = readJsonFile(targetFeedPath, "merchant feed");
      loadedFeedItems = Array.isArray(parsedFeed)
        ? parsedFeed
        : isPlainObject(parsedFeed) && Array.isArray(parsedFeed.items)
          ? parsedFeed.items
          : isPlainObject(parsedFeed) && Array.isArray(parsedFeed.products)
            ? parsedFeed.products
            : /** @type {never} */ (parsedFeed);
    }
  }

  const feedUrlSet = new Set();
  if (Array.isArray(loadedFeedItems)) {
    for (const item of loadedFeedItems) {
      if (!isPlainObject(item)) continue;
      const rawUrl = typeof item.url === "string" ? item.url : typeof item.link === "string" ? item.link : null;
      if (rawUrl) {
        const norm = normalizeHttpsUrl(rawUrl);
        if (norm) feedUrlSet.add(norm);
      }
    }
  }

  // 3. Audit robots.txt
  const robotsPath = join(absDist, "robots.txt");
  if (!existsSync(robotsPath)) {
    findings.push({
      code: "MISSING_ROBOTS_TXT",
      subsystem: "robots",
      target: "robots.txt",
      reason: "Built dist directory is missing robots.txt",
    });
  } else {
    const robotsText = readFileSync(robotsPath, "utf8");
    const robotsRes = auditRobotsTxt(robotsText, brandOriginRes.origin, primaryOriginRes.origin);
    findings.push(...robotsRes.findings);
  }

  // 4. Audit sitemap.xml
  const sitemapPath = join(absDist, "sitemap.xml");
  const expectedUrls = [
    ...(Array.isArray(config.expectedUrls) ? config.expectedUrls : []),
    ...[...feedUrlSet].sort(cmp),
  ];
  const dedupedExpectedUrls = [...new Set(expectedUrls)];
  if (!existsSync(sitemapPath)) {
    findings.push({
      code: "MISSING_SITEMAP_XML",
      subsystem: "sitemap",
      target: "sitemap.xml",
      reason: "Built dist directory is missing sitemap.xml",
    });
  } else {
    const sitemapXml = readFileSync(sitemapPath, "utf8");
    const sitemapRes = auditSitemapXml(
      sitemapXml,
      brandOriginRes.origin,
      primaryOriginRes.origin,
      dedupedExpectedUrls,
    );
    sitemapUrlsCount = sitemapRes.urls.length;
    findings.push(...sitemapRes.findings);
  }

  // 5. Walk and audit all HTML files
  const { htmlFiles, escapeFindings } = walkHtmlFiles(absDist);
  findings.push(...escapeFindings);

  if (htmlFiles.length === 0) {
    findings.push({
      code: "NO_HTML_PAGES",
      subsystem: "dist",
      target: distDir,
      reason: "Built dist directory contains zero HTML pages",
    });
  }

  const productUrlRe =
    config.productUrlPattern instanceof RegExp
      ? config.productUrlPattern
      : typeof config.productUrlPattern === "string"
        ? new RegExp(config.productUrlPattern)
        : null;

  /** @type {Map<string, unknown[]>} */
  const pageJsonLdMap = new Map();

  for (const relPath of htmlFiles) {
    const fullPath = join(absDist, relPath);
    const html = readFileSync(fullPath, "utf8");
    const pageUrl = pageUrlFromRelHtml(relPath, brandOriginRes.origin, trailingSlash);
    const normPageUrl = normalizeHttpsUrl(pageUrl) ?? pageUrl;
    const isErrorPage = /(?:^|\/)(?:404|500)\.html$/i.test(relPath);
    const requireProductJsonLd =
      !isErrorPage &&
      (Boolean(config.requireProductJsonLdForAll) ||
        feedUrlSet.has(normPageUrl) ||
        (productUrlRe !== null && (productUrlRe.test(pageUrl) || productUrlRe.test(relPath))));

    const htmlRes = auditHtmlPage(html, pageUrl, {
      brandOrigin: brandOriginRes.origin,
      primaryOrigin: primaryOriginRes.origin,
      primaryBrandName: config.primaryBrandName,
      forbiddenTerms: config.forbiddenTerms,
      requireProductJsonLd,
      orderingEnabled: config.orderingEnabled,
      filePath: relPath,
    });
    findings.push(...htmlRes.findings);

    if (htmlRes.products.length > 0) {
      productPagesVerified += 1;
      pageJsonLdMap.set(pageUrl, htmlRes.jsonLdBlocks);
    }
  }

  // 6. Merchant feed vs HTML JSON-LD parity
  if (loadedFeedItems !== undefined) {
    const parityRes = auditFeedHtmlParity(loadedFeedItems, pageJsonLdMap);
    feedItemsChecked = parityRes.checkedCount;
    findings.push(...parityRes.findings);
  }

  // 7. Optional hydration & ergonomics metrics audit
  const autoMetricsPath = join(absDist, "storefront-metrics.json");
  const loadedMetrics =
    config.metrics ??
    (config.metricsPath
      ? /** @type {Record<string, unknown>} */ (readJsonFile(config.metricsPath, "metrics file"))
      : existsSync(autoMetricsPath)
        ? /** @type {Record<string, unknown>} */ (readJsonFile(autoMetricsPath, "storefront-metrics.json"))
        : undefined);
  if (loadedMetrics !== undefined) {
    metricsChecked = true;
    const metricsRes = auditHydrationAndErgonomics(loadedMetrics);
    findings.push(...metricsRes.findings);
  }

  /** @type {Record<string, number>} */
  const byCode = {};
  for (const finding of findings) {
    byCode[finding.code] = (byCode[finding.code] ?? 0) + 1;
  }

  return {
    schema: SCHEMA,
    ok: findings.length === 0,
    stats: {
      htmlPagesScanned: htmlFiles.length,
      productPagesVerified,
      sitemapUrlsCount,
      feedItemsChecked,
      manifestChecked,
      metricsChecked,
      findingsCount: findings.length,
      byCode,
    },
    findings,
  };
}

// ============================================================================
// G. CLI Entrypoint
// ============================================================================

function usageText() {
  return [
    "Usage:",
    "  storefront-seo-isolation-guard.mjs \\",
    "    --dist <dir> \\",
    "    --brand-origin <https://secondary.example.org> \\",
    "    --primary-origin <https://primary.example.com> \\",
    "    --primary-brand <name> \\",
    "    [--feed <merchant-feed.json>] \\",
    "    [--manifest <brand-manifest.json>] \\",
    "    [--primary-manifest <primary-manifest.json>] \\",
    "    [--metrics <storefront-metrics.json>] \\",
    "    [--expected-url <url>] \\",
    "    [--forbidden-term <term>] \\",
    "    [--trailing-slash never|always] \\",
    "    [--json]",
    "",
    "Exit codes:",
    "  0  Pass (all isolation, SEO, feed parity, and policy checks passed, or --help)",
    "  1  Violation (one or more isolation/SEO/parity/ergonomics failures)",
    "  2  Usage, invalid option, or IO/JSON error",
    "",
  ].join("\n");
}

/**
 * Strictly parse CLI arguments.
 * @param {readonly string[]} argv
 */
export function parseCliArgs(argv) {
  /** @type {{
   *   dist?: string,
   *   brandOrigin?: string,
   *   primaryOrigin?: string,
   *   primaryBrand?: string,
   *   feed?: string,
   *   manifest?: string,
   *   primaryManifest?: string,
   *   metrics?: string,
   *   expectedUrls: string[],
   *   forbiddenTerms: string[],
   *   trailingSlash: "never" | "always",
   *   json: boolean,
   *   help: boolean,
   * }} */
  const opts = {
    expectedUrls: [],
    forbiddenTerms: [],
    trailingSlash: "never",
    json: false,
    help: false,
  };

  const requireValue = (flag, idx) => {
    const val = argv[idx + 1];
    if (val === undefined || val.startsWith("--")) {
      throw new StorefrontSeoIsolationError("INVALID_USAGE", `Option ${flag} requires a value`);
    }
    return val;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--dist") {
      opts.dist = requireValue(arg, i);
      i += 1;
    } else if (arg === "--brand-origin") {
      opts.brandOrigin = requireValue(arg, i);
      i += 1;
    } else if (arg === "--primary-origin") {
      opts.primaryOrigin = requireValue(arg, i);
      i += 1;
    } else if (arg === "--primary-brand") {
      opts.primaryBrand = requireValue(arg, i);
      i += 1;
    } else if (arg === "--feed") {
      opts.feed = requireValue(arg, i);
      i += 1;
    } else if (arg === "--manifest") {
      opts.manifest = requireValue(arg, i);
      i += 1;
    } else if (arg === "--primary-manifest") {
      opts.primaryManifest = requireValue(arg, i);
      i += 1;
    } else if (arg === "--metrics") {
      opts.metrics = requireValue(arg, i);
      i += 1;
    } else if (arg === "--expected-url") {
      opts.expectedUrls.push(requireValue(arg, i));
      i += 1;
    } else if (arg === "--forbidden-term") {
      opts.forbiddenTerms.push(requireValue(arg, i));
      i += 1;
    } else if (arg === "--trailing-slash") {
      const val = requireValue(arg, i);
      if (val !== "never" && val !== "always") {
        throw new StorefrontSeoIsolationError(
          "INVALID_USAGE",
          `--trailing-slash must be "never" or "always" (got "${val}")`,
        );
      }
      opts.trailingSlash = val;
      i += 1;
    } else if (arg === "--json") {
      opts.json = true;
    } else {
      throw new StorefrontSeoIsolationError("INVALID_USAGE", `Unknown argument "${arg}"`);
    }
  }

  return opts;
}

/**
 * Run the CLI and return numeric exit code (0 = pass, 1 = violation, 2 = usage/IO error).
 * @param {readonly string[]} argv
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

    if (!opts.dist) {
      throw new StorefrontSeoIsolationError("INVALID_USAGE", "Missing required option --dist <dir>");
    }
    if (!opts.brandOrigin) {
      throw new StorefrontSeoIsolationError(
        "INVALID_USAGE",
        "Missing required option --brand-origin <url>",
      );
    }
    if (!opts.primaryOrigin) {
      throw new StorefrontSeoIsolationError(
        "INVALID_USAGE",
        "Missing required option --primary-origin <url>",
      );
    }
    if (!opts.primaryBrand) {
      throw new StorefrontSeoIsolationError(
        "INVALID_USAGE",
        "Missing required option --primary-brand <name>",
      );
    }

    const brandManifest = opts.manifest
      ? /** @type {Record<string, unknown>} */ (readJsonFile(opts.manifest, "--manifest"))
      : undefined;
    const primaryManifest = opts.primaryManifest
      ? /** @type {Record<string, unknown>} */ (
          readJsonFile(opts.primaryManifest, "--primary-manifest")
        )
      : undefined;

    const result = auditStaticStorefrontDist(opts.dist, {
      brandOrigin: opts.brandOrigin,
      primaryOrigin: opts.primaryOrigin,
      primaryBrandName: opts.primaryBrand,
      brandManifest,
      primaryManifest,
      feedPath: opts.feed,
      metricsPath: opts.metrics,
      expectedUrls: opts.expectedUrls,
      forbiddenTerms: opts.forbiddenTerms,
      trailingSlash: opts.trailingSlash,
    });

    if (opts.json) {
      stdout(`${JSON.stringify(result)}\n`);
    } else if (result.ok) {
      stdout(
        `PASS storefront-seo-isolation-guard: ${result.stats.htmlPagesScanned} HTML page(s), ${result.stats.sitemapUrlsCount} sitemap URL(s), ${result.stats.feedItemsChecked} feed item(s), 0 violations\n`,
      );
    } else {
      const lines = [
        `FAIL storefront-seo-isolation-guard: ${result.findings.length} violation(s) across ${result.stats.htmlPagesScanned} HTML page(s)`,
        ...result.findings.map((f) => `  [${f.code}] (${f.target}) ${f.reason}`),
      ];
      stderr(`${lines.join("\n")}\n`);
    }

    return result.ok ? 0 : 1;
  } catch (err) {
    const code = err instanceof StorefrontSeoIsolationError ? err.code : "INTERNAL_ERROR";
    const message = err instanceof Error ? err.message : String(err);
    if (wantJson) {
      stdout(`${JSON.stringify({ schema: SCHEMA, ok: false, error: { code, message } })}\n`);
    }
    stderr(`ERROR storefront-seo-isolation-guard [${code}]: ${message}\n`);
    return 2;
  }
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  process.exitCode = runCli(process.argv.slice(2));
}
