import { settlement, dispatch, type Status } from "./decisions.ts";

// Formal finite-state model and exhaustive BFS verifier for offline POS replay,
// concurrent settlement, stock/cash conservation, and device spooler dispatch.
// Checks the exact decision functions shared with ReferenceHost and FakeSpooler.

export type SettlementFn = typeof settlement;
export type DispatchFn = typeof dispatch;

export type OperationSpec = Readonly<{
  qty: number;
  amountMinor: number;
}>;

export type TerminalPhase =
  | "pending"
  | "in_flight_first"
  | "in_flight_retry"
  | "confirmed"
  | "failed"
  | "unknown";

export type SettlementState = Readonly<{
  writerEpoch: 0 | 1;
  stock: number;
  cash: number;
  terminals: readonly TerminalPhase[];
  committed: readonly number[];
  disclosed: boolean;
  lostConfirmed: boolean;
  nonMonotonic: boolean;
}>;

export type BfsViolation = Readonly<{
  invariant: string;
  detail: string;
  trace: readonly string[];
  state: unknown;
}>;

export type BfsResult<S> = Readonly<{
  ok: boolean;
  statesExplored: number;
  transitionsExplored: number;
  maxDepth: number;
  violations: readonly BfsViolation[];
  reachable: readonly S[];
}>;

export type SettlementModelOptions = Readonly<{
  initialStock?: number;
  ops?: readonly OperationSpec[];
  maxStates?: number;
  settlementFn?: SettlementFn;
  /** Fault-injection hooks for planted-bug interleaving checks. */
  faults?: Readonly<{
    skipStockCheck?: boolean;
    allowConfirmedRegression?: boolean;
    markAmbiguousFailedOnRefuse?: boolean;
  }>;
}>;

export type SpoolerState = Readonly<{
  device: "printer" | "drawer";
  status: Status;
  sentCount: number;
  outputProduced: boolean;
  blindRetry: boolean;
  drawerDuplicated: boolean;
  unverifiedReadBack: boolean;
}>;

export type SpoolerModelOptions = Readonly<{
  device: "printer" | "drawer";
  maxSent?: number;
  maxStates?: number;
  dispatchFn?: DispatchFn;
  faults?: Readonly<{
    allowUnverifiedReadBack?: boolean;
  }>;
}>;

function encodeSettlement(s: SettlementState): string {
  return [
    s.writerEpoch,
    s.stock,
    s.cash,
    s.terminals.join(","),
    s.committed.join(","),
    s.disclosed ? 1 : 0,
    s.lostConfirmed ? 1 : 0,
    s.nonMonotonic ? 1 : 0,
  ].join("|");
}

function checkSettlementInvariants(
  s: SettlementState,
  initialStock: number,
  ops: readonly OperationSpec[],
): { invariant: string; detail: string } | null {
  if (s.stock < 0) {
    return { invariant: "zeroNegativeStock", detail: `stock became negative (${s.stock})` };
  }
  let committedQty = 0;
  let committedCash = 0;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i]!;
    const count = s.committed[i]!;
    const phase = s.terminals[i]!;
    if (count > 1) {
      return { invariant: "singleEffect", detail: `op[${i}] applied ${count} times` };
    }
    if (phase === "confirmed" && count !== 1) {
      return { invariant: "confirmedImpliesCommitted", detail: `op[${i}] confirmed with committed=${count}` };
    }
    if (phase === "failed" && count !== 0) {
      return { invariant: "failedImpliesUncommitted", detail: `op[${i}] marked failed after host commit` };
    }
    committedQty += op.qty * count;
    committedCash += op.amountMinor * count;
  }
  if (s.stock + committedQty !== initialStock) {
    return {
      invariant: "stockConservation",
      detail: `stock(${s.stock}) + committedQty(${committedQty}) !== initialStock(${initialStock})`,
    };
  }
  if (s.cash !== committedCash) {
    return {
      invariant: "cashConservation",
      detail: `cash(${s.cash}) !== committedCash(${committedCash})`,
    };
  }
  if (s.disclosed) {
    return { invariant: "onlyAuthorized", detail: "unauthorized or conflicting operation was not refused" };
  }
  if (s.lostConfirmed) {
    return { invariant: "confirmedMonotonicity", detail: "confirmed terminal entry regressed to non-confirmed state" };
  }
  if (s.nonMonotonic) {
    return { invariant: "monotonicEffects", detail: "committed cash or effect count decreased" };
  }
  return null;
}

