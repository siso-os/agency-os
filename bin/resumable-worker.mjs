// Resumable multi-round worker primitive: zero-dependency ESM library providing
// cooperative `hasMore` continuation, fenced cursor checkpointing, SQL-compatible
// compare-and-swap lease guards, and isolated per-round AbortController timeouts.

import { randomUUID } from "node:crypto";

export const SCHEMA = "agency-os.resumable-worker/1";
export const DEFAULT_MAX_ROUNDS = 100;
export const DEFAULT_MAX_DURATION_MS = 60_000;
export const DEFAULT_ROUND_TIMEOUT_MS = 15_000;
export const DEFAULT_LEASE_TTL_MS = 30_000;

/**
 * Reference SQL compare-and-swap statements matching the LeaseStore + fenced
 * checkpoint contract (compatible with PostgreSQL and SQLite 3.35+ RETURNING).
 */
export const SQL_LEASE_CONTRACT = Object.freeze({
  acquire: [
    "INSERT INTO worker_leases (job_id, owner_id, fencing_token, acquired_at_ms, expires_at_ms)",
    "VALUES ($1, $2, 1, $3, $4)",
    "ON CONFLICT (job_id) DO UPDATE",
    "  SET owner_id = EXCLUDED.owner_id,",
    "      fencing_token = worker_leases.fencing_token + 1,",
    "      acquired_at_ms = EXCLUDED.acquired_at_ms,",
    "      expires_at_ms = EXCLUDED.expires_at_ms",
    "  WHERE worker_leases.expires_at_ms <= EXCLUDED.acquired_at_ms",
    "RETURNING job_id, owner_id, fencing_token, acquired_at_ms, expires_at_ms",
  ].join("\n"),
  renew: [
    "UPDATE worker_leases",
    "  SET expires_at_ms = $4",
    "  WHERE job_id = $1",
    "    AND owner_id = $2",
    "    AND fencing_token = $3",
    "    AND expires_at_ms > $5",
    "RETURNING job_id, owner_id, fencing_token, acquired_at_ms, expires_at_ms",
  ].join("\n"),
  release: [
    "DELETE FROM worker_leases",
    "  WHERE job_id = $1",
    "    AND owner_id = $2",
    "    AND fencing_token = $3",
    "RETURNING job_id",
  ].join("\n"),
  commitCheckpoint: [
    "INSERT INTO worker_checkpoints (job_id, fencing_token, cursor_json, has_more, processed_total, updated_at_ms)",
    "VALUES ($1, $2, $3, $4, $5, $6)",
    "ON CONFLICT (job_id) DO UPDATE",
    "  SET fencing_token = EXCLUDED.fencing_token,",
    "      cursor_json = EXCLUDED.cursor_json,",
    "      has_more = EXCLUDED.has_more,",
    "      processed_total = EXCLUDED.processed_total,",
    "      updated_at_ms = EXCLUDED.updated_at_ms",
    "  WHERE worker_checkpoints.fencing_token <= EXCLUDED.fencing_token",
    "RETURNING job_id, fencing_token",
  ].join("\n"),
});

export class ResumableWorkerError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {{ cause?: unknown }} [options]
   */
  constructor(code, message, options) {
    super(message, options);
    this.name = "ResumableWorkerError";
    this.code = code;
  }
}

export class LeaseLostError extends ResumableWorkerError {
  /**
   * @param {{
   *   jobId: string,
   *   ownerId?: string | null,
   *   fencingToken: number,
   *   reason: "expired" | "superseded" | "missing" | "stale_fencing_token",
   *   currentLease?: Record<string, unknown> | null,
   *   message?: string,
   *   telemetry?: Record<string, unknown>,
   * }} details
   */
  constructor(details) {
    const msg = details.message
      ?? `Lease lost for job "${details.jobId}" (token=${details.fencingToken}, reason=${details.reason})`;
    super("LEASE_LOST", msg);
    this.name = "LeaseLostError";
    this.jobId = details.jobId;
    this.ownerId = details.ownerId ?? null;
    this.fencingToken = details.fencingToken;
    this.reason = details.reason;
    this.currentLease = details.currentLease ? { ...details.currentLease } : null;
    this.telemetry = details.telemetry ?? null;
  }
}

