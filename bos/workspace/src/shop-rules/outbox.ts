import { currency, ensure, identifier, label, minor, signedMinor } from "./money.ts"

export type Effect = { id: string; payload: Record<string, string>; amount: bigint; currency: string }
export type Dispatch = { effect: Effect; state: "queued" | "claimed" | "pending" | "verified"; token?: string; epoch: bigint }
export type Fence = { epoch: bigint; paused: boolean; zeroEgress?: boolean }

export function enqueue(effect: Effect, epoch: bigint): Dispatch {
  identifier(effect.id)
  currency(effect.currency)
  signedMinor(effect.amount)
  ensure(Object.getPrototypeOf(effect.payload) === Object.prototype &&
    Object.values(effect.payload).every(v => typeof v === "string"), "invalid payload")
  return { effect: structuredClone(effect), state: "queued", epoch: minor(epoch) }
}

// A restore invalidates claims. Pending writes must still be independently verified.
export function restoreWriter(row: Dispatch, epoch: bigint): Dispatch {
  ensure(minor(epoch) > row.epoch, "stale restore")
  return { effect: row.effect, epoch, state: row.state === "claimed" ? "queued" : row.state }
}

export function dispatch(row: Dispatch, fence: Fence,
  action: { kind: "claim" | "send"; token: string } | { kind: "probe"; observed: Effect | null }): Dispatch {
  ensure(fence.paused === false && !fence.zeroEgress && fence.epoch === row.epoch, "writer fenced")
  if (action.kind === "claim") {
    ensure(row.state === "queued", "already claimed")
    return { ...row, state: "claimed", token: label(action.token) }
  }
  if (action.kind === "send") {
    ensure(row.state === "claimed" && row.token === label(action.token), "invalid claim")
    // Commit this state before external I/O. A timeout never queues a second send.
    return { effect: row.effect, epoch: row.epoch, state: "pending" }
  }
  ensure(row.state === "pending" && action.kind === "probe", "no pending read-back")
  const a = row.effect, b = action.observed
  if (!b || a.id !== b.id || a.amount !== b.amount || a.currency !== b.currency ||
      Object.keys(a.payload).length !== Object.keys(b.payload).length ||
      Object.entries(a.payload).some(([k, v]) => !Object.hasOwn(b.payload, k) || b.payload[k] !== v)) return row
  return { ...row, state: "verified" }
}
