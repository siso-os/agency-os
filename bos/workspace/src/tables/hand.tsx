// origin: siso build. A table on a phone. Each row is a line somebody can read at arm's length: whose it is, what it comes to, how it
// stands. Pushed to the right it goes on to its next state, pushed to the left it shows what else can be done with it, held it is chosen.
import { Suspense, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, CheckCheck, ChevronDown, Ellipsis, Phone, Plus } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { pushedRows } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { late } from '../base/late.ts'
import { rowName } from '../base/links.ts'
import type { Row } from '../base/model.ts'
import { Faces, Ground, Tag } from '../base/parts.tsx'
import { count, go, to, words } from '../base/words.ts'
import { dialOf } from '../base/phones.ts'
import { Lit } from '../live/marks.tsx'
import { standOf } from '../stock/stock.ts'
import { Chosen } from './chosen.tsx'
import { faceOf, nameOf, onwardOf, type Face } from './face.ts'
import { Change, Value } from './fields.tsx'
import { usePreview } from './preview.tsx'
import { useFolds } from './folds.ts'
import { drawTo, showRow, useCame, useDrawn, useHint } from './use-hand.ts'
import { cash, empty, groupsOf, list, makeRow, num, read, say, setValue, startOf, tintOf } from '../fields/values.ts'
import type { ViewProps } from './views.tsx'
import './hand.css'

