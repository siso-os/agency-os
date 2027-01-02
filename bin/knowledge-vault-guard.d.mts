export const SCHEMA: "agency-os.knowledge-vault-guard/1";
export const INDEX_SCHEMA: "agency-os.knowledge-index/1";
export const VALID_STATUSES: readonly ["draft", "active", "review", "deprecated", "archived"];
export const VISIBILITY_RANKS: Readonly<{
  "owner-only": 0;
  managers: 1;
  team: 2;
  "all-staff": 3;
  public: 4;
}>;

export type VisibilityLevel = keyof typeof VISIBILITY_RANKS;

export class KnowledgeVaultGuardError extends Error {
  code: string;
  constructor(code: string, message: string);
}

export interface VaultFinding {
  code: string;
  file: string;
  line?: number;
  reason: string;
  match?: string;
}

export interface KnowledgeIndexEntry {
  id: string;
  title: string;
  path: string;
  space: string;
  visibility: string;
  roles: string[];
  status: string;
  updated_at: string;
  tags: string[];
  facts: string[];
  assets: string[];
  tokens: string[];
  sha256: string;
}

export interface KnowledgeIndex {
  schema: typeof INDEX_SCHEMA;
  vault: {
    docCount: number;
    spaces: string[];
  };
  entries: KnowledgeIndexEntry[];
  indexSha256: string;
}

export interface VaultValidationResult {
  schema: typeof SCHEMA;
  ok: boolean;
  blocked: boolean;
  stats: {
    docsScanned: number;
    docsValid: number;
    spaces: number;
    factsChecked: number;
    assetsChecked: number;
    findingsCount: number;
  };
  findings: VaultFinding[];
  index: KnowledgeIndex;
}

export interface ValidateVaultOptions {
  spaces?: Record<string, unknown>;
  spacesFile?: string;
  facts?: unknown;
  factsFile?: string;
  assetsDir?: string;
  forbiddenTerms?: string[];
  allowEmpty?: boolean;
}

export interface ParsedFactAnchor {
  raw: string;
  expr: string;
  key: string;
  kind: "live" | "named";
  of?: string;
  id?: string;
  field?: string;
  was?: string;
  is?: string;
  line: number;
}

export function normalizeForMatch(text: string): string;
export function normalizeVisibility(raw: unknown): VisibilityLevel | null;
export function isValidIsoDate(raw: unknown): boolean;
export function parseFrontmatter(content: string): {
  data: Record<string, unknown>;
  body: string;
  bodyStartLine: number;
};
export function extractFactAnchors(text: string): {
  anchors: ParsedFactAnchor[];
  errors: Array<{ code: string; reason: string; line: number; match?: string }>;
};
export function extractAssetRefs(text: string): Array<{ raw: string; ref: string; line: number }>;
export function buildKnowledgeIndex(docs: KnowledgeIndexEntry[]): KnowledgeIndex;
export function serializeKnowledgeIndex(index: KnowledgeIndex): string;
export function validateKnowledgeVault(
  vaultDir: string,
  options?: ValidateVaultOptions,
): VaultValidationResult;
export function checkKnowledgeIndex(
  compiledIndex: KnowledgeIndex,
  indexPath: string,
): { ok: boolean; finding?: { code: string; file: string; reason: string } };
export function parseCliArgs(argv: string[]): {
  help: boolean;
  json: boolean;
  allowEmpty: boolean;
  vault?: string;
  spacesFile?: string;
  factsFile?: string;
  assetsDir?: string;
  writeIndex?: string;
  checkIndex?: string;
  forbiddenTerms: string[];
};
export function runCli(
  argv: string[],
  io?: { stdout?: (s: string) => void; stderr?: (s: string) => void },
): number;
