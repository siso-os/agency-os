// origin: siso build. Pure O(1) row windowing and O(log n) column windowing with prefix sums and sticky-left pinned columns.

export interface RowWindow {
  start: number
  end: number
  topSpacer: number
  bottomSpacer: number
  totalHeight: number
}

export interface ColumnPrefix {
  /** Cumulative left offsets, length = widths.length + 1 (offsets[0] = 0, offsets[n] = totalWidth). */
  offsets: number[]
  widths: number[]
  totalWidth: number
  pinnedCount: number
  pinnedWidth: number
}

export interface ColumnWindow {
  /** Indices of pinned columns (always mounted, sticky-left). */
  pinned: number[]
  /** Indices of non-pinned columns currently in view (plus overscan). */
  start: number
  end: number
  leftSpacer: number
  rightSpacer: number
  totalWidth: number
}

export const DEFAULT_ROW_OVERSCAN = 6
export const DEFAULT_COL_OVERSCAN = 2

/**
 * O(1) row window for fixed-height virtual lists.
 * Handles 0 rows, 1 row, and 100,000+ rows cleanly at both boundaries.
 */
export function computeRowWindow(
  rowCount: number,
  rowHeight: number,
  scrollTop: number,
  viewportHeight: number,
  overscan = DEFAULT_ROW_OVERSCAN,
): RowWindow {
  const count = Math.max(0, Math.floor(rowCount))
  const height = Math.max(1, rowHeight)
  const totalHeight = count * height
  if (count === 0) {
    return { start: 0, end: 0, topSpacer: 0, bottomSpacer: 0, totalHeight: 0 }
  }
  const safeScroll = Math.max(0, Math.min(scrollTop, Math.max(0, totalHeight - 1)))
  const safeViewport = Math.max(height, viewportHeight)
  const firstVisible = Math.floor(safeScroll / height)
  const lastVisible = Math.floor((safeScroll + safeViewport - 1) / height)
  const start = Math.max(0, Math.min(count - 1, firstVisible - overscan))
  const end = Math.max(start + 1, Math.min(count, lastVisible + 1 + overscan))
  const topSpacer = start * height
  const bottomSpacer = Math.max(0, (count - end) * height)
  return { start, end, topSpacer, bottomSpacer, totalHeight }
}

/** Build prefix-sum array of column widths for O(log n) visibility binary search. */
export function buildColumnPrefix(widths: readonly number[], pinnedCount = 0): ColumnPrefix {
  const n = widths.length
  const safePinned = Math.max(0, Math.min(n, Math.floor(pinnedCount)))
  const offsets: number[] = new Array(n + 1)
  offsets[0] = 0
  const cleanWidths: number[] = new Array(n)
  for (let i = 0; i < n; i++) {
    const w = Math.max(48, Math.round(widths[i] ?? 120))
    cleanWidths[i] = w
    offsets[i + 1] = offsets[i]! + w
  }
  return {
    offsets,
    widths: cleanWidths,
    totalWidth: offsets[n]!,
    pinnedCount: safePinned,
    pinnedWidth: offsets[safePinned]!,
  }
}

/** First index i in [lo, hi) where offsets[i + 1] > target. */
function lowerBoundEnd(offsets: readonly number[], target: number, lo: number, hi: number): number {
  let l = lo
  let r = hi
  while (l < r) {
    const mid = (l + r) >>> 1
    if (offsets[mid + 1]! <= target) l = mid + 1
    else r = mid
  }
  return l
}

/**
 * O(log n) column window using prefix sums.
 * Pinned columns [0..pinnedCount) stay mounted regardless of horizontal scroll.
 */
export function computeColumnWindow(
  prefix: ColumnPrefix,
  scrollLeft: number,
  viewportWidth: number,
  overscan = DEFAULT_COL_OVERSCAN,
): ColumnWindow {
  const n = prefix.widths.length
  const p = prefix.pinnedCount
  const pinned: number[] = []
  for (let i = 0; i < p; i++) pinned.push(i)

  if (p >= n) {
    return {
      pinned,
      start: n,
      end: n,
      leftSpacer: 0,
      rightSpacer: 0,
      totalWidth: prefix.totalWidth,
    }
  }

  const safeScroll = Math.max(0, scrollLeft)
  const scrollableViewport = Math.max(1, viewportWidth - prefix.pinnedWidth)
  const viewStartX = prefix.pinnedWidth + safeScroll
  const viewEndX = viewStartX + scrollableViewport

  const firstIdx = lowerBoundEnd(prefix.offsets, viewStartX, p, n)
  let lastIdx = firstIdx
  if (lastIdx < n) {
    // binary search for first column whose offset >= viewEndX
    let l = firstIdx
    let r = n
    while (l < r) {
      const mid = (l + r) >>> 1
      if (prefix.offsets[mid]! < viewEndX) l = mid + 1
      else r = mid
    }
    lastIdx = l
  }

  const start = Math.max(p, firstIdx - overscan)
  const end = Math.max(start, Math.min(n, lastIdx + overscan))
  const leftSpacer = Math.max(0, prefix.offsets[start]! - prefix.pinnedWidth)
  const rightSpacer = Math.max(0, prefix.totalWidth - prefix.offsets[end]!)

  return {
    pinned,
    start,
    end,
    leftSpacer,
    rightSpacer,
    totalWidth: prefix.totalWidth,
  }
}

/**
 * Compute scrollTop/scrollLeft adjustment so a cell is fully visible inside the scroll container,
 * accounting for sticky pinned columns.
 */
export function scrollOffsetForCell(
  rowIndex: number,
  colIndex: number,
  rowHeight: number,
  prefix: ColumnPrefix,
  scrollTop: number,
  scrollLeft: number,
  viewportHeight: number,
  viewportWidth: number,
  headerHeight = 0,
  totalHeight = 0,
): { scrollTop: number; scrollLeft: number } {
  const usableHeight = Math.max(rowHeight, viewportHeight - headerHeight - totalHeight)
  const cellTop = rowIndex * rowHeight
  const cellBottom = cellTop + rowHeight
  let nextTop = scrollTop
  if (cellTop < scrollTop) nextTop = cellTop
  else if (cellBottom > scrollTop + usableHeight) nextTop = cellBottom - usableHeight

  let nextLeft = scrollLeft
  if (colIndex >= prefix.pinnedCount && colIndex < prefix.widths.length) {
    const colStart = prefix.offsets[colIndex]! - prefix.pinnedWidth
    const colEnd = prefix.offsets[colIndex + 1]! - prefix.pinnedWidth
    const usableWidth = Math.max(48, viewportWidth - prefix.pinnedWidth)
    if (colStart < scrollLeft) nextLeft = colStart
    else if (colEnd > scrollLeft + usableWidth) nextLeft = colEnd - usableWidth
  }

  return {
    scrollTop: Math.max(0, nextTop),
    scrollLeft: Math.max(0, nextLeft),
  }
}