export class RoundTimeoutError extends ResumableWorkerError {
  /**
   * @param {number} timeoutMs
   * @param {string} [message]
   */
  constructor(timeoutMs, message) {
    super("ROUND_TIMEOUT", message ?? `Worker round exceeded timeout of ${timeoutMs}ms`);
    this.name = "RoundTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

export class RoundAbortError extends ResumableWorkerError {
  /**
   * @param {string} [message]
   * @param {unknown} [cause]
   */
  constructor(message, cause) {
    super("ROUND_ABORTED", message ?? "Worker round aborted", cause !== undefined ? { cause } : undefined);
    this.name = "RoundAbortError";
  }
}

function assertNonEmptyString(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ResumableWorkerError("INVALID_OPTION", `${label} must be a non-empty string`);
  }
  return value.trim();
}

function assertPositiveNumber(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new ResumableWorkerError("INVALID_OPTION", `${label} must be a positive finite number`);
  }
  return value;
}

function assertPositiveInteger(value, label) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new ResumableWorkerError("INVALID_OPTION", `${label} must be a positive integer (>= 1)`);
  }
  return value;
}

function assertFencingToken(value, label = "fencingToken") {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new ResumableWorkerError("INVALID_OPTION", `${label} must be a positive integer (>= 1)`);
  }
  return value;
}

function cloneValue(value) {
  return value === undefined ? undefined : structuredClone(value);
}

/**
 * In-memory implementation of the SQL-compatible conditional compare-and-swap LeaseStore.
 * Guarantees strictly monotonic fencing tokens per jobId even across expiries and releases.
 *
 * @param {{ now?: () => number }} [options]
 */
export function createMemoryLeaseStore(options = {}) {
  const defaultNow = options.now ?? (() => Date.now());
  if (typeof defaultNow !== "function") {
    throw new ResumableWorkerError("INVALID_OPTION", "createMemoryLeaseStore now option must be a function");
  }

  /** @type {Map<string, { jobId: string, ownerId: string, fencingToken: number, acquiredAt: number, expiresAt: number }>} */
  const activeLeases = new Map();
  /** @type {Map<string, number>} */
  const lastTokenByJob = new Map();

  function resolveNow(explicitNow) {
    const t = explicitNow !== undefined ? explicitNow : defaultNow();
    if (typeof t !== "number" || !Number.isFinite(t)) {
      throw new ResumableWorkerError("INVALID_OPTION", "now timestamp must be a finite number");
    }
    return t;
  }

  return {
    /**
     * Atomically acquires the lease if absent or expired (expiresAt <= now).
     * @param {{ jobId: string, ownerId: string, ttlMs: number, now?: number }} req
     */
    async acquire(req) {
      const jobId = assertNonEmptyString(req?.jobId, "jobId");
      const ownerId = assertNonEmptyString(req?.ownerId, "ownerId");
      const ttlMs = assertPositiveNumber(req?.ttlMs, "ttlMs");
      const t = resolveNow(req?.now);

      const current = activeLeases.get(jobId);
      if (current && current.expiresAt > t) {
        return {
          acquired: false,
          reason: "already_held",
          current: { ...current },
        };
      }

      const nextToken = (lastTokenByJob.get(jobId) ?? 0) + 1;
      lastTokenByJob.set(jobId, nextToken);
      const lease = {
        jobId,
        ownerId,
        fencingToken: nextToken,
        acquiredAt: t,
        expiresAt: t + ttlMs,
      };
      activeLeases.set(jobId, lease);
      return {
        acquired: true,
        lease: { ...lease },
      };
    },

    /**
     * Atomically renews the lease ONLY if ownerId and fencingToken match and expiresAt > now.
     * @param {{ jobId: string, ownerId: string, fencingToken: number, ttlMs: number, now?: number }} req
     */
    async renew(req) {
      const jobId = assertNonEmptyString(req?.jobId, "jobId");
      const ownerId = assertNonEmptyString(req?.ownerId, "ownerId");
      const fencingToken = assertFencingToken(req?.fencingToken);
      const ttlMs = assertPositiveNumber(req?.ttlMs, "ttlMs");
      const t = resolveNow(req?.now);

      const current = activeLeases.get(jobId);
      if (!current) {
        return { renewed: false, reason: "missing", current: null };
      }
      if (current.ownerId !== ownerId || current.fencingToken !== fencingToken) {
        return { renewed: false, reason: "superseded", current: { ...current } };
      }
      if (current.expiresAt <= t) {
        return { renewed: false, reason: "expired", current: { ...current } };
      }

      const updated = {
        ...current,
        expiresAt: t + ttlMs,
      };
      activeLeases.set(jobId, updated);
      return {
        renewed: true,
        lease: { ...updated },
      };
    },

    /**
     * Atomically releases the lease ONLY if ownerId and fencingToken match.
     * Never deletes another worker's newer lease.
     * @param {{ jobId: string, ownerId: string, fencingToken: number }} req
     */
    async release(req) {
      const jobId = assertNonEmptyString(req?.jobId, "jobId");
      const ownerId = assertNonEmptyString(req?.ownerId, "ownerId");
      const fencingToken = assertFencingToken(req?.fencingToken);

      const current = activeLeases.get(jobId);
      if (!current || current.ownerId !== ownerId || current.fencingToken !== fencingToken) {
        return { released: false };
      }
      activeLeases.delete(jobId);
      return { released: true };
    },

    /**
     * Verifies lease ownership + expiry and fails closed with LeaseLostError if not held.
     * @param {{ jobId: string, ownerId: string, fencingToken: number, now?: number }} req
     */
    async assertHeld(req) {
      const jobId = assertNonEmptyString(req?.jobId, "jobId");
      const ownerId = assertNonEmptyString(req?.ownerId, "ownerId");
      const fencingToken = assertFencingToken(req?.fencingToken);
      const t = resolveNow(req?.now);

      const current = activeLeases.get(jobId);
      if (!current) {
        throw new LeaseLostError({ jobId, ownerId, fencingToken, reason: "missing", currentLease: null });
      }
      if (current.ownerId !== ownerId || current.fencingToken !== fencingToken) {
        throw new LeaseLostError({ jobId, ownerId, fencingToken, reason: "superseded", currentLease: current });
      }
      if (current.expiresAt <= t) {
        throw new LeaseLostError({ jobId, ownerId, fencingToken, reason: "expired", currentLease: current });
      }
      return { ...current };
    },

    /**
     * Non-mutating lease inspection snapshot for observability and testing.
     * @param {string} jobId
     * @param {number} [explicitNow]
     */
    inspect(jobId, explicitNow) {
      const key = assertNonEmptyString(jobId, "jobId");
      const t = resolveNow(explicitNow);
      const current = activeLeases.get(key);
      if (!current) {
        return { active: false, expired: false, lease: null, lastFencingToken: lastTokenByJob.get(key) ?? 0 };
      }
      const expired = current.expiresAt <= t;
      return {
        active: !expired,
        expired,
        lease: { ...current },
        lastFencingToken: lastTokenByJob.get(key) ?? current.fencingToken,
      };
    },
  };
}

