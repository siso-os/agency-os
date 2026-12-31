// origin: siso build. One row of the grid. It is drawn again only when something about it changed, so walking over twenty thousand
// of them costs two rows a step.
import { memo, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react'
import { Maximize2 } from 'lucide-react'
import { useBox } from '../base/box.ts'
import type { Field, Row, Table, Tone } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { OpenNow } from '../base/pop.tsx'
import { to } from '../base/words.ts'
import { Change, Value } from './fields.tsx'
import { empty, isNumber, read, setValue } from '../fields/api.ts'
import { Wrote, readLit, readOn } from '../live/marks.tsx'

export const typed = (type: Field['type']) => ['text', 'long', 'number', 'money', 'percent', 'url', 'email', 'phone'].includes(type)
/** The columns as every row draws them; the same object until one of them changes. */
export interface Columns { fields: Field[]; /** Set to the right, as figures are. */ right: boolean[]; /** Where a column stands still, from the left. */ stands: (number | undefined)[]; /** On the page of tasks: the field of the state, which one tap opens. */ state?: string }
export interface RowActs { keep: (row: Row, at: number, col: number, words: string, next?: [number, number]) => void; drop: () => void; choose: (id: string, far: boolean) => void }
interface Shown { table: Table; row: Row; columns: Columns; id: string; at: number; top: number; tall: number; on: number; from: number; until: number; grip: number; fillFrom: number; fillUntil: number; lit?: string; litFrom: number; litUntil: number; edit: number; begun?: string; chosen: boolean; preview?: boolean; small?: boolean; tone?: Tone; words: { open: string; one: string }; acts: RowActs
  /** Changes when what is worked out or linked may have. */ stamp: unknown; /** Who else is on it, and who wrote in it just now (live/marks.tsx). */ held?: string; glow?: string }

export const GridRow = memo(function GridRow({ table, row, columns, id, at, top, tall, on, from, until, grip, fillFrom, fillUntil, lit, litFrom, litUntil, edit, begun, chosen, preview, small, tone, words, acts, stamp, held, glow }: Shown) {
  const others = readOn(held), fresh = readLit(glow)
  return (
    <div className="ws-grid-row" role="row" aria-rowindex={at + 2} data-at={at} aria-current={preview || undefined} data-chosen={chosen || undefined} data-held={held ? '' : undefined} data-tint={tone} data-up={on >= 0 || grip >= 0 || edit >= 0 || undefined} style={{ translate: `0 ${top}px`, blockSize: tall, ...(tone ? TONE[tone] : {}) }}>
      <span role="gridcell">{fresh ? <Wrote key={fresh.key} who={fresh.who} /> : <small>{at + 1}</small>}{small ? null : <button type="button" tabIndex={-1} className="ws-tick" role="checkbox" aria-checked={chosen} aria-label={`${words.one} ${at + 1}`} data-on={chosen || undefined} onClick={(event) => acts.choose(row.id, event.shiftKey)} />}</span>
      {columns.fields.map((field, col) => {
        const open = edit === col, marked = from >= 0 && col >= from && col <= until, still = columns.stands[col]
        return (
          <div key={field.id} id={on === col ? `${id}-now` : undefined} role="gridcell" className="ws-cell" data-col={col} data-first={col === 0 || undefined} title={columns.state && col === 0 && !open ? String(row.values[field.id] ?? '') || undefined : undefined} data-still={still === undefined ? undefined : ''} style={still ? { insetInlineStart: still } : undefined} data-on={on === col || undefined} data-marked={marked || undefined} data-fill={(fillFrom >= 0 && col >= fillFrom && col <= fillUntil) || undefined} data-lit={lit && col >= litFrom && col <= litUntil ? lit : undefined} data-number={columns.right[col] ? '' : undefined} aria-selected={on === col || marked}>
            {open && typed(field.type) ? <Typed table={table} row={row} field={field} begun={begun} all={begun === undefined} onKeep={(said, next) => acts.keep(row, at, col, said, next)} onDrop={acts.drop} /> : open ? <CellPop table={table} row={row} field={field} state={columns.state === field.id} make={columns.state !== field.id || begun === undefined} onDone={acts.drop} /> : field.type === 'rating' && on === col ? <Change table={table} row={row} field={field} /> : <Cell table={table} row={row} field={field} stamp={stamp} />}
            {col === 0 && !open ? <a className="ws-open" tabIndex={-1} aria-label={words.open} href={to('tables', table.id, 'row', row.id)}><Maximize2 aria-hidden="true" /><span>{words.open}</span></a> : null}
            {fresh?.cols.has(col) ? <i key={fresh.key} className="ws-glow" style={fresh.style} aria-hidden="true" /> : null}
            {others.map((one) => (one.col === col ? <i key={one.name} className="ws-hold" data-does={one.does || undefined} data-below={at === 0 || undefined} style={one.style} aria-hidden="true"><b>{one.name}</b></i> : null))}
            {grip === col && !open ? <i className="ws-corner" data-grip="" /> : null}
          </div>
        )
      })}
    </div>
  )
})
/** A number that minds itself is typed over as it stands now, not as it was counted. */
function Typed({ table, row, field, begun, ...rest }: { table: Table; row: Row; field: Field; begun?: string } & Omit<ComponentProps<typeof CellInput>, 'field' | 'value'>) { const value = read(useBox(), table, row, field); return <CellInput field={field} value={begun ?? (empty(value) && value !== 0 ? '' : String(value))} {...rest} /> }
const Cell = memo(function Cell({ table, row, field }: { table: Table; row: Row; field: Field; stamp: unknown }) { return field.type === 'check' ? <span className="ws-tick" data-on={row.values[field.id] ? '' : undefined} /> : <Value table={table} row={row} field={field} /> })

function CellInput({ field, value, all, onKeep, onDrop }: { field: Field; value: string; all: boolean; onKeep: (words: string, next?: [number, number]) => void; onDrop: () => void }) {
  const [draft, setDraft] = useState(value), done = useRef(false), keep = (next?: [number, number]) => { if (done.current) return; done.current = true; onKeep(draft, next) }
  const common = { autoFocus: true, value: draft, 'aria-label': field.name, className: 'ws-cell-in', onChange: (event: { target: { value: string } }) => setDraft(event.target.value), onBlur: () => keep(), onFocus: (event: { target: HTMLInputElement | HTMLTextAreaElement }) => { if (all) event.target.select(); else event.target.setSelectionRange(draft.length, draft.length) }, onKeyDown: (event: KeyboardEvent) => { event.stopPropagation(); if (event.nativeEvent.isComposing) return; if (event.key === 'Enter' && !(field.type === 'long' && event.shiftKey)) { event.preventDefault(); keep([event.shiftKey ? -1 : 1, 0]) } else if (event.key === 'Tab') { event.preventDefault(); keep([0, event.shiftKey ? -1 : 1]) } else if (event.key === 'Escape') { done.current = true; onDrop() } } }
  return field.type === 'long' ? <textarea rows={4} {...common} /> : <input inputMode={isNumber(field.type) ? 'decimal' : undefined} {...common} />
}
/** A cell whose value is picked: the same list the record page opens, already open. */
function CellPop({ table, row, field, state, make, onDone }: { table: Table; row: Row; field: Field; /** A task always has one: the same again takes nothing away. */ state?: boolean; make?: boolean; onDone: () => void }) {
  const box = useBox()
  return <span className="ws-cell-pop" onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Escape') onDone() }}><OpenNow value={onDone}><Change table={table} row={row} field={field} make={make} onChange={state ? (value) => { if (value !== undefined) setValue(box, row, field.id, value) } : undefined} /></OpenNow></span>
}