const More = late(() => import('./row-sheet.tsx'))
const useT = words(
  { add: 'New', none: 'Not filled in', more: 'More', back: 'Take it back', call: 'Call', choose: 'Choose', open: 'Show', sheet: 'More about' },
  { add: 'Thêm', none: 'Chưa điền', more: 'Thêm', back: 'Hoàn tác', call: 'Gọi', choose: 'Chọn', open: 'Hiện', sheet: 'Thêm về' },
)
const NOBODY: ReadonlySet<string> = new Set()
export default function Hand({ table, view, rows, small, tasks }: ViewProps) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = useAll('person'), every = useAll('row'), face = useMemo(() => faceOf(table, view), [table, view]), field = table.fields.find((one) => one.id === view.group)
  const groups = useMemo(() => groupsOf(box, table, field, rows, t.none, false), [box, table, field, rows, t, people, every]), [shut, fold] = useFolds(`${view.id} hand`), [drawn, end] = useDrawn(small ? '' : view.id), [hint, did] = useHint()
  const [chosen, setChosen] = useState(NOBODY), [pushed, setPushed] = useState<string | null>(null), [open, setOpen] = useState<string | null>(null), choosing = chosen.size > 0
  const turn = (id: string) => setChosen((was) => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next })
  const on = (id: string, deep: boolean) => {
    const row = box.one('row', id), next = row && onwardOf(table, row); if (!row || !next) return
    const to = deep ? next.last : next.choice; did(); setValue(box, row, next.field.id, to.id); toast({ type: 'success', title: `${rowName(box, id) || table.one}: ${to.label}`, action: { label: t.back, onClick: () => box.undo() } })
  }
  const now = useRef({ on, turn, choosing }); now.current = { on, turn, choosing }
  const list = useMemo(() => pushedRows(() => ({
    can: (id, way) => { const row = box.one('row', id); return !now.current.choosing && !!row && (way === 'more' || !!onwardOf(table, row)) }, onPush: setPushed,
    onGo: (id, way, deep) => { if (way === 'on') now.current.on(id, deep); else setOpen(id) }, onHold: (id) => now.current.turn(id),
  })), [box, table])
  const sums = face.end && (face.end.type === 'money' || (face.end.type === 'sum' && face.end.currency)) ? face.end : undefined, worth = (some: Row[]) => (sums ? cash(box, some.reduce((n, row) => n + num(read(box, table, row, sums)), 0), sums.currency) : '')
  // One that was just written down stands at the end of a long list: drawn as far as that, and brought into sight.
  const came = tasks?.came
  useCame(came, (id) => { drawTo(view.id, groups.flatMap((group) => (shut.has(group.id) ? [] : group.rows)).findIndex((row) => row.id === id)); return showRow(id) })
  const visible = useMemo(() => groups.flatMap(group => shut.has(group.id) ? [] : group.rows.map(row => ({ row, key: JSON.stringify([group.id, row.id]) }))), [groups, shut])
  const pane = useRef<HTMLDivElement>(null)
  const preview = usePreview(table, view, visible.map(item => item.row), visible.map(item => item.key), small, at => {
    drawTo(view.id, at)
    requestAnimationFrame(() => {
      const line = pane.current?.querySelector<HTMLElement>(`[data-occurrence="${at}"] .ws-hand-line`)
      line?.focus({ preventScroll: true })
      line?.scrollIntoView({ block: 'nearest' })
    })
  })
  let left = small ? 8 : drawn, first = hint && !small
  let occurrence = -1
  return preview.wrap(
    <div ref={pane} className="ws-preview-hand" data-small={small || undefined} onClick={event => {
      if (small || choosing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return
      const line = (event.target as Element).closest('a.ws-hand-line')?.closest<HTMLElement>('[data-occurrence]')
      if (line) { event.preventDefault(); preview.pick(Number(line.dataset.occurrence)) }
    }}>
    <div className="ws-hand" ref={list} data-choosing={choosing || undefined} data-tasks={tasks ? '' : undefined} data-small={small || undefined}>
      {groups.map((group) => {
        const closed = shut.has(group.id), some = closed ? [] : group.rows.slice(0, Math.max(0, left)); left -= some.length
        return (
          <section key={group.id} aria-label={group.label || undefined}>
            {field ? <header style={group.choice ? TONE[group.choice.tone] : undefined}><button type="button" aria-expanded={!closed} onClick={() => fold(closed ? [...shut].filter((id) => id !== group.id) : [...shut, group.id])}><ChevronDown aria-hidden="true" />{group.choice ? <Tag choice={group.choice} dot /> : group.person ? <Faces ids={[group.person]} names /> : <b>{group.label}</b>}<small>{group.rows.length}{sums ? ` · ${worth(group.rows)}` : ''}</small></button>
              <button type="button" aria-label={`${t.add} ${table.one.toLowerCase()}: ${group.label}`} onClick={() => go('tables', table.id, 'row', makeRow(box, table, { ...startOf(view), ...(group.id ? { [field.id]: ['choices', 'link', 'person'].includes(field.type) ? [group.id] : group.start ?? group.id } : {}) }).id)}><Plus aria-hidden="true" /></button></header> : null}
            {some.length ? <ul>{some.map((row) => { occurrence++; const next = onwardOf(table, row), lead = first && !!next; if (lead) first = false; const tint = view.tints?.length ? tintOf(box, table, view, row) : undefined
              return (
                <li key={row.id} data-occurrence={occurrence} aria-current={occurrence === preview.index || undefined} data-row={row.id} data-chosen={chosen.has(row.id) || undefined} data-tint={tint} data-hint={lead || undefined} data-came={came?.id === row.id || undefined} style={tint ? TONE[tint] : undefined}>
                  {next && (pushed === row.id || lead) ? <span className="ws-hand-under" data-on="" style={TONE[next.choice.tone]} aria-hidden="true"><ArrowRight />{next.choice.label}</span> : null}
                  {next && next.last !== next.choice && pushed === row.id ? <span className="ws-hand-under" data-on="" data-last="" style={TONE[next.last.tone]} aria-hidden="true"><CheckCheck />{next.last.label}</span> : null}
                  {pushed === row.id ? <span className="ws-hand-under" aria-hidden="true">{t.more}<Ellipsis /></span> : null}
                  <Line row={row} face={face} table={table} t={t} choosing={choosing} chosen={chosen.has(row.id)} onTurn={() => turn(row.id)} />
                  {tasks && face.state && !choosing ? <span className="ws-hand-state"><Change table={table} row={row} field={face.state} onChange={(value) => { if (value !== undefined) setValue(box, row, face.state!.id, value) }} /></span> : null}
                  {choosing ? null : <button type="button" className="ws-hand-more" onClick={() => setOpen(row.id)}>{t.sheet} {rowName(box, row.id)}</button>}
                </li>
              ) })}</ul> : null}
          </section>
        )
      })}
      {small ? (rows.length > 8 ? <a className="ws-hand-all" href={to('tables', table.id, view.id)}>{t.open} {count(rows.length, `${table.one.toLowerCase()}|${table.name.toLowerCase()}`)}</a> : null) : <>
        {left <= 0 ? <i ref={end} /> : <button type="button" className="ws-hand-add" onClick={() => tasks ? tasks.write() : go('tables', table.id, 'row', makeRow(box, table, startOf(view)).id)}><Plus aria-hidden="true" />{t.add} {table.one.toLowerCase()}</button>}
        <footer><b>{count(rows.length, `${table.one.toLowerCase()}|${table.name.toLowerCase()}`)}</b>{sums && rows.length ? <span>{sums.name} <b>{worth(rows)}</b></span> : null}</footer></>}
      {choosing ? <Chosen table={table} ids={chosen} onDone={() => setChosen(NOBODY)} /> : null}
      {open ? <Suspense fallback={null}><More table={table} id={open} face={face} onChoose={() => turn(open)} onDone={() => setOpen(null)} /></Suspense> : null}
    </div></div>
  )
}