function applyDelivery(
  s: SettlementState,
  opIdx: number,
  ops: readonly OperationSpec[],
  currentWriter: boolean,
  authorized: boolean,
  sameDigest: boolean,
  ackDelivered: boolean,
  settlementFn: SettlementFn,
  faults: SettlementModelOptions["faults"],
): SettlementState {
  const op = ops[opIdx]!;
  const priorCommitted = s.committed[opIdx]!;
  const exists = priorCommitted > 0;
  const phase = s.terminals[opIdx]!;
  const result = settlementFn(currentWriter, authorized, exists, sameDigest);

  let disclosed = s.disclosed;
  if (result !== "refuse" && (!currentWriter || !authorized || (exists && !sameDigest))) {
    disclosed = true;
  }

  let stock = s.stock;
  let cash = s.cash;
  const committed = [...s.committed];
  const terminals = [...s.terminals];
  let lostConfirmed = s.lostConfirmed;
  let nonMonotonic = s.nonMonotonic;

  const setTerminal = (next: TerminalPhase) => {
    if (phase === "confirmed" && next !== "confirmed") lostConfirmed = true;
    terminals[opIdx] = next;
  };

  if (result === "apply") {
    const enoughStock = faults?.skipStockCheck ? true : stock >= op.qty;
    if (!enoughStock) {
      // Atomic rollback on insufficient stock: ledger untouched, treated as Refused.
      if (phase === "in_flight_first") {
        setTerminal("failed");
      } else if (phase === "in_flight_retry") {
        setTerminal(faults?.markAmbiguousFailedOnRefuse ? "failed" : "unknown");
      }
    } else {
      const nextStock = stock - op.qty;
      const nextCash = cash + op.amountMinor;
      if (nextCash < cash) nonMonotonic = true;
      stock = nextStock;
      cash = nextCash;
      committed[opIdx] = priorCommitted + 1;
      if (ackDelivered) {
        setTerminal("confirmed");
      } else if (phase !== "confirmed" || faults?.allowConfirmedRegression) {
        setTerminal("unknown");
      }
    }
  } else if (result === "replay") {
    // Idempotent replay: return existing receipt without mutating stock or cash.
    if (ackDelivered) {
      setTerminal("confirmed");
    } else if (phase !== "confirmed" || faults?.allowConfirmedRegression) {
      setTerminal("unknown");
    }
  } else {
    // Refused (stale writer, missing/expired rights, or digest conflict).
    if (phase === "in_flight_first") {
      setTerminal("failed");
    } else if (phase === "in_flight_retry") {
      setTerminal(faults?.markAmbiguousFailedOnRefuse ? "failed" : "unknown");
    } else if (phase === "confirmed" && faults?.allowConfirmedRegression) {
      setTerminal("unknown");
    }
  }

  return {
    writerEpoch: s.writerEpoch,
    stock,
    cash,
    terminals,
    committed,
    disclosed,
    lostConfirmed,
    nonMonotonic,
  };
}

/**
 * Exhaustively explore the bounded concurrent offline POS settlement & replay state space via BFS.
 * Returns every reachable state and fails with the shortest counterexample trace if any invariant breaks.
 */
