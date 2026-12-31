// origin: workspace Orders. One view picker, one set of cells and actions across the queue and Home.
import { Fragment, useState, type ReactNode } from 'react'
import { Check, ListChecks, Pin as PinIcon } from 'lucide-react'
import { Button, Dialog, DialogContent, DialogTitle, SegmentedControl, Select, StateNotice, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { DataTable, RowMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { newId, type Order } from '../base/model.ts'
import { PAGE_SIZE, pageControls } from '../base/list.tsx'
import { wall } from '../calendar/clock.ts'
import { go, promised } from '../base/words.ts'
import { bySoon } from '../order-rules/heaps.ts'
import { isTime, pickups, pinKey, VIEWS, type Pin, type Question, type View } from './choices.ts'
import { usePersonal } from './use-personal.ts'
import { title, useWords } from './words.ts'
import './personal.css'

function Picker({ value, onChange }: { value: View; onChange: (value: View) => void }) {
  const t = useWords()
  return <SegmentedControl label={t.view} value={value} onValueChange={(v) => onChange(v as View)} options={VIEWS.map((v) => ({ value: v, label: v === 'list' ? t.rows : v === 'cards' ? t.tiles : v === 'open' ? t.expand : t[v] }))} />
}

type Filters = Omit<Question, 'before' | 'view'>
function Keep({ filters, view, compact = false }: { filters: Filters; view: View; compact?: boolean }) {
  const t = useWords(), { change } = usePersonal(), { toast } = useToast()
  const [open, setOpen] = useState(false), [due, setDue] = useState(false), [time, setTime] = useState('16:00'), [pick, setPick] = useState(view)
  const rule = { ...filters, view: pick, before: due ? time : '' }
  return <>
    <Button variant="outline" className={compact ? 'ws-personal-icon' : undefined} aria-label={compact ? t.pin : undefined} title={t.pin} onClick={() => { setPick(view); setOpen(true) }}><PinIcon aria-hidden="true" />{compact ? null : t.pin}</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent>
      <DialogTitle>{t.pin}</DialogTitle>
      <div className="ws-personal-form">
        <b>{t.orders} · {title(t, { ...rule, before: '' })}</b>
        <label>{t.due}<Select value={due ? 'pickups' : 'any'} onChange={(e) => setDue(e.target.value === 'pickups')}>
          <option value="any">{t.queue}</option><option value="pickups">{t.pickups}</option>
        </Select></label>
        {due ? <label>{t.pickups}<TimeBox value={time} onChange={(e) => setTime(e.target.value)} /></label> : null}
        <Picker value={pick} onChange={setPick} />
        <small>{t.only}</small>
        <Button disabled={(due && !isTime(time)) || filters.q.length > 120} onClick={() => {
          change(pinKey(newId()), rule); setOpen(false)
          toast({ type: 'success', title: title(t, rule), action: { label: t.keep, onClick: () => go('home') } })
        }}>{t.keep}</Button>
      </div>
    </DialogContent></Dialog>
  </>
}

function useView(pin?: Pin) {
  const { active, change, screen, safe, failed } = usePersonal()
  const key = pin ? `home.view.${pin.id}.${screen}` as const : `orders.view.${screen}` as const
  const fallback = failed.includes(key), view = fallback || safe ? 'list' : active[key]?.value ?? pin?.rule.view ?? (screen === 'phone' ? 'cards' : 'list')
  return { view, fallback, safe, screen, pick: (value: View) => change(key, value) }
}

interface Controls { filters: Filters; selecting: boolean; toggle: () => void }
export function QueueTools({ filters, selecting, toggle, phone = false, inline = false }: Controls & { phone?: boolean; inline?: boolean }) {
  const t = useWords(), { screen, safe, view, pick } = useView()
  if (safe || (screen === 'phone') !== phone) return null
  return <div className="ws-personal-tools" data-inline={inline || undefined}>
    <Picker value={view} onChange={pick} />
    <Keep filters={filters} view={view} compact={inline} />
    <Button variant={selecting ? 'secondary' : inline ? 'outline' : 'ghost'} className={inline ? 'ws-personal-icon' : undefined} aria-pressed={selecting || undefined} aria-label={selecting ? t.done : t.select} title={selecting ? t.done : t.select} onClick={toggle}>{inline ? <ListChecks aria-hidden="true" /> : selecting ? t.done : t.select}</Button>
  </div>
}

/** Keep the selection outside the three renderers, including when the filter popover closes. */
export function useSelection() {
  const [selecting, setSelecting] = useState(false), [keys, onChange] = useState<Set<string>>(new Set())
  const toggle = () => { setSelecting(!selecting); onChange(new Set()) }
  return { keys, onChange, selecting, toggle }
}

interface Row { order: Order }
export type RecordView = 'list' | 'cards' | 'open'
interface Props<T> { records?: (rows: T[], view: RecordView, pick: (view: RecordView) => void) => ReactNode; rows: T[]; columns: DeskColumn<T>[]; filters: Filters; pin?: Pin; today: string; now: number; zone: string; empty: string; money: boolean; selection: ReturnType<typeof useSelection>; inlineTools?: boolean }
export function Queue<T extends Row>({ records, rows, columns, filters, pin, today, now, zone, empty, money, selection, inlineTools = false }: Props<T>) {
  const t = useWords(), { unpin } = usePersonal(), { view, pick, fallback } = useView(pin)
  const [pickedPage, setPage] = useState(1), size = pin ? 4 : 20
  const { matches, missing } = pin?.rule.before ? pickups(rows, today, pin.rule.before) : { matches: rows, missing: 0 }
  const timed = ({ order }: Row) => !!order.day && !!order.time && isTime(order.time)
  const timeline = view === 'timeline', shown = timeline ? [...matches].sort((a, b) => Number(timed(a)) - Number(timed(b)) || bySoon(a.order, b.order)) : matches
  const pages = Math.ceil(shown.length / size), page = Math.min(pickedPage, pages), start = (page - 1) * size
  const untimed = timeline ? shown.filter((one) => !timed(one)).length : 0
  const hour = new Date(wall(now, zone)).toISOString().slice(11, 16)
  const later = timeline ? shown.findIndex((one) => timed(one) && `${one.order.day} ${one.order.time}` >= `${today} ${hour}`) : -1
  const line = <li className="ws-personal-now">{t.now} · {hour}</li>
  const cells = columns.filter((one) => money || one.id !== 'due')
  const select = selection.selecting ? { ...selection, label: t.choose } : undefined
  return <div className="ws-personal-queue">
    {pin ? <div className="ws-personal-tools">
      <h3>{title(t, pin.rule)} <small>{matches.length}</small></h3>
      <RowMenu label={`${t.view} · ${title(t, pin.rule)}`} items={[
        ...VIEWS.map((v) => ({ id: v, label: v === 'cards' ? t.tiles : v === 'open' ? t.expand : t[v], icon: view === v ? <Check /> : null, onSelect: () => pick(v) })),
        { id: 'select', label: selection.selecting ? t.done : t.select, separated: true, onSelect: selection.toggle },
        { id: 'unpin', label: t.remove, onSelect: () => unpin(pin.id) },
      ]} />
    </div> : inlineTools ? null : <QueueTools filters={filters} {...selection} />}
    {fallback ? <p role="status">{t.fallback}</p> : null}
    {missing ? <p className="ws-sale-warn">{t.missing} · {missing}</p> : null}
    {!shown.length ? pin ? <p className="ws-sale-soft">{pin.rule.before ? t.noPickups.replace('{time}', pin.rule.before) : t.none}</p> : <StateNotice kind="no-results" title={empty} /> : view !== 'tickets' && view !== 'timeline' && records && !fallback && !(pin && view === 'list')
      ? <>{records(shown.slice(start, start + size), view, pick)}{pageControls(page, pages, setPage)}</>
      : view === 'list' || view === 'open' || view === 'cards'
      ? <DataTable<T> label={t.orders} columns={cells} rows={shown} pageSize={pin ? 4 : PAGE_SIZE} pageControls={pageControls} rowKey={({ order }) => order.id} columnFilters={false} state="ready" select={select} onOpen={({ order }) => go('orders', order.id)} />
      : <><ol className="ws-personal-records" data-view={view}>
        {untimed ? <li className="ws-personal-untimed">{t.untimed} · {untimed}</li> : null}
        {shown.slice(start, start + size).map((one, index) => {
          const { order } = one, cell = (id: string) => cells.find((col) => col.id === id)?.cell?.(one)
          const date = order.day === today ? t.today : order.day ? promised(order.day) : ''
          return <Fragment key={order.id}>
            {start + index === later ? line : null}
            <li className="ws-personal-record" data-selected={selection.keys.has(order.id) || undefined}>
              <time>{timeline && timed(one) ? <>{order.time}<small>{date}</small></> : <>{date} {order.time || (!timeline && <small>{t.untimed}</small>)}</>}</time>
              <div className="ws-personal-who">
                {select ? <label><input type="checkbox" aria-label={`${t.choose} ${order.number}`} checked={select.keys.has(order.id)} onChange={(event) => {
                  const next = new Set(select.keys); if (event.target.checked) next.add(order.id); else next.delete(order.id); select.onChange(next)
                }} /></label> : null}
                <button type="button" onClick={() => go('orders', order.id)}>{cell('who')}</button>
              </div>
              <div className="ws-personal-what">{cell('what')}</div>
              <div className="ws-personal-state">{cell('state')}{cell('due')}</div>
              {cell('do')}
            </li>
          </Fragment>
        })}
        {timeline && later < 0 && untimed < shown.length && page === pages ? line : null}
      </ol>{pageControls(page, pages, setPage)}</>}
  </div>
}
