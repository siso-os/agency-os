// origin: siso build. What the page of tasks has over any other table: columns with nothing in them step aside, one letter opens a field,
// and what was just written down is brought into sight. No other table takes any of it.
import { useMemo, useRef, useState } from 'react'
import type { Field, FieldType, Row, Table, View } from '../base/model.ts'

export interface TasksOn { /** The letter that opens a field on the row that has the focus. */ keys: Record<string, string | undefined>; /** Columns that step aside. */ gone: ReadonlySet<string>; /** This one stays from now on: somebody is about to fill it. */ keep: (field: string) => void
  /** The task that was just written down. */ came?: { id: string }; /** Puts the cursor in the line. */ write: () => void }
export interface Empties { gone: ReadonlySet<string>; /** Those with nothing in them, in sight or not. */ bare: ReadonlySet<string>; open: boolean; turn: (open: boolean) => void; keep: (field: string) => void }

/** A tick that is not set and a clock that stands still say something too. */
const ALWAYS = new Set<FieldType>(['check', 'live']), KEY = 'ws-empties', NONE: ReadonlySet<string> = new Set()
const kept = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]) } catch { return new Set<string>() } }
/** The columns no row of the table has a value in. One that had a value while the page is open stays, and so does one just added. */
export function useEmpties(table: Table, view: View, rows: Row[], on: boolean, filled: (row: Row, field: Field) => boolean): Empties {
  const [open, setOpen] = useState(() => kept().has(table.id)), [held, setHeld] = useState(NONE), seen = useRef(new Set<string>()), first = useRef(new Set(table.fields.map((one) => one.id)))
  const without = useMemo(() => {
    const own = on ? rows.filter((one) => one.table === table.id && !one.bin) : [], out: string[] = []
    if (own.length) for (const field of table.fields.slice(1)) {
      if (ALWAYS.has(field.type) || !first.current.has(field.id) || seen.current.has(field.id)) continue
      if (own.some((row) => filled(row, field))) seen.current.add(field.id); else out.push(field.id)
    }
    return out
  }, [table, rows, on])
  const bare = useMemo(() => new Set(without.filter((id) => !held.has(id) && !view.hidden.includes(id))), [without, held, view.hidden])
  return { bare, gone: open ? NONE : bare, open, keep: (field) => setHeld((was) => (was.has(field) ? was : new Set([...was, field]))),
    turn: (next) => { setOpen(next); const all = kept(); if (next) all.add(table.id); else all.delete(table.id); try { localStorage.setItem(KEY, JSON.stringify([...all])) } catch { /* it lasts for this page then */ } } }
}
