// origin: a partner's screen, taken over as code and set on the box. What to order today: how many things need it and how badly, then one row for each, the
// one that runs out first on top. Ticked ones become a draft for each supplier. A row opens why, and lets somebody change how many.
import { useMemo, useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { DataTable, FilterGroup, FilterMenu, PickBar, best, type DeskColumn } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { inBoxes, useBoxT, type BoxT } from '../stock/box-say.ts'
import { loadOf } from '../stock/load.ts'
import type { Plan } from '../stock/plan.ts'
import { orderThem } from './acts.ts'
import { lastCost, pictureOf } from './find.ts'
import { Filling, inLoad, Loads } from './load.tsx'
import { useO, type O } from './order-say.ts'
import { day, fill, sum } from './say.ts'
import { Nights, NightSwitch } from './night.tsx'
import type { May } from './use.ts'
import { whyNoDraft } from '../supply/api.ts'

/** How badly: nothing left, gone before new ones could be here, or still in time. */
type Hurry = 'isOut' | 'isLate' | 'isLine'
const TONES = { isOut: 'crit', isLate: 'warn', isLine: 'action' } as const, HURRIES = Object.keys(TONES) as Hurry[]
const hurryOf = (one: Plan): Hurry => (one.level <= 0 ? 'isOut' : one.late ? 'isLate' : 'isLine')
export const toOrder = (plans: readonly Plan[]) => plans.filter((one) => one.stage === 'order')
type Show = 'order' | 'slow' | 'all'
const shows = (show: Show, one: Plan, goes = 0) => show === 'all' || one.stage === show || (show === 'order' && goes > 0)

const comes = (t: O, n: number) => (n === 1 ? t.comesOne : fill(t.comes, { n: formatNumber(n) }))
function Runs({ one }: { one: Plan }) {
  const t = useO()
  if (one.stage === 'slow') return <span className="text-muted-foreground">{fill(t.idle, { n: formatNumber(one.idle!) })}</span>
  if (one.level <= 0) return <span className="text-crit">{t.none}</span>
  return one.out ? <span className={`tabular-nums${one.stage === 'order' && one.late ? ' text-crit' : ''}`}>{one.lasts! > 365 ? t.enough : day(one.out)}</span> : <span className="text-muted-foreground">{t.early}</span>
}
function columnsFor(box: ReturnType<typeof useBox>, t: O, b: BoxT, n: (one: Plan) => number, why?: (row: string) => 'unread' | 'nobody' | 'noDraft'): DeskColumn<Plan>[] {
  return [
    { id: 'thing', header: t.thing, sortable: true, phone: 'sub', value: (one) => one.item.name, cell: (one) => <Two picture={pictureOf(box, one.row.id)} top={one.item.name} under={<>{[one.level > 0 ? fill(t.left, { n: formatNumber(one.level) }) : t.none, one.coming ? fill(t.coming, { n: formatNumber(one.coming) }) : ''].filter(Boolean).join(' · ')}{one.who ? <span className="ws-work-thin"> · {one.who}</span> : null}{why && one.level + one.coming < 0 ? <span data-no-draft=""> · {t[why(one.row.id)]}</span> : null}</>} /> },
    { id: 'from', header: t.supplier, sortable: true, priority: 3, value: (one) => one.who, cell: (one) => (one.who ? <span className="ws-buy-by"><span>{one.who}</span><small className="text-muted-foreground">{comes(t, one.lead.days)}</small></span> : <span className="text-muted-foreground">{t.noSupplier}</span>) },
    { id: 'out', header: t.runs, sortable: true, phone: 'sub', value: (one) => (one.level <= 0 ? '0' : one.out ?? '9'), cell: (one) => <Runs one={one} /> },
    { id: 'n', header: t.amount, numeric: true, sortable: true, phone: 'end', value: (one) => n(one) || null, cell: (one) => { const many = n(one); return many ? <span className="ws-buy-owes"><b>{formatNumber(many)}</b><small>{inBoxes(b, { count: many, by: one.item.pack })}</small></span> : <span className="text-muted-foreground">{one.stage === 'slow' ? t.stop : one.stage === 'fine' ? t.enough : '—'}</span> } },
  ]
}
export function ToOrder({ plans, may, picked, onPicked, onOpen, open }: { plans: readonly Plan[]; may: May; /** How many of each somebody ticked. */ picked: ReadonlyMap<string, number>; onPicked: (next: ReadonlyMap<string, number>) => void; onOpen: (id: string) => void; open?: string }) {
  const box = useBox(), t = useO(), b = useBoxT(), house = useHouse(), { toast } = useToast(), [asked, setAsked] = useState(''), [show, setShow] = useState<Show>('order'), [who, setWho] = useState(''), [hurry, setHurry] = useState<Hurry | ''>('')
  // Sold short, and still on this list: no purchase was written by itself. Said in plain words, or somebody thinks it was.
  const now = useNow(60_000), why = useMemo(() => whyNoDraft(box, now), [box, now, plans, house])
  const due = toOrder(plans), q = asked.trim(), found = (q ? best(q, [...plans], (one) => ({ label: one.item.name, codes: [one.who] })) : plans).filter((one) => (!who || one.who === who) && (!hurry || (one.stage === 'order' && hurryOf(one) === hurry))), loaded = (one: Plan) => { const load = who === one.who && !hurry ? loadOf(one) : undefined; return load ? inLoad(one, load, picked) : 0 }, rows = found.filter((one) => shows(show, one, loaded(one)))
  // With a supplier picked who sends a container, everything that goes in is shown, not only what is short already.
  const n = (one: Plan) => { const load = who === one.who ? loadOf(one) : undefined; return load ? inLoad(one, load, picked) : picked.get(one.row.id) ?? one.n }, worth = (some: readonly Plan[]) => some.reduce((all, one) => all + Math.round((lastCost(box, one.table, one.row) ?? 0) * n(one)), 0), says = (cents: number) => sum(cents, house.currency, true)
  const ticked = plans.filter((one) => (picked.get(one.row.id) ?? 0) > 0), can = may.write ? rows.filter((one) => n(one) > 0) : [], sellers = (some: readonly Plan[]) => new Set(some.map((one) => one.from ?? `?${one.who}`)).size, heaps = new Map<string, number>(); for (const one of plans) if (shows(show, one) && one.who) heaps.set(one.who, (heaps.get(one.who) ?? 0) + 1)
  const all = () => onPicked(new Map([...picked, ...can.map((one): [string, number] => [one.row.id, n(one)])])), none = () => onPicked(new Map()), turn = (one: Plan, on: boolean) => { const next = new Map(picked); if (on) next.set(one.row.id, n(one)); else next.delete(one.row.id); onPicked(next) }
  const write = () => { const made = orderThem(box, ticked.map((plan) => ({ plan, n: n(plan) }))); none(); if (made.length) toast({ type: 'success', title: made.length === 1 ? fill(t.wrote, { n: made[0]!.number }) : fill(t.wroteMany, { n: made.length }), action: { label: t.see, onClick: () => (made.length === 1 ? go('buying', made[0]!.id) : go('buying', 'drafts')) } }) }
  const tick: DeskColumn<Plan> = {
    id: 'pick', width: '2.5rem', sortable: false, header: <input type="checkbox" className="size-4 align-middle" aria-label={t.pickAll} disabled={!can.length} checked={can.length > 0 && can.every((one) => (picked.get(one.row.id) ?? 0) > 0)} onChange={(event) => (event.target.checked ? all() : none())} />,
    cell: (one) => (n(one) > 0 ? <label className="ws-buy-tick"><input type="checkbox" className="size-5 md:size-4" aria-label={fill(t.pick, { n: one.item.name })} checked={(picked.get(one.row.id) ?? 0) > 0} onChange={(event) => turn(one, event.target.checked)} /></label> : <input type="checkbox" className="invisible size-4" disabled aria-hidden="true" />),
  }
  if (!plans.length) return <Nothing under scene="finding-nothing" title={t.empty} line={t.emptyWhy} />
  const from = sellers(due)
  return (
    <section className="ws-buy-view" aria-label={t.tab}>
      {due.length ? <Top figure={formatNumber(due.length)} says={due.length === 1 ? t.one : from === 1 ? t.headOne : fill(t.head, { n: formatNumber(from) })} {...(may.money && worth(due) ? { line: fill(t.cost, { v: says(worth(due)) }) } : {})}
        parts={HURRIES.map((id) => { const some = due.filter((one) => hurryOf(one) === id).length; return { id, sum: some, shown: formatNumber(some), says: t[id], tone: TONES[id], go: () => { setAsked(''); setWho(''); setShow('order'); setHurry(id) } } })} /> : null}
      <Nights />
      <div className="dk-tools ws-work-line" role="group" aria-label={t.find}>
        <SearchInput value={asked} onValueChange={(next) => { if (!q && next.trim()) setShow('all'); setAsked(next) }} label={t.find} placeholder={t.findHint} />
        <span className="ws-work-slide"><SegmentedControl label={t.filter} value={show} onValueChange={(to) => { setShow(to as Show); setHurry('') }} options={(['order', 'slow', 'all'] as const).map((value) => ({ value, label: `${t[value]} ${formatNumber(found.filter((one) => shows(value, one, loaded(one))).length)}` }))} /></span>
        <FilterMenu count={Number(!!who) + Number(!!hurry)} onClear={() => { setWho(''); setHurry('') }}>
          {show === 'order' ? <FilterGroup name={t.runs} options={HURRIES.map((value) => ({ value, label: t[value], count: due.filter((one) => hurryOf(one) === value).length }))} value={hurry} onValueChange={(to) => setHurry(to as Hurry | '')} /> : null}
          <FilterGroup name={t.supplier} options={[...heaps].map(([value, count]) => ({ value, label: value, count })).sort((a, z) => z.count - a.count || a.label.localeCompare(z.label))} value={who} onValueChange={setWho} />
        </FilterMenu>
      </div>
      {who ? <Filling key={who} plans={plans.filter((one) => one.who === who)} picked={picked} onPicked={onPicked} may={may.write} /> : !q && !hurry && show === 'order' ? <Loads plans={plans} picked={picked} onOpen={setWho} /> : null}
      {rows.length ? <DataTable<Plan> label={t.tab} columns={can.length || ticked.length ? [tick, ...columnsFor(box, t, b, n, why)] : columnsFor(box, t, b, n, why)} openIn="thing" rows={rows} rowKey={(one) => one.row.id} columnFilters={false} memoryKey={false} maxHeight="none" pageSize={50} state="ready" onOpen={(one) => onOpen(one.row.id)} activeKey={open ?? null} />
        : q || who || hurry ? <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={() => { setAsked(''); setWho(''); setHurry(''); setShow('order') }}>{t.clear}</Button>} />
          : show === 'slow' ? <Nothing under scene="all-done" title={t.noSlow} /> : <Nothing under scene="all-done" title={t.nothing} line={t.nothingWhy} />}
      <NightSwitch />
      <PickBar count={ticked.length} says={may.money && worth(ticked) ? fill(t.pickedCost, { n: ticked.length, v: says(worth(ticked)) }) : fill(t.picked, { n: ticked.length })} total={can.length} onAll={all} onNone={none} className="ws-buy-picked"><Button onClick={write}>{sellers(ticked) === 1 ? t.write : fill(t.writes, { n: sellers(ticked) })}</Button></PickBar>
    </section>
  )
}
