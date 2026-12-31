// origin: siso build. Pure keyboard navigation and edit-mode state machine for RecordGrid (no React, no DOM).
import type { CellCoord, CellRange } from './types.ts'

export type GridMode = 'nav' | 'edit'

export interface GridKeyState {
  mode: GridMode
  focus: CellCoord | null
  /** Selection anchor (equals focus when no range is extended). */
  anchor: CellCoord | null
  /** Initial text seeded into the inline editor when entering edit mode. */
  editSeed: string | null
  /** Whether entering edit mode replaced the existing cell value (true for typing, false for F2). */
  editReplace: boolean
}

export interface GridKeyEvent {
  key: string
  shiftKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
}

export interface GridKeyContext {
  rowCount: number
  colCount: number
  pageSize?: number
  readOnly?: boolean
  /** Optional check whether the currently focused cell is editable. Defaults to true. */
  canEdit?: (coord: CellCoord) => boolean
  /** Whether the active column editor is multiline (e.g. longText) so Enter inserts newline unless Ctrl/Cmd+Enter. */
  isMultiline?: boolean
}

export type GridKeyEffect =
  | { type: 'none' }
  | { type: 'scroll'; coord: CellCoord }
  | { type: 'startEdit'; coord: CellCoord; seed: string | null; replace: boolean }
  | { type: 'commit'; coord: CellCoord; moveTo?: CellCoord }
  | { type: 'cancelEdit'; coord: CellCoord }
  | { type: 'clear'; range: CellRange }
  | { type: 'copy'; range: CellRange }
  | { type: 'cut'; range: CellRange }
  | { type: 'paste'; coord: CellCoord }
  | { type: 'fillDown'; range: CellRange }
  | { type: 'undo' }
  | { type: 'redo' }

export interface GridKeyResult {
  state: GridKeyState
  effects: GridKeyEffect[]
  handled: boolean
}

export function createGridKeyState(): GridKeyState {
  return { mode: 'nav', focus: null, anchor: null, editSeed: null, editReplace: false }
}

export function normalizeRange(anchor: CellCoord, focus: CellCoord): CellRange {
  return {
    start: { row: Math.min(anchor.row, focus.row), col: Math.min(anchor.col, focus.col) },
    end: { row: Math.max(anchor.row, focus.row), col: Math.max(anchor.col, focus.col) },
  }
}

export function getSelectionRange(state: GridKeyState): CellRange | null {
  if (!state.focus) return null
  return normalizeRange(state.anchor ?? state.focus, state.focus)
}