export function exploreSettlementBfs(options: SettlementModelOptions = {}): BfsResult<SettlementState> {
  const initialStock = options.initialStock ?? 3;
  const ops: readonly OperationSpec[] = options.ops ?? [
    { qty: 2, amountMinor: 200 },
    { qty: 2, amountMinor: 200 },
  ];
  const maxStates = options.maxStates ?? 25_000;
  const settlementFn = options.settlementFn ?? settlement;
  const faults = options.faults;

  const initial: SettlementState = {
    writerEpoch: 0,
    stock: initialStock,
    cash: 0,
    terminals: ops.map(() => "pending"),
    committed: ops.map(() => 0),
    disclosed: false,
    lostConfirmed: false,
    nonMonotonic: false,
  };

  const visited = new Set<string>([encodeSettlement(initial)]);
  const reachable: SettlementState[] = [initial];
  const queue: { state: SettlementState; trace: readonly string[] }[] = [{ state: initial, trace: [] }];
  const violations: BfsViolation[] = [];
  let transitionsExplored = 0;
  let maxDepth = 0;

  const initialCheck = checkSettlementInvariants(initial, initialStock, ops);
  if (initialCheck) {
    violations.push({ ...initialCheck, trace: [], state: initial });
    return { ok: false, statesExplored: 1, transitionsExplored: 0, maxDepth: 0, violations, reachable };
  }

  const enqueue = (next: SettlementState, label: string, parentTrace: readonly string[]) => {
    transitionsExplored += 1;
    const key = encodeSettlement(next);
    if (visited.has(key)) return;
    if (visited.size >= maxStates) {
      throw new Error(`exploreSettlementBfs exceeded maxStates=${maxStates}`);
    }
    visited.add(key);
    reachable.push(next);
    const trace = [...parentTrace, label];
    if (trace.length > maxDepth) maxDepth = trace.length;
    const bad = checkSettlementInvariants(next, initialStock, ops);
    if (bad) {
      violations.push({ ...bad, trace, state: next });
      return;
    }
    queue.push({ state: next, trace });
  };

  for (let head = 0; head < queue.length; head++) {
    const { state, trace } = queue[head]!;

    // 1. Writer epoch rotation (0 -> 1).
    if (state.writerEpoch === 0) {
      enqueue({ ...state, writerEpoch: 1 }, "rotateWriter", trace);
    }

    // 2. Terminal crash / restart while any operation is in flight -> ambiguous ("unknown").
    if (state.terminals.some((t) => t === "in_flight_first" || t === "in_flight_retry")) {
      const crashedTerminals = state.terminals.map((t) =>
        t === "in_flight_first" || t === "in_flight_retry" ? "unknown" : t,
      );
      enqueue({ ...state, terminals: crashedTerminals }, "crashRestart", trace);
    }

    for (let i = 0; i < ops.length; i++) {
      const phase = state.terminals[i]!;

      // 3. Begin submission from pending or unknown.
      if (phase === "pending" || phase === "unknown") {
        const terminals = [...state.terminals];
        terminals[i] = phase === "pending" ? "in_flight_first" : "in_flight_retry";
        enqueue({ ...state, terminals }, `beginSubmit(op${i},from=${phase})`, trace);
      }

      // 4. Host delivery for in-flight operations OR concurrent second-connection replay on confirmed.
      if (phase === "in_flight_first" || phase === "in_flight_retry" || phase === "confirmed") {
        const cases: readonly [boolean, boolean, boolean, boolean][] = [
          // Happy path & lost ACK under current writer + valid rights + canonical digest
          [true, true, true, true],
          [true, true, true, false],
          // Conflicting digest attempt
          [true, true, false, true],
          // Unauthorized / revoked / expired operator
          [true, false, true, true],
          // Stale writer epoch
          [false, true, true, true],
        ];
        for (const [currentWriter, authorized, sameDigest, ackDelivered] of cases) {
          // Stale writer is only reachable after writerEpoch rotated or stale client header; model both.
          if (!currentWriter && state.writerEpoch === 0 && phase === "in_flight_first") {
            // Still allow stale-writer delivery to test fencing from epoch 0 too.
          }
          const next = applyDelivery(
            state,
            i,
            ops,
            currentWriter,
            authorized,
            sameDigest,
            ackDelivered,
            settlementFn,
            faults,
          );
          enqueue(
            next,
            `deliver(op${i},w=${Number(currentWriter)},auth=${Number(authorized)},same=${Number(sameDigest)},ack=${Number(ackDelivered)})`,
            trace,
          );
        }

        // 5. Late transport error arriving from a concurrent connection.
        const terminals = [...state.terminals];
        let lostConfirmed = state.lostConfirmed;
        if (phase === "confirmed") {
          if (faults?.allowConfirmedRegression) {
            terminals[i] = "unknown";
            lostConfirmed = true;
          }
        } else {
          terminals[i] = "unknown";
        }
        enqueue({ ...state, terminals, lostConfirmed }, `transportDrop(op${i})`, trace);
      }
    }

    if (violations.length > 0) break;
  }

  return {
    ok: violations.length === 0,
    statesExplored: visited.size,
    transitionsExplored,
    maxDepth,
    violations,
    reachable,
  };
}

/**
 * Deterministic recovery step: replays every unsettled operation in `order` with
 * current writer authority, valid rights, canonical digest, and reliable delivery.
 */
export function recoverState(
  state: SettlementState,
  ops: readonly OperationSpec[],
  order: readonly number[],
  settlementFn: SettlementFn = settlement,
): SettlementState {
  let cur = state;
  for (const idx of order) {
    const phase = cur.terminals[idx]!;
    if (phase === "failed" || phase === "confirmed") continue;
    const terminals = [...cur.terminals];
    if (phase === "pending") terminals[idx] = "in_flight_first";
    else if (phase === "unknown") terminals[idx] = "in_flight_retry";
    cur = applyDelivery({ ...cur, terminals }, idx, ops, true, true, true, true, settlementFn, undefined);
  }
  return cur;
}