/**
 * In-memory fenced checkpoint store enforcing monotonic fencing tokens.
 * Rejects stale writers (fencingToken < lastCommittedToken) with LeaseLostError.
 */
export function createMemoryCheckpointStore() {
  /** @type {Map<string, Record<string, unknown>>} */
  const records = new Map();

  return {
    /**
     * @param {string} jobId
     */
    async load(jobId) {
      const key = assertNonEmptyString(jobId, "jobId");
      const existing = records.get(key);
      return existing ? cloneValue(existing) : null;
    },

    /**
     * @param {string} jobId
     * @param {Record<string, unknown>} checkpoint
     */
    async save(jobId, checkpoint) {
      const key = assertNonEmptyString(jobId, "jobId");
      if (!checkpoint || typeof checkpoint !== "object") {
        throw new ResumableWorkerError("INVALID_CHECKPOINT", "checkpoint must be an object");
      }
      const token = assertFencingToken(checkpoint.fencingToken, "checkpoint.fencingToken");
      const existing = records.get(key);
      if (existing && typeof existing.fencingToken === "number" && token < existing.fencingToken) {
        throw new LeaseLostError({
          jobId: key,
          ownerId: typeof checkpoint.ownerId === "string" ? checkpoint.ownerId : null,
          fencingToken: token,
          reason: "stale_fencing_token",
          currentLease: {
            jobId: key,
            fencingToken: existing.fencingToken,
          },
          message: `Stale fencing token ${token} rejected for job "${key}" (committed token=${existing.fencingToken})`,
        });
      }
      records.set(key, cloneValue(checkpoint));
    },

    /**
     * @param {string} jobId
     */
    peek(jobId) {
      const key = assertNonEmptyString(jobId, "jobId");
      const existing = records.get(key);
      return existing ? cloneValue(existing) : null;
    },
  };
}

