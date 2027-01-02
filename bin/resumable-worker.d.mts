export declare const SCHEMA: "agency-os.resumable-worker/1";
export declare const DEFAULT_MAX_ROUNDS: number;
export declare const DEFAULT_MAX_DURATION_MS: number;
export declare const DEFAULT_ROUND_TIMEOUT_MS: number;
export declare const DEFAULT_LEASE_TTL_MS: number;

export declare const SQL_LEASE_CONTRACT: Readonly<{
  acquire: string;
  renew: string;
  release: string;
  commitCheckpoint: string;
}>;

export type LeaseLossReason = "expired" | "superseded" | "missing" | "stale_fencing_token";

export type WorkerStopReason =
  | "completed"
  | "max_rounds"
  | "max_duration"
  | "lease_busy"
  | "lease_lost"
  | "round_timeout"
  | "round_error"
  | "checkpoint_error"
  | "aborted";

export interface LeaseRecord {
  jobId: string;
  ownerId: string;
  fencingToken: number;
  acquiredAt: number;
  expiresAt: number;
}

export type LeaseAcquireResult =
  | { acquired: true; lease: LeaseRecord }
  | { acquired: false; reason: "already_held"; current: LeaseRecord };

export type LeaseRenewResult =
  | { renewed: true; lease: LeaseRecord }
  | { renewed: false; reason: "expired" | "superseded" | "missing"; current: LeaseRecord | null };

export interface LeaseReleaseResult {
  released: boolean;
}

export interface LeaseStore {
  acquire(req: { jobId: string; ownerId: string; ttlMs: number; now?: number }): Promise<LeaseAcquireResult>;
  renew(req: {
    jobId: string;
    ownerId: string;
    fencingToken: number;
    ttlMs: number;
    now?: number;
  }): Promise<LeaseRenewResult>;
  release(req: { jobId: string; ownerId: string; fencingToken: number }): Promise<LeaseReleaseResult>;
  assertHeld?(req: { jobId: string; ownerId: string; fencingToken: number; now?: number }): Promise<LeaseRecord>;
}

export interface MemoryLeaseStore extends LeaseStore {
  assertHeld(req: { jobId: string; ownerId: string; fencingToken: number; now?: number }): Promise<LeaseRecord>;
  inspect(
    jobId: string,
    explicitNow?: number,
  ): { active: boolean; expired: boolean; lease: LeaseRecord | null; lastFencingToken: number };
}

export interface CheckpointRecord<TCursor = unknown> {
  cursor: TCursor;
  hasMore?: boolean;
  fencingToken: number;
  ownerId?: string;
  round?: number;
  processedDelta?: number;
  processedTotal?: number;
  updatedAt?: number;
  meta?: Record<string, unknown>;
}

export interface MemoryCheckpointStore<TCursor = unknown> {
  load(jobId: string): Promise<CheckpointRecord<TCursor> | null>;
  save(jobId: string, checkpoint: CheckpointRecord<TCursor>): Promise<void>;
  peek(jobId: string): CheckpointRecord<TCursor> | null;
}

export interface WorkerErrorRecord {
  round: number;
  code: string;
  name: string;
  message: string;
  reason?: LeaseLossReason;
  fencingToken?: number;
  timeoutMs?: number;
  currentOwnerId?: string | null;
  currentFencingToken?: number | null;
}

export interface RoundMetric<TCursor = unknown> {
  round: number;
  processed: number;
  hasMore: boolean;
  cursor: TCursor;
  elapsedMs: number;
  fencingToken: number;
}

export interface ResumableWorkerTelemetry<TCursor = unknown> {
  schema: typeof SCHEMA;
  ok: boolean;
  acquired: boolean;
  jobId: string;
  workerId: string;
  fencingToken: number | null;
  rounds: number;
  processed: number;
  hasMore: boolean;
  cursor: TCursor;
  stopReason: WorkerStopReason;
  elapsedMs: number;
  errors: WorkerErrorRecord[];
  roundMetrics: RoundMetric<TCursor>[];
}

export interface RoundContext<TCursor = unknown> {
  jobId: string;
  workerId: string;
  fencingToken: number;
  round: number;
  cursor: TCursor;
  signal: AbortSignal;
  leaseExpiresAt: number;
}

export interface RoundResult<TCursor = unknown> {
  hasMore: boolean;
  cursor?: TCursor;
  processed?: number;
  meta?: Record<string, unknown>;
}

export interface RunResumableWorkerOptions<TCursor = unknown> {
  jobId: string;
  runRound: (ctx: RoundContext<TCursor>) => Promise<RoundResult<TCursor>> | RoundResult<TCursor>;
  leaseStore?: LeaseStore;
  loadCheckpoint?: (
    jobId: string,
    ctx: { jobId: string; workerId: string; fencingToken: number },
  ) => Promise<CheckpointRecord<TCursor> | null | undefined> | CheckpointRecord<TCursor> | null | undefined;
  saveCheckpoint?: (jobId: string, checkpoint: CheckpointRecord<TCursor>) => Promise<void> | void;
  workerId?: string;
  initialCursor?: TCursor;
  maxRounds?: number;
  maxDurationMs?: number;
  roundTimeoutMs?: number;
  leaseTtlMs?: number;
  restartIfCompleted?: boolean;
  signal?: AbortSignal;
  now?: () => number;
  onRound?: (metric: RoundMetric<TCursor>) => void;
}

export declare class ResumableWorkerError extends Error {
  code: string;
  constructor(code: string, message: string, options?: { cause?: unknown });
}

export declare class LeaseLostError extends ResumableWorkerError {
  jobId: string;
  ownerId: string | null;
  fencingToken: number;
  reason: LeaseLossReason;
  currentLease: Record<string, unknown> | null;
  telemetry: ResumableWorkerTelemetry | null;
  constructor(details: {
    jobId: string;
    ownerId?: string | null;
    fencingToken: number;
    reason: LeaseLossReason;
    currentLease?: Record<string, unknown> | null;
    message?: string;
    telemetry?: ResumableWorkerTelemetry;
  });
}

export declare class RoundTimeoutError extends ResumableWorkerError {
  timeoutMs: number;
  constructor(timeoutMs: number, message?: string);
}

export declare class RoundAbortError extends ResumableWorkerError {
  constructor(message?: string, cause?: unknown);
}

export declare function createMemoryLeaseStore(options?: { now?: () => number }): MemoryLeaseStore;
export declare function createMemoryCheckpointStore<TCursor = unknown>(): MemoryCheckpointStore<TCursor>;

export declare function withIsolatedTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T> | T,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<T>;

export declare function runResumableWorker<TCursor = unknown>(
  options: RunResumableWorkerOptions<TCursor>,
): Promise<ResumableWorkerTelemetry<TCursor>>;
