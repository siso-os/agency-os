// origin: siso build. What a person last chose on a table, kept for that person on that table: the column it
// is sorted by and the column filters. The browser's own storage, keyed by who is signed in (the shell names them with
// setTableOwner), the screen's path and the table's label, so two people on one browser and two tables on one page
// never share a choice. Storage that is blocked or full is not an error: the table just forgets.
import { useState } from 'react'
import type { SortState } from '@siso-blocks/ui'
import { forgetPicks } from '../../parts/rank.ts'

/** One column's filter as the person set it. Text: `text`. A choice of values: `pick`. A range (number, money, date): `min`, `max`. */
export interface ColumnFilterState { text?: string; pick?: string[]; min?: string; max?: string }
export interface TableMemory {
  /** `undefined`: never chosen (the page's own starting order applies); `null`: the person turned sorting off. */
  sort?: SortState
  filters?: Record<string, ColumnFilterState>
}

const PREFIX = 'desk.table.v1'
let owner = ''

/** The shell tells the table who is signed in (a sign-out or a different person starts from the page's own order). */
export function setTableOwner(username: string | null | undefined): void {
  if ((username ?? '') !== owner) forgetPicks() // the last customers and products taken were the other person's
  owner = username ?? ''
}

/** The storage key of a table: the person, the screen's path and the table's own name (its label unless the page names one). */
export function tableMemoryKey(name: string): string {
  const path = typeof window === 'undefined' ? '' : window.location.pathname
  return `${PREFIX}|${owner}|${path}|${name}`
}

export function loadTableMemory(key: string): TableMemory {
  try {
    const raw = localStorage.getItem(key)
    const got = raw ? JSON.parse(raw) as TableMemory : null
    return got && typeof got === 'object' ? got : {}
  } catch { return {} }
}

export function saveTableMemory(key: string, memory: TableMemory): void {
  try {
    const empty = memory.sort === undefined && !Object.keys(memory.filters ?? {}).length
    if (empty) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(memory))
  } catch { /* storage blocked or full: the choice lasts until the page closes */ }
}

/** A table that sorts on the server owns its sort: the order the person chose last time on `name` (null: none yet) and a setter that remembers it. */
export function useTableSort(name: string): [SortState, (next: SortState) => void] {
  const key = tableMemoryKey(name)
  const [now, setNow] = useState<{ key: string; sort: SortState }>(() => ({ key, sort: loadTableMemory(key).sort ?? null }))
  // A different table name (another tab of one screen) reads its own memory, in the same render.
  if (now.key !== key) setNow({ key, sort: loadTableMemory(key).sort ?? null })
  const set = (next: SortState) => {
    setNow({ key, sort: next })
    saveTableMemory(key, { ...loadTableMemory(key), sort: next })
  }
  return [now.key === key ? now.sort : loadTableMemory(key).sort ?? null, set]
}
