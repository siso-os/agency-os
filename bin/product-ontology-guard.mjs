#!/usr/bin/env node
// Product Ontology, GS1 GTIN / UN-CEFACT Unit, Financial Privacy Wall &
// Spec Enrichment Vault Guard:
// fail-closed, zero-dependency native ESM library and CLI (Node stdlib only).
//
// Subsystems:
//   A. Schema.org 15-Object Product Domain Registry Validator (+ optional SQL schema cross-check)
//   B. GS1 GTIN-8/12/13/14 & Product Identifier Validator
//   C. UN/CEFACT Rec. 20 Unit Validator & Deterministic Spec Normalizer
//   D. Spec Enrichment Write-Door Guard (hard financial wall, human-edit immutability,
//      schema & closed-vocabulary enforcement, per-field provenance)
//   E. External Data-Source License Filter for LLM & Tokenized Media URL Scrubber
//   F. Public Product / ProductGroup JSON-LD Builder Guard
//   G. CLI entrypoint (--registry, --gtin, --jsonld, --schema, --json)
//
// Exit codes:
//   0 — pass (or --help)
//   1 — validation violation
//   2 — invalid CLI usage, unreadable file, or malformed JSON

import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SCHEMA = "agency-os.product-ontology-guard/1";

export class ProductOntologyGuardError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "ProductOntologyGuardError";
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Shared helpers & privacy / financial walls
// ---------------------------------------------------------------------------

/** @param {unknown} v @returns {v is Record<string, unknown>} */
function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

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
 * Split camelCase, PascalCase, snake_case, kebab-case, and dotted paths into lowercase words.
 * @param {string} raw
 * @returns {{ normalized: string, words: string[] }}
 */
function tokenizeIdentifier(raw) {
  const spaced = String(raw)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .toLowerCase();
  const words = spaced.split(/[^a-z0-9]+/).filter(Boolean);
  return { normalized: words.join("_"), words };
}

/**
 * Single-word tokens that ALWAYS represent internal financial, cost, margin,
 * or supplier data and must NEVER be exposed publicly.
 */
const INTERNAL_PRIVACY_WORDS = new Set([
  "cost",
  "costs",
  "cogs",
  "margin",
  "margins",
  "markup",
  "profit",
  "profits",
  "supplier",
  "suppliers",
]);

/**
 * Compound normalized tokens that represent internal financial, cost, margin,
 * B2B tier, supplier, or exact-stock fields and must NEVER be exposed publicly.
 */
const INTERNAL_PRIVACY_COMPOUNDS = new Set([
  "cost_price",
  "wholesale_cost",
  "wholesale_price",
  "purchase_price",
  "purchase_cost",
  "buy_price",
  "landed_cost",
  "unit_cost",
  "supplier_cost",
  "vendor_cost",
  "gross_margin",
  "net_margin",
  "profit_margin",
  "b2b_tier",
  "b2b_price",
  "b2b_pricing",
  "dealer_price",
  "tier_price",
  "supplier_line",
  "supplier_match",
  "supplier_sku",
  "supplier_id",
  "supplier_name",
  "supplier_code",
  "supplier_price",
  "vendor_id",
  "vendor_sku",
  "vendor_price",
  "inventory_level",
  "exact_stock",
  "stock_count",
  "stock_qty",
  "stock_quantity",
  "on_hand_qty",
  "on_hand",
  "warehouse_stock",
  "actual_stock",
  "available_qty",
  "internal_cost",
  "internal_price",
]);

/**
 * Additional tokens blocked unconditionally at the Spec Enrichment Write-Door
 * (spec enrichment may NEVER write prices, stock counts, or inventory fields).
 */
const WRITE_DOOR_EXTRA_WORDS = new Set([
  "price",
  "prices",
  "pricing",
  "msrp",
  "rrp",
  "stock",
  "inventory",
  "vendor",
]);

const WRITE_DOOR_EXTRA_COMPOUNDS = new Set([
  "retail_price",
  "sale_price",
  "list_price",
  "unit_price",
  "compare_at_price",
  "offer_price",
  "base_price",
  "net_price",
  "gross_price",
  "stock_level",
  "inventory_count",
  "inventory_qty",
]);

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Check whether a field/object identifier matches internal financial, cost,
 * margin, B2B tier, supplier, or exact-stock patterns forbidden from public exposure.
 * @param {string} identifier
 * @returns {boolean}
 */
export function isInternalPrivacyField(identifier) {
  if (typeof identifier !== "string" || !identifier.trim()) return false;
  const { normalized, words } = tokenizeIdentifier(identifier);
  if (!normalized) return false;
  if (INTERNAL_PRIVACY_COMPOUNDS.has(normalized)) return true;
  for (const w of words) {
    if (INTERNAL_PRIVACY_WORDS.has(w)) return true;
  }
  for (let i = 0; i < words.length - 1; i++) {
    const pair = `${words[i]}_${words[i + 1]}`;
    if (INTERNAL_PRIVACY_COMPOUNDS.has(pair)) return true;
  }
  for (let i = 0; i < words.length - 2; i++) {
    const triple = `${words[i]}_${words[i + 1]}_${words[i + 2]}`;
    if (INTERNAL_PRIVACY_COMPOUNDS.has(triple)) return true;
  }
  return false;
}

/**
 * Check whether a field name is blocked by the Spec Enrichment Write-Door
 * financial/pricing/inventory/supplier wall.
 * @param {string} identifier
 * @returns {boolean}
 */
export function isFinancialWriteWallField(identifier) {
  if (isInternalPrivacyField(identifier)) return true;
  if (typeof identifier !== "string" || !identifier.trim()) return false;
  const { normalized, words } = tokenizeIdentifier(identifier);
  if (!normalized) return false;
  if (WRITE_DOOR_EXTRA_COMPOUNDS.has(normalized)) return true;
  for (const w of words) {
    if (WRITE_DOOR_EXTRA_WORDS.has(w)) return true;
  }
  for (let i = 0; i < words.length - 1; i++) {
    const pair = `${words[i]}_${words[i + 1]}`;
    if (WRITE_DOOR_EXTRA_COMPOUNDS.has(pair)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Subsystem A: Schema.org 15-Object Product Domain Registry Validator
// ---------------------------------------------------------------------------

/**
 * Recognized Schema.org core types for the product commerce domain.
 */
export const SCHEMA_ORG_CORE_TYPES = Object.freeze([
  "Product",
  "ProductGroup",
  "ProductModel",
  "IndividualProduct",
  "SomeProducts",
  "Offer",
  "AggregateOffer",
  "PriceSpecification",
  "UnitPriceSpecification",
  "QuantitativeValue",
  "PropertyValue",
  "Brand",
  "Organization",
  "Person",
  "CategoryCode",
  "DefinedTerm",
  "DefinedTermSet",
  "ImageObject",
  "MediaObject",
  "VideoObject",
  "DigitalDocument",
  "Review",
  "AggregateRating",
  "Rating",
  "WarrantyPromise",
  "MerchantReturnPolicy",
  "OfferShippingDetails",
  "ShippingDeliveryTime",
  "DefinedRegion",
  "ItemList",
  "ListItem",
  "Thing",
  "CreativeWork",
  "HowTo",
  "FAQPage",
  "Question",
  "Answer",
  "Place",
  "PostalAddress",
  "Store",
  "LocalBusiness",
  "Order",
  "OrderItem",
  "Invoice",
  "Service",
  "Certification",
  "EnergyConsumptionDetails",
  "SizeSpecification",
  "PeopleAudience",
  "Demand",
]);

const SCHEMA_ORG_TYPE_SET = new Set(SCHEMA_ORG_CORE_TYPES);
const EXT_TERM_RE = /^ext:[A-Za-z][A-Za-z0-9_.-]*$/;
const NATURAL_KEY_RE = /^[A-Za-z][A-Za-z0-9_.:+-]*$/;
const SINGLE_IDENTIFIER_RE = /^[A-Za-z][A-Za-z0-9_./-]*$/;

/**
 * Classify a schemaType string as a core Schema.org type, an `ext:` custom type,
 * or invalid.
 * @param {unknown} rawType
 * @returns {{ valid: boolean, kind: "schema.org" | "ext" | "invalid", canonical: string | null }}
 */
export function classifySchemaType(rawType) {
  if (typeof rawType !== "string") {
    return { valid: false, kind: "invalid", canonical: null };
  }
  const trimmed = rawType.trim();
  if (!trimmed) {
    return { valid: false, kind: "invalid", canonical: null };
  }
  if (trimmed.startsWith("ext:")) {
    if (EXT_TERM_RE.test(trimmed)) {
      return { valid: true, kind: "ext", canonical: trimmed };
    }
    return { valid: false, kind: "invalid", canonical: null };
  }
  let core = trimmed;
  if (core.startsWith("https://schema.org/")) {
    core = core.slice("https://schema.org/".length);
  } else if (core.startsWith("http://schema.org/")) {
    core = core.slice("http://schema.org/".length);
  } else if (core.startsWith("schema:")) {
    core = core.slice("schema:".length);
  }
  if (SCHEMA_ORG_TYPE_SET.has(core)) {
    return { valid: true, kind: "schema.org", canonical: core };
  }
  return { valid: false, kind: "invalid", canonical: null };
}

/**
 * Normalize a block collection (array or keyed record) into an array of items.
 * @param {unknown} block
 * @param {string} idField
 * @returns {{ ok: boolean, items: Record<string, unknown>[] }}
 */
function normalizeRegistryBlock(block, idField = "id") {
  if (Array.isArray(block)) {
    const items = [];
    for (const entry of block) {
      if (!isPlainObject(entry)) {
        return { ok: false, items: [] };
      }
      items.push(entry);
    }
    return { ok: true, items };
  }
  if (isPlainObject(block)) {
    const items = [];
    for (const [k, v] of Object.entries(block)) {
      if (!isPlainObject(v)) {
        return { ok: false, items: [] };
      }
      items.push({ [idField]: k, ...v });
    }
    return { ok: true, items };
  }
  return { ok: false, items: [] };
}

/**
 * Extract link targets from an object's `links` property.
 * @param {unknown} links
 * @returns {Array<{ target: string, embedPublic: boolean }>}
 */
function extractLinks(links) {
  if (!Array.isArray(links)) return [];
  const out = [];
  for (const link of links) {
    if (typeof link === "string" && link.trim()) {
      out.push({ target: link.trim(), embedPublic: false });
    } else if (isPlainObject(link)) {
      const target =
        typeof link.target === "string"
          ? link.target.trim()
          : typeof link.objectId === "string"
            ? link.objectId.trim()
            : typeof link.to === "string"
              ? link.to.trim()
              : "";
      if (target) {
        out.push({ target, embedPublic: link.embedPublic === true || link.public === true });
      }
    }
  }
  return out;
}

/**
 * Extract string targets from a scalar or array field on an action or consumer.
 * @param {unknown} raw
 * @returns {string[]}
 */
function extractObjectRefs(raw) {
  if (typeof raw === "string" && raw.trim()) return [raw.trim()];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (isPlainObject(item) && typeof item.objectId === "string") return item.objectId.trim();
        if (isPlainObject(item) && typeof item.target === "string") return item.target.trim();
        return "";
      })
      .filter(Boolean);
  }
  return [];
}