/**
 * Verify deterministic convergence across every reachable state:
 * 1. Every host-committed operation converges to terminal "confirmed" with zero extra stock/cash mutation.
 * 2. Re-running recovery is an exact fixed point (idempotent convergence).
 * 3. When total requested stock fits within initialStock, recovery in any permutation converges identically.
 */
export function verifyDeterministicConvergence(
  reachable: readonly SettlementState[],
  initialStock: number,
  ops: readonly OperationSpec[],
  settlementFn: SettlementFn = settlement,
): Readonly<{ ok: boolean; checkedStates: number; error?: string }> {
  const forward = ops.map((_, i) => i);
  const reverse = [...forward].reverse();
  const totalDemand = ops.reduce((sum, op) => sum + op.qty, 0);

  for (const s of reachable) {
    const once = recoverState(s, ops, forward, settlementFn);
    const twice = recoverState(once, ops, forward, settlementFn);
    if (encodeSettlement(once) !== encodeSettlement(twice)) {
      return { ok: false, checkedStates: reachable.length, error: "recovery is not idempotent (failed fixed-point check)" };
    }
    for (let i = 0; i < ops.length; i++) {
      if (s.committed[i]! === 1) {
        if (once.terminals[i] !== "confirmed" || once.committed[i] !== 1) {
          return {
            ok: false,
            checkedStates: reachable.length,
            error: `host-committed op[${i}] did not converge cleanly to confirmed (got phase=${once.terminals[i]}, committed=${once.committed[i]})`,
          };
        }
      }
      if (once.committed[i]! === 1 && once.terminals[i] !== "confirmed") {
        return {
          ok: false,
          checkedStates: reachable.length,
          error: `committed op[${i}] ended in ${once.terminals[i]} instead of confirmed`,
        };
      }
      if (once.terminals[i] === "unknown" && once.stock >= ops[i]!.qty) {
        return {
          ok: false,
          checkedStates: reachable.length,
          error: `unsettled op[${i}] remained unknown despite sufficient stock (${once.stock} >= ${ops[i]!.qty})`,
        };
      }
      if (once.terminals[i] === "pending" || once.terminals[i] === "in_flight_first" || once.terminals[i] === "in_flight_retry") {
        return {
          ok: false,
          checkedStates: reachable.length,
          error: `unsettled op[${i}] remained ${once.terminals[i]} after recovery`,
        };
      }
    }
    if (totalDemand <= initialStock) {
      const fromReverse = recoverState(s, ops, reverse, settlementFn);
      if (
        once.stock !== fromReverse.stock ||
        once.cash !== fromReverse.cash ||
        once.committed.join(",") !== fromReverse.committed.join(",") ||
        once.terminals.join(",") !== fromReverse.terminals.join(",")
      ) {
        return {
          ok: false,
          checkedStates: reachable.length,
          error: `order-dependent convergence when demand (${totalDemand}) <= initialStock (${initialStock})`,
        };
      }
    }
  }
  return { ok: true, checkedStates: reachable.length };
}

function encodeSpooler(s: SpoolerState): string {
  return [
    s.device,
    s.status,
    s.sentCount,
    s.outputProduced ? 1 : 0,
    s.blindRetry ? 1 : 0,
    s.drawerDuplicated ? 1 : 0,
    s.unverifiedReadBack ? 1 : 0,
  ].join("|");
}

function checkSpoolerInvariants(s: SpoolerState): { invariant: string; detail: string } | null {
  if (s.blindRetry) {
    return { invariant: "noBlindRetry", detail: `${s.device} dispatched blindly after prior send` };
  }
  if (s.drawerDuplicated) {
    return { invariant: "noDrawerDuplicate", detail: `drawer dispatched ${s.sentCount} times` };
  }
  if (s.unverifiedReadBack) {
    return { invariant: "noUnverifiedReadBack", detail: `${s.device} confirmed read-back without hardware output` };
  }
  if (s.status === "confirmed" && !s.outputProduced) {
    return { invariant: "confirmedHasOutput", detail: `${s.device} reached confirmed without any produced output` };
  }
  return null;
}

/**
 * Exhaustively explore the device spooler (printer / cash drawer) dispatch & crash-recovery state space via BFS.
 */
