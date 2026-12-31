// origin: siso build. Pure per-cell FIFO save queue with optimistic overlay, ordered patches, rollback and conflict state.
import type { GridPatch, GridSaveResult } from './types.ts'

export type CellSaveStatus = 'idle' | 'saving' | 'refused' | 'conflict'

export interface CellConflict {
  localValue: unknown
  serverValue: unknown
  serverVersion?: string | number
  reason?: string
}

export interface CellOverlay {
  status: CellSaveStatus
  /** Optimistic value shown on screen while saving, or after conflict until resolved. */
  value: unknown
  /** Confirmed value to roll back to if the latest patch is refused. */
  baseValue: unknown
  /** Sequence number of the latest user edit on this cell. */
  latestSeq: number
  /** Error message when refused. */
  reason?: string
  /** Conflict details when server reported a newer concurrent edit. */
  conflict?: CellConflict
}

export const cellKey = (rowId: string, colId: string) => `${rowId}\0${colId}`

export interface QueuedTask<T> {
  key: string
  seq: number
  patch: GridPatch<T>
  send: (patch: GridPatch<T>) => Promise<GridSaveResult | void>
  resolve: (result: GridSaveResult) => void
}

/**
 * Coordinates optimistic cell edits so patches to ONE cell are always sent strictly in order,
 * while the LAST edit always wins on screen (an earlier failure never clobbers a newer queued edit).
 */
export class CellSaveQueue<T = unknown> {
  private seq = 0
  private overlays = new Map<string, CellOverlay>()
  private chains = new Map<string, Promise<void>>()
  private listeners = new Set<() => void>()

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /** Goes up with every change, so a screen knows when to draw again. */
  readonly version = () => this.turn
  private turn = 0
  private emit() {
    this.turn++
    for (const listener of this.listeners) listener()
  }

  getOverlay(rowId: string, colId: string): CellOverlay | undefined {
    return this.overlays.get(cellKey(rowId, colId))
  }

  getOverlays(): ReadonlyMap<string, CellOverlay> {
    return this.overlays
  }

  /** Number of cells currently saving, refused, or conflicted. */
  getActiveCount(): number {
    return this.overlays.size
  }

  /** Enqueue an edit for one cell. Updates screen state immediately, sends in FIFO order per cell. */
  enqueue(
    params: {
      rowId: string
      colId: string
      value: unknown
      baseValue: unknown
      version?: string | number
      row?: T
    },
    send: (patch: GridPatch<T>) => Promise<GridSaveResult | void>,
  ): Promise<GridSaveResult> {
    const key = cellKey(params.rowId, params.colId)
    const seq = ++this.seq
    const existing = this.overlays.get(key)
    const baseValue = existing ? existing.baseValue : params.baseValue
    const previousValue = existing ? existing.value : params.baseValue

    const patch: GridPatch<T> = {
      rowId: params.rowId,
      colId: params.colId,
      value: params.value,
      previousValue,
      version: params.version,
      idempotencyKey: `${params.rowId}:${params.colId}:${seq}`,
      row: params.row,
    }

    // Optimistic update: last edit always wins on screen.
    this.overlays.set(key, {
      status: 'saving',
      value: params.value,
      baseValue,
      latestSeq: seq,
    })
    this.emit()

    const prevChain = this.chains.get(key) ?? Promise.resolve()
    let resolveResult!: (res: GridSaveResult) => void
    const resultPromise = new Promise<GridSaveResult>((resolve) => {
      resolveResult = resolve
    })

    const nextChain = prevChain
      .catch(() => {})
      .then(async () => {
        let outcome: GridSaveResult
        try {
          const raw = await send(patch)
          outcome = raw ?? { ok: true, value: params.value }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          outcome = { ok: false, kind: 'refused', reason: msg || 'Save failed' }
        }

        const current = this.overlays.get(key)
        const isLatest = current != null && current.latestSeq === seq

        if (outcome.ok) {
          if (isLatest) {
            // Confirmed! Commit base value and clear overlay.
            this.overlays.delete(key)
          } else if (current) {
            // Earlier patch succeeded; update baseValue so a future rollback lands here.
            this.overlays.set(key, { ...current, baseValue: outcome.value ?? params.value })
          }
        } else if (outcome.kind === 'conflict') {
          if (isLatest) {
            this.overlays.set(key, {
              status: 'conflict',
              value: params.value,
              baseValue: outcome.serverValue,
              latestSeq: seq,
              reason: outcome.reason,
              conflict: {
                localValue: params.value,
                serverValue: outcome.serverValue,
                serverVersion: outcome.serverVersion,
                reason: outcome.reason,
              },
            })
          }
        } else {
          // Refused: ONLY roll back if this patch is still the latest one on this cell.
          if (isLatest) {
            this.overlays.set(key, {
              status: 'refused',
              value: current.baseValue,
              baseValue: current.baseValue,
              latestSeq: seq,
              reason: outcome.reason,
            })
          }
        }

        this.emit()
        resolveResult(outcome)
      })

    this.chains.set(key, nextChain)
    nextChain.finally(() => {
      if (this.chains.get(key) === nextChain) {
        this.chains.delete(key)
      }
    })

    return resultPromise
  }

  /** Clear a refusal message or accept the server value on a conflict. */
  dismiss(rowId: string, colId: string) {
    const key = cellKey(rowId, colId)
    if (this.overlays.delete(key)) this.emit()
  }

  /** Resolve a conflict by keeping the server's value. */
  acceptServer(rowId: string, colId: string): unknown {
    const key = cellKey(rowId, colId)
    const ov = this.overlays.get(key)
    const serverVal = ov?.conflict?.serverValue
    this.overlays.delete(key)
    this.emit()
    return serverVal
  }
}