/**
 * Validate a 4-block Product Domain Ontology Registry (`objects`, `attributes`,
 * `actions`, `consumers`), enforcing natural keys, single owners, explicit `public`
 * booleans, Schema.org / `ext:` typing, the hard financial/privacy wall, and link integrity.
 *
 * @param {unknown} registry
 * @param {{ schemaTables?: Map<string, Set<string> | string[]> | Record<string, Set<string> | string[]> }} [options]
 */
export function validateOntologyRegistry(registry, options = {}) {
  /** @type {Array<{ code: string, block?: string, objectId?: string, field?: string, reason: string }>} */
  const findings = [];

  if (!isPlainObject(registry)) {
    findings.push({
      code: "INVALID_REGISTRY",
      reason: "Ontology registry must be a plain object with objects, attributes, actions, and consumers blocks",
    });
    return {
      schema: SCHEMA,
      ok: false,
      findings,
      stats: {
        objects: 0,
        attributes: 0,
        actions: 0,
        consumers: 0,
        publicObjects: 0,
        privateObjects: 0,
        linksChecked: 0,
        findingsCount: findings.length,
      },
    };
  }

  const requiredBlocks = ["objects", "attributes", "actions", "consumers"];
  /** @type {Record<string, Record<string, unknown>[]>} */
  const blocks = { objects: [], attributes: [], actions: [], consumers: [] };

  for (const name of requiredBlocks) {
    if (!Object.prototype.hasOwnProperty.call(registry, name) || registry[name] === undefined) {
      findings.push({
        code: "MISSING_BLOCK",
        block: name,
        reason: `Ontology registry is missing required block "${name}"`,
      });
      continue;
    }
    const parsed = normalizeRegistryBlock(registry[name], "id");
    if (!parsed.ok) {
      findings.push({
        code: "INVALID_BLOCK",
        block: name,
        reason: `Ontology block "${name}" must be an array or map of plain objects`,
      });
      continue;
    }
    blocks[name] = parsed.items;
  }

  if (blocks.objects.length === 0 && !findings.some((f) => f.block === "objects")) {
    findings.push({
      code: "EMPTY_OBJECTS",
      block: "objects",
      reason: "Ontology registry must define at least one domain object",
    });
  }

  /** @type {Map<string, Record<string, unknown>>} */
  const objectsById = new Map();
  let publicObjects = 0;
  let privateObjects = 0;
  let linksChecked = 0;

  // Pass 1: validate each object and collect IDs.
  for (let i = 0; i < blocks.objects.length; i++) {
    const obj = blocks.objects[i];
    const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
    const label = rawId || `objects[${i}]`;

    if (!rawId) {
      findings.push({
        code: "MISSING_OBJECT_ID",
        block: "objects",
        objectId: label,
        reason: `Object at index ${i} must have a non-empty string id`,
      });
    } else if (objectsById.has(rawId)) {
      findings.push({
        code: "DUPLICATE_OBJECT_ID",
        block: "objects",
        objectId: rawId,
        reason: `Duplicate object id "${rawId}" in ontology registry`,
      });
    } else {
      objectsById.set(rawId, obj);
    }

    // Permanent natural key
    const rawKey = typeof obj.key === "string" ? obj.key.trim() : "";
    if (!rawKey || !NATURAL_KEY_RE.test(rawKey)) {
      findings.push({
        code: "INVALID_NATURAL_KEY",
        block: "objects",
        objectId: label,
        field: "key",
        reason: `Object "${label}" must declare a permanent natural key (non-empty identifier string)`,
      });
    }

    // Single ownerModule
    const rawModule = typeof obj.ownerModule === "string" ? obj.ownerModule.trim() : "";
    if (
      !rawModule ||
      !SINGLE_IDENTIFIER_RE.test(rawModule) ||
      /[,;\s]/.test(rawModule)
    ) {
      findings.push({
        code: "INVALID_OWNER_MODULE",
        block: "objects",
        objectId: label,
        field: "ownerModule",
        reason: `Object "${label}" must declare a single non-empty ownerModule`,
      });
    }

    // Single ownerTable
    const rawTable = typeof obj.ownerTable === "string" ? obj.ownerTable.trim() : "";
    if (
      !rawTable ||
      !SINGLE_IDENTIFIER_RE.test(rawTable) ||
      /[,;\s]/.test(rawTable)
    ) {
      findings.push({
        code: "INVALID_OWNER_TABLE",
        block: "objects",
        objectId: label,
        field: "ownerTable",
        reason: `Object "${label}" must declare a single non-empty ownerTable`,
      });
    }

    // Explicit boolean public flag
    if (typeof obj.public !== "boolean") {
      findings.push({
        code: "INVALID_PUBLIC_FLAG",
        block: "objects",
        objectId: label,
        field: "public",
        reason: `Object "${label}" must declare an explicit boolean "public" flag`,
      });
    } else if (obj.public) {
      publicObjects++;
    } else {
      privateObjects++;
    }

    // Valid schemaType (schema.org core or ext: custom namespace)
    const classified = classifySchemaType(obj.schemaType);
    if (!classified.valid) {
      findings.push({
        code: "INVALID_SCHEMA_TYPE",
        block: "objects",
        objectId: label,
        field: "schemaType",
        reason: `Object "${label}" has invalid schemaType "${String(obj.schemaType ?? "")}" (must be a Schema.org core type or explicit "ext:<Name>" term)`,
      });
    }

    const isPublic = obj.public === true;
    const exportsPublicJsonLd = obj.exportJsonLd === true || obj.jsonLd === true;

    // Hard privacy wall: ext: term marked public or for public JSON-LD export
    if (classified.kind === "ext" && (isPublic || exportsPublicJsonLd)) {
      findings.push({
        code: "PRIVACY_LEAK",
        block: "objects",
        objectId: label,
        field: "schemaType",
        reason: `Object "${label}" uses custom namespace "${classified.canonical}" and cannot be marked public or exported in public JSON-LD`,
      });
    }

    // Private object cannot opt into public JSON-LD export
    if (!isPublic && exportsPublicJsonLd) {
      findings.push({
        code: "PRIVACY_LEAK",
        block: "objects",
        objectId: label,
        field: "exportJsonLd",
        reason: `Non-public object "${label}" cannot be marked for public JSON-LD export`,
      });
    }

    // Hard privacy wall: object identity/table/key matches internal financial/supplier/exact-stock
    if (isPublic) {
      for (const [propName, candidate] of [
        ["id", rawId],
        ["key", rawKey],
        ["ownerTable", rawTable],
      ]) {
        if (candidate && isInternalPrivacyField(candidate)) {
          findings.push({
            code: "PRIVACY_LEAK",
            block: "objects",
            objectId: label,
            field: propName,
            reason: `Public object "${label}" exposes internal financial/supplier/stock identifier "${candidate}" via ${propName}`,
          });
        }
      }
    }

    // Inline fields/columns privacy check
    if (Array.isArray(obj.fields)) {
      for (const fieldDef of obj.fields) {
        if (typeof fieldDef === "string") {
          if (isPublic && isInternalPrivacyField(fieldDef)) {
            findings.push({
              code: "PRIVACY_LEAK",
              block: "objects",
              objectId: label,
              field: fieldDef,
              reason: `Public object "${label}" exposes internal field "${fieldDef}"`,
            });
          }
          if (isPublic && fieldDef.startsWith("ext:")) {
            findings.push({
              code: "PRIVACY_LEAK",
              block: "objects",
              objectId: label,
              field: fieldDef,
              reason: `Public object "${label}" exposes custom ext: field "${fieldDef}"`,
            });
          }
        } else if (isPlainObject(fieldDef)) {
          const fname = String(fieldDef.name ?? fieldDef.key ?? fieldDef.column ?? "").trim();
          const fPublic =
            typeof fieldDef.public === "boolean" ? fieldDef.public : isPublic;
          const fExportJsonLd = fieldDef.exportJsonLd === true || fieldDef.jsonLd === true;
          const fSchemaProp =
            typeof fieldDef.schemaProperty === "string" ? fieldDef.schemaProperty.trim() : "";

          if ((fPublic || fExportJsonLd) && fname && isInternalPrivacyField(fname)) {
            findings.push({
              code: "PRIVACY_LEAK",
              block: "objects",
              objectId: label,
              field: fname,
              reason: `Public field "${fname}" on object "${label}" violates financial/supplier/exact-stock privacy wall`,
            });
          }
          if (
            (fPublic || fExportJsonLd) &&
            (fname.startsWith("ext:") || fSchemaProp.startsWith("ext:"))
          ) {
            findings.push({
              code: "PRIVACY_LEAK",
              block: "objects",
              objectId: label,
              field: fname || fSchemaProp,
              reason: `Custom ext: field "${fname || fSchemaProp}" on object "${label}" cannot be public or exported in public JSON-LD`,
            });
          }
        }
      }
    }
  }

  // Pass 2: validate object links & cross-object privacy boundaries.
  for (const obj of blocks.objects) {
    const label = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : "<unnamed>";
    const links = extractLinks(obj.links);
    for (const link of links) {
      linksChecked++;
      const targetObj = objectsById.get(link.target);
      if (!targetObj) {
        findings.push({
          code: "DANGLING_LINK",
          block: "objects",
          objectId: label,
          field: "links",
          reason: `Object "${label}" links to unknown object "${link.target}"`,
        });
      } else if (obj.public === true && link.embedPublic && targetObj.public !== true) {
        findings.push({
          code: "PRIVACY_LEAK",
          block: "objects",
          objectId: label,
          field: "links",
          reason: `Public object "${label}" embeds non-public target object "${link.target}"`,
        });
      }
    }
  }

  // Pass 3: validate attributes block.
  for (let i = 0; i < blocks.attributes.length; i++) {
    const attr = blocks.attributes[i];
    const attrName = String(attr.key ?? attr.id ?? attr.name ?? `attributes[${i}]`).trim();
    const ownerObjId =
      typeof attr.objectId === "string"
        ? attr.objectId.trim()
        : typeof attr.object === "string"
          ? attr.object.trim()
          : "";
    const targetObjId =
      typeof attr.targetObjectId === "string"
        ? attr.targetObjectId.trim()
        : typeof attr.refObjectId === "string"
          ? attr.refObjectId.trim()
          : "";

    let ownerObj = undefined;
    if (ownerObjId) {
      linksChecked++;
      ownerObj = objectsById.get(ownerObjId);
      if (!ownerObj) {
        findings.push({
          code: "DANGLING_LINK",
          block: "attributes",
          objectId: ownerObjId,
          field: attrName,
          reason: `Attribute "${attrName}" references unknown object "${ownerObjId}"`,
        });
      }
    }

    if (targetObjId) {
      linksChecked++;
      if (!objectsById.has(targetObjId)) {
        findings.push({
          code: "DANGLING_LINK",
          block: "attributes",
          objectId: targetObjId,
          field: attrName,
          reason: `Attribute "${attrName}" links to unknown target object "${targetObjId}"`,
        });
      }
    }

    const attrPublic = attr.public === true;
    const attrExportJsonLd = attr.exportJsonLd === true || attr.jsonLd === true;
    const schemaProp =
      typeof attr.schemaProperty === "string"
        ? attr.schemaProperty.trim()
        : typeof attr.schemaType === "string"
          ? attr.schemaType.trim()
          : "";
    const columnName = typeof attr.column === "string" ? attr.column.trim() : "";

    if (attrPublic || attrExportJsonLd) {
      if (
        isInternalPrivacyField(attrName) ||
        (columnName && isInternalPrivacyField(columnName))
      ) {
        findings.push({
          code: "PRIVACY_LEAK",
          block: "attributes",
          objectId: ownerObjId || undefined,
          field: attrName,
          reason: `Attribute "${attrName}" violates internal financial/supplier/exact-stock privacy wall while marked public`,
        });
      }
      if (attrName.startsWith("ext:") || schemaProp.startsWith("ext:")) {
        findings.push({
          code: "PRIVACY_LEAK",
          block: "attributes",
          objectId: ownerObjId || undefined,
          field: attrName,
          reason: `Attribute "${attrName}" uses custom ext: term "${schemaProp || attrName}" and cannot be public or exported in public JSON-LD`,
        });
      }
      if (ownerObj && ownerObj.public === false && attrExportJsonLd) {
        findings.push({
          code: "PRIVACY_LEAK",
          block: "attributes",
          objectId: ownerObjId,
          field: attrName,
          reason: `Attribute "${attrName}" on non-public object "${ownerObjId}" cannot be exported in public JSON-LD`,
        });
      }
    }
  }

  // Pass 4: validate actions block.
  for (let i = 0; i < blocks.actions.length; i++) {
    const action = blocks.actions[i];
    const actionId = String(action.id ?? action.name ?? `actions[${i}]`).trim();
    const refs = [
      ...extractObjectRefs(action.objectId),
      ...extractObjectRefs(action.target),
      ...extractObjectRefs(action.targets),
      ...extractObjectRefs(action.objects),
    ];
    for (const ref of refs) {
      linksChecked++;
      if (!objectsById.has(ref)) {
        findings.push({
          code: "DANGLING_LINK",
          block: "actions",
          objectId: ref,
          field: actionId,
          reason: `Action "${actionId}" targets unknown object "${ref}"`,
        });
      }
    }
  }

  // Pass 5: validate consumers block.
  for (let i = 0; i < blocks.consumers.length; i++) {
    const consumer = blocks.consumers[i];
    const consumerId = String(consumer.id ?? consumer.name ?? `consumers[${i}]`).trim();
    const isPublicConsumer = consumer.public === true;
    const refs = [
      ...extractObjectRefs(consumer.objects),
      ...extractObjectRefs(consumer.reads),
      ...extractObjectRefs(consumer.writes),
      ...extractObjectRefs(consumer.targets),
    ];
    for (const ref of refs) {
      linksChecked++;
      const targetObj = objectsById.get(ref);
      if (!targetObj) {
        findings.push({
          code: "DANGLING_LINK",
          block: "consumers",
          objectId: ref,
          field: consumerId,
          reason: `Consumer "${consumerId}" references unknown object "${ref}"`,
        });
      } else if (isPublicConsumer && targetObj.public !== true) {
        findings.push({
          code: "PRIVACY_LEAK",
          block: "consumers",
          objectId: ref,
          field: consumerId,
          reason: `Public consumer "${consumerId}" cannot access non-public object "${ref}"`,
        });
      }
    }
  }

  // Optional schema cross-check
  if (options.schemaTables) {
    const schemaCheck = validateAgainstSchema(registry, options.schemaTables);
    findings.push(...schemaCheck.findings);
  }

  return {
    schema: SCHEMA,
    ok: findings.length === 0,
    findings,
    stats: {
      objects: blocks.objects.length,
      attributes: blocks.attributes.length,
      actions: blocks.actions.length,
      consumers: blocks.consumers.length,
      publicObjects,
      privateObjects,
      linksChecked,
      findingsCount: findings.length,
    },
  };
}

