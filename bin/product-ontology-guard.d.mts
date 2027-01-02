export const SCHEMA: "agency-os.product-ontology-guard/1";

export class ProductOntologyGuardError extends Error {
  code: string;
  constructor(code: string, message: string);
}

export const SCHEMA_ORG_CORE_TYPES: readonly string[];

export interface OntologyFinding {
  code: string;
  block?: string;
  objectId?: string;
  field?: string;
  path?: string;
  reason: string;
}

export interface OntologyValidationResult {
  schema: typeof SCHEMA;
  ok: boolean;
  findings: OntologyFinding[];
  stats: {
    objects: number;
    attributes: number;
    actions: number;
    consumers: number;
    publicObjects: number;
    privateObjects: number;
    linksChecked: number;
    findingsCount: number;
  };
}

export interface SchemaValidationResult {
  schema: typeof SCHEMA;
  ok: boolean;
  findings: OntologyFinding[];
  stats: {
    tablesChecked: number;
    columnsChecked: number;
    findingsCount: number;
  };
}

export type SchemaTablesMap =
  | Map<string, Set<string> | string[]>
  | Record<string, Set<string> | string[]>;

export function isInternalPrivacyField(identifier: string): boolean;
export function isFinancialWriteWallField(identifier: string): boolean;

export function classifySchemaType(rawType: unknown): {
  valid: boolean;
  kind: "schema.org" | "ext" | "invalid";
  canonical: string | null;
};

export function validateOntologyRegistry(
  registry: unknown,
  options?: { schemaTables?: SchemaTablesMap },
): OntologyValidationResult;

export function validateAgainstSchema(
  registry: unknown,
  schemaTables: SchemaTablesMap,
): SchemaValidationResult;

export type GtinFormat = "GTIN-8" | "GTIN-12" | "GTIN-13" | "GTIN-14";

export interface GtinValidationResult {
  ok: boolean;
  code: string;
  format: GtinFormat | null;
  gtin14: string | null;
  checkDigit: number | null;
  expectedCheckDigit: number | null;
  findings: Array<{ code: string; reason: string }>;
}

export function computeGtinCheckDigit(payload: string): number;
export function validateGtin(rawCode: unknown): GtinValidationResult;

export interface ProductIdentifierInput {
  sku?: unknown;
  mpn?: unknown;
  brand?: unknown;
  gtin?: unknown;
  isSoleManufacturer?: unknown;
}

export interface IdentifierValidationResult {
  ok: boolean;
  sku: string | null;
  gtin: GtinValidationResult | null;
  findings: Array<{ code: string; field?: string; reason: string }>;
}

export function validateIdentifiers(
  item: ProductIdentifierInput,
  options?: { seenSkus?: Set<string> | Iterable<string> },
): IdentifierValidationResult;

export interface UncefactUnitDef {
  readonly code: string;
  readonly name: string;
  readonly dimension: string;
  readonly symbol: string;
  readonly aliases: readonly string[];
  readonly factor: number;
  readonly offset?: number;
}

export type UncefactUnitCode =
  | "WTT"
  | "KWT"
  | "VLT"
  | "LTR"
  | "MLT"
  | "MTR"
  | "CMT"
  | "MMT"
  | "KGM"
  | "GRM"
  | "RPM"
  | "CEL"
  | "DAY"
  | "HUR"
  | "PCE"
  | "BAR"
  | "HTZ"
  | "AMP"
  | "OHM";

export const UNCEFACT_UNITS: Readonly<Record<UncefactUnitCode, UncefactUnitDef>>;

export function resolveUnitCode(rawUnit: unknown): UncefactUnitCode | null;
export function isValidUncefactUnit(code: unknown): boolean;

export interface NormalizedSpecResult {
  ok: boolean;
  value: number | null;
  unitCode: UncefactUnitCode | null;
  sourceUnitCode: UncefactUnitCode | null;
  dimension: string | null;
  findings: Array<{ code: string; reason: string }>;
}

export function normalizeSpecValue(
  value: unknown,
  unit: unknown,
  targetUnit?: unknown,
): NormalizedSpecResult;

export interface ExistingSpecField {
  value?: unknown;
  sourceKind?: string;
  actor?: string;
  at?: string;
  batchId?: string | null;
  unitCode?: string;
}

export interface SpecFieldSchema {
  type?: "number" | "string" | "boolean" | "string[]" | "enum";
  unitCode?: UncefactUnitCode | string;
  allowedValues?: readonly unknown[];
  enum?: readonly unknown[];
  min?: number;
  max?: number;
}

export interface SpecProvenance {
  sourceKind: string;
  actor: string;
  at: string;
  batchId: string | null;
}

export interface AcceptedSpecField {
  value: unknown;
  unitCode?: string;
  provenance: SpecProvenance;
}

export interface ValidateSpecPatchOptions {
  scopes?: string[];
  schema?: Record<string, SpecFieldSchema>;
  atomic?: boolean;
  provenance?: Partial<SpecProvenance>;
  sourceKind?: string;
  actor?: string;
  at?: string;
  batchId?: string | null;
}

export interface SpecPatchResult {
  schema: typeof SCHEMA;
  ok: boolean;
  atomic: boolean;
  accepted: Record<string, AcceptedSpecField>;
  skippedHuman: Array<{
    field: string;
    reason: string;
    existingValue?: unknown;
    proposedValue?: unknown;
  }>;
  rejected: Array<{
    code: string;
    field: string;
    reason: string;
  }>;
}

export function validateSpecPatch(
  patch: unknown,
  existingFields?: Record<string, ExistingSpecField>,
  options?: ValidateSpecPatchOptions,
): SpecPatchResult;

export const DEFAULT_RESTRICTED_SOURCES: readonly [
  "icecat",
  "gfk",
  "nielsen",
  "licensed_feed",
];

export interface StrippedSpecInfo {
  key: string;
  source: string | null;
  reason: string;
}

export interface FilterSpecsResult<T = unknown> {
  allowed: T;
  stripped: StrippedSpecInfo[];
  requiredAttributions: string[];
}

export function filterSpecsForLlm<T>(
  specs: T,
  options?: { restrictedSources?: string[] },
): FilterSpecsResult<T>;

export const SENSITIVE_MEDIA_QUERY_PARAMS: readonly string[];

export interface TokenizedUrlFinding {
  code: "TOKENIZED_MEDIA_URL";
  path?: string;
  strippedParams: string[];
  sanitizedUrl: string;
  reason: string;
}

export function scrubTokenizedMediaUrls<T>(input: T): {
  ok: boolean;
  clean: boolean;
  scrubbed: T;
  findings: TokenizedUrlFinding[];
};

export interface JsonLdAuditResult {
  schema: typeof SCHEMA;
  ok: boolean;
  blocked: boolean;
  findings: Array<{ code: string; path: string; reason: string }>;
  stats: {
    nodesVisited: number;
    gtinsChecked: number;
    urlsChecked: number;
    findingsCount: number;
  };
}

export function auditPublicJsonLd(jsonLd: unknown): JsonLdAuditResult;

export function parseCliArgs(argv: string[]): {
  help: boolean;
  json: boolean;
  registry?: string;
  schema?: string;
  gtin?: string;
  jsonld?: string;
};

export function runCli(
  argv: string[],
  io?: { stdout?: (s: string) => void; stderr?: (s: string) => void },
): number;
