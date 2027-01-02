// origin: a partner's screen, taken over as code and set on the box. The purchases. On top what is still to pay, and how much of it is late, falls in
// this month or can wait. It opens on those, the first to pay first; drafts and everything else stand behind their own name. Whoever buys ticks what is
// owed and asks for the money in one go; each one says whether somebody has been asked already.
import { ListEnd } from '../base/work-ends.tsx'
import { useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { DataTable, FilterGroup, FilterMenu, PickBar, best, usePhone, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { promised } from '../base/words.ts'
import { knownSays, unpriced } from '../proof/known.ts'
import { askFor } from './acts.ts'
import { MOST, byDue, canAsk, heapOf, type Heap } from './owed.ts'
import { Asks, State } from './parts.tsx'
import { day, fill, sum, things, useT, type T } from './say.ts'
import { sumOf } from './sums.ts'
import { UnevenNote } from './uneven-note.tsx'
import type { Uneven } from './uneven.ts'
import type { Line, May } from './use.ts'

/** Taken in, and nobody wrote down what some of it costs: what is owed for it is more than we know. */
const short = ({ buy }: Pick<Line, 'buy'>) => (buy.state === 'in' ? unpriced(buy) : 0)
const SHOWS = { open: (one: Line) => !one.buy.holdKind && (one.owed.owes > 0 || short(one) > 0), drafts: ({ buy }: Line) => buy.state === 'draft', all: ({ buy }: Line) => buy.state !== 'off', off: ({ buy }: Line) => buy.state === 'off' } as const
type Show = keyof typeof SHOWS
const HEAPS = { late: 'crit', month: 'warn', later: 'action' } as const

const By = ({ buy, late }: { buy: Line['buy']; late: number }) => { const t = useT(); return buy.due ? <small>{late === 1 ? t.lateOne : late ? fill(t.late, { n: late }) : fill(t.due, { d: promised(buy.due) })}</small> : null }
/** What is still owed, by when, and who has been asked. Paid in full is said quietly, on a desk only. `bare`: the day stands in a column of its own. */
function Owes({ line: { buy, owed }, bare }: { line: Line; bare?: boolean }) {
  const t = useT(), phone = usePhone(), house = useHouse(), own = buy.currency === house.currency, blank = short({ buy })
  if (buy.state !== 'in' || buy.holdKind === 'noSupplier') return null
  if (!owed.owes && !blank) return phone || !owed.all ? null : <span className="ws-buy-owes"><small>{t.paidAll}</small></span>
  return <span className="ws-buy-owes" data-late={(!bare || phone) && owed.late ? '' : undefined}><b>{blank ? knownSays({ cents: owed.owes, missing: blank }, buy.currency, house.lang, own).text : sum(owed.owes, buy.currency, own)}</b>{blank ? <small className="text-warn">{fill(t.missing, { n: blank })}</small> : null}{bare && !phone ? null : <By buy={buy} late={owed.late} />}<Asks asks={owed.asks.filter((one) => one.state !== 'paid')} text={phone} /></span>
}
/** What it came to; under it what was paid, while only a part is. */
function Total({ line: { buy, owed } }: { line: Line }) {
  const t = useT(), house = useHouse(), own = buy.currency === house.currency, blank = short({ buy })
  if (buy.state !== 'in') return <State buy={buy} />
  return <span className="ws-buy-owes"><span>{blank ? knownSays({ cents: owed.all, missing: blank }, buy.currency, house.lang, own).text : sum(owed.all, buy.currency, own)}</span>{owed.paid && owed.owes ? <small>{fill(t.paidPart, { v: sum(owed.paid, buy.currency, own) })}</small> : null}</span>
}
/** What a draft would come to, or how many of its things still want a price. */
function Worth({ buy }: Pick<Line, 'buy'>) {
  const t = useT(), house = useHouse(), blank = unpriced(buy)
  return blank ? <span className="text-warn">{blank === buy.lines.length ? t.noPrice : fill(t.missing, { n: blank })}</span> : <>{sum(sumOf(buy).all, buy.currency, buy.currency === house.currency)}</>
}
function columnsFor(t: T, { money, owed }: Pick<May, 'money' | 'owed'>, show: Show): DeskColumn<Line>[] {
  const receipt: DeskColumn<Line> = { id: 'receipt', header: t.supplier, phone: 'sub', value: ({ buy }) => buy.who, cell: ({ buy }) => <Two who={buy.who} top={buy.who || t.noSupplier} under={<><span translate="no" className="notranslate">{buy.number}</span> · {buy.holdKind === 'customerCredit' ? t.holdCredit : buy.holdKind === 'preorderDeposit' ? t.holdDeposit : things(t, buy.lines.length)}</>} /> }
  const came: DeskColumn<Line> = { id: 'day', header: show === 'drafts' ? t.wrote : t.came, sortable: true, priority: 3, value: ({ buy }) => buy.day, cell: ({ buy }) => <span className="tabular-nums text-muted-foreground">{day(buy.day)}</span> }
  if (show === 'drafts') return [receipt, { id: 'goods', header: t.goods, priority: 2, value: ({ buy }) => buy.lines[0]?.words ?? '', cell: ({ buy }) => <span className="ws-buy-first text-muted-foreground">{buy.lines[0]?.words}{buy.lines.length > 1 ? ` + ${formatNumber(buy.lines.length - 1)}` : ''}</span> }, came, ...(money ? [{ id: 'worth', header: t.total, numeric: true, sortable: true, phone: 'end', value: ({ buy }: Line) => sumOf(buy).all, cell: ({ buy }: Line) => <Worth buy={buy} /> }] satisfies DeskColumn<Line>[] : [])]
  if (!money) return [receipt, came, { id: 'state', header: t.state, phone: 'end', value: ({ buy }) => buy.state, cell: ({ buy }) => <State buy={buy} /> }]
  if (show === 'open') return [receipt, came,
    { id: 'due', header: t.dueDay, sortable: true, priority: 2, value: ({ buy }) => buy.due ?? '9', cell: ({ buy, owed }) => (buy.due ? <span className="ws-buy-by" data-late={owed.late || undefined}><span>{day(buy.due)}</span>{owed.late ? <By buy={buy} late={owed.late} /> : null}</span> : <span className="text-muted-foreground">—</span>) },
    { id: 'owed', header: t.owed, numeric: true, sortable: true, phone: 'end', value: ({ owed }) => owed.owes, cell: (line) => <Owes line={line} bare /> }]
  const total: DeskColumn<Line> = { id: 'total', header: t.total, numeric: true, sortable: true, phone: 'end', value: ({ buy, owed }) => (buy.state === 'in' ? owed.all : null), cell: (line) => <Total line={line} /> }
  if (!owed) return [receipt, came, total]
  return [receipt, came, total,
    { id: 'owed', header: t.owed, numeric: true, sortable: true, phone: 'sub', value: ({ owed }) => owed.owes || null, cell: (line) => <Owes line={line} /> }]
}
/** What is still to pay, in one figure: late, this month, later. Each is a way to those. Other money than the house's stands under it. */
function ToPay({ lines, today, onHeap }: { lines: Line[]; today: string; onHeap: (heap: Heap) => void }) {
  const t = useT(), house = useHouse(), owing = lines.filter(SHOWS.open), sums = new Map<string, number>(), add = (some: Line[]) => some.reduce((n, { owed }) => n + owed.owes, 0)
  for (const { buy, owed } of owing) sums.set(buy.currency, (sums.get(buy.currency) ?? 0) + owed.owes)
  const main = sums.has(house.currency) ? house.currency : [...sums.keys()][0]; if (!main) return null
  const own = main === house.currency, mine = owing.filter(({ buy }) => buy.currency === main), blank = owing.reduce((n, one) => n + short(one), 0), rest = [...sums].filter(([each]) => each !== main).map(([each, n]) => sum(n, each)), asked = mine.reduce((n, { owed }) => n + owed.asks.reduce((all, one) => (one.state === 'asked' ? all + one.amount : all), 0), 0)
  return <Top figure={sum(add(mine), main, own)} says={owing.length === 1 ? t.toPayOne : fill(t.toPay, { n: formatNumber(owing.length) })}
    parts={(['late', 'month', 'later'] as const).map((id) => { const some = mine.filter(({ buy, owed }) => heapOf(buy.due, owed.late, today) === id), all = add(some); return { id, sum: all, shown: sum(all, main, own), says: { late: t.isLate, month: t.isMonth, later: t.isLater }[id], tone: HEAPS[id], go: () => onHeap(id) } })}
    {...(rest.length || asked || blank ? { line: [blank ? knownSays({ cents: 0, missing: blank }, main, house.lang).why + '.' : '', rest.length ? fill(t.plus, { sum: rest.join(' + ') }) : '', asked ? fill(t.askedOf, { sum: sum(asked, main, own) }) : ''].filter(Boolean).join(' ') } : {})} />
}
export function List({ start, lines, uneven, today, may, open, onOpen }: { start?: Show; lines: Line[]; uneven: ReadonlyMap<string, Uneven>; today: string; may: May; open: string | null; onOpen: (id: string) => void }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), [asked, setAsked] = useState(''), [wants, setShow] = useState<Show | undefined>(start), [who, setWho] = useState(''), [heap, setHeap] = useState<Heap | ''>(''), [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const shows = (['open', 'drafts', 'all', 'off'] as const).filter((one) => (one === 'open' ? may.owed : one !== 'off' || lines.some(SHOWS.off))), first = shows.find((one) => lines.some(SHOWS[one])) ?? 'all', show = wants ?? first
  const q = asked.trim(), key = ({ buy }: Line) => buy.from ?? buy.who, inHeap = ({ buy, owed }: Line) => !heap || (owed.owes > 0 && heapOf(buy.due, owed.late, today) === heap), found = (q ? best(q, lines, ({ buy }) => ({ label: buy.who, codes: [buy.number, buy.bill] })) : lines).filter((one) => (!who || key(one) === who) && inHeap(one)), some = found.filter(SHOWS[show]), rows = show === 'open' && !q ? some.sort((a, z) => byDue(a.buy, z.buy)) : some
  const heaps = new Map<string, { value: string; label: string; count: number }>(); for (const one of lines.filter(SHOWS[show])) { const value = key(one); heaps.set(value, { value, label: one.buy.who || t.noSupplier, count: (heaps.get(value)?.count ?? 0) + 1 }) }
  const said = (all: Map<string, number>) => [...all].map(([currency, n]) => sum(n, currency, currency === house.currency)).join(' + ')
  const can = may.pay && show !== 'drafts' ? rows.filter((one) => canAsk(one.owed) && !uneven.has(one.buy.id)) : [], ticked = lines.filter((one) => picked.has(one.buy.id) && canAsk(one.owed) && !uneven.has(one.buy.id)), pickAll = () => setPicked(new Set(can.slice(0, MOST).map((one) => one.buy.id)))
  const tickedSums = new Map<string, number>(); for (const { buy, owed } of ticked) tickedSums.set(buy.currency, (tickedSums.get(buy.currency) ?? 0) + owed.owes)
  const turn = (id: string, on: boolean) => { const next = new Set(picked); if (on) next.add(id); else next.delete(id); setPicked(next) }
  const propose = () => { const total = said(tickedSums), done = askFor(box, ticked.map((one) => ({ id: one.buy.id, amount: one.owed.owes }))); toast(done.length ? { type: 'success', title: fill(done[0]!.yes ? t.let : t.sent, { sum: total }) } : { type: 'error', title: t.moved }); setPicked(new Set()) }
  const tick: DeskColumn<Line> = {
    id: 'pick', width: '2.5rem', sortable: false,
    header: <input type="checkbox" className="size-4 align-middle" aria-label={t.pickAll} disabled={!can.length} checked={can.length > 0 && can.every((one) => picked.has(one.buy.id))} onChange={(event) => (event.target.checked ? pickAll() : setPicked(new Set()))} />,
    // One that owes nothing or waits on an approval keeps a muted disabled tick with why, so the column stays straight.
    cell: ({ buy, owed }) => {
      if (canAsk(owed) && !uneven.has(buy.id)) return <label className="ws-buy-tick"><input type="checkbox" className="size-5 md:size-4" aria-label={fill(t.pick, { n: buy.number })} checked={picked.has(buy.id)} onChange={(event) => turn(buy.id, event.target.checked)} data-tick={buy.number} /></label>
      const why = !owed.owes ? t.paidAll : owed.asks.some((one) => one.state === 'agreed') ? t.agreed : owed.waits ? t.asked : t.owed
      return <span className="ws-buy-tick" title={why}><input type="checkbox" className="size-5 md:size-4 opacity-30" disabled aria-label={`${fill(t.pick, { n: buy.number })}: ${why}`} /></span>
    },
  }
  const columns = columnsFor(t, may, show), clear = () => { setAsked(''); setShow(undefined); setWho(''); setHeap('') }
  const settled = show === 'open' && lines.some(({ buy }) => buy.state === 'in')
  if (!lines.length) return <Nothing under scene="goods-arriving" title={t.none} line={t.noneWhy} />
  return (
    <section className="ws-buy-view">
      {may.owed ? <UnevenNote all={lines.flatMap(({ buy }) => { const one = uneven.get(buy.id); return one ? [{ number: buy.number, uneven: one }] : [] })} /> : null}
      {may.owed ? <ToPay lines={lines} today={today} onHeap={(to) => { setAsked(''); setWho(''); setShow('open'); setHeap(to) }} /> : null}
      <div className="dk-tools ws-work-line" role="group" aria-label={t.find}>
        {/* A search looks through all of it. */}
        <SearchInput value={asked} onValueChange={(next) => { if (!q && next.trim()) setShow('all'); setAsked(next) }} label={t.search} placeholder={t.searchHint} />
        <span className="ws-work-slide"><SegmentedControl label={t.filter} value={show} onValueChange={(to) => { setShow(to as Show); if (to === 'drafts') setHeap('') }} options={shows.map((value) => ({ value, label: `${t[value]} ${formatNumber(found.filter(SHOWS[value]).length)}` }))} /></span>
        <FilterMenu count={Number(!!who) + Number(!!heap)} onClear={() => { setWho(''); setHeap('') }}>
          {may.owed && show !== 'drafts' ? <FilterGroup name={t.dueDay} options={(['late', 'month', 'later'] as const).map((value) => ({ value, label: { late: t.overdue, month: t.month, later: t.later }[value], count: lines.filter(({ buy, owed }) => owed.owes > 0 && heapOf(buy.due, owed.late, today) === value).length }))} value={heap} onValueChange={(to) => setHeap(to as Heap | '')} /> : null}
          <FilterGroup name={t.supplier} options={[...heaps.values()].sort((a, z) => z.count - a.count || a.label.localeCompare(z.label))} value={who} onValueChange={setWho} />
        </FilterMenu>
      </div>
      {rows.length ? <DataTable<Line> label={t.list} columns={can.length || ticked.length ? [tick, ...columns] : columns} openIn="receipt" rows={rows} rowKey={(one) => one.buy.id} columnFilters={false} maxHeight="none" pageSize={50} state="ready" onOpen={(one) => onOpen(one.buy.id)} activeKey={open} />
        : q || who || heap ? <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={clear}>{t.clear}</Button>} />
          : <ListEnd place="purchases" state={settled ? 'done' : 'new'}
              line={settled ? t.allPaid : show === 'drafts' ? t.noDrafts : t.none} action={<button type="button" onClick={() => setShow('all')}>{t.all}</button>} />}
      <PickBar count={ticked.length} says={fill(t.picked, { n: ticked.length, sum: said(tickedSums) })} total={Math.min(MOST, can.length)} onAll={pickAll} onNone={() => setPicked(new Set())} className="ws-buy-picked"><Button onClick={propose}>{t.propose}</Button></PickBar>
    </section>
  )
}
