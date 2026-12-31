// uihub: siso:bos-record-grid
// Editable spreadsheet-grade grid for Agency OS: virtualized rows and columns, pinned leading columns, pure keyboard
// state machine, TSV copy/paste with refusal reporting, 100-step safe undo, ordered optimistic saves with conflict
// resolution, grouping with subtotals, sorting, hidden columns, new-row line, bulk bar, and phone list+form.
import { useSyncExternalStore, useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSized } from '../hooks/page.ts'
import { useAfter, useNextFrame } from '../hooks/time.ts'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  Columns3,
  Download,
  Lock,
  Redo2,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react'
import { Button, formatMoney, formatNumber, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import { GridCellDisplay, GridInlineEditor } from './cell-render.tsx'
import { formatCsv, formatTsv, parseCellText, parseTsv, planPaste } from './clipboard.ts'
import { createHistory, pushHistory, redoHistory, undoHistory, type CellDelta } from './history.ts'
import {
  createGridKeyState,
  getSelectionRange,
  isCoordInRange,
  reduceGridKey,
  type GridKeyState,
} from './keyboard.ts'
import { CellSaveQueue, cellKey } from './saving.ts'
import {
  GRID_GROUP_HEIGHT,
  GRID_HEADER_HEIGHT,
  GRID_ROW_HEIGHT,
  GRID_SELECT_WIDTH,
  GRID_TOTAL_HEIGHT,
  defaultColumnWidth,
  getCellValue,
  getEditLockReason,
  isNumericColumn,
  type CellCoord,
  type CellRange,
  type GridColumn,
  type GridSort,
  type RecordGridProps,
} from './types.ts'
import { buildColumnPrefix, computeColumnWindow, computeRowWindow, scrollOffsetForCell } from './virtualizer.ts'
import './grid.css'

const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })

function compareValues(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  return collator.compare(String(a), String(b))
}

function formatTotalValue<T>(col: GridColumn<T>, value: number): string {
  if (col.type === 'money' || (col.type === 'calculated' && col.numeric)) return formatMoney(value)
  return formatNumber(value)
}

interface DisplayItem<T> {
  kind: 'row' | 'group'
  key: string
  row?: T
  rowIndex?: number
  groupValue?: string
  groupLabel?: string
  groupTone?: string
  groupCount?: number
  groupSums?: Record<string, number>
}

interface GridNotice {
  tone: 'neutral' | 'ok' | 'warn'
  message: string
  details?: string[]
}

