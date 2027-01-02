export const SCHEMA: "agency-os.intent-ledger/1";
export const DEFAULT_SLA_HOURS: number;

export type IntentChannel = "dm" | "group" | "poll" | "feedback";
export type IntentStatus = "open" | "in_progress" | "answered" | "shipped" | "deferred" | "dropped";
export type DeliverableStatus = "not_started" | "in_progress" | "blocked" | "shipped" | "live" | "cancelled";
export type AuditFindingCode =
  | "OVERDUE_OPEN"
  | "DELIVERABLE_DRIFT"
  | "ORPHAN_PROMISE"
  | "INVALID_ROW"
  | "PII_LEAK";

export const CHANNELS: readonly IntentChannel[];
export const INTENT_STATUSES: readonly IntentStatus[];
export const DELIVERABLE_STATUSES: readonly DeliverableStatus[];

export class IntentLedgerError extends Error {
  readonly code: string;
  constructor(code: string, message: string);
}

export interface PiiHit {
  kind: string;
  count: number;
}

export interface ScrubResult {
  text: string;
  redactedCount: number;
  kinds: string[];
}

export interface RawAskInput {
  channel: string;
  sourceTs?: string;
  createdAt?: string;
  timestamp?: string;
  ts?: string;
  text: string;
  status?: string;
  owner?: string | null;
  deliverableId?: string | null;
  deliverable?: string | null;
  dueAt?: string | null;
  due?: string | null;
  updatedAt?: string | null;
  tags?: string[] | string;
}

export interface NormalizedAsk {
  channel: IntentChannel;
  sourceTs: string;
  text: string;
  status: IntentStatus;
  owner: string | null;
  deliverableId: string | null;
  dueAt: string | null;
  updatedAt: string | null;
  tags: string[];
}

export interface LedgerEntry {
  schema: string;
  id: string;
  rev: number;
  channel: IntentChannel;
  text: string;
  status: IntentStatus;
  owner: string | null;
  deliverableId: string | null;
  sourceTs: string;
  createdAt: string;
  updatedAt: string;
  dueAt: string | null;
  tags: string[];
}

export interface InvalidRowInfo {
  line: number;
  id?: string | null;
  reason: string;
}

export interface ParsedLedgerResult {
  rows: Array<LedgerEntry & { _line: number }>;
  latestById: Map<string, LedgerEntry & { _line: number }>;
  invalidRows: InvalidRowInfo[];
}

export interface SyncLedgerOptions {
  nowIso?: string;
  format?: "auto" | "json" | "markdown";
}

export interface SyncLedgerResult {
  schema: string;
  ledgerPath: string;
  added: number;
  updated: number;
  skipped: number;
  redactedFields: number;
  redactedKinds: string[];
  total: number;
  entries: LedgerEntry[];
}

export interface DeliverableRecord {
  id: string;
  status: DeliverableStatus;
  title: string | null;
  shippedAt: string | null;
}

export type DeliverablesSource =
  | string
  | ReadonlyArray<Record<string, unknown>>
  | Record<string, unknown>
  | Map<string, Record<string, unknown>>;

export interface AuditFinding {
  code: AuditFindingCode;
  id: string | null;
  line: number | null;
  deliverableId: string | null;
  ageHours?: number;
  slaHours?: number;
  reason: string;
}

export interface OverdueAskSummary {
  id: string;
  channel: IntentChannel;
  owner: string | null;
  ageHours: number;
  createdAt: string;
  dueAt: string | null;
  text: string;
}

export interface AuditLedgerOptions {
  ledgerPath?: string;
  ledgerText?: string;
  deliverables?: DeliverablesSource;
  slaHours?: number;
  nowIso?: string;
}

export interface AuditLedgerResult {
  schema: string;
  ok: boolean;
  nowIso: string;
  slaHours: number;
  counts: {
    total: number;
    rows: number;
    findings: number;
    byStatus: Record<string, number>;
    byChannel: Record<string, number>;
    byViolation: Record<string, number>;
  };
  overdue: OverdueAskSummary[];
  drift: AuditFinding[];
  findings: AuditFinding[];
  entries: LedgerEntry[];
}

export interface CliIo {
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

export function parseIsoTimestamp(value: unknown, label?: string): string;
export function detectPii(text: string): PiiHit[];
export function scrubPii(text: string): ScrubResult;
export function normalizeAskText(text: string): string;
export function computeIntentId(channel: string, sourceTs: string, text: string): string;
export function parseAsksDigest(
  input: string | ReadonlyArray<RawAskInput>,
  options?: { format?: "auto" | "json" | "markdown" },
): NormalizedAsk[];
export function parseLedgerJsonl(rawText: string): ParsedLedgerResult;
export function syncLedger(
  ledgerPath: string,
  input: string | ReadonlyArray<RawAskInput>,
  options?: SyncLedgerOptions,
): SyncLedgerResult;
export function loadDeliverables(source: DeliverablesSource): Map<string, DeliverableRecord>;
export function auditLedger(options?: AuditLedgerOptions): AuditLedgerResult;
export function renderLedgerSummary(audit: AuditLedgerResult): string;
export function runCli(argv: readonly string[], io?: CliIo): number;
