// origin: siso build. Pure 100-step undo/redo history that never overwrites a cell someone else changed since.

export const MAX_UNDO_STEPS = 100

export interface CellDelta {
  rowId: string
  colId: string
  before: unknown
  after: unknown
}

export interface HistoryEntry {
  id: string
  label: string
  deltas: CellDelta[]
  at: number
}

export interface GridHistory {
  past: HistoryEntry[]
  future: HistoryEntry[]
  limit: number
}

export interface SkippedDelta {
  rowId: string
  colId: string
  expected: unknown
  current: unknown
  reason: string
}

export interface UndoRedoResult {
  history: GridHistory
  /** Deltas safe to apply back to the grid. */
  applied: Array<{ rowId: string; colId: string; value: unknown; previousValue: unknown }>
  /** Deltas skipped because the cell was changed elsewhere since. */
  skipped: SkippedDelta[]
  entry: HistoryEntry | null
}

export function createHistory(limit = MAX_UNDO_STEPS): GridHistory {
  return { past: [], future: [], limit: Math.max(1, limit) }
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (a == null && b == null) return true
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => valuesEqual(v, b[i]))
  }
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
    const ka = Object.keys(a as Record<string, unknown>)
    const kb = Object.keys(b as Record<string, unknown>)
    if (ka.length !== kb.length) return false
    return ka.every((k) => valuesEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  }
  return false
}

/** Push a batch of cell changes as one undo step (no-op if empty or unchanged). */
export function pushHistory(
  history: GridHistory,
  deltas: CellDelta[],
  label = 'edit',
  at = Date.now(),
): GridHistory {
  const real = deltas.filter((d) => !valuesEqual(d.before, d.after))
  if (!real.length) return history
  const entry: HistoryEntry = {
    id: `h-${at}-${history.past.length}`,
    label,
    deltas: real,
    at,
  }
  const past = [...history.past, entry]
  const trimmed = past.length > history.limit ? past.slice(past.length - history.limit) : past
  return {
    past: trimmed,
    future: [],
    limit: history.limit,
  }
}

/** Undo the latest step, refusing to overwrite any cell whose current value no longer matches `after`. */
export function undoHistory(
  history: GridHistory,
  getCurrent: (rowId: string, colId: string) => unknown,
  changedElsewhereReason = 'Changed by someone else since',
): UndoRedoResult {
  if (!history.past.length) {
    return { history, applied: [], skipped: [], entry: null }
  }
  const entry = history.past[history.past.length - 1]!
  const past = history.past.slice(0, -1)
  const applied: UndoRedoResult['applied'] = []
  const skipped: SkippedDelta[] = []

  for (const d of entry.deltas) {
    const current = getCurrent(d.rowId, d.colId)
    if (!valuesEqual(current, d.after)) {
      skipped.push({
        rowId: d.rowId,
        colId: d.colId,
        expected: d.after,
        current,
        reason: changedElsewhereReason,
      })
    } else {
      applied.push({
        rowId: d.rowId,
        colId: d.colId,
        value: d.before,
        previousValue: d.after,
      })
    }
  }

  return {
    history: {
      past,
      future: [entry, ...history.future].slice(0, history.limit),
      limit: history.limit,
    },
    applied,
    skipped,
    entry,
  }
}

/** Redo the next step, refusing to overwrite any cell whose current value no longer matches `before`. */
export function redoHistory(
  history: GridHistory,
  getCurrent: (rowId: string, colId: string) => unknown,
  changedElsewhereReason = 'Changed by someone else since',
): UndoRedoResult {
  if (!history.future.length) {
    return { history, applied: [], skipped: [], entry: null }
  }
  const entry = history.future[0]!
  const future = history.future.slice(1)
  const applied: UndoRedoResult['applied'] = []
  const skipped: SkippedDelta[] = []

  for (const d of entry.deltas) {
    const current = getCurrent(d.rowId, d.colId)
    if (!valuesEqual(current, d.before)) {
      skipped.push({
        rowId: d.rowId,
        colId: d.colId,
        expected: d.before,
        current,
        reason: changedElsewhereReason,
      })
    } else {
      applied.push({
        rowId: d.rowId,
        colId: d.colId,
        value: d.after,
        previousValue: d.before,
      })
    }
  }

  return {
    history: {
      past: [...history.past, entry].slice(-history.limit),
      future,
      limit: history.limit,
    },
    applied,
    skipped,
    entry,
  }
}