/**
 * Cross-check an ontology registry's referenced tables and columns against an actual
 * database schema map (`{ tableName: Set<columnName> | string[] }` or `Map`).
 *
 * @param {unknown} registry
 * @param {Map<string, Set<string> | string[]> | Record<string, Set<string> | string[]>} schemaTables
 */
export function validateAgainstSchema(registry, schemaTables) {
  /** @type {Array<{ code: string, block?: string, objectId?: string, field?: string, reason: string }>} */
  const findings = [];
  let tablesChecked = 0;
  let columnsChecked = 0;

  /** @type {Map<string, Set<string>>} */
  const tableMap = new Map();
  if (schemaTables instanceof Map) {
    for (const [table, cols] of schemaTables.entries()) {
      tableMap.set(table, cols instanceof Set ? cols : new Set(Array.isArray(cols) ? cols : []));
    }
  } else if (isPlainObject(schemaTables)) {
    for (const [table, cols] of Object.entries(schemaTables)) {
      tableMap.set(table, cols instanceof Set ? cols : new Set(Array.isArray(cols) ? cols : []));
    }
  } else {
    findings.push({
      code: "INVALID_SCHEMA_MAP",
      reason: "schemaTables must be a Map or plain object mapping table names to column sets/arrays",
    });
    return {
      schema: SCHEMA,
      ok: false,
      findings,
      stats: { tablesChecked, columnsChecked, findingsCount: findings.length },
    };
  }

  if (!isPlainObject(registry)) {
    findings.push({
      code: "INVALID_REGISTRY",
      reason: "Ontology registry must be a plain object",
    });
    return {
      schema: SCHEMA,
      ok: false,
      findings,
      stats: { tablesChecked, columnsChecked, findingsCount: findings.length },
    };
  }

  const objectsParsed = normalizeRegistryBlock(registry.objects ?? [], "id");
  const attrsParsed = normalizeRegistryBlock(registry.attributes ?? [], "id");

  /** @type {Map<string, string>} */
  const objectTableById = new Map();

  for (const obj of objectsParsed.items) {
    const id = typeof obj.id === "string" ? obj.id.trim() : "<unnamed>";
    const table = typeof obj.ownerTable === "string" ? obj.ownerTable.trim() : "";
    if (!table) continue;

    objectTableById.set(id, table);
    tablesChecked++;
    const cols = tableMap.get(table);
    if (!cols) {
      findings.push({
        code: "UNKNOWN_SCHEMA_TABLE",
        block: "objects",
        objectId: id,
        field: "ownerTable",
        reason: `Object "${id}" references unknown table "${table}"`,
      });
      continue;
    }

    // Check keyColumn or natural key column(s)
    const keySpec =
      typeof obj.keyColumn === "string" && obj.keyColumn.trim()
        ? obj.keyColumn.trim()
        : typeof obj.key === "string" && obj.key.trim() && !obj.key.includes(":") && !obj.key.includes("/")
          ? obj.key.trim()
          : "";
    if (keySpec) {
      const keyCols = keySpec.split("+").map((s) => s.trim()).filter(Boolean);
      for (const col of keyCols) {
        columnsChecked++;
        if (!cols.has(col)) {
          findings.push({
            code: "UNKNOWN_SCHEMA_COLUMN",
            block: "objects",
            objectId: id,
            field: col,
            reason: `Object "${id}" key column "${col}" does not exist in table "${table}"`,
          });
        }
      }
    }

    // Check explicit columns array
    if (Array.isArray(obj.columns)) {
      for (const col of obj.columns) {
        if (typeof col !== "string" || !col.trim()) continue;
        columnsChecked++;
        if (!cols.has(col.trim())) {
          findings.push({
            code: "UNKNOWN_SCHEMA_COLUMN",
            block: "objects",
            objectId: id,
            field: col.trim(),
            reason: `Object "${id}" references unknown column "${col.trim()}" in table "${table}"`,
          });
        }
      }
    }

    // Check inline fields
    if (Array.isArray(obj.fields)) {
      for (const fieldDef of obj.fields) {
        const col =
          typeof fieldDef === "string"
            ? fieldDef.trim()
            : isPlainObject(fieldDef)
              ? String(fieldDef.column ?? fieldDef.name ?? "").trim()
              : "";
        if (!col) continue;
        columnsChecked++;
        if (!cols.has(col)) {
          findings.push({
            code: "UNKNOWN_SCHEMA_COLUMN",
            block: "objects",
            objectId: id,
            field: col,
            reason: `Object "${id}" field column "${col}" does not exist in table "${table}"`,
          });
        }
      }
    }
  }

  for (const attr of attrsParsed.items) {
    const attrName = String(attr.key ?? attr.id ?? attr.name ?? "<unnamed>").trim();
    const explicitTable =
      typeof attr.table === "string"
        ? attr.table.trim()
        : typeof attr.ownerTable === "string"
          ? attr.ownerTable.trim()
          : "";
    const ownerObjId =
      typeof attr.objectId === "string"
        ? attr.objectId.trim()
        : typeof attr.object === "string"
          ? attr.object.trim()
          : "";
    const table = explicitTable || (ownerObjId ? objectTableById.get(ownerObjId) ?? "" : "");
    const column = typeof attr.column === "string" ? attr.column.trim() : "";

    if (explicitTable) {
      tablesChecked++;
      if (!tableMap.has(explicitTable)) {
        findings.push({
          code: "UNKNOWN_SCHEMA_TABLE",
          block: "attributes",
          objectId: ownerObjId || undefined,
          field: attrName,
          reason: `Attribute "${attrName}" references unknown table "${explicitTable}"`,
        });
        continue;
      }
    }

    if (column && table) {
      const cols = tableMap.get(table);
      if (cols) {
        columnsChecked++;
        if (!cols.has(column)) {
          findings.push({
            code: "UNKNOWN_SCHEMA_COLUMN",
            block: "attributes",
            objectId: ownerObjId || undefined,
            field: column,
            reason: `Attribute "${attrName}" references unknown column "${column}" in table "${table}"`,
          });
        }
      }
    }
  }

  return {
    schema: SCHEMA,
    ok: findings.length === 0,
    findings,
    stats: {
      tablesChecked,
      columnsChecked,
      findingsCount: findings.length,
    },
  };
}