function Line({ row, face, table, t, choosing, chosen, onTurn }: { row: Row; face: Face; table: ViewProps['table']; t: ReturnType<typeof useT>; choosing: boolean; chosen: boolean; onTurn: () => void }) {
  const box = useBox(), name = rowName(box, row.id), { end, state, picture, call } = face, tel = call && String(row.values[call.id] ?? ''), low = end && end.id === table.stock?.field && standOf(box, table, row).order
  const under = face.under.flatMap((one) => { const value = read(box, table, row, one); if (empty(value)) return []; return [{ one, said: one.type === 'date' ? <>{nameOf(one)}<Value table={table} row={row} field={one} plain /></> : one.type === 'check' ? one.name : one.type === 'number' ? `${one.name} ${say(box, table, row, one)}` : say(box, table, row, one) }] })
  const inside = <>
    {choosing ? <i className="ws-hand-tick" data-on={chosen || undefined}><Check aria-hidden="true" /></i> : picture && !empty(row.values[picture.id]) ? <Ground cover={list(row.values[picture.id])[0]} /> : null}
    <span className="ws-hand-what"><b>{name || <i>{t.add} {table.one.toLowerCase()}</i>}</b>{under.length ? <small>{under.map(({ one, said }) => <span key={one.id}>{said}</span>)}</small> : null}</span>
    {end || state ? <span className="ws-hand-end">{end && !empty(read(box, table, row, end)) ? <b data-low={low || undefined}><Value table={table} row={row} field={end} plain /></b> : null}{state && row.values[state.id] ? <Value table={table} row={row} field={state} plain /> : null}</span> : null}
    <Lit of="row" id={row.id} />
  </>
  if (choosing) return <button type="button" className="ws-hand-line" role="checkbox" aria-checked={chosen} aria-label={`${t.choose} ${name}`} onClick={onTurn}>{inside}</button>
  return <><a className="ws-hand-line" href={to('tables', table.id, 'row', row.id)} draggable={false}>{inside}</a>{tel && !(end && state) ? <a className="ws-hand-call" href={`tel:${dialOf(tel)}`} aria-label={`${t.call} ${name}`}><Phone aria-hidden="true" /></a> : null}</>
}
