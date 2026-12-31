// origin: workspace. Lightweight client realtime pub/sub handles for ephemeral typing and outbound-sending updates (no server imports).
import type { Source } from './model.ts'

/** Ephemeral typing event pushed over `/follow` SSE and fanned out across tabs. */
export interface EphemeralTyping { thread: string; who: string; writes: boolean; at: number }
/** Reactive outbound-sending update pushed over `/follow` SSE and fanned out across tabs. */
export interface SendUpdate { at: number; reason?: string }

export interface RealtimeBus {
  emitTyping(thread: string, writes: boolean): Promise<void>
  onTyping(run: (event: EphemeralTyping) => void): () => void
  onSendUpdate(run: (event: SendUpdate) => void): () => void
}

const realtimeBuses = new WeakMap<Source, RealtimeBus>()

/** Bind a server-backed source's SSE handlers to the lightweight client realtime bus. */
export function registerRealtimeBus(source: Source, bus: RealtimeBus): void {
  realtimeBuses.set(source, bus)
}

/** Publish an ephemeral typing signal to the server (never writes to SQLite). */
export function emitTyping(source: Source, thread: string, writes: boolean): Promise<void> {
  return realtimeBuses.get(source)?.emitTyping(thread, writes) ?? Promise.resolve()
}

/** Subscribe to ephemeral typing signals arriving over `/follow` SSE (including follower tabs). */
export function onTyping(source: Source, run: (event: EphemeralTyping) => void): () => void {
  return realtimeBuses.get(source)?.onTyping(run) ?? (() => {})
}

/** Subscribe to reactive outbound-sending updates arriving over `/follow` SSE (including follower tabs). */
export function onSendUpdate(source: Source, run: (event: SendUpdate) => void): () => void {
  return realtimeBuses.get(source)?.onSendUpdate(run) ?? (() => {})
}