// ---------------------------------------------------------------------------
// Subsystem B: GS1 GTIN & Identifier Validator
// ---------------------------------------------------------------------------

const VALID_GTIN_LENGTHS = new Set([8, 12, 13, 14]);

/**
 * Compute the exact GS1 modulo-10 check digit for a 7, 11, 12, or 13 digit payload
 * using alternating 3/1 weights starting from the rightmost payload digit.
 *
 * @param {string} payload
 * @returns {number}
 */
export function computeGtinCheckDigit(payload) {
  if (typeof payload !== "string" || !/^\d+$/.test(payload)) {
    throw new ProductOntologyGuardError(
      "GTIN_NON_DIGITS",
      "GTIN payload must be a string of ASCII digits",
    );
  }
  if (!VALID_GTIN_LENGTHS.has(payload.length + 1)) {
    throw new ProductOntologyGuardError(
      "GTIN_INVALID_LENGTH",
      `GTIN payload must be 7, 11, 12, or 13 digits (got ${payload.length})`,
    );
  }
  let sum = 0;
  for (let i = payload.length - 1, posFromRight = 0; i >= 0; i--, posFromRight++) {
    const digit = payload.charCodeAt(i) - 48;
    const weight = posFromRight % 2 === 0 ? 3 : 1;
    sum += digit * weight;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Determine if a 2-digit GS1 prefix is restricted / in-store / coupon (`02`, `04`, `20`-`29`).
 * @param {string} prefix2
 * @returns {boolean}
 */
function isRestrictedGs1Prefix2(prefix2) {
  if (prefix2 === "02" || prefix2 === "04") return true;
  if (prefix2.length === 2 && prefix2[0] === "2" && prefix2[1] >= "0" && prefix2[1] <= "9") {
    return true;
  }
  return false;
}

/**
 * Check if a valid-length numeric GTIN uses a restricted GS1 prefix (`02`, `04`, `20`-`29`).
 * @param {string} code
 * @returns {string | null} matched restricted prefix or null
 */
function findRestrictedGtinPrefix(code) {
  if (code.length === 14) {
    // Digit 0 is packaging indicator; digits 1..13 are the GTIN-13 core.
    const corePrefix = code.slice(1, 3);
    return isRestrictedGs1Prefix2(corePrefix) ? corePrefix : null;
  }
  if (code.length === 12) {
    // Check both raw 2-digit prefix and the GTIN-13 zero-padded prefix (UPC-A 2xxx -> 02, 4xxx -> 04).
    const rawPrefix = code.slice(0, 2);
    if (isRestrictedGs1Prefix2(rawPrefix)) return rawPrefix;
    const paddedPrefix = `0${code[0]}`;
    if (isRestrictedGs1Prefix2(paddedPrefix)) return paddedPrefix;
    return null;
  }
  // GTIN-8 and GTIN-13
  const prefix2 = code.slice(0, 2);
  return isRestrictedGs1Prefix2(prefix2) ? prefix2 : null;
}

/**
 * Validate a GS1 GTIN-8, GTIN-12, GTIN-13, or GTIN-14 code.
 *
 * @param {unknown} rawCode
 */
export function validateGtin(rawCode) {
  /** @type {Array<{ code: string, reason: string }>} */
  const findings = [];
  if (typeof rawCode !== "string") {
    findings.push({
      code: "GTIN_INVALID_TYPE",
      reason: "GTIN must be a numeric string",
    });
    return {
      ok: false,
      code: "",
      format: null,
      gtin14: null,
      checkDigit: null,
      expectedCheckDigit: null,
      findings,
    };
  }

  const code = rawCode;
  if (!/^\d+$/.test(code)) {
    findings.push({
      code: "GTIN_NON_DIGITS",
      reason: `GTIN "${code}" must contain only ASCII digits (0-9)`,
    });
    return {
      ok: false,
      code,
      format: null,
      gtin14: null,
      checkDigit: null,
      expectedCheckDigit: null,
      findings,
    };
  }

  if (!VALID_GTIN_LENGTHS.has(code.length)) {
    findings.push({
      code: "GTIN_INVALID_LENGTH",
      reason: `GTIN must be exactly 8, 12, 13, or 14 digits (got ${code.length})`,
    });
    return {
      ok: false,
      code,
      format: null,
      gtin14: null,
      checkDigit: null,
      expectedCheckDigit: null,
      findings,
    };
  }

  const format = /** @type {"GTIN-8" | "GTIN-12" | "GTIN-13" | "GTIN-14"} */ (
    `GTIN-${code.length}`
  );
  const payload = code.slice(0, -1);
  const actualCheckDigit = code.charCodeAt(code.length - 1) - 48;
  const expectedCheckDigit = computeGtinCheckDigit(payload);

  if (actualCheckDigit !== expectedCheckDigit) {
    findings.push({
      code: "GTIN_CHECK_DIGIT_INVALID",
      reason: `Invalid GS1 check digit for ${format} "${code}": expected ${expectedCheckDigit}, got ${actualCheckDigit}`,
    });
  }

  const restrictedPrefix = findRestrictedGtinPrefix(code);
  if (restrictedPrefix) {
    findings.push({
      code: "GTIN_RESTRICTED_PREFIX",
      reason: `GTIN "${code}" uses GS1 restricted/in-store/coupon prefix "${restrictedPrefix}"`,
    });
  }

  const ok = findings.length === 0;
  return {
    ok,
    code,
    format,
    gtin14: ok ? code.padStart(14, "0") : null,
    checkDigit: actualCheckDigit,
    expectedCheckDigit,
    findings,
  };
}

/**
 * Validate product identifiers (`sku`, `mpn`, `brand`, `gtin`, `isSoleManufacturer`).
 *
 * @param {{ sku?: unknown, mpn?: unknown, brand?: unknown, gtin?: unknown, isSoleManufacturer?: unknown }} item
 * @param {{ seenSkus?: Set<string> | Iterable<string> }} [options]
 */
export function validateIdentifiers(item, options = {}) {
  /** @type {Array<{ code: string, field?: string, reason: string }>} */
  const findings = [];

  if (!isPlainObject(item)) {
    findings.push({
      code: "INVALID_IDENTIFIER_ITEM",
      reason: "Identifier input must be a plain object",
    });
    return { ok: false, sku: null, gtin: null, findings };
  }

  const rawSku = typeof item.sku === "string" ? item.sku.trim() : "";
  if (!rawSku) {
    findings.push({
      code: "MISSING_SKU",
      field: "sku",
      reason: "Product must have a non-empty SKU",
    });
  } else if (options.seenSkus) {
    const seen = options.seenSkus instanceof Set ? options.seenSkus : new Set(options.seenSkus);
    const normalizedSeen = new Set([...seen].map((s) => String(s).trim().toLowerCase()));
    if (normalizedSeen.has(rawSku.toLowerCase())) {
      findings.push({
        code: "DUPLICATE_SKU",
        field: "sku",
        reason: `SKU "${rawSku}" is not unique`,
      });
    }
  }

  if (item.brand !== undefined && item.brand !== null) {
    if (typeof item.brand !== "string" || !item.brand.trim()) {
      findings.push({
        code: "INVALID_BRAND",
        field: "brand",
        reason: "Brand must be a non-empty string when provided",
      });
    }
  }

  if (item.mpn !== undefined && item.mpn !== null && item.mpn !== "") {
    if (typeof item.mpn !== "string" || !item.mpn.trim()) {
      findings.push({
        code: "INVALID_MPN",
        field: "mpn",
        reason: "MPN must be a non-empty string when provided",
      });
    } else if (rawSku) {
      const normMpn = item.mpn.trim().toLowerCase();
      const normSku = rawSku.toLowerCase();
      if (normMpn === normSku && item.isSoleManufacturer !== true) {
        findings.push({
          code: "MPN_EQUALS_SKU",
          field: "mpn",
          reason: `MPN "${item.mpn.trim()}" must not equal internal SKU "${rawSku}" unless isSoleManufacturer is true`,
        });
      }
    }
  }

  let gtinResult = null;
  if (item.gtin !== undefined && item.gtin !== null && item.gtin !== "") {
    gtinResult = validateGtin(item.gtin);
    for (const f of gtinResult.findings) {
      findings.push({ code: f.code, field: "gtin", reason: f.reason });
    }
  }

  return {
    ok: findings.length === 0,
    sku: rawSku || null,
    gtin: gtinResult,
    findings,
  };
}

// ---------------------------------------------------------------------------
// Subsystem C: UN/CEFACT Rec. 20 Unit Validator & Normalizer
// ---------------------------------------------------------------------------

/**
 * Canonical UN/CEFACT Recommendation 20 commerce units with deterministic
 * base conversion factors (or affine conversion for temperature).
 */
export const UNCEFACT_UNITS = Object.freeze({
  // Power (base: WTT)
  WTT: Object.freeze({
    code: "WTT",
    name: "watt",
    dimension: "power",
    symbol: "W",
    aliases: Object.freeze(["W", "watt", "watts"]),
    factor: 1,
  }),
  KWT: Object.freeze({
    code: "KWT",
    name: "kilowatt",
    dimension: "power",
    symbol: "kW",
    aliases: Object.freeze(["kW", "kilowatt", "kilowatts"]),
    factor: 1000,
  }),

  // Voltage (base: VLT)
  VLT: Object.freeze({
    code: "VLT",
    name: "volt",
    dimension: "voltage",
    symbol: "V",
    aliases: Object.freeze(["V", "volt", "volts"]),
    factor: 1,
  }),

  // Volume (base: LTR)
  LTR: Object.freeze({
    code: "LTR",
    name: "litre",
    dimension: "volume",
    symbol: "L",
    aliases: Object.freeze(["L", "l", "liter", "liters", "litre", "litres"]),
    factor: 1,
  }),
  MLT: Object.freeze({
    code: "MLT",
    name: "millilitre",
    dimension: "volume",
    symbol: "mL",
    aliases: Object.freeze(["mL", "ml", "milliliter", "milliliters", "millilitre", "millilitres"]),
    factor: 0.001,
  }),

  // Length (base: MTR)
  MTR: Object.freeze({
    code: "MTR",
    name: "metre",
    dimension: "length",
    symbol: "m",
    aliases: Object.freeze(["m", "meter", "meters", "metre", "metres"]),
    factor: 1,
  }),
  CMT: Object.freeze({
    code: "CMT",
    name: "centimetre",
    dimension: "length",
    symbol: "cm",
    aliases: Object.freeze(["cm", "centimeter", "centimeters", "centimetre", "centimetres"]),
    factor: 0.01,
  }),
  MMT: Object.freeze({
    code: "MMT",
    name: "millimetre",
    dimension: "length",
    symbol: "mm",
    aliases: Object.freeze(["mm", "millimeter", "millimeters", "millimetre", "millimetres"]),
    factor: 0.001,
  }),

  // Mass (base: KGM)
  KGM: Object.freeze({
    code: "KGM",
    name: "kilogram",
    dimension: "mass",
    symbol: "kg",
    aliases: Object.freeze(["kg", "kilogram", "kilograms"]),
    factor: 1,
  }),
  GRM: Object.freeze({
    code: "GRM",
    name: "gram",
    dimension: "mass",
    symbol: "g",
    aliases: Object.freeze(["g", "gram", "grams"]),
    factor: 0.001,
  }),

  // Rotational speed (base: RPM)
  RPM: Object.freeze({
    code: "RPM",
    name: "revolutions per minute",
    dimension: "rotational_speed",
    symbol: "rpm",
    aliases: Object.freeze(["rpm", "r/min"]),
    factor: 1,
  }),

  // Temperature (base: CEL)
  CEL: Object.freeze({
    code: "CEL",
    name: "degree Celsius",
    dimension: "temperature",
    symbol: "°C",
    aliases: Object.freeze(["°C", "degC", "celsius", "C"]),
    factor: 1,
    offset: 0,
  }),

  // Time (base: HUR)
  DAY: Object.freeze({
    code: "DAY",
    name: "day",
    dimension: "time",
    symbol: "d",
    aliases: Object.freeze(["day", "days", "d"]),
    factor: 24,
  }),
  HUR: Object.freeze({
    code: "HUR",
    name: "hour",
    dimension: "time",
    symbol: "h",
    aliases: Object.freeze(["h", "hr", "hrs", "hour", "hours"]),
    factor: 1,
  }),

  // Count (base: PCE)
  PCE: Object.freeze({
    code: "PCE",
    name: "piece",
    dimension: "count",
    symbol: "pcs",
    aliases: Object.freeze(["EA", "ea", "pc", "pcs", "piece", "pieces", "each"]),
    factor: 1,
  }),

  // Pressure (base: BAR)
  BAR: Object.freeze({
    code: "BAR",
    name: "bar",
    dimension: "pressure",
    symbol: "bar",
    aliases: Object.freeze(["bar", "bars"]),
    factor: 1,
  }),

  // Frequency (base: HTZ)
  HTZ: Object.freeze({
    code: "HTZ",
    name: "hertz",
    dimension: "frequency",
    symbol: "Hz",
    aliases: Object.freeze(["HZ", "Hz", "hz", "hertz"]),
    factor: 1,
  }),

  // Electric current (base: AMP)
  AMP: Object.freeze({
    code: "AMP",
    name: "ampere",
    dimension: "current",
    symbol: "A",
    aliases: Object.freeze(["A", "amp", "amps", "ampere", "amperes"]),
    factor: 1,
  }),

  // Electrical resistance (base: OHM)
  OHM: Object.freeze({
    code: "OHM",
    name: "ohm",
    dimension: "resistance",
    symbol: "Ω",
    aliases: Object.freeze(["Ω", "ohm", "ohms"]),
    factor: 1,
  }),
});

/** @type {Map<string, keyof typeof UNCEFACT_UNITS>} */
const UNIT_EXACT_INDEX = new Map();
/** @type {Map<string, keyof typeof UNCEFACT_UNITS>} */
const UNIT_LOWER_INDEX = new Map();

for (const [code, def] of Object.entries(UNCEFACT_UNITS)) {
  const typedCode = /** @type {keyof typeof UNCEFACT_UNITS} */ (code);
  UNIT_EXACT_INDEX.set(code, typedCode);
  UNIT_LOWER_INDEX.set(code.toLowerCase(), typedCode);
  UNIT_EXACT_INDEX.set(def.symbol, typedCode);
  UNIT_LOWER_INDEX.set(def.symbol.toLowerCase(), typedCode);
  for (const alias of def.aliases) {
    UNIT_EXACT_INDEX.set(alias, typedCode);
    if (!UNIT_LOWER_INDEX.has(alias.toLowerCase())) {
      UNIT_LOWER_INDEX.set(alias.toLowerCase(), typedCode);
    }
  }
}

/**
 * Resolve a canonical UN/CEFACT Rec. 20 unitCode from a code or symbol alias.
 * Exact case matches win first (e.g., `mL` vs `L`, `kW` vs `W`), then case-insensitive.
 *
 * @param {unknown} rawUnit
 * @returns {keyof typeof UNCEFACT_UNITS | null}
 */
export function resolveUnitCode(rawUnit) {
  if (typeof rawUnit !== "string") return null;
  const trimmed = rawUnit.trim();
  if (!trimmed) return null;
  return UNIT_EXACT_INDEX.get(trimmed) ?? UNIT_LOWER_INDEX.get(trimmed.toLowerCase()) ?? null;
}

/**
 * Check whether a string is an exact canonical UN/CEFACT unitCode in `UNCEFACT_UNITS`.
 * @param {unknown} code
 * @returns {boolean}
 */
export function isValidUncefactUnit(code) {
  return typeof code === "string" && Object.prototype.hasOwnProperty.call(UNCEFACT_UNITS, code);
}

/**
 * Strip IEEE-754 binary floating-point rounding dust while preserving exact decimals.
 * @param {number} n
 * @returns {number}
 */
function cleanFloat(n) {
  if (Object.is(n, -0) || n === 0) return 0;
  return Number(n.toPrecision(12));
}

/**
 * Validate and deterministically normalize a numeric specification value from `unit`
 * into `targetUnit` (or its canonical UN/CEFACT `unitCode` when `targetUnit` is omitted).
 *
 * @param {unknown} value
 * @param {unknown} unit
 * @param {unknown} [targetUnit]
 */
export function normalizeSpecValue(value, unit, targetUnit) {
  /** @type {Array<{ code: string, reason: string }>} */
  const findings = [];

  if (typeof value !== "number" || !Number.isFinite(value)) {
    findings.push({
      code: "INVALID_SPEC_VALUE",
      reason: `Specification value must be a finite number (got ${String(value)})`,
    });
    return {
      ok: false,
      value: null,
      unitCode: null,
      sourceUnitCode: null,
      dimension: null,
      findings,
    };
  }

  const srcCode = resolveUnitCode(unit);
  if (!srcCode) {
    findings.push({
      code: "UNKNOWN_UNIT",
      reason: `Unknown or unsupported unit "${String(unit ?? "")}"`,
    });
    return {
      ok: false,
      value: null,
      unitCode: null,
      sourceUnitCode: null,
      dimension: null,
      findings,
    };
  }

  const srcDef = UNCEFACT_UNITS[srcCode];
  let dstCode = srcCode;
  if (targetUnit !== undefined && targetUnit !== null && targetUnit !== "") {
    const resolvedTarget = resolveUnitCode(targetUnit);
    if (!resolvedTarget) {
      findings.push({
        code: "UNKNOWN_TARGET_UNIT",
        reason: `Unknown or unsupported target unit "${String(targetUnit)}"`,
      });
      return {
        ok: false,
        value: null,
        unitCode: null,
        sourceUnitCode: srcCode,
        dimension: srcDef.dimension,
        findings,
      };
    }
    dstCode = resolvedTarget;
  }

  const dstDef = UNCEFACT_UNITS[dstCode];
  if (srcDef.dimension !== dstDef.dimension) {
    findings.push({
      code: "INCOMPATIBLE_UNIT_DIMENSION",
      reason: `Cannot convert "${srcCode}" (${srcDef.dimension}) to "${dstCode}" (${dstDef.dimension})`,
    });
    return {
      ok: false,
      value: null,
      unitCode: null,
      sourceUnitCode: srcCode,
      dimension: srcDef.dimension,
      findings,
    };
  }

  const converted =
    srcCode === dstCode ? cleanFloat(value) : cleanFloat((value * srcDef.factor) / dstDef.factor);

  return {
    ok: true,
    value: converted,
    unitCode: dstCode,
    sourceUnitCode: srcCode,
    dimension: dstDef.dimension,
    findings,
  };
}

// ---------------------------------------------------------------------------
// Subsystem D: Spec Enrichment Write-Door Guard
// ---------------------------------------------------------------------------

/**
 * Recursively scan a patch value object for any forbidden financial/inventory/supplier keys.
 * @param {unknown} val
 * @param {string} prefix
 * @param {WeakSet<object>} seen
 * @returns {string | null}
 */
function findNestedFinancialKey(val, prefix, seen = new WeakSet()) {
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      const hit = findNestedFinancialKey(val[i], `${prefix}[${i}]`, seen);
      if (hit) return hit;
    }
    return null;
  }
  if (!isPlainObject(val)) return null;
  if (seen.has(val)) return null;
  seen.add(val);
  for (const [k, v] of Object.entries(val)) {
    if (isFinancialWriteWallField(k)) return `${prefix}.${k}`;
    const nested = findNestedFinancialKey(v, `${prefix}.${k}`, seen);
    if (nested) return nested;
  }
  return null;
}