/**
 * Runs an async function with an isolated AbortController timeout and optional parent AbortSignal.
 * Guarantees timer and event-listener cleanup on every exit path and suppresses unhandled rejections
 * from late-settling hung work after timeout abort.
 *
 * @template T
 * @param {(signal: AbortSignal) => Promise<T> | T} fn
 * @param {number} timeoutMs
 * @param {AbortSignal} [signal]
 * @returns {Promise<T>}
 */
export async function withIsolatedTimeout(fn, timeoutMs, signal) {
  if (typeof fn !== "function") {
    throw new ResumableWorkerError("INVALID_OPTION", "withIsolatedTimeout requires a function");
  }
  assertPositiveNumber(timeoutMs, "timeoutMs");
  if (signal !== undefined && (typeof signal !== "object" || signal === null || typeof signal.aborted !== "boolean")) {
    throw new ResumableWorkerError("INVALID_OPTION", "signal must be an AbortSignal");
  }

  if (signal?.aborted) {
    throw new RoundAbortError("Operation aborted before start", signal.reason);
  }

  const controller = new AbortController();
  let settled = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;

  /** @type {(reason: unknown) => void} */
  let rejectRace = () => {};
  const abortRace = new Promise((_, reject) => {
    rejectRace = reject;
  });

  const onControllerAbort = () => {
    if (settled) return;
    settled = true;
    rejectRace(controller.signal.reason);
  };

  const onParentAbort = () => {
    if (settled) return;
    controller.abort(new RoundAbortError("Operation aborted by parent signal", signal?.reason));
  };

  controller.signal.addEventListener("abort", onControllerAbort, { once: true });
  if (signal) {
    signal.addEventListener("abort", onParentAbort, { once: true });
  }

  timer = setTimeout(() => {
    if (settled) return;
    controller.abort(new RoundTimeoutError(timeoutMs));
  }, timeoutMs);

  const workPromise = Promise.resolve().then(() => fn(controller.signal));
  // Prevent Node from raising UnhandledPromiseRejection if work rejects after timeout already won.
  workPromise.catch(() => {});

  try {
    const result = await Promise.race([workPromise, abortRace]);
    settled = true;
    return result;
  } finally {
    settled = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    controller.signal.removeEventListener("abort", onControllerAbort);
    if (signal) {
      signal.removeEventListener("abort", onParentAbort);
    }
  }
}

function serializeError(err, round) {
  if (err instanceof ResumableWorkerError) {
    return {
      round,
      code: err.code,
      name: err.name,
      message: err.message,
      ...(err instanceof LeaseLostError ? { reason: err.reason, fencingToken: err.fencingToken } : {}),
      ...(err instanceof RoundTimeoutError ? { timeoutMs: err.timeoutMs } : {}),
    };
  }
  if (err instanceof Error) {
    return {
      round,
      code: "ROUND_ERROR",
      name: err.name,
      message: err.message,
    };
  }
  return {
    round,
    code: "ROUND_ERROR",
    name: "Error",
    message: String(err),
  };
}

function validateRoundResult(raw, round) {
  if (!raw || typeof raw !== "object") {
    throw new ResumableWorkerError(
      "INVALID_ROUND_RESULT",
      `Round ${round} must return an object with { hasMore, cursor, processed }`,
    );
  }
  if (typeof raw.hasMore !== "boolean") {
    throw new ResumableWorkerError(
      "INVALID_ROUND_RESULT",
      `Round ${round} result.hasMore must be a boolean`,
    );
  }
  const processed = raw.processed === undefined ? 0 : raw.processed;
  if (typeof processed !== "number" || !Number.isInteger(processed) || processed < 0) {
    throw new ResumableWorkerError(
      "INVALID_ROUND_RESULT",
      `Round ${round} result.processed must be a non-negative integer`,
    );
  }
  return {
    hasMore: raw.hasMore,
    processed,
    cursor: raw.cursor,
    meta: raw.meta,
  };
}