export function exploreSpoolerBfs(options: SpoolerModelOptions): BfsResult<SpoolerState> {
  const { device, dispatchFn = dispatch, maxSent = 4, maxStates = 10_000, faults } = options;
  const isPrinter = device === "printer";

  const initial: SpoolerState = {
    device,
    status: "pending",
    sentCount: 0,
    outputProduced: false,
    blindRetry: false,
    drawerDuplicated: false,
    unverifiedReadBack: false,
  };

  const visited = new Set<string>([encodeSpooler(initial)]);
  const reachable: SpoolerState[] = [initial];
  const queue: { state: SpoolerState; trace: readonly string[] }[] = [{ state: initial, trace: [] }];
  const violations: BfsViolation[] = [];
  let transitionsExplored = 0;
  let maxDepth = 0;

  const enqueue = (next: SpoolerState, label: string, parentTrace: readonly string[]) => {
    transitionsExplored += 1;
    const key = encodeSpooler(next);
    if (visited.has(key)) return;
    if (visited.size >= maxStates) {
      throw new Error(`exploreSpoolerBfs exceeded maxStates=${maxStates}`);
    }
    visited.add(key);
    reachable.push(next);
    const trace = [...parentTrace, label];
    if (trace.length > maxDepth) maxDepth = trace.length;
    const bad = checkSpoolerInvariants(next);
    if (bad) {
      violations.push({ ...bad, trace, state: next });
      return;
    }
    queue.push({ state: next, trace });
  };

  for (let head = 0; head < queue.length; head++) {
    const { state, trace } = queue[head]!;

    // 1. Dispatch attempt (with or without explicit duplicate approval).
    if (state.sentCount < maxSent) {
      for (const approved of [false, true]) {
        const action = dispatchFn(state.status, isPrinter, approved);
        if (action === "hold") continue;
        const blindRetry = state.blindRetry || (state.sentCount > 0 && (action !== "duplicate" || !isPrinter || !approved));
        const drawerDuplicated = state.drawerDuplicated || (!isPrinter && state.sentCount > 0);
        enqueue(
          {
            ...state,
            status: "in_flight",
            sentCount: state.sentCount + 1,
            blindRetry,
            drawerDuplicated,
          },
          `attempt(${device},approved=${approved})->${action}`,
          trace,
        );
      }
    }

    // 2. Hardware/transport finish outcomes while in_flight.
    if (state.status === "in_flight") {
      enqueue({ ...state, status: "confirmed", outputProduced: true }, "finish(ok)", trace);
      enqueue({ ...state, status: "unknown", outputProduced: true }, "finish(lostAck)", trace);
      enqueue({ ...state, status: "unknown" }, "finish(missingOrCrash)", trace);
    }

    // 3. Hardware read-back while unknown.
    if (state.status === "unknown") {
      if (state.outputProduced) {
        enqueue({ ...state, status: "confirmed" }, "readBack(verified)", trace);
      } else if (faults?.allowUnverifiedReadBack) {
        enqueue({ ...state, status: "confirmed", unverifiedReadBack: true }, "readBack(unverified)", trace);
      }
    }

    // 4. Advance to next operation once confirmed.
    if (state.status === "confirmed") {
      enqueue(
        {
          ...state,
          status: "pending",
          sentCount: 0,
          outputProduced: false,
        },
        "nextOperation",
        trace,
      );
    }

    if (violations.length > 0) break;
  }

  return {
    ok: violations.length === 0,
    statesExplored: visited.size,
    transitionsExplored,
    maxDepth,
    violations,
    reachable,
  };
}

// Single-operation TLA+ action interface kept in sync with the BFS model above.
let committed = false;
let repeated = false;
let disclosed = false;
let device: Status = "pending";
let sent = false;
let blind = false;

export function resetModel() {
  committed = false;
  repeated = false;
  disclosed = false;
  device = "pending";
  sent = false;
  blind = false;
}

export function submit(current: boolean, rights: boolean, same: boolean) {
  const result = settlement(current, rights, committed, same);
  if (result !== "refuse" && (!current || !rights || (committed && !same))) disclosed = true;
  if (result === "apply") {
    if (committed) repeated = true;
    committed = true;
  }
}

export function attempt(printer: boolean, approved: boolean) {
  const action = dispatch(device, printer, approved);
  if (action !== "hold") {
    if (sent && (action !== "duplicate" || !printer || !approved)) blind = true;
    sent = true;
    device = "in_flight";
  }
}

export function finish(ack: boolean) {
  if (device === "in_flight") device = ack ? "confirmed" : "unknown";
}

export function nextOperation() {
  committed = false;
  device = "pending";
  sent = false;
}

export const singleEffect = () => !repeated;
export const onlyAuthorized = () => !disclosed;
export const noBlindRetry = () => !blind;