/**
 * Validate a spec enrichment patch against:
 *  - Hard financial/pricing/inventory/supplier wall (unconditional, ignores all scopes)
 *  - Human-edit immutability (never overwrites `sourceKind === 'human'` without `'overwrite_human'` scope)
 *  - Schema & closed-vocabulary enforcement (rejects unknown keys, wrong types, out-of-vocab values)
 *  - Per-field provenance tagging (`{ sourceKind, actor, at, batchId }`)
 *  - Atomic mode (default `true`): any hard error fails the entire patch with empty `accepted`.
 *
 * @param {unknown} patch
 * @param {Record<string, { value?: unknown, sourceKind?: string, actor?: string, at?: string, batchId?: string | null, unitCode?: string }>} [existingFields]
 * @param {{
 *   scopes?: string[],
 *   schema?: Record<string, { type?: string, unitCode?: string, allowedValues?: unknown[], enum?: unknown[], min?: number, max?: number }>,
 *   atomic?: boolean,
 *   provenance?: { sourceKind?: string, actor?: string, at?: string, batchId?: string | null },
 *   sourceKind?: string,
 *   actor?: string,
 *   at?: string,
 *   batchId?: string | null,
 * }} [options]
 */
export function validateSpecPatch(patch, existingFields = {}, options = {}) {
  const atomic = options.atomic !== false;
  const scopes = new Set(Array.isArray(options.scopes) ? options.scopes.map(String) : []);
  const canOverwriteHuman = scopes.has("overwrite_human");
  const schema = isPlainObject(options.schema) ? options.schema : null;

  const provInput = isPlainObject(options.provenance) ? options.provenance : {};
  const provenance = {
    sourceKind: String(provInput.sourceKind ?? options.sourceKind ?? "enrichment"),
    actor: String(provInput.actor ?? options.actor ?? "enrichment-worker"),
    at: String(provInput.at ?? options.at ?? new Date().toISOString()),
    batchId:
      provInput.batchId !== undefined
        ? provInput.batchId === null
          ? null
          : String(provInput.batchId)
        : options.batchId !== undefined
          ? options.batchId === null
            ? null
            : String(options.batchId)
          : null,
  };

  /** @type {Record<string, { value: unknown, unitCode?: string, provenance: { sourceKind: string, actor: string, at: string, batchId: string | null } }>} */
  const accepted = {};
  /** @type {Array<{ field: string, reason: string, existingValue?: unknown, proposedValue?: unknown }>} */
  const skippedHuman = [];
  /** @type {Array<{ code: string, field: string, reason: string }>} */
  const rejected = [];

  if (!isPlainObject(patch)) {
    rejected.push({
      code: "INVALID_PATCH",
      field: "$root",
      reason: "Spec patch must be a plain object mapping attribute keys to values",
    });
    return { schema: SCHEMA, ok: false, atomic, accepted, skippedHuman, rejected };
  }

  const existingMap = isPlainObject(existingFields) ? existingFields : {};

  for (const [key, rawEntry] of Object.entries(patch)) {
    if (DANGEROUS_KEYS.has(key)) {
      rejected.push({
        code: "INVALID_ATTRIBUTE_KEY",
        field: key,
        reason: `Disallowed prototype key "${key}" in spec patch`,
      });
      continue;
    }

    // 1. Unconditional hard financial / pricing / stock / supplier wall (ignores scopes!)
    if (isFinancialWriteWallField(key)) {
      rejected.push({
        code: "FINANCIAL_WALL_VIOLATION",
        field: key,
        reason: `Field "${key}" is blocked by the unconditional financial/inventory/supplier write wall`,
      });
      continue;
    }

    const nestedHit = findNestedFinancialKey(rawEntry, key);
    if (nestedHit) {
      rejected.push({
        code: "FINANCIAL_WALL_VIOLATION",
        field: nestedHit,
        reason: `Nested field "${nestedHit}" is blocked by the unconditional financial/inventory/supplier write wall`,
      });
      continue;
    }

    // 2. Human-edit immutability
    const existing = Object.prototype.hasOwnProperty.call(existingMap, key)
      ? existingMap[key]
      : undefined;
    if (isPlainObject(existing) && existing.sourceKind === "human" && !canOverwriteHuman) {
      skippedHuman.push({
        field: key,
        reason: `Field "${key}" was authored by a human and cannot be overwritten without "overwrite_human" scope`,
        existingValue: existing.value,
        proposedValue:
          isPlainObject(rawEntry) && Object.prototype.hasOwnProperty.call(rawEntry, "value")
            ? rawEntry.value
            : rawEntry,
      });
      continue;
    }

    // Unwrap structured `{ value, unit | unitCode }` entries if present
    let candidateValue = rawEntry;
    /** @type {string | undefined} */
    let candidateUnit = undefined;
    if (
      isPlainObject(rawEntry) &&
      Object.prototype.hasOwnProperty.call(rawEntry, "value")
    ) {
      candidateValue = rawEntry.value;
      if (typeof rawEntry.unitCode === "string") {
        candidateUnit = rawEntry.unitCode;
      } else if (typeof rawEntry.unit === "string") {
        candidateUnit = rawEntry.unit;
      }
    }

    // 3. Schema & closed-vocabulary enforcement
    /** @type {string | undefined} */
    let resolvedUnitCode = undefined;

    if (schema) {
      if (!Object.prototype.hasOwnProperty.call(schema, key)) {
        rejected.push({
          code: "UNKNOWN_ATTRIBUTE",
          field: key,
          reason: `Attribute "${key}" is not declared in the product spec schema`,
        });
        continue;
      }
      const fieldSpec = schema[key];
      const expectedType = fieldSpec?.type;

      if (expectedType === "number") {
        if (typeof candidateValue !== "number" || !Number.isFinite(candidateValue)) {
          rejected.push({
            code: "TYPE_MISMATCH",
            field: key,
            reason: `Attribute "${key}" expects a finite number`,
          });
          continue;
        }
        if (fieldSpec.unitCode || candidateUnit) {
          const unitToUse = candidateUnit ?? fieldSpec.unitCode;
          const norm = normalizeSpecValue(candidateValue, unitToUse, fieldSpec.unitCode);
          if (!norm.ok) {
            rejected.push({
              code: norm.findings[0]?.code ?? "INVALID_UNIT",
              field: key,
              reason: norm.findings[0]?.reason ?? `Invalid unit for "${key}"`,
            });
            continue;
          }
          candidateValue = norm.value;
          resolvedUnitCode = norm.unitCode ?? undefined;
        }
        if (
          typeof fieldSpec.min === "number" &&
          /** @type {number} */ (candidateValue) < fieldSpec.min
        ) {
          rejected.push({
            code: "OUT_OF_RANGE",
            field: key,
            reason: `Attribute "${key}" value ${candidateValue} is below minimum ${fieldSpec.min}`,
          });
          continue;
        }
        if (
          typeof fieldSpec.max === "number" &&
          /** @type {number} */ (candidateValue) > fieldSpec.max
        ) {
          rejected.push({
            code: "OUT_OF_RANGE",
            field: key,
            reason: `Attribute "${key}" value ${candidateValue} exceeds maximum ${fieldSpec.max}`,
          });
          continue;
        }
      } else if (expectedType === "string") {
        if (typeof candidateValue !== "string" || !candidateValue.trim()) {
          rejected.push({
            code: "TYPE_MISMATCH",
            field: key,
            reason: `Attribute "${key}" expects a non-empty string`,
          });
          continue;
        }
      } else if (expectedType === "boolean") {
        if (typeof candidateValue !== "boolean") {
          rejected.push({
            code: "TYPE_MISMATCH",
            field: key,
            reason: `Attribute "${key}" expects a boolean`,
          });
          continue;
        }
      } else if (expectedType === "string[]") {
        if (
          !Array.isArray(candidateValue) ||
          candidateValue.some((item) => typeof item !== "string" || !item.trim())
        ) {
          rejected.push({
            code: "TYPE_MISMATCH",
            field: key,
            reason: `Attribute "${key}" expects an array of non-empty strings`,
          });
          continue;
        }
      }

      const vocab = Array.isArray(fieldSpec?.allowedValues)
        ? fieldSpec.allowedValues
        : Array.isArray(fieldSpec?.enum)
          ? fieldSpec.enum
          : null;
      if (vocab) {
        if (Array.isArray(candidateValue)) {
          const invalidItem = candidateValue.find((item) => !vocab.includes(item));
          if (invalidItem !== undefined) {
            rejected.push({
              code: "INVALID_VOCABULARY_VALUE",
              field: key,
              reason: `Attribute "${key}" contains out-of-vocabulary value "${String(invalidItem)}"`,
            });
            continue;
          }
        } else if (!vocab.includes(candidateValue)) {
          rejected.push({
            code: "INVALID_VOCABULARY_VALUE",
            field: key,
            reason: `Attribute "${key}" value "${String(candidateValue)}" is not in allowed vocabulary`,
          });
          continue;
        }
      }
    } else if (candidateUnit !== undefined && typeof candidateValue === "number") {
      const norm = normalizeSpecValue(candidateValue, candidateUnit);
      if (!norm.ok) {
        rejected.push({
          code: norm.findings[0]?.code ?? "INVALID_UNIT",
          field: key,
          reason: norm.findings[0]?.reason ?? `Invalid unit for "${key}"`,
        });
        continue;
      }
      candidateValue = norm.value;
      resolvedUnitCode = norm.unitCode ?? undefined;
    }

    // 4. Attach per-field provenance
    accepted[key] = {
      value: candidateValue,
      ...(resolvedUnitCode ? { unitCode: resolvedUnitCode } : {}),
      provenance: { ...provenance },
    };
  }

  const ok = rejected.length === 0;
  return {
    schema: SCHEMA,
    ok,
    atomic,
    accepted: atomic && !ok ? {} : accepted,
    skippedHuman,
    rejected,
  };
}