/**
 * Executes a cooperative, resumable multi-round worker protected by a fenced lease guard,
 * persisted cursor checkpoints, bounded rounds/duration, and isolated per-round timeouts.
 *
 * Fails closed by throwing LeaseLostError (with `.telemetry` attached) if the lease expires
 * or is superseded before a checkpoint commit, or if the checkpoint store rejects a stale token.
 *
 * @template TCursor
 * @param {{
 *   jobId: string,
 *   runRound: (ctx: {
 *     jobId: string,
 *     workerId: string,
 *     fencingToken: number,
 *     round: number,
 *     cursor: TCursor,
 *     signal: AbortSignal,
 *     leaseExpiresAt: number,
 *   }) => Promise<{ hasMore: boolean, cursor?: TCursor, processed?: number, meta?: Record<string, unknown> }> | { hasMore: boolean, cursor?: TCursor, processed?: number, meta?: Record<string, unknown> },
 *   leaseStore?: ReturnType<typeof createMemoryLeaseStore>,
 *   loadCheckpoint?: (jobId: string, ctx: { jobId: string, workerId: string, fencingToken: number }) => Promise<unknown> | unknown,
 *   saveCheckpoint?: (jobId: string, checkpoint: Record<string, unknown>) => Promise<void> | void,
 *   workerId?: string,
 *   initialCursor?: TCursor,
 *   maxRounds?: number,
 *   maxDurationMs?: number,
 *   roundTimeoutMs?: number,
 *   leaseTtlMs?: number,
 *   restartIfCompleted?: boolean,
 *   signal?: AbortSignal,
 *   now?: () => number,
 *   onRound?: (metric: Record<string, unknown>) => void,
 * }} options
 */