export function RecordGrid<T>({
  rows,
  columns,
  rowKey,
  label,
  rowVersion,
  pinnedCount = 1,
  columnWidths,
  onColumnWidthsChange,
  onChange,
  onCreateRow,
  initialSort = null,
  initialGroupBy = null,
  bulkActions = [],
  maxHeight = 'min(72vh, 560px)',
  showTotals = true,
  showNewRow,
  showToolbar = true,
  compact = false,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: RecordGridProps<T>) {
  const t = useBosT()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const cellRefs = useRef(new Map<string, HTMLElement>())

  // View state
  const [sort, setSort] = useState<GridSort | null>(initialSort)
  const [groupBy, setGroupBy] = useState<string | null>(initialGroupBy)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set())
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(() => new Set(columns.filter((c) => c.hidden).map((c) => c.id)))
  const [localWidths, setLocalWidths] = useState<Record<string, number>>({})
  const [draggingCol, setDraggingCol] = useState<string | null>(null)

  // Local committed mirror of edits when host updates asynchronously (or demo has no state wrapper)
  const [committedValues, setCommittedValues] = useState<Map<string, unknown>>(() => new Map())
  const [versions, setVersions] = useState<Map<string, string | number>>(() => new Map())

  // Save queue & overlay version counter
  const saveQueueRef = useRef<CellSaveQueue<T> | null>(null)
  if (!saveQueueRef.current) saveQueueRef.current = new CellSaveQueue<T>()
  const saveQueue = saveQueueRef.current

  useSyncExternalStore(saveQueue.subscribe, saveQueue.version, saveQueue.version)

  // History (100 steps)
  const [history, setHistory] = useState(() => createHistory(100))

  // Keyboard state machine
  const [keyState, setKeyState] = useState<GridKeyState>(() => createGridKeyState())

  // Scroll & viewport measurements
  const [viewport, setViewport] = useState({ scrollTop: 0, scrollLeft: 0, height: 480, width: 960 }), soon = useNextFrame()

  // Bulk selection
  const [ticked, setTicked] = useState<Set<string>>(() => new Set())
  const [busyBulk, setBusyBulk] = useState('')

  // Inline notice (paste summary, undo skipped, copied)
  const [notice, setNotice] = useState<GridNotice | null>(null)

  // New row draft
  const [newDraft, setNewDraft] = useState<Record<string, string>>({})

  // Phone form state
  const [phoneRowId, setPhoneRowId] = useState<string | null>(null)

  // Measure viewport on mount/resize
  useSized(scrollRef, (el) => setViewport((prev) => ({ ...prev, height: el.clientHeight || 480, width: el.clientWidth || 960 })), status)

  const effectiveWidths = columnWidths ?? localWidths
  const visibleColumns = useMemo(
    () => columns.filter((col, idx) => idx === 0 || !hiddenCols.has(col.id)),
    [columns, hiddenCols],
  )
  const colWidths = useMemo(
    () => visibleColumns.map((c) => effectiveWidths[c.id] ?? c.width ?? defaultColumnWidth(c.type)),
    [visibleColumns, effectiveWidths],
  )
  const colPrefix = useMemo(
    () => buildColumnPrefix(colWidths, Math.min(pinnedCount, visibleColumns.length)),
    [colWidths, pinnedCount, visibleColumns.length],
  )

  const getValue = useCallback(
    (row: T, col: GridColumn<T>): unknown => {
      const id = rowKey(row)
      const ov = saveQueue.getOverlay(id, col.id)
      if (ov) return ov.value
      const k = cellKey(id, col.id)
      if (committedValues.has(k)) return committedValues.get(k)
      return getCellValue(row, col)
    },
    [rowKey, saveQueue, committedValues],
  )

  const getBaseValue = useCallback(
    (row: T, col: GridColumn<T>): unknown => {
      const k = cellKey(rowKey(row), col.id)
      if (committedValues.has(k)) return committedValues.get(k)
      return getCellValue(row, col)
    },
    [rowKey, committedValues],
  )

  const getVersion = useCallback(
    (row: T): string | number | undefined => {
      const id = rowKey(row)
      if (versions.has(id)) return versions.get(id)
      return rowVersion?.(row)
    },
    [rowKey, versions, rowVersion],
  )

  const rowById = useMemo(() => {
    const map = new Map<string, T>()
    for (const r of rows) map.set(rowKey(r), r)
    return map
  }, [rows, rowKey])

  // Sorted rows
  const sortedRows = useMemo(() => {
    if (!sort) return rows
    const col = columns.find((c) => c.id === sort.id)
    if (!col) return rows
    const sign = sort.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => sign * compareValues(getCellValue(a, col), getCellValue(b, col)))
  }, [rows, sort, columns])

  // Grouped display list (if groupBy active) or flat rows
  const groupCol = useMemo(
    () => (groupBy ? columns.find((c) => c.id === groupBy && c.type === 'choice') ?? null : null),
    [groupBy, columns],
  )

  const { items, dataRows } = useMemo(() => {
    if (!groupCol) {
      return {
        items: sortedRows.map((row, rowIndex) => ({
          kind: 'row' as const,
          key: rowKey(row),
          row,
          rowIndex,
        })),
        dataRows: sortedRows,
      }
    }
    const buckets = new Map<string, T[]>()
    for (const row of sortedRows) {
      const raw = getValue(row, groupCol)
      const gKey = raw != null && raw !== '' ? String(raw) : '__none__'
      const list = buckets.get(gKey)
      if (list) list.push(row)
      else buckets.set(gKey, [row])
    }
    const out: DisplayItem<T>[] = []
    const flat: T[] = []
    for (const [gKey, bucket] of buckets) {
      const opt = groupCol.options?.find((o) => o.value === gKey)
      const sums: Record<string, number> = {}
      for (const c of visibleColumns) {
        if (c.total === 'sum') {
          let total = 0
          for (const r of bucket) {
            const v = getValue(r, c)
            if (typeof v === 'number' && Number.isFinite(v)) total += v
          }
          sums[c.id] = total
        }
      }
      out.push({
        kind: 'group',
        key: `group:${gKey}`,
        groupValue: gKey,
        groupLabel: opt?.label ?? (gKey === '__none__' ? t('grid.ungrouped') : gKey),
        groupTone: opt?.tone,
        groupCount: bucket.length,
        groupSums: sums,
      })
      if (!collapsedGroups.has(gKey)) {
        for (const r of bucket) {
          out.push({
            kind: 'row',
            key: rowKey(r),
            row: r,
            rowIndex: flat.length,
          })
          flat.push(r)
        }
      }
    }
    return { items: out, dataRows: flat }
  }, [sortedRows, groupCol, collapsedGroups, visibleColumns, rowKey, getValue, t])

  // Column window (always O(log n) with pinned columns sticky-left)
  const colWindow = useMemo(
    () => computeColumnWindow(colPrefix, viewport.scrollLeft, viewport.width),
    [colPrefix, viewport.scrollLeft, viewport.width],
  )

  // Row window (O(1) fixed-height virtualization)
  const rowWindow = useMemo(
    () => computeRowWindow(items.length, GRID_ROW_HEIGHT, viewport.scrollTop, viewport.height),
    [items.length, viewport.scrollTop, viewport.height],
  )

  // Totals across all sorted rows
  const totalsMap = useMemo(() => {
    const sums: Record<string, number> = {}
    if (!showTotals) return sums
    for (const col of visibleColumns) {
      if (col.total === 'count') {
        let count = 0
        for (const r of sortedRows) {
          const v = getValue(r, col)
          if (v != null && v !== '') count++
        }
        sums[col.id] = count
      } else if (col.total === 'sum') {
        let sum = 0
        for (const r of sortedRows) {
          const v = getValue(r, col)
          if (typeof v === 'number' && Number.isFinite(v)) sum += v
        }
        sums[col.id] = sum
      }
    }
    return sums
  }, [showTotals, visibleColumns, sortedRows, getValue])

  const focusCellDom = useCallback((coord: CellCoord) => {
    const el = cellRefs.current.get(`${coord.row}:${coord.col}`)
    if (el) el.focus()
  }, [])

  const scrollCellIntoView = useCallback(
    (coord: CellCoord) => {
      const el = scrollRef.current
      if (!el) return
      const next = scrollOffsetForCell(
        coord.row,
        coord.col,
        GRID_ROW_HEIGHT,
        colPrefix,
        el.scrollTop,
        el.scrollLeft,
        el.clientHeight || viewport.height,
        el.clientWidth || viewport.width,
        GRID_HEADER_HEIGHT,
        showTotals ? GRID_TOTAL_HEIGHT : 0,
      )
      el.scrollTop = next.scrollTop
      el.scrollLeft = next.scrollLeft
    },
    [colPrefix, viewport.height, viewport.width, showTotals],
  )

  // Commit a batch of cell changes (single undo step + ordered optimistic save queue)
  const applyDeltas = useCallback(
    (deltas: CellDelta[], historyLabel = 'edit', recordHistory = true) => {
      if (!deltas.length) return
      if (recordHistory) {
        setHistory((prev) => pushHistory(prev, deltas, historyLabel))
      }
      for (const d of deltas) {
        const row = rowById.get(d.rowId)
        if (!row) continue
        const version = getVersion(row)
        if (onChange) {
          void saveQueue
            .enqueue(
              {
                rowId: d.rowId,
                colId: d.colId,
                value: d.after,
                baseValue: d.before,
                version,
                row,
              },
              (patch) => onChange(patch),
            )
            .then((res) => {
              if (res.ok) {
                setCommittedValues((prev) => {
                  const next = new Map(prev)
                  next.set(cellKey(d.rowId, d.colId), res.value ?? d.after)
                  return next
                })
                if (res.version !== undefined) {
                  setVersions((prev) => {
                    const next = new Map(prev)
                    next.set(d.rowId, res.version!)
                    return next
                  })
                }
              }
            })
        } else {
          setCommittedValues((prev) => {
            const next = new Map(prev)
            next.set(cellKey(d.rowId, d.colId), d.after)
            return next
          })
        }
      }
    },
    [rowById, getVersion, onChange, saveQueue],
  )

  const commitSingleCell = useCallback(
    (row: T, col: GridColumn<T>, nextValue: unknown) => {
      const lock = getEditLockReason(row, col, readOnly, t('grid.locked'), t('grid.calculated'))
      if (lock) return
      const before = getValue(row, col)
      if (Object.is(before, nextValue)) return
      applyDeltas([{ rowId: rowKey(row), colId: col.id, before, after: nextValue }], 'edit', true)
    },
    [readOnly, t, getValue, applyDeltas, rowKey],
  )

  const performUndo = useCallback(() => {
    const res = undoHistory(
      history,
      (rowId, colId) => {
        const r = rowById.get(rowId)
        const c = columns.find((col) => col.id === colId)
        return r && c ? getValue(r, c) : undefined
      },
      t('grid.undoSkipped', { count: 1 }),
    )
    setHistory(res.history)
    if (res.applied.length) {
      applyDeltas(
        res.applied.map((a) => ({ rowId: a.rowId, colId: a.colId, before: a.previousValue, after: a.value })),
        'undo',
        false,
      )
    }
    if (res.skipped.length) {
      setNotice({ tone: 'warn', message: t('grid.undoSkipped', { count: res.skipped.length }) })
    }
  }, [history, rowById, columns, getValue, applyDeltas, t])

  const performRedo = useCallback(() => {
    const res = redoHistory(
      history,
      (rowId, colId) => {
        const r = rowById.get(rowId)
        const c = columns.find((col) => col.id === colId)
        return r && c ? getValue(r, c) : undefined
      },
      t('grid.undoSkipped', { count: 1 }),
    )
    setHistory(res.history)
    if (res.applied.length) {
      applyDeltas(
        res.applied.map((a) => ({ rowId: a.rowId, colId: a.colId, before: a.previousValue, after: a.value })),
        'redo',
        false,
      )
    }
    if (res.skipped.length) {
      setNotice({ tone: 'warn', message: t('grid.undoSkipped', { count: res.skipped.length }) })
    }
  }, [history, rowById, columns, getValue, applyDeltas, t])

  const copyRange = useCallback(
    (range: CellRange): string => {
      const text = formatTsv(dataRows, visibleColumns, range)
      const cellCount = (range.end.row - range.start.row + 1) * (range.end.col - range.start.col + 1)
      try {
        void navigator.clipboard?.writeText(text)
      } catch {
        // clipboard API may be blocked in headless contexts
      }
      setNotice({ tone: 'neutral', message: t('grid.copied', { count: cellCount }) })
      return text
    },
    [dataRows, visibleColumns, t],
  )

  const clearRange = useCallback(
    (range: CellRange) => {
      const deltas: CellDelta[] = []
      for (let r = range.start.row; r <= range.end.row && r < dataRows.length; r++) {
        const row = dataRows[r]!
        for (let c = range.start.col; c <= range.end.col && c < visibleColumns.length; c++) {
          const col = visibleColumns[c]!
          const lock = getEditLockReason(row, col, readOnly, t('grid.locked'), t('grid.calculated'))
          if (lock) continue
          const before = getValue(row, col)
          const emptyVal = col.type === 'multiChoice' ? [] : col.type === 'boolean' ? false : null
          if (!Object.is(before, emptyVal)) {
            deltas.push({ rowId: rowKey(row), colId: col.id, before, after: emptyVal })
          }
        }
      }
      applyDeltas(deltas, 'clear', true)
    },
    [dataRows, visibleColumns, readOnly, t, getValue, rowKey, applyDeltas],
  )

  const fillDownRange = useCallback(
    (range: CellRange) => {
      const srcRow = dataRows[range.start.row]
      if (!srcRow) return
      const deltas: CellDelta[] = []
      for (let c = range.start.col; c <= range.end.col && c < visibleColumns.length; c++) {
        const col = visibleColumns[c]!
        const srcVal = getValue(srcRow, col)
        for (let r = range.start.row + 1; r <= range.end.row && r < dataRows.length; r++) {
          const row = dataRows[r]!
          const lock = getEditLockReason(row, col, readOnly, t('grid.locked'), t('grid.calculated'))
          if (lock) continue
          const before = getValue(row, col)
          if (!Object.is(before, srcVal)) {
            deltas.push({ rowId: rowKey(row), colId: col.id, before, after: srcVal })
          }
        }
      }
      applyDeltas(deltas, 'fillDown', true)
    },
    [dataRows, visibleColumns, readOnly, t, getValue, rowKey, applyDeltas],
  )

  const handlePasteText = useCallback(
    (text: string, startCoord: CellCoord) => {
      const matrix = parseTsv(text)
      if (!matrix.length) {
        setNotice({ tone: 'neutral', message: t('grid.pasteEmpty') })
        return
      }
      const plan = planPaste(
        matrix,
        startCoord.row,
        startCoord.col,
        dataRows,
        visibleColumns,
        rowKey,
        (_rowId, _colId, row, col) => getValue(row, col),
        { readOnly, lockedReason: t('grid.locked'), calculatedReason: t('grid.calculated') },
      )
      if (plan.changes.length) {
        applyDeltas(
          plan.changes.map((c) => ({ rowId: c.rowId, colId: c.colId, before: c.before, after: c.after })),
          'paste',
          true,
        )
      }
      const details = plan.refused.slice(0, 6).map((r) => `${r.colLabel}: ${r.reason}`)
      if (plan.outOfBounds > 0) details.push(t('grid.moreRows', { count: plan.outOfBounds }))
      if (plan.refused.length > 0 || plan.outOfBounds > 0) {
        setNotice({
          tone: 'warn',
          message: t('grid.pasteRefused', { changed: plan.changes.length, refused: plan.refused.length }),
          details,
        })
      } else {
        setNotice({ tone: 'ok', message: t('grid.pasteSummary', { changed: plan.changes.length }) })
      }
    },
    [dataRows, visibleColumns, rowKey, getValue, readOnly, t, applyDeltas],
  )

  // Good news stands in the bar for a moment, so the table never jumps; only what needs an answer takes its own line.
  const quiet = notice && notice.tone !== 'warn' && showToolbar ? notice : null
  useAfter(quiet, 5000, () => setNotice(null))

  // Handle keydown on grid container using pure keyboard state machine
  const onGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const focus = keyState.focus ?? { row: 0, col: 0 }
    const activeCol = visibleColumns[focus.col]
    const activeRow = dataRows[focus.row]
    const why = activeRow && activeCol ? getEditLockReason(activeRow, activeCol, readOnly, t('grid.locked'), t('grid.calculated')) : null
    const canEdit = Boolean(activeRow && activeCol && !why)
    const res = reduceGridKey(
      keyState,
      {
        key: e.key,
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
      },
      {
        rowCount: dataRows.length,
        colCount: visibleColumns.length,
        pageSize: Math.max(1, Math.floor((viewport.height - GRID_HEADER_HEIGHT) / GRID_ROW_HEIGHT)),
        readOnly,
        canEdit: () => canEdit,
        isMultiline: activeCol?.type === 'longText',
      },
    )
    if (!res.handled) return
    // Stopping the key would stop the browser's own paste, which carries the text to onGridPaste.
    if (!res.effects.some((fx) => fx.type === 'paste')) e.preventDefault()
    setKeyState(res.state)
    if (why && (e.key === 'F2' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey))) setNotice({ tone: 'neutral', message: why })
    for (const fx of res.effects) {
      if (fx.type === 'scroll') {
        scrollCellIntoView(fx.coord)
        soon(() => focusCellDom(fx.coord))
      } else if (fx.type === 'copy') {
        copyRange(fx.range)
      } else if (fx.type === 'cut') {
        copyRange(fx.range)
        clearRange(fx.range)
      } else if (fx.type === 'clear') {
        clearRange(fx.range)
      } else if (fx.type === 'fillDown') {
        fillDownRange(fx.range)
      } else if (fx.type === 'undo') {
        performUndo()
      } else if (fx.type === 'redo') {
        performRedo()
      }
    }
  }

  // Handle native paste event for reliable Ctrl/Cmd+V without clipboard permission prompts
  const onGridPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (keyState.mode === 'edit' || readOnly) return
    const text = e.clipboardData?.getData('text/plain')
    if (text == null) return
    e.preventDefault()
    handlePasteText(text, keyState.focus ?? { row: 0, col: 0 })
  }

  // Column resize dragging
  const startResize = (colId: string, startX: number, startWidth: number, minWidth: number) => {
    setDraggingCol(colId)
    const onMove = (ev: PointerEvent) => {
      const nextWidth = Math.max(minWidth, Math.round(startWidth + (ev.clientX - startX)))
      const nextMap = { ...effectiveWidths, [colId]: nextWidth }
      if (onColumnWidthsChange) onColumnWidthsChange(nextMap)
      else setLocalWidths(nextMap)
    }
    const onUp = () => {
      setDraggingCol(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  // Sort toggle (asc -> desc -> none)
  const toggleSort = (colId: string) => {
    setSort((prev) =>
      prev?.id !== colId ? { id: colId, dir: 'asc' } : prev.dir === 'asc' ? { id: colId, dir: 'desc' } : null,
    )
  }

  // Conflict actions
  const keepMine = (row: T, col: GridColumn<T>) => {
    const id = rowKey(row)
    const ov = saveQueue.getOverlay(id, col.id)
    if (!ov?.conflict) return
    const { localValue, serverVersion } = ov.conflict
    if (onChange) {
      void saveQueue.enqueue(
        {
          rowId: id,
          colId: col.id,
          value: localValue,
          baseValue: ov.conflict.serverValue,
          version: serverVersion,
          row,
        },
        (patch) => onChange(patch),
      )
    } else {
      saveQueue.dismiss(id, col.id)
    }
  }

  const keepTheirs = (row: T, col: GridColumn<T>) => {
    const id = rowKey(row)
    const serverVal = saveQueue.acceptServer(id, col.id)
    setCommittedValues((prev) => {
      const next = new Map(prev)
      next.set(cellKey(id, col.id), serverVal)
      return next
    })
  }

  // New-row submit on first typed input commit
  const commitNewRowCell = (col: GridColumn<T>, rawText: string) => {
    if (!rawText.trim() || !onCreateRow) return
    const parsed = parseCellText(rawText, col)
    const value = parsed.ok ? parsed.value : rawText
    const draft: Record<string, unknown> = { [col.id]: value }
    setNewDraft({})
    void onCreateRow(draft)
  }

  // Bulk helpers
  const hasSelect = bulkActions.length > 0 && !readOnly
  const allRowIds = useMemo(() => dataRows.map(rowKey), [dataRows, rowKey])
  const tickedRows = useMemo(() => dataRows.filter((r) => ticked.has(rowKey(r))), [dataRows, ticked, rowKey])
  const allTicked = allRowIds.length > 0 && tickedRows.length === allRowIds.length

  const exportCsv = () => {
    const source = tickedRows.length ? tickedRows : sortedRows
    const csv = formatCsv(source, visibleColumns)
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${label}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const runBulk = async (id: string, fn: (selected: T[]) => void | Promise<void>) => {
    setBusyBulk(id)
    try {
      await fn(tickedRows)
      setTicked(new Set())
    } finally {
      setBusyBulk('')
    }
  }

  const selRange = getSelectionRange(keyState)
  const choiceColumns = useMemo(() => columns.filter((c) => c.type === 'choice'), [columns])
  const shouldShowNewRow = (showNewRow ?? Boolean(onCreateRow)) && !readOnly
  const activeColIndices = useMemo(() => {
    const list: number[] = [...colWindow.pinned]
    for (let i = colWindow.start; i < colWindow.end; i++) list.push(i)
    return list
  }, [colWindow])
  const totalCanvasWidth = colPrefix.totalWidth + (hasSelect ? GRID_SELECT_WIDTH : 0)
  const pinnedLeftBase = hasSelect ? GRID_SELECT_WIDTH : 0
  const lastPinnedIndex = colPrefix.pinnedCount - 1

  // Phone view active row
  const phoneRow = phoneRowId ? rowById.get(phoneRowId) ?? null : null
  const phoneCols = visibleColumns.slice(0, 3)
  const locale = intlLocale(getLocale())

  const renderCell = (row: T, col: GridColumn<T>, rIdx: number, cIdx: number) => {
    const id = rowKey(row)
    const value = getValue(row, col)
    const ov = saveQueue.getOverlay(id, col.id)
    const lockReason = getEditLockReason(row, col, readOnly, t('grid.locked'), t('grid.calculated'))
    const isFocused = keyState.focus?.row === rIdx && keyState.focus?.col === cIdx
    const isEditing = isFocused && keyState.mode === 'edit'
    const inRange = isCoordInRange({ row: rIdx, col: cIdx }, selRange)
    const isPinned = cIdx < colPrefix.pinnedCount
    const width = colPrefix.widths[cIdx]!
    const left = isPinned ? pinnedLeftBase + colPrefix.offsets[cIdx]! : undefined
    const numeric = isNumericColumn(col)
    const ariaVal = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)

    return (
      <div
        key={col.id}
        ref={(el) => {
          const mapKey = `${rIdx}:${cIdx}`
          if (el) cellRefs.current.set(mapKey, el)
          else cellRefs.current.delete(mapKey)
        }}
        role="gridcell"
        aria-colindex={cIdx + 1 + (hasSelect ? 1 : 0)}
        aria-selected={inRange || undefined}
        aria-readonly={Boolean(lockReason) || undefined}
        aria-label={`${col.header}: ${ariaVal}${lockReason ? ` (${lockReason})` : ''}`}
        tabIndex={isFocused || (!keyState.focus && rIdx === 0 && cIdx === 0) ? 0 : -1}
        className="bos-grid-td"
        style={{ width, left }}
        data-pinned={isPinned || undefined}
        data-last-pinned={cIdx === lastPinnedIndex || undefined}
        data-numeric={numeric || undefined}
        data-focused={isFocused || undefined}
        data-in-range={inRange && !isFocused ? true : undefined}
        data-editing={isEditing || undefined}
        data-locked={Boolean(lockReason) || undefined}
        data-save={ov?.status || undefined}
        title={lockReason ?? undefined}
        onClick={(e) => {
          if (col.type === 'boolean') {
            setKeyState({ mode: 'nav', focus: { row: rIdx, col: cIdx }, anchor: { row: rIdx, col: cIdx }, editSeed: null, editReplace: false })
            return
          }
          if (e.shiftKey && keyState.focus) {
            setKeyState({
              mode: 'nav',
              focus: { row: rIdx, col: cIdx },
              anchor: keyState.anchor ?? keyState.focus,
              editSeed: null,
              editReplace: false,
            })
          } else {
            setKeyState({
              mode: 'nav',
              focus: { row: rIdx, col: cIdx },
              anchor: { row: rIdx, col: cIdx },
              editSeed: null,
              editReplace: false,
            })
          }
        }}
        onDoubleClick={() => {
          if (lockReason || col.type === 'boolean') return
          setKeyState({
            mode: 'edit',
            focus: { row: rIdx, col: cIdx },
            anchor: { row: rIdx, col: cIdx },
            editSeed: null,
            editReplace: false,
          })
        }}
      >
        {isEditing ? (
          <GridInlineEditor
            column={col}
            initialValue={getBaseValue(row, col)}
            seed={keyState.editSeed}
            replace={keyState.editReplace}
            numeric={numeric}
            onCommit={(nextVal) => {
              commitSingleCell(row, col, nextVal)
              setKeyState((prev) => ({ ...prev, mode: 'nav', editSeed: null, editReplace: false }))
              soon(() => focusCellDom({ row: rIdx, col: cIdx }))
            }}
            onCancel={() => {
              setKeyState((prev) => ({ ...prev, mode: 'nav', editSeed: null, editReplace: false }))
              soon(() => focusCellDom({ row: rIdx, col: cIdx }))
            }}
            onCommitAndMove={(nextVal, move) => {
              commitSingleCell(row, col, nextVal)
              const delta =
                move === 'tab' ? { row: 0, col: 1 } : move === 'shiftTab' ? { row: 0, col: -1 } : move === 'enter' ? { row: 1, col: 0 } : { row: -1, col: 0 }
              let nr = rIdx + delta.row
              let nc = cIdx + delta.col
              if (nc >= visibleColumns.length) {
                if (nr < dataRows.length - 1) { nr++; nc = 0 } else nc = visibleColumns.length - 1
              } else if (nc < 0) {
                if (nr > 0) { nr--; nc = visibleColumns.length - 1 } else nc = 0
              }
              nr = Math.max(0, Math.min(dataRows.length - 1, nr))
              const nextCoord = { row: nr, col: nc }
              setKeyState({ mode: 'nav', focus: nextCoord, anchor: nextCoord, editSeed: null, editReplace: false })
              scrollCellIntoView(nextCoord)
              soon(() => focusCellDom(nextCoord))
            }}
          />
        ) : (
          <GridCellDisplay
            column={col}
            value={value}
            row={row}
            lockReason={lockReason}
            yesLabel={t('grid.yes')}
            noLabel={t('grid.no')}
            onToggleBoolean={(next) => commitSingleCell(row, col, next)}
          />
        )}

        {ov?.status === 'saving' ? (
          <span className="bos-grid-saving-dot" aria-label={t('grid.saving')} title={t('grid.saving')} />
        ) : null}

        {ov?.status === 'refused' ? (
          <div className="bos-grid-callout" data-kind="refused" role="alert" onClick={(e) => e.stopPropagation()}>
            <div className="bos-grid-callout-head">
              <TriangleAlert size={13} aria-hidden="true" />
              <span>{t('grid.refused')}</span>
            </div>
            <div>{ov.reason}</div>
            <div className="bos-grid-callout-acts">
              <Button size="sm" variant="outline" onClick={() => saveQueue.dismiss(id, col.id)}>
                {t('grid.dismiss')}
              </Button>
            </div>
          </div>
        ) : null}

        {ov?.status === 'conflict' && ov.conflict ? (
          <div className="bos-grid-callout" data-kind="conflict" role="alertdialog" aria-label={t('grid.conflict')} onClick={(e) => e.stopPropagation()}>
            <div className="bos-grid-callout-head">
              <TriangleAlert size={13} aria-hidden="true" />
              <span>{t('grid.conflict')}</span>
            </div>
            <div className="bos-grid-conflict-pair">
              <span>{t('grid.yours')}</span>
              <b>{col.type === 'money' && typeof ov.conflict.localValue === 'number' ? formatMoney(ov.conflict.localValue) : String(ov.conflict.localValue ?? '—')}</b>
              <span>{t('grid.theirs')}</span>
              <b>{col.type === 'money' && typeof ov.conflict.serverValue === 'number' ? formatMoney(ov.conflict.serverValue) : String(ov.conflict.serverValue ?? '—')}</b>
            </div>
            <div className="bos-grid-callout-acts">
              <Button size="sm" onClick={() => keepMine(row, col)}>{t('grid.keepMine')}</Button>
              <Button size="sm" variant="outline" onClick={() => keepTheirs(row, col)}>{t('grid.keepTheirs')}</Button>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label} height={360}>
      {() => (
        <div
          className={['bos bos-grid', className].filter(Boolean).join(' ')}
          data-compact={compact || undefined}
          data-locale={locale}
        >
          {/* Desktop view */}
          <div className="bos-grid-desk">
            {showToolbar ? (
              <div className="bos-grid-bar">
                <div className="bos-grid-bar-left">
                  {choiceColumns.length > 0 ? (
                    <select
                      className="bos-grid-select-ctrl"
                      aria-label={t('grid.groupBy')}
                      value={groupBy ?? ''}
                      onChange={(e) => {
                        setGroupBy(e.target.value || null)
                        setCollapsedGroups(new Set())
                      }}
                    >
                      <option value="">{t('grid.groupNone')}</option>
                      {choiceColumns.map((c) => (
                        <option key={c.id} value={c.id}>{t('grid.groupBy')}: {c.header}</option>
                      ))}
                    </select>
                  ) : null}

                  <details className="bos-grid-cols-menu">
                    <summary className="bos-grid-tool">
                      <Columns3 aria-hidden="true" />
                      <span>{t('grid.columns')}</span>
                    </summary>
                    <div className="bos-grid-cols-pop" role="group" aria-label={t('grid.columns')}>
                      {columns.slice(1).map((col) => (
                        <label key={col.id}>
                          <input
                            type="checkbox"
                            checked={!hiddenCols.has(col.id)}
                            onChange={(e) => {
                              setHiddenCols((prev) => {
                                const next = new Set(prev)
                                if (e.target.checked) next.delete(col.id)
                                else next.add(col.id)
                                return next
                              })
                            }}
                          />
                          <span>{col.header}</span>
                        </label>
                      ))}
                    </div>
                  </details>

                  {!readOnly ? (
                    <>
                      <button
                        type="button"
                        className="bos-grid-tool"
                        disabled={!history.past.length}
                        onClick={performUndo}
                        aria-label={t('grid.undo')}
                        title={t('grid.undo')}
                      >
                        <Undo2 aria-hidden="true" />
                        <span>{t('grid.undo')}</span>
                      </button>
                      <button
                        type="button"
                        className="bos-grid-tool"
                        disabled={!history.future.length}
                        onClick={performRedo}
                        aria-label={t('grid.redo')}
                        title={t('grid.redo')}
                      >
                        <Redo2 aria-hidden="true" />
                        <span>{t('grid.redo')}</span>
                      </button>
                    </>
                  ) : null}
                </div>

                <div className="bos-grid-bar-right">
                  <span className="bos-grid-said" data-tone={quiet?.tone} role="status">{quiet?.message}</span>
                  <span>{t('grid.rows', { count: formatNumber(rows.length) })}</span>
                </div>
              </div>
            ) : null}

            {notice && !quiet ? (
              <div className="bos-grid-notice" data-tone={notice.tone} role="status">
                <span>{notice.message}</span>
                <button
                  type="button"
                  className="bos-grid-notice-dismiss"
                  aria-label={t('grid.dismiss')}
                  onClick={() => setNotice(null)}
                >
                  <X size={14} aria-hidden="true" />
                </button>
                {notice.details?.length ? (
                  <ul className="bos-grid-notice-list">
                    {notice.details.map((line, i) => <li key={i}>{line}</li>)}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <div
              ref={scrollRef}
              className="bos-grid-scroll"
              style={{ maxHeight }}
              onScroll={(e) => {
                const target = e.currentTarget
                setViewport((prev) => ({
                  ...prev,
                  scrollTop: target.scrollTop,
                  scrollLeft: target.scrollLeft,
                }))
              }}
              onKeyDown={onGridKeyDown}
              onPaste={onGridPaste}
            >
              <div
                role="grid"
                aria-label={label}
                aria-rowcount={dataRows.length + 1}
                aria-colcount={visibleColumns.length + (hasSelect ? 1 : 0)}
                className="bos-grid-canvas"
                style={{ width: totalCanvasWidth }}
              >
                {/* Sticky Header */}
                <div className="bos-grid-head" role="row" aria-rowindex={1}>
                  {hasSelect ? (
                    <div className="bos-grid-pick" role="columnheader" aria-colindex={1}>
                      <input
                        type="checkbox"
                        checked={allTicked}
                        aria-label={t('grid.pickAll')}
                        onChange={(e) => setTicked(e.target.checked ? new Set(allRowIds) : new Set())}
                      />
                    </div>
                  ) : null}

                  {colWindow.pinned.map((cIdx) => {
                    const col = visibleColumns[cIdx]!
                    const dir = sort?.id === col.id ? sort.dir : null
                    const left = pinnedLeftBase + colPrefix.offsets[cIdx]!
                    const width = colPrefix.widths[cIdx]!
                    return (
                      <div
                        key={col.id}
                        role="columnheader"
                        aria-colindex={cIdx + 1 + (hasSelect ? 1 : 0)}
                        aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                        className="bos-grid-th"
                        style={{ width, left }}
                        data-pinned
                        data-last-pinned={cIdx === lastPinnedIndex || undefined}
                        data-numeric={isNumericColumn(col) || undefined}
                      >
                        <button
                          type="button"
                          className="bos-grid-th-btn"
                          onClick={() => col.sortable !== false && toggleSort(col.id)}
                        >
                          <span>{col.header}</span>
                          {col.sortable !== false ? (
                            dir === 'asc' ? <ArrowUp aria-hidden="true" /> : dir === 'desc' ? <ArrowDown aria-hidden="true" /> : <ArrowUpDown aria-hidden="true" />
                          ) : null}
                        </button>
                        <span
                          className="bos-grid-resize"
                          data-dragging={draggingCol === col.id || undefined}
                          aria-label={t('grid.resizeCol', { name: col.header })}
                          onPointerDown={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            startResize(col.id, e.clientX, width, col.minWidth ?? 72)
                          }}
                        />
                      </div>
                    )
                  })}

                  {colWindow.leftSpacer > 0 ? <div className="bos-grid-spacer" style={{ width: colWindow.leftSpacer }} /> : null}

                  {Array.from({ length: colWindow.end - colWindow.start }, (_, offset) => {
                    const cIdx = colWindow.start + offset
                    const col = visibleColumns[cIdx]!
                    const dir = sort?.id === col.id ? sort.dir : null
                    const width = colPrefix.widths[cIdx]!
                    return (
                      <div
                        key={col.id}
                        role="columnheader"
                        aria-colindex={cIdx + 1 + (hasSelect ? 1 : 0)}
                        aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                        className="bos-grid-th"
                        style={{ width }}
                        data-numeric={isNumericColumn(col) || undefined}
                      >
                        <button
                          type="button"
                          className="bos-grid-th-btn"
                          onClick={() => col.sortable !== false && toggleSort(col.id)}
                        >
                          <span>{col.header}</span>
                          {col.sortable !== false ? (
                            dir === 'asc' ? <ArrowUp aria-hidden="true" /> : dir === 'desc' ? <ArrowDown aria-hidden="true" /> : <ArrowUpDown aria-hidden="true" />
                          ) : null}
                        </button>
                        <span
                          className="bos-grid-resize"
                          data-dragging={draggingCol === col.id || undefined}
                          aria-label={t('grid.resizeCol', { name: col.header })}
                          onPointerDown={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            startResize(col.id, e.clientX, width, col.minWidth ?? 72)
                          }}
                        />
                      </div>
                    )
                  })}

                  {colWindow.rightSpacer > 0 ? <div className="bos-grid-spacer" style={{ width: colWindow.rightSpacer }} /> : null}
                </div>

                {/* Virtualized Body */}
                <div className="bos-grid-body">
                  {items.length === 0 ? (
                    <div className="bos-grid-empty">
                      <b>{t('grid.empty')}</b>
                      <span>{shouldShowNewRow ? t('grid.emptyWhy') : null}</span>
                    </div>
                  ) : (
                    <>
                      {rowWindow.topSpacer > 0 ? <div style={{ height: rowWindow.topSpacer }} aria-hidden="true" /> : null}
                      {items.slice(rowWindow.start, rowWindow.end).map((item) => {
                        if (item.kind === 'group') {
                          const gVal = item.groupValue ?? ''
                          const expanded = !collapsedGroups.has(gVal)
                          return (
                            <div key={item.key} className="bos-grid-group" style={{ height: GRID_GROUP_HEIGHT }} role="row">
                              <button
                                type="button"
                                className="bos-grid-group-btn"
                                aria-expanded={expanded}
                                aria-label={t(expanded ? 'grid.collapseGroup' : 'grid.expandGroup', { name: item.groupLabel ?? gVal })}
                                onClick={() =>
                                  setCollapsedGroups((prev) => {
                                    const next = new Set(prev)
                                    if (next.has(gVal)) next.delete(gVal)
                                    else next.add(gVal)
                                    return next
                                  })
                                }
                              >
                                <ChevronRight aria-hidden="true" />
                                <span className="bos-grid-pill" data-tone={item.groupTone ?? 'neutral'}>{item.groupLabel}</span>
                                <span className="bos-grid-group-count">{formatNumber(item.groupCount ?? 0)}</span>
                              </button>
                              <div className="bos-grid-group-sums">
                                {Object.entries(item.groupSums ?? {}).map(([colId, sum]) => {
                                  const col = visibleColumns.find((c) => c.id === colId)
                                  if (!col) return null
                                  return (
                                    <span key={colId}>
                                      {col.header}: <b>{formatTotalValue(col, sum)}</b>
                                    </span>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        }

                        const row = item.row!
                        const id = item.key
                        const rIdx = item.rowIndex!
                        const isTicked = ticked.has(id)

                        return (
                          <div
                            key={id}
                            role="row"
                            aria-rowindex={rIdx + 2}
                            className="bos-grid-row"
                            data-ticked={isTicked || undefined}
                          >
                            {hasSelect ? (
                              <div className="bos-grid-pick" role="gridcell" aria-colindex={1}>
                                <input
                                  type="checkbox"
                                  checked={isTicked}
                                  aria-label={t('grid.pickRow')}
                                  onChange={(e) => {
                                    setTicked((prev) => {
                                      const next = new Set(prev)
                                      if (e.target.checked) next.add(id)
                                      else next.delete(id)
                                      return next
                                    })
                                  }}
                                />
                              </div>
                            ) : null}

                            {colWindow.pinned.map((cIdx) => renderCell(row, visibleColumns[cIdx]!, rIdx, cIdx))}
                            {colWindow.leftSpacer > 0 ? <div className="bos-grid-spacer" style={{ width: colWindow.leftSpacer }} /> : null}
                            {Array.from({ length: colWindow.end - colWindow.start }, (_, offset) => {
                              const cIdx = colWindow.start + offset
                              return renderCell(row, visibleColumns[cIdx]!, rIdx, cIdx)
                            })}
                            {colWindow.rightSpacer > 0 ? <div className="bos-grid-spacer" style={{ width: colWindow.rightSpacer }} /> : null}
                          </div>
                        )
                      })}
                      {rowWindow.bottomSpacer > 0 ? <div style={{ height: rowWindow.bottomSpacer }} aria-hidden="true" /> : null}
                    </>
                  )}

                  {/* New-row line at the bottom */}
                  {shouldShowNewRow ? (
                    <div className="bos-grid-row" data-new role="row" aria-rowindex={dataRows.length + 2}>
                      {hasSelect ? <div className="bos-grid-pick" aria-hidden="true" /> : null}
                      {activeColIndices.map((cIdx) => {
                        const col = visibleColumns[cIdx]!
                        const isPinned = cIdx < colPrefix.pinnedCount
                        const width = colPrefix.widths[cIdx]!
                        const left = isPinned ? pinnedLeftBase + colPrefix.offsets[cIdx]! : undefined
                        const canType = col.type !== 'calculated' && col.edit !== false
                        return (
                          <div
                            key={col.id}
                            className="bos-grid-td"
                            style={{ width, left }}
                            data-pinned={isPinned || undefined}
                            data-last-pinned={cIdx === lastPinnedIndex || undefined}
                          >
                            {canType ? (
                              <input
                                type="text"
                                className="bos-grid-editor"
                                value={newDraft[col.id] ?? ''}
                                placeholder={cIdx === 0 ? t('grid.newRow') : col.placeholder ?? ''}
                                aria-label={`${t('grid.newRow')} ${col.header}`}
                                onChange={(e) => setNewDraft((prev) => ({ ...prev, [col.id]: e.target.value }))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    commitNewRowCell(col, newDraft[col.id] ?? '')
                                  }
                                }}
                                onBlur={() => {
                                  if ((newDraft[col.id] ?? '').trim()) commitNewRowCell(col, newDraft[col.id] ?? '')
                                }}
                              />
                            ) : null}
                          </div>
                        )
                      })}
                    </div>
                  ) : null}
                </div>

                {/* Sticky Totals Row */}
                {showTotals && sortedRows.length > 0 ? (
                  <div className="bos-grid-totals" role="row">
                    {hasSelect ? <div className="bos-grid-pick" aria-hidden="true" /> : null}
                    {activeColIndices.map((cIdx) => {
                      const col = visibleColumns[cIdx]!
                      const isPinned = cIdx < colPrefix.pinnedCount
                      const width = colPrefix.widths[cIdx]!
                      const left = isPinned ? pinnedLeftBase + colPrefix.offsets[cIdx]! : undefined
                      const hasTotal = Object.prototype.hasOwnProperty.call(totalsMap, col.id)
                      const content: ReactNode = cIdx === 0 && !hasTotal
                        ? t('grid.total')
                        : hasTotal
                          ? formatTotalValue(col, totalsMap[col.id]!)
                          : ''
                      return (
                        <div
                          key={col.id}
                          className="bos-grid-tcell"
                          style={{ width, left }}
                          data-pinned={isPinned || undefined}
                          data-last-pinned={cIdx === lastPinnedIndex || undefined}
                          data-numeric={isNumericColumn(col) || undefined}
                        >
                          {content}
                        </div>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Bulk Action Bar */}
            {tickedRows.length > 0 ? (
              <div className="bos-grid-bulk" role="region" aria-label={t('grid.selected', { count: tickedRows.length })}>
                <b>{t('grid.selected', { count: formatNumber(tickedRows.length) })}</b>
                {bulkActions.map((act) => (
                  <Button
                    key={act.id}
                    size="sm"
                    variant={act.danger ? 'destructive' : 'secondary'}
                    disabled={Boolean(busyBulk)}
                    onClick={() => void runBulk(act.id, act.run)}
                  >
                    {act.icon}
                    {act.label}
                  </Button>
                ))}
                <Button size="sm" variant="secondary" onClick={exportCsv}>
                  <Download aria-hidden="true" />
                  {t('grid.exportCsv')}
                </Button>
                <button
                  type="button"
                  className="bos-grid-bulk-drop"
                  aria-label={t('grid.clearSelection')}
                  onClick={() => setTicked(new Set())}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>

          {/* Phone view: list of rows (first 3 columns) + form sheet */}
          <div className="bos-grid-phone">
            {phoneRow ? (
              <div className="bos-grid-form" role="region" aria-label={t('grid.editRow')}>
                <div className="bos-grid-form-head">
                  <button
                    type="button"
                    className="bos-grid-form-back"
                    onClick={() => setPhoneRowId(null)}
                  >
                    <ArrowLeft size={18} aria-hidden="true" />
                    <span>{t('grid.back')}</span>
                  </button>
                </div>
                <div className="bos-grid-form-fields">
                  {visibleColumns.map((col) => {
                    const id = rowKey(phoneRow)
                    const val = getValue(phoneRow, col)
                    const ov = saveQueue.getOverlay(id, col.id)
                    const lockReason = getEditLockReason(phoneRow, col, readOnly, t('grid.locked'), t('grid.calculated'))
                    return (
                      <div key={col.id} className="bos-grid-field">
                        <label className="bos-grid-field-label">
                          <span>{col.header}</span>
                          {lockReason ? <Lock size={12} aria-hidden="true" /> : null}
                        </label>
                        {col.type === 'choice' && !lockReason ? (
                          <select
                            className="bos-grid-field-control"
                            value={val == null ? '' : String(val)}
                            onChange={(e) => commitSingleCell(phoneRow, col, e.target.value || null)}
                          >
                            <option value="">—</option>
                            {(col.options ?? []).map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        ) : col.type === 'boolean' ? (
                          <GridCellDisplay
                            column={col}
                            value={val}
                            row={phoneRow}
                            lockReason={lockReason}
                            yesLabel={t('grid.yes')}
                            noLabel={t('grid.no')}
                            onToggleBoolean={(next) => commitSingleCell(phoneRow, col, next)}
                          />
                        ) : col.type === 'calculated' || col.type === 'person' || col.type === 'link' || col.type === 'multiChoice' || lockReason ? (
                          <div className="bos-grid-field-control" aria-readonly="true">
                            <GridCellDisplay
                              column={col}
                              value={val}
                              row={phoneRow}
                              lockReason={lockReason}
                              yesLabel={t('grid.yes')}
                              noLabel={t('grid.no')}
                            />
                          </div>
                        ) : (
                          <input
                            type={col.type === 'date' ? 'date' : 'text'}
                            inputMode={col.type === 'number' || col.type === 'money' ? 'decimal' : undefined}
                            className="bos-grid-field-control"
                            aria-label={col.header}
                            defaultValue={val == null ? '' : String(val)}
                            onBlur={(e) => {
                              const parsed = parseCellText(e.target.value, col)
                              if (parsed.ok) commitSingleCell(phoneRow, col, parsed.value)
                            }}
                          />
                        )}
                        {lockReason ? <span className="bos-grid-field-note">{lockReason}</span> : null}
                        {ov?.status === 'saving' ? <span className="bos-grid-field-note">{t('grid.saving')}</span> : null}
                        {ov?.status === 'refused' ? <span className="bos-grid-field-note" data-tone="crit">{ov.reason}</span> : null}
                        {ov?.status === 'conflict' && ov.conflict ? (
                          <div className="bos-grid-field-note" data-tone="warn">
                            <span>{t('grid.conflict')}: {String(ov.conflict.localValue)} / {String(ov.conflict.serverValue)} </span>
                            <Button size="sm" onClick={() => keepMine(phoneRow, col)}>{t('grid.keepMine')}</Button>{' '}
                            <Button size="sm" variant="outline" onClick={() => keepTheirs(phoneRow, col)}>{t('grid.keepTheirs')}</Button>
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <ul className="bos-grid-phone-list" aria-label={label}>
                {dataRows.length === 0 ? (
                  <li className="bos-grid-empty">
                    <b>{t('grid.empty')}</b>
                  </li>
                ) : (
                  dataRows.slice(0, 80).map((row) => {
                    const id = rowKey(row)
                    const [c0, c1, c2] = phoneCols
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          className="bos-grid-phone-row"
                          onClick={() => setPhoneRowId(id)}
                        >
                          <span className="bos-grid-phone-main">
                            <span className="bos-grid-phone-title">
                              {c0 ? String(getValue(row, c0) ?? '—') : id}
                            </span>
                            {c1 ? (
                              <span className="bos-grid-phone-sub">
                                <GridCellDisplay
                                  column={c1}
                                  value={getValue(row, c1)}
                                  row={row}
                                  lockReason={null}
                                  yesLabel={t('grid.yes')}
                                  noLabel={t('grid.no')}
                                />
                              </span>
                            ) : null}
                          </span>
                          {c2 ? (
                            <span className="bos-grid-phone-end">
                              <GridCellDisplay
                                column={c2}
                                value={getValue(row, c2)}
                                row={row}
                                lockReason={null}
                                yesLabel={t('grid.yes')}
                                noLabel={t('grid.no')}
                              />
                            </span>
                          ) : null}
                          <ArrowRight aria-hidden="true" />
                        </button>
                      </li>
                    )
                  })
                )}
              </ul>
            )}
          </div>
        </div>
      )}
    </BosFrame>
  )
}