// ---------------------------------------------------------------------------
// Subsystem E: External Data-Source License & Media Token Hygiene
// ---------------------------------------------------------------------------

export const DEFAULT_RESTRICTED_SOURCES = Object.freeze([
  "icecat",
  "gfk",
  "nielsen",
  "licensed_feed",
]);

/**
 * Check if a source name matches any restricted data source (case-insensitive,
 * matching exact name or `<source><sep>...`).
 * @param {string} source
 * @param {Set<string>} restrictedSet
 * @returns {boolean}
 */
function isRestrictedSourceName(source, restrictedSet) {
  const norm = source.trim().toLowerCase();
  if (!norm) return false;
  if (restrictedSet.has(norm)) return true;
  for (const restricted of restrictedSet) {
    if (
      norm.startsWith(`${restricted}:`) ||
      norm.startsWith(`${restricted}-`) ||
      norm.startsWith(`${restricted}_`) ||
      norm.startsWith(`${restricted}/`) ||
      norm.startsWith(`${restricted} `)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Filter product specifications before sending them to an LLM, stripping any spec
 * tagged `licenseRestricted: true` or coming from a license-restricted data feed,
 * and collecting required attributions from remaining allowed specs.
 *
 * Supports both arrays of spec objects and keyed spec records.
 *
 * @param {unknown} specs
 * @param {{ restrictedSources?: string[] }} [options]
 */
export function filterSpecsForLlm(specs, options = {}) {
  const rawSources = Array.isArray(options.restrictedSources)
    ? options.restrictedSources
    : DEFAULT_RESTRICTED_SOURCES;
  const restrictedSet = new Set(
    rawSources.map((s) => String(s).trim().toLowerCase()).filter(Boolean),
  );

  /** @type {Array<{ key: string, source: string | null, reason: string }>} */
  const stripped = [];
  /** @type {Set<string>} */
  const attributionSet = new Set();

  /**
   * @param {string} key
   * @param {unknown} entry
   */
  function evaluate(key, entry) {
    if (!isPlainObject(entry)) {
      return { allow: true };
    }
    const source = typeof entry.source === "string" ? entry.source.trim() : null;
    if (entry.licenseRestricted === true) {
      stripped.push({
        key,
        source,
        reason: `Spec "${key}" is marked licenseRestricted=true and stripped from LLM input`,
      });
      return { allow: false };
    }
    if (source && isRestrictedSourceName(source, restrictedSet)) {
      stripped.push({
        key,
        source,
        reason: `Spec "${key}" originates from license-restricted source "${source}" and is stripped from LLM input`,
      });
      return { allow: false };
    }
    const attribution =
      typeof entry.attribution === "string"
        ? entry.attribution.trim()
        : typeof entry.requiredAttribution === "string"
          ? entry.requiredAttribution.trim()
          : "";
    if (attribution) {
      attributionSet.add(attribution);
    }
    return { allow: true };
  }

  if (Array.isArray(specs)) {
    const allowed = [];
    for (let i = 0; i < specs.length; i++) {
      const entry = specs[i];
      const key =
        isPlainObject(entry) && typeof (entry.key ?? entry.name) === "string"
          ? String(entry.key ?? entry.name)
          : `[${i}]`;
      if (evaluate(key, entry).allow) {
        allowed.push(entry);
      }
    }
    return {
      allowed,
      stripped,
      requiredAttributions: [...attributionSet].sort(cmp),
    };
  }

  if (isPlainObject(specs)) {
    /** @type {Record<string, unknown>} */
    const allowed = {};
    for (const [key, entry] of Object.entries(specs)) {
      if (evaluate(key, entry).allow) {
        allowed[key] = entry;
      }
    }
    return {
      allowed,
      stripped,
      requiredAttributions: [...attributionSet].sort(cmp),
    };
  }

  return {
    allowed: [],
    stripped,
    requiredAttributions: [],
  };
}

export const SENSITIVE_MEDIA_QUERY_PARAMS = Object.freeze([
  "token",
  "access_token",
  "api_key",
  "apikey",
  "sig",
  "signature",
  "auth",
  "x-amz-signature",
  "x-amz-credential",
  "x-amz-security-token",
  "x-goog-signature",
  "x-goog-credential",
  "auth_token",
  "api_token",
  "session_token",
  "refresh_token",
  "id_token",
  "secret",
  "client_secret",
  "authorization",
  "bearer",
  "jwt",
  "credential",
  "credentials",
  "x-api-key",
]);

const SENSITIVE_PARAM_SET = new Set(SENSITIVE_MEDIA_QUERY_PARAMS);
const URL_IN_TEXT_RE = /https?:\/\/[^\s"'<>`()[\]{}]+/gi;

/**
 * Scrub a single URL string, removing any tokenized vendor query or fragment parameters.
 * @param {string} rawUrl
 * @returns {{ changed: boolean, sanitizedUrl: string, strippedParams: string[] }}
 */
function scrubSingleUrl(rawUrl) {
  // Trim common trailing sentence punctuation that is not part of the URL
  let core = rawUrl;
  let trailing = "";
  while (core.length > 0 && /[.,;:!?]$/.test(core)) {
    trailing = core[core.length - 1] + trailing;
    core = core.slice(0, -1);
  }

  let parsed;
  try {
    parsed = new URL(core);
  } catch {
    return { changed: false, sanitizedUrl: rawUrl, strippedParams: [] };
  }

  /** @type {string[]} */
  const strippedParams = [];
  const keysToDelete = [];
  for (const key of parsed.searchParams.keys()) {
    if (SENSITIVE_PARAM_SET.has(key.toLowerCase())) {
      keysToDelete.push(key);
      if (!strippedParams.includes(key)) {
        strippedParams.push(key);
      }
    }
  }
  for (const key of keysToDelete) {
    parsed.searchParams.delete(key);
  }

  // Also check hash fragments formatted as key=value pairs (e.g., #access_token=...)
  if (parsed.hash && parsed.hash.length > 1 && parsed.hash.includes("=")) {
    const hashParams = new URLSearchParams(parsed.hash.slice(1));
    const hashDelete = [];
    for (const key of hashParams.keys()) {
      if (SENSITIVE_PARAM_SET.has(key.toLowerCase())) {
        hashDelete.push(key);
        if (!strippedParams.includes(key)) {
          strippedParams.push(key);
        }
      }
    }
    if (hashDelete.length > 0) {
      for (const key of hashDelete) {
        hashParams.delete(key);
      }
      const nextHash = hashParams.toString();
      parsed.hash = nextHash ? `#${nextHash}` : "";
    }
  }

  if (strippedParams.length === 0) {
    return { changed: false, sanitizedUrl: rawUrl, strippedParams: [] };
  }

  return {
    changed: true,
    sanitizedUrl: `${parsed.toString()}${trailing}`,
    strippedParams: strippedParams.sort(cmp),
  };
}

/**
 * Detect and strip tokenized vendor query parameters from a URL string, HTML/text
 * containing URLs, or recursively across arrays/objects.
 *
 * @template T
 * @param {T} input
 * @returns {{
 *   ok: boolean,
 *   clean: boolean,
 *   scrubbed: T,
 *   findings: Array<{ code: "TOKENIZED_MEDIA_URL", path?: string, strippedParams: string[], sanitizedUrl: string, reason: string }>
 * }}
 */
export function scrubTokenizedMediaUrls(input) {
  /** @type {Array<{ code: "TOKENIZED_MEDIA_URL", path?: string, strippedParams: string[], sanitizedUrl: string, reason: string }>} */
  const findings = [];
  const seen = new WeakSet();

  /**
   * @param {string} text
   * @param {string | undefined} path
   * @returns {string}
   */
  function scrubString(text, path) {
    return text.replace(URL_IN_TEXT_RE, (match) => {
      const res = scrubSingleUrl(match);
      if (res.changed) {
        findings.push({
          code: "TOKENIZED_MEDIA_URL",
          ...(path ? { path } : {}),
          strippedParams: res.strippedParams,
          sanitizedUrl: res.sanitizedUrl,
          reason: `Stripped tokenized media query parameter(s) [${res.strippedParams.join(", ")}] from URL`,
        });
        return res.sanitizedUrl;
      }
      return match;
    });
  }

  /**
   * @param {unknown} node
   * @param {string | undefined} path
   * @returns {unknown}
   */
  function walk(node, path) {
    if (typeof node === "string") {
      return scrubString(node, path);
    }
    if (Array.isArray(node)) {
      if (seen.has(node)) return node;
      seen.add(node);
      return node.map((item, i) => walk(item, `${path ?? "$"}[${i}]`));
    }
    if (isPlainObject(node)) {
      if (seen.has(node)) return node;
      seen.add(node);
      /** @type {Record<string, unknown>} */
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        out[k] = walk(v, path ? `${path}.${k}` : k);
      }
      return out;
    }
    return node;
  }

  const scrubbed = /** @type {T} */ (walk(input, undefined));
  const clean = findings.length === 0;
  return { ok: clean, clean, scrubbed, findings };
}

// ---------------------------------------------------------------------------
// Subsystem F: Public JSON-LD Builder Guard
// ---------------------------------------------------------------------------

const GTIN_PROP_LENGTH = new Map([
  ["gtin8", 8],
  ["gtin12", 12],
  ["gtin13", 13],
  ["gtin14", 14],
]);

/**
 * Audit a public `Product` or `ProductGroup` JSON-LD payload to ensure:
 *  - Zero `ext:` custom keys, types, or context mappings
 *  - Zero internal financial, cost, margin, B2B tier, supplier, or exact-stock keys
 *  - Valid GS1 GTINs whenever `gtin`, `gtin8`, `gtin12`, `gtin13`, or `gtin14` is present
 *  - Zero tokenized media URLs
 *
 * @param {unknown} jsonLd
 */
export function auditPublicJsonLd(jsonLd) {
  /** @type {Array<{ code: string, path: string, reason: string }>} */
  const findings = [];
  const stats = {
    nodesVisited: 0,
    gtinsChecked: 0,
    urlsChecked: 0,
    findingsCount: 0,
  };

  if (!isPlainObject(jsonLd)) {
    findings.push({
      code: "INVALID_JSONLD",
      path: "$",
      reason: "Public JSON-LD payload must be a plain JSON object",
    });
    stats.findingsCount = findings.length;
    return { schema: SCHEMA, ok: false, blocked: true, findings, stats };
  }

  const seen = new WeakSet();

  /**
   * @param {unknown} node
   * @param {string} path
   */
  function visit(node, path) {
    if (typeof node === "string") {
      if (/https?:\/\//i.test(node)) {
        stats.urlsChecked++;
        const scrubbed = scrubTokenizedMediaUrls(node);
        for (const f of scrubbed.findings) {
          findings.push({
            code: f.code,
            path,
            reason: `${f.reason} (${f.sanitizedUrl})`,
          });
        }
      }
      return;
    }

    if (Array.isArray(node)) {
      if (seen.has(node)) return;
      seen.add(node);
      for (let i = 0; i < node.length; i++) {
        visit(node[i], `${path}[${i}]`);
      }
      return;
    }

    if (!isPlainObject(node)) return;
    if (seen.has(node)) return;
    seen.add(node);
    stats.nodesVisited++;

    // Inspect @type values
    if (node["@type"] !== undefined) {
      const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
      for (const t of types) {
        if (typeof t === "string" && t.trim().startsWith("ext:")) {
          findings.push({
            code: "EXT_TERM_IN_PUBLIC_JSONLD",
            path: `${path}.@type`,
            reason: `Custom namespace @type "${t.trim()}" is forbidden in public JSON-LD`,
          });
        }
      }
    }

    // Inspect PropertyValue entries (additionalProperty) for disguised financial/ext names
    const propName =
      typeof node.propertyID === "string"
        ? node.propertyID.trim()
        : typeof node.name === "string"
          ? node.name.trim()
          : "";
    if (
      (node["@type"] === "PropertyValue" ||
        (typeof node.propertyID === "string" && Object.prototype.hasOwnProperty.call(node, "value"))) &&
      propName
    ) {
      if (propName.startsWith("ext:")) {
        findings.push({
          code: "EXT_TERM_IN_PUBLIC_JSONLD",
          path: `${path}.propertyID`,
          reason: `Custom ext: property "${propName}" is forbidden in public JSON-LD`,
        });
      } else if (isInternalPrivacyField(propName)) {
        findings.push({
          code: "PRIVACY_LEAK",
          path: `${path}.name`,
          reason: `Public JSON-LD PropertyValue "${propName}" leaks internal financial/supplier/exact-stock data`,
        });
      }
    }

    for (const [key, value] of Object.entries(node)) {
      const childPath = `${path}.${key}`;

      if (key === "@context") {
        if (isPlainObject(value)) {
          for (const [ctxKey, ctxVal] of Object.entries(value)) {
            if (
              ctxKey === "ext" ||
              ctxKey.startsWith("ext:") ||
              (typeof ctxVal === "string" && ctxVal.startsWith("ext:"))
            ) {
              findings.push({
                code: "EXT_TERM_IN_PUBLIC_JSONLD",
                path: `${childPath}.${ctxKey}`,
                reason: `Custom ext: namespace mapping "${ctxKey}" is forbidden in public JSON-LD @context`,
              });
            }
          }
        }
        continue;
      }

      if (key.startsWith("ext:")) {
        findings.push({
          code: "EXT_TERM_IN_PUBLIC_JSONLD",
          path: childPath,
          reason: `Custom ext: key "${key}" is forbidden in public JSON-LD`,
        });
      }

      if (!key.startsWith("@") && isInternalPrivacyField(key)) {
        findings.push({
          code: "PRIVACY_LEAK",
          path: childPath,
          reason: `Public JSON-LD key "${key}" violates internal financial/supplier/exact-stock privacy wall`,
        });
      }

      // Validate GTIN properties
      const lowerKey = key.toLowerCase();
      if (lowerKey === "gtin" || GTIN_PROP_LENGTH.has(lowerKey)) {
        const gtinValues = Array.isArray(value) ? value : [value];
        const expectedLen = GTIN_PROP_LENGTH.get(lowerKey);
        for (const gtinVal of gtinValues) {
          if (gtinVal === null || gtinVal === undefined || gtinVal === "") continue;
          stats.gtinsChecked++;
          const res = validateGtin(gtinVal);
          for (const f of res.findings) {
            findings.push({
              code: f.code,
              path: childPath,
              reason: f.reason,
            });
          }
          if (
            res.ok &&
            expectedLen !== undefined &&
            typeof gtinVal === "string" &&
            gtinVal.length !== expectedLen
          ) {
            findings.push({
              code: "GTIN_FORMAT_MISMATCH",
              path: childPath,
              reason: `JSON-LD property "${key}" expects a ${expectedLen}-digit GTIN (got ${gtinVal.length} digits)`,
            });
          }
        }
        continue;
      }

      visit(value, childPath);
    }
  }

  // Validate top-level @type when not solely a @graph container
  if (!Array.isArray(jsonLd["@graph"])) {
    const rawType = jsonLd["@type"];
    const types = Array.isArray(rawType) ? rawType : rawType !== undefined ? [rawType] : [];
    const hasProductType = types.some((t) => {
      const c = classifySchemaType(t);
      return (
        c.valid &&
        c.kind === "schema.org" &&
        (c.canonical === "Product" ||
          c.canonical === "ProductGroup" ||
          c.canonical === "ProductModel" ||
          c.canonical === "IndividualProduct")
      );
    });
    if (!hasProductType && !types.some((t) => typeof t === "string" && t.startsWith("ext:"))) {
      findings.push({
        code: "INVALID_JSONLD_TYPE",
        path: "$.@type",
        reason: `Public product JSON-LD top-level @type must be Product or ProductGroup (got "${String(rawType ?? "")}")`,
      });
    }
  }

  visit(jsonLd, "$");

  stats.findingsCount = findings.length;
  const ok = findings.length === 0;
  return {
    schema: SCHEMA,
    ok,
    blocked: !ok,
    findings,
    stats,
  };
}

// ---------------------------------------------------------------------------
// Subsystem G: CLI Entrypoint
// ---------------------------------------------------------------------------

const USAGE = [
  "Usage: product-ontology-guard.mjs [mode] [options]",
  "",
  "Modes (choose one):",
  "  --registry <path>       Validate a Product Ontology Registry JSON file",
  "  --gtin <code>           Validate a GS1 GTIN-8/12/13/14 barcode",
  "  --jsonld <path>         Audit a public Product/ProductGroup JSON-LD JSON file",
  "",
  "Options:",
  "  --schema <path>         Optional schema tables JSON ({ table: [cols...] }) for --registry",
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
    /** @type {string | undefined} */
    registry: undefined,
    /** @type {string | undefined} */
    schema: undefined,
    /** @type {string | undefined} */
    gtin: undefined,
    /** @type {string | undefined} */
    jsonld: undefined,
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

    const eqIdx = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const takeValue = () => {
      if (eqIdx >= 0) return arg.slice(eqIdx + 1);
      if (i + 1 >= argv.length) {
        throw new ProductOntologyGuardError("INVALID_OPTION", `${flag} requires a value`);
      }
      return argv[++i];
    };

    if (flag === "--registry") {
      if (opts.registry !== undefined) {
        throw new ProductOntologyGuardError("INVALID_OPTION", "--registry may only be specified once");
      }
      opts.registry = takeValue();
      continue;
    }
    if (flag === "--schema") {
      opts.schema = takeValue();
      continue;
    }
    if (flag === "--gtin") {
      if (opts.gtin !== undefined) {
        throw new ProductOntologyGuardError("INVALID_OPTION", "--gtin may only be specified once");
      }
      opts.gtin = takeValue();
      continue;
    }
    if (flag === "--jsonld") {
      if (opts.jsonld !== undefined) {
        throw new ProductOntologyGuardError("INVALID_OPTION", "--jsonld may only be specified once");
      }
      opts.jsonld = takeValue();
      continue;
    }
    if (arg.startsWith("-")) {
      throw new ProductOntologyGuardError("INVALID_OPTION", `Unknown option "${arg}"`);
    }
    throw new ProductOntologyGuardError(
      "INVALID_USAGE",
      `Unexpected positional argument "${arg}" (use --registry, --gtin, or --jsonld)`,
    );
  }

  return opts;
}

/**
 * Read and parse a JSON file, throwing a clean ProductOntologyGuardError on failure.
 * @param {string} filePath
 * @param {string} label
 * @returns {unknown}
 */
function readJsonFile(filePath, label) {
  const abs = resolve(filePath);
  let raw;
  try {
    raw = readFileSync(abs, "utf8");
  } catch (err) {
    throw new ProductOntologyGuardError(
      "FILE_UNREADABLE",
      `Could not read ${label} file "${filePath}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new ProductOntologyGuardError(
      "INVALID_JSON",
      `Invalid JSON in ${label} file "${filePath}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Run the CLI and return exit code (0 pass, 1 violation, 2 usage/config error).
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

    const modes = [
      opts.registry !== undefined ? "--registry" : null,
      opts.gtin !== undefined ? "--gtin" : null,
      opts.jsonld !== undefined ? "--jsonld" : null,
    ].filter(Boolean);

    if (modes.length === 0) {
      throw new ProductOntologyGuardError(
        "INVALID_USAGE",
        "Specify one mode: --registry <json>, --gtin <code>, or --jsonld <json>",
      );
    }
    if (modes.length > 1) {
      throw new ProductOntologyGuardError(
        "INVALID_USAGE",
        `Cannot combine modes (${modes.join(", ")}) in a single invocation`,
      );
    }
    if (opts.schema !== undefined && opts.registry === undefined) {
      throw new ProductOntologyGuardError(
        "INVALID_USAGE",
        "--schema can only be used together with --registry",
      );
    }

    if (opts.registry !== undefined) {
      const registryData = readJsonFile(opts.registry, "registry");
      const schemaTables = opts.schema ? readJsonFile(opts.schema, "schema") : undefined;
      const result = validateOntologyRegistry(
        registryData,
        schemaTables ? { schemaTables: /** @type {Record<string, string[]>} */ (schemaTables) } : {},
      );
      if (opts.json) {
        stdout(`${JSON.stringify({ mode: "registry", ...result })}\n`);
      } else if (result.ok) {
        stdout(
          `PASS product-ontology-guard [registry]: ${result.stats.objects} object(s), ${result.stats.attributes} attribute(s), ${result.stats.linksChecked} link(s) verified\n`,
        );
      } else {
        const lines = [
          `FAIL product-ontology-guard [registry]: ${result.findings.length} violation(s)`,
          ...result.findings.map(
            (f) => `  [${f.code}] ${f.block ?? "registry"}${f.objectId ? `/${f.objectId}` : ""}: ${f.reason}`,
          ),
        ];
        stderr(`${lines.join("\n")}\n`);
      }
      return result.ok ? 0 : 1;
    }

    if (opts.gtin !== undefined) {
      const result = validateGtin(opts.gtin);
      const payload = { schema: SCHEMA, mode: "gtin", ...result };
      if (opts.json) {
        stdout(`${JSON.stringify(payload)}\n`);
      } else if (result.ok) {
        stdout(`PASS product-ontology-guard [gtin]: ${result.format} ${result.code} (GTIN-14: ${result.gtin14})\n`);
      } else {
        const lines = [
          `FAIL product-ontology-guard [gtin]: ${result.findings.length} violation(s)`,
          ...result.findings.map((f) => `  [${f.code}] ${f.reason}`),
        ];
        stderr(`${lines.join("\n")}\n`);
      }
      return result.ok ? 0 : 1;
    }

    // --jsonld
    const jsonLdData = readJsonFile(/** @type {string} */ (opts.jsonld), "jsonld");
    const result = auditPublicJsonLd(jsonLdData);
    if (opts.json) {
      stdout(`${JSON.stringify({ mode: "jsonld", ...result })}\n`);
    } else if (result.ok) {
      stdout(
        `PASS product-ontology-guard [jsonld]: ${result.stats.nodesVisited} node(s), ${result.stats.gtinsChecked} GTIN(s), ${result.stats.urlsChecked} URL(s) verified\n`,
      );
    } else {
      const lines = [
        `FAIL product-ontology-guard [jsonld]: ${result.findings.length} violation(s)`,
        ...result.findings.map((f) => `  [${f.code}] ${f.path}: ${f.reason}`),
      ];
      stderr(`${lines.join("\n")}\n`);
    }
    return result.ok ? 0 : 1;
  } catch (err) {
    const code = err instanceof ProductOntologyGuardError ? err.code : "INTERNAL_ERROR";
    const message = err instanceof Error ? err.message : String(err);
    if (wantJson) {
      stdout(
        `${JSON.stringify({ schema: SCHEMA, ok: false, blocked: true, error: { code, message } })}\n`,
      );
    }
    stderr(`ERROR product-ontology-guard [${code}]: ${message}\n`);
    return 2;
  }
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  process.exitCode = runCli(process.argv.slice(2));
}