export async function runResumableWorker(options) {
  if (!options || typeof options !== "object") {
    throw new ResumableWorkerError("INVALID_OPTION", "runResumableWorker requires an options object");
  }

  const jobId = assertNonEmptyString(options.jobId, "jobId");
  if (typeof options.runRound !== "function") {
    throw new ResumableWorkerError("INVALID_OPTION", "runRound must be a function");
  }

  const now = options.now ?? (() => Date.now());
  if (typeof now !== "function") {
    throw new ResumableWorkerError("INVALID_OPTION", "now must be a function");
  }

  const workerId = options.workerId !== undefined
    ? assertNonEmptyString(options.workerId, "workerId")
    : `worker-${randomUUID()}`;

  const maxRounds = options.maxRounds !== undefined
    ? assertPositiveInteger(options.maxRounds, "maxRounds")
    : DEFAULT_MAX_ROUNDS;

  const maxDurationMs = options.maxDurationMs !== undefined
    ? assertPositiveNumber(options.maxDurationMs, "maxDurationMs")
    : DEFAULT_MAX_DURATION_MS;

  const roundTimeoutMs = options.roundTimeoutMs !== undefined
    ? assertPositiveNumber(options.roundTimeoutMs, "roundTimeoutMs")
    : Math.min(DEFAULT_ROUND_TIMEOUT_MS, maxDurationMs);

  const leaseTtlMs = options.leaseTtlMs !== undefined
    ? assertPositiveNumber(options.leaseTtlMs, "leaseTtlMs")
    : DEFAULT_LEASE_TTL_MS;

  const leaseStore = options.leaseStore ?? createMemoryLeaseStore({ now });
  if (
    typeof leaseStore?.acquire !== "function"
    || typeof leaseStore?.renew !== "function"
    || typeof leaseStore?.release !== "function"
  ) {
    throw new ResumableWorkerError("INVALID_OPTION", "leaseStore must implement acquire, renew, and release");
  }

  let loadCheckpoint = options.loadCheckpoint;
  let saveCheckpoint = options.saveCheckpoint;
  if (loadCheckpoint === undefined && saveCheckpoint === undefined) {
    const ephemeral = createMemoryCheckpointStore();
    loadCheckpoint = (id) => ephemeral.load(id);
    saveCheckpoint = (id, cp) => ephemeral.save(id, cp);
  } else if (typeof loadCheckpoint !== "function" || typeof saveCheckpoint !== "function") {
    throw new ResumableWorkerError(
      "INVALID_OPTION",
      "loadCheckpoint and saveCheckpoint must both be functions when provided",
    );
  }

  const initialCursor = /** @type {TCursor} */ (options.initialCursor ?? null);
  const restartIfCompleted = options.restartIfCompleted === true;
  const parentSignal = options.signal;
  const onRound = options.onRound;

  const startedAt = now();
  /** @type {Array<Record<string, unknown>>} */
  const errors = [];
  /** @type {Array<Record<string, unknown>>} */
  const roundMetrics = [];
  let rounds = 0;
  let processed = 0;
  let priorProcessed = 0;
  let hasMore = true;
  /** @type {TCursor} */
  let cursor = cloneValue(initialCursor);
  let stopReason = "completed";
  let ok = true;
  /** @type {{ jobId: string, ownerId: string, fencingToken: number, acquiredAt: number, expiresAt: number } | null} */
  let lease = null;

  const buildTelemetry = (overrides = {}) => ({
    schema: SCHEMA,
    ok,
    acquired: true,
    jobId,
    workerId,
    fencingToken: lease ? lease.fencingToken : null,
    rounds,
    processed,
    hasMore,
    cursor: cloneValue(cursor),
    stopReason,
    elapsedMs: Math.max(0, now() - startedAt),
    errors: errors.map((e) => ({ ...e })),
    roundMetrics: roundMetrics.map((m) => ({ ...m })),
    ...overrides,
  });

  if (parentSignal?.aborted) {
    ok = false;
    stopReason = "aborted";
    errors.push(serializeError(new RoundAbortError("Worker aborted before acquiring lease", parentSignal.reason), 0));
    return buildTelemetry({ acquired: false, fencingToken: null });
  }

  const acquireRes = await leaseStore.acquire({
    jobId,
    ownerId: workerId,
    ttlMs: leaseTtlMs,
    now: now(),
  });

  lease = acquireRes?.acquired ? acquireRes.lease : null;

  if (!lease) {
    ok = false;
    stopReason = "lease_busy";
    errors.push({
      round: 0,
      code: "LEASE_BUSY",
      name: "LeaseBusyError",
      message: `Job "${jobId}" lease is currently held by "${acquireRes?.current?.ownerId ?? "unknown"}"`,
      currentOwnerId: acquireRes?.current?.ownerId ?? null,
      currentFencingToken: acquireRes?.current?.fencingToken ?? null,
    });
    return buildTelemetry({ acquired: false, fencingToken: null });
  }

  let leaseReleased = false;
  const releaseLeaseSafely = async () => {
    if (leaseReleased || !lease) return;
    leaseReleased = true;
    await leaseStore.release({
      jobId,
      ownerId: workerId,
      fencingToken: lease.fencingToken,
    });
  };

  try {
    const loaded = await loadCheckpoint(jobId, {
      jobId,
      workerId,
      fencingToken: lease.fencingToken,
    });

    if (loaded && typeof loaded === "object" && "cursor" in loaded) {
      cursor = /** @type {TCursor} */ (cloneValue(loaded.cursor));
      if (typeof loaded.processedTotal === "number" && Number.isInteger(loaded.processedTotal) && loaded.processedTotal >= 0) {
        priorProcessed = loaded.processedTotal;
      }
      if (loaded.hasMore === false && !restartIfCompleted) {
        hasMore = false;
        stopReason = "completed";
        return buildTelemetry();
      }
    }

    while (hasMore) {
      if (parentSignal?.aborted) {
        ok = false;
        stopReason = "aborted";
        errors.push(serializeError(new RoundAbortError("Worker aborted by signal", parentSignal.reason), rounds));
        break;
      }

      if (rounds >= maxRounds) {
        stopReason = "max_rounds";
        break;
      }

      const elapsedBeforeRound = Math.max(0, now() - startedAt);
      if (elapsedBeforeRound >= maxDurationMs) {
        stopReason = "max_duration";
        break;
      }

      const nextRound = rounds + 1;

      // Verify/renew lease before starting each subsequent round so expired leases fail closed early.
      if (nextRound > 1) {
        const preRenew = await leaseStore.renew({
          jobId,
          ownerId: workerId,
          fencingToken: lease.fencingToken,
          ttlMs: leaseTtlMs,
          now: now(),
        });
        if (!preRenew?.renewed) {
          ok = false;
          stopReason = "lease_lost";
          const lostErr = new LeaseLostError({
            jobId,
            ownerId: workerId,
            fencingToken: lease.fencingToken,
            reason: preRenew?.reason ?? "missing",
            currentLease: preRenew?.current ?? null,
          });
          errors.push(serializeError(lostErr, nextRound));
          lostErr.telemetry = buildTelemetry();
          throw lostErr;
        }
        lease = preRenew.lease;
      }

      const remainingDurationMs = Math.max(1, maxDurationMs - Math.max(0, now() - startedAt));
      const effectiveTimeoutMs = Math.min(roundTimeoutMs, remainingDurationMs);
      const roundStartedAt = now();

      let rawResult;
      try {
        rawResult = await withIsolatedTimeout(
          (roundSignal) => options.runRound({
            jobId,
            workerId,
            fencingToken: lease.fencingToken,
            round: nextRound,
            cursor: cloneValue(cursor),
            signal: roundSignal,
            leaseExpiresAt: lease.expiresAt,
          }),
          effectiveTimeoutMs,
          parentSignal,
        );
      } catch (err) {
        if (err instanceof LeaseLostError) {
          ok = false;
          stopReason = "lease_lost";
          errors.push(serializeError(err, nextRound));
          err.telemetry = buildTelemetry();
          throw err;
        }
        ok = false;
        errors.push(serializeError(err, nextRound));
        if (err instanceof RoundTimeoutError) {
          stopReason = "round_timeout";
        } else if (err instanceof RoundAbortError) {
          stopReason = "aborted";
        } else {
          stopReason = "round_error";
        }
        break;
      }

      let validated;
      try {
        validated = validateRoundResult(rawResult, nextRound);
      } catch (err) {
        ok = false;
        stopReason = "round_error";
        errors.push(serializeError(err, nextRound));
        break;
      }

      // Conditional CAS lease verification immediately prior to checkpoint commit.
      // Fails closed with LeaseLostError if the lease expired or was superseded during the round.
      const commitRenew = await leaseStore.renew({
        jobId,
        ownerId: workerId,
        fencingToken: lease.fencingToken,
        ttlMs: leaseTtlMs,
        now: now(),
      });
      if (!commitRenew?.renewed) {
        ok = false;
        stopReason = "lease_lost";
        const lostErr = new LeaseLostError({
          jobId,
          ownerId: workerId,
          fencingToken: lease.fencingToken,
          reason: commitRenew?.reason ?? "missing",
          currentLease: commitRenew?.current ?? null,
        });
        errors.push(serializeError(lostErr, nextRound));
        lostErr.telemetry = buildTelemetry();
        throw lostErr;
      }
      lease = commitRenew.lease;

      const nextCursor = /** @type {TCursor} */ (
        validated.cursor !== undefined ? cloneValue(validated.cursor) : cloneValue(cursor)
      );
      const nextProcessedTotal = priorProcessed + processed + validated.processed;
      const checkpointPayload = {
        cursor: cloneValue(nextCursor),
        hasMore: validated.hasMore,
        fencingToken: lease.fencingToken,
        ownerId: workerId,
        round: nextRound,
        processedDelta: validated.processed,
        processedTotal: nextProcessedTotal,
        updatedAt: now(),
        ...(validated.meta !== undefined ? { meta: cloneValue(validated.meta) } : {}),
      };

      try {
        await saveCheckpoint(jobId, checkpointPayload);
      } catch (err) {
        if (err instanceof LeaseLostError) {
          ok = false;
          stopReason = "lease_lost";
          errors.push(serializeError(err, nextRound));
          err.telemetry = buildTelemetry();
          throw err;
        }
        ok = false;
        stopReason = "checkpoint_error";
        errors.push(serializeError(err, nextRound));
        break;
      }

      // Advance in-memory progress only after fenced checkpoint commit succeeded.
      cursor = nextCursor;
      rounds = nextRound;
      processed += validated.processed;
      hasMore = validated.hasMore;

      const metric = {
        round: nextRound,
        processed: validated.processed,
        hasMore: validated.hasMore,
        cursor: cloneValue(nextCursor),
        elapsedMs: Math.max(0, now() - roundStartedAt),
        fencingToken: lease.fencingToken,
      };
      roundMetrics.push(metric);
      if (typeof onRound === "function") {
        onRound({ ...metric });
      }

      if (!hasMore) {
        stopReason = "completed";
        break;
      }
      if (rounds >= maxRounds) {
        stopReason = "max_rounds";
        break;
      }
      if (Math.max(0, now() - startedAt) >= maxDurationMs) {
        stopReason = "max_duration";
        break;
      }
    }

    return buildTelemetry();
  } finally {
    try {
      await releaseLeaseSafely();
    } catch {
      // Preserve primary completion/error; CAS release failures after lost leases are safe.
    }
  }
}