export function isCoordInRange(coord: CellCoord, range: CellRange | null): boolean {
  if (!range) return false
  return (
    coord.row >= range.start.row &&
    coord.row <= range.end.row &&
    coord.col >= range.start.col &&
    coord.col <= range.end.col
  )
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

function clampCoord(coord: CellCoord, ctx: GridKeyContext): CellCoord {
  return {
    row: clamp(coord.row, 0, Math.max(0, ctx.rowCount - 1)),
    col: clamp(coord.col, 0, Math.max(0, ctx.colCount - 1)),
  }
}

/** Tab moves horizontally and wraps across row boundaries. */
function stepTab(coord: CellCoord, backward: boolean, ctx: GridKeyContext): CellCoord {
  if (ctx.rowCount <= 0 || ctx.colCount <= 0) return coord
  if (backward) {
    if (coord.col > 0) return { row: coord.row, col: coord.col - 1 }
    if (coord.row > 0) return { row: coord.row - 1, col: ctx.colCount - 1 }
    return { row: 0, col: 0 }
  }
  if (coord.col < ctx.colCount - 1) return { row: coord.row, col: coord.col + 1 }
  if (coord.row < ctx.rowCount - 1) return { row: coord.row + 1, col: 0 }
  return { row: ctx.rowCount - 1, col: ctx.colCount - 1 }
}

/**
 * Pure reducer for RecordGrid keyboard interactions.
 * Separates moving ('nav') from typing ('edit').
 */
export function reduceGridKey(
  state: GridKeyState,
  event: GridKeyEvent,
  ctx: GridKeyContext,
): GridKeyResult {
  const { rowCount, colCount } = ctx
  if (rowCount <= 0 || colCount <= 0) {
    return { state, effects: [], handled: false }
  }

  const mod = Boolean(event.ctrlKey || event.metaKey)
  const shift = Boolean(event.shiftKey)
  const alt = Boolean(event.altKey)
  const pageSize = Math.max(1, ctx.pageSize ?? 15)
  const focus = state.focus ? clampCoord(state.focus, ctx) : { row: 0, col: 0 }
  const anchor = state.anchor ? clampCoord(state.anchor, ctx) : focus
  const key = event.key
  const lower = key.length === 1 ? key.toLowerCase() : key

  // --- EDIT MODE ---
  if (state.mode === 'edit') {
    if (key === 'Escape') {
      return {
        state: { ...state, mode: 'nav', focus, anchor: focus, editSeed: null, editReplace: false },
        effects: [{ type: 'cancelEdit', coord: focus }],
        handled: true,
      }
    }
    if (key === 'Tab') {
      const next = stepTab(focus, shift, ctx)
      return {
        state: { mode: 'nav', focus: next, anchor: next, editSeed: null, editReplace: false },
        effects: [
          { type: 'commit', coord: focus, moveTo: next },
          { type: 'scroll', coord: next },
        ],
        handled: true,
      }
    }
    if (key === 'Enter' && (!ctx.isMultiline || mod)) {
      const next = clampCoord({ row: focus.row + (shift ? -1 : 1), col: focus.col }, ctx)
      return {
        state: { mode: 'nav', focus: next, anchor: next, editSeed: null, editReplace: false },
        effects: [
          { type: 'commit', coord: focus, moveTo: next },
          { type: 'scroll', coord: next },
        ],
        handled: true,
      }
    }
    // While editing, all other keys belong to the input editor.
    return { state, effects: [], handled: false }
  }

  // --- NAV MODE ---
  const moveTo = (target: CellCoord, extendRange: boolean): GridKeyResult => {
    const next = clampCoord(target, ctx)
    return {
      state: {
        mode: 'nav',
        focus: next,
        anchor: extendRange ? anchor : next,
        editSeed: null,
        editReplace: false,
      },
      effects: [{ type: 'scroll', coord: next }],
      handled: true,
    }
  }

  // Undo / Redo: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y
  if (mod && !alt && lower === 'z') {
    return {
      state: { ...state, focus, anchor },
      effects: [{ type: shift ? 'redo' : 'undo' }],
      handled: true,
    }
  }
  if (mod && !alt && !shift && lower === 'y') {
    return {
      state: { ...state, focus, anchor },
      effects: [{ type: 'redo' }],
      handled: true,
    }
  }

  // Clipboard & Fill Down: Ctrl/Cmd+C, X, V, D
  if (mod && !alt && !shift) {
    const range = normalizeRange(anchor, focus)
    if (lower === 'c') return { state: { ...state, focus, anchor }, effects: [{ type: 'copy', range }], handled: true }
    if (lower === 'x') {
      if (ctx.readOnly) return { state: { ...state, focus, anchor }, effects: [{ type: 'copy', range }], handled: true }
      return { state: { ...state, focus, anchor }, effects: [{ type: 'cut', range }], handled: true }
    }
    if (lower === 'v') {
      if (ctx.readOnly) return { state: { ...state, focus, anchor }, effects: [], handled: true }
      return { state: { ...state, focus, anchor }, effects: [{ type: 'paste', coord: focus }], handled: true }
    }
    if (lower === 'd') {
      if (ctx.readOnly) return { state: { ...state, focus, anchor }, effects: [], handled: true }
      const fillRange =
        range.start.row === range.end.row && focus.row > 0
          ? { start: { row: focus.row - 1, col: range.start.col }, end: { row: focus.row, col: range.end.col } }
          : range
      return { state: { ...state, focus, anchor }, effects: [{ type: 'fillDown', range: fillRange }], handled: true }
    }
  }

  // Arrow navigation (Shift extends range)
  if (key === 'ArrowUp') return moveTo({ row: focus.row - 1, col: focus.col }, shift)
  if (key === 'ArrowDown') return moveTo({ row: focus.row + 1, col: focus.col }, shift)
  if (key === 'ArrowLeft') return moveTo({ row: focus.row, col: focus.col - 1 }, shift)
  if (key === 'ArrowRight') return moveTo({ row: focus.row, col: focus.col + 1 }, shift)

  // Tab wraps at row ends
  if (key === 'Tab') {
    const next = stepTab(focus, shift, ctx)
    return moveTo(next, false)
  }

  // Enter moves down (Shift+Enter moves up)
  if (key === 'Enter') {
    return moveTo({ row: focus.row + (shift ? -1 : 1), col: focus.col }, false)
  }

  // Home / End / PageUp / PageDown
  if (key === 'Home') {
    return moveTo(mod ? { row: 0, col: 0 } : { row: focus.row, col: 0 }, shift)
  }
  if (key === 'End') {
    return moveTo(mod ? { row: rowCount - 1, col: colCount - 1 } : { row: focus.row, col: colCount - 1 }, shift)
  }
  if (key === 'PageUp') {
    return moveTo({ row: focus.row - pageSize, col: focus.col }, shift)
  }
  if (key === 'PageDown') {
    return moveTo({ row: focus.row + pageSize, col: focus.col }, shift)
  }

  // Escape collapses range to focus cell
  if (key === 'Escape') {
    if (anchor.row !== focus.row || anchor.col !== focus.col) {
      return {
        state: { ...state, mode: 'nav', focus, anchor: focus },
        effects: [],
        handled: true,
      }
    }
    return {
      state: { ...state, mode: 'nav', focus: null, anchor: null },
      effects: [],
      handled: true,
    }
  }

  // Delete / Backspace clears range
  if (key === 'Delete' || key === 'Backspace') {
    if (ctx.readOnly) return { state: { ...state, focus, anchor }, effects: [], handled: true }
    const range = normalizeRange(anchor, focus)
    return {
      state: { ...state, focus, anchor },
      effects: [{ type: 'clear', range }],
      handled: true,
    }
  }

  // F2 starts editing and keeps current value
  if (key === 'F2') {
    const allowed = !ctx.readOnly && (ctx.canEdit ? ctx.canEdit(focus) : true)
    if (!allowed) return { state: { ...state, focus, anchor }, effects: [], handled: true }
    return {
      state: { mode: 'edit', focus, anchor: focus, editSeed: null, editReplace: false },
      effects: [{ type: 'startEdit', coord: focus, seed: null, replace: false }],
      handled: true,
    }
  }

  // Printable character starts editing and replaces
  if (key.length === 1 && !mod && !alt) {
    const allowed = !ctx.readOnly && (ctx.canEdit ? ctx.canEdit(focus) : true)
    if (!allowed) return { state: { ...state, focus, anchor }, effects: [], handled: true }
    return {
      state: { mode: 'edit', focus, anchor: focus, editSeed: key, editReplace: true },
      effects: [{ type: 'startEdit', coord: focus, seed: key, replace: true }],
      handled: true,
    }
  }

  return { state, effects: [], handled: false }
}
