// origin: kit build; the paste of a column after Medusa's data grid (MIT, github.com/medusajs/medusa, use-data-grid-clipboard-events)
// A column of fields worked like a spreadsheet: Enter saves and goes down one (Shift+Enter up), the arrows go up and down,
// and a block copied from Excel fills the cells below and to the right of the one it is pasted in. Each field says where it
// is with data-cell="row:column"; the screen gets the texts and reads them its own way (parseDong takes "150.000").
import { useCallback, type ClipboardEvent, type KeyboardEvent } from 'react'

export interface CellText { row: number; col: number; text: string }

/** Rows and columns out of what a spreadsheet copies: tabs between cells, a line for a row, quotes around a cell that holds either. */
export function readCells(text: string): string[][] {
  const rows: string[][] = [[]]
  let cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i)
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === '\t') { rows[rows.length - 1]?.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      rows[rows.length - 1]?.push(cell); cell = ''; rows.push([])
    } else cell += c
  }
  rows[rows.length - 1]?.push(cell)
  if (rows.length > 1 && rows[rows.length - 1]?.length === 1 && rows[rows.length - 1]?.[0] === '') rows.pop() // the line end after the last row
  return rows.map((r) => r.map((x) => x.trim()))
}

const placeOf = (el: Element | null): { row: number; col: number } | null => {
  const at = el?.closest('[data-cell]')?.getAttribute('data-cell')?.split(':').map(Number)
  const [row, col] = at ?? []
  return at?.length === 2 && Number.isInteger(row) && Number.isInteger(col) ? { row: row ?? 0, col: col ?? 0 } : null
}

/** `const cells = useCellKeys(fill)`, then `<table {...cells}>` and `data-cell={`${row}:${col}`}` on each field. `onFill`
 *  gets the cells that exist here and how many pasted ones had no place. */
export function useCellKeys(onFill?: (cells: CellText[], left: number) => void) {
  const onKeyDown = useCallback((e: KeyboardEvent<HTMLElement>) => {
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    const by = e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    const at = by ? placeOf(e.target as Element) : null
    if (!at) return
    const next = e.currentTarget.querySelector<HTMLInputElement>(`[data-cell="${at.row + by}:${at.col}"]`)
    if (e.key !== 'Enter' && !next) return
    e.preventDefault()
    if (next) { next.focus(); next.select?.() } else (e.target as HTMLElement).blur() // past the last row: saved, and out
  }, [])
  const onPaste = useCallback((e: ClipboardEvent<HTMLElement>) => {
    const at = onFill ? placeOf(e.target as Element) : null
    if (!at) return
    const block = readCells(e.clipboardData.getData('text/plain'))
    if (block.length < 2 && (block[0]?.length ?? 0) < 2) return // one value: an ordinary paste
    e.preventDefault()
    const box = e.currentTarget
    const cells: CellText[] = []
    let left = 0
    block.forEach((line, r) => line.forEach((text, c) => {
      if (box.querySelector(`[data-cell="${at.row + r}:${at.col + c}"]`)) cells.push({ row: at.row + r, col: at.col + c, text })
      else if (text) left++
    }))
    onFill?.(cells, left)
  }, [onFill])
  return { onKeyDown, onPaste }
}
