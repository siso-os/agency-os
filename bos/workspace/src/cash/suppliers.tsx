// origin: a partner's screen, taken over as code and set on the box. Paying suppliers: what is owed, the one due first on top; tick some, and ask for the
// money in one go. Then the requests: one opens in the drawer (run.tsx), where whoever may says yes. What waits already cannot be ticked again and says so.
import { BankWarning, BillWarning } from '../buying/bank-card.tsx'
import { useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { DataTable, EmptyLine, PickBar, best, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { go, to } from '../base/words.ts'
import { askFor } from '../buying/acts.ts'
import { UnevenNote } from '../buying/door.tsx'
import { MOST } from '../buying/owed.ts'
import { minor } from '../money/sums.ts'
import { useClosed } from '../roles/sees.ts'
import { exact } from '../till/said.ts'
import { whenDue, type Payable } from './payables.ts'
import { usePay } from './pay-say.ts'
import { runsOf, type Run } from './runs.ts'
import { StateOf, countSays, whoSays } from './run.tsx'
import { day, fill, shortDay } from './say.ts'
import { usePayables } from './use.ts'

export function Suppliers({ open, onOpen }: { /** The request that is open. */ open: string | null; onOpen: (id: string) => void }) {
  const box = useBox(), t = usePay(), closed = useClosed(['bill'], true), people = usePeople(), { all, today } = usePayables(), { currency } = useHouse(), { toast } = useToast(), [look, setLook] = useState<'owed' | 'asks' | null>(null), [asked, setAsked] = useState(''), [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  useAll('bill')
  const runs = runsOf(box), waiting = runs.filter((one) => one.state === 'waits').length, now = look ?? (open ? 'asks' : 'owed'), q = asked.trim(), rows = q ? best(q, all, (one) => ({ label: one.who, codes: [one.number] })) : all
  const sums = (some: readonly Payable[]) => { const of = new Map<string, number>(); for (const one of some) of.set(one.currency, (of.get(one.currency) ?? 0) + one.owes); return [...of].map(([currency, cents]) => minor(cents, currency, undefined, true)).join(' + ') }
  const can = rows.filter((one) => one.free), ticked = all.filter((one) => one.free && picked.has(one.id)), pickAll = () => setPicked(new Set(can.slice(0, MOST).map((one) => one.id))), turn = (id: string, on: boolean) => { const next = new Set(picked); if (on) next.add(id); else next.delete(id); setPicked(next) }
  const ask = () => { const said = sums(ticked), done = askFor(box, ticked.map((one) => ({ id: one.id, amount: one.owes }))); toast(done.length ? { type: 'success', title: fill(done[0]!.yes ? t.let : t.sent, { sum: said }) } : { type: 'error', title: t.moved }); setPicked(new Set()) }
  const mine = all.filter((one) => one.currency === currency), others = all.filter((one) => one.currency !== currency), due = whenDue(mine, today), count = new Set(all.map((one) => one.from ?? one.who)).size
  const lateSays = (one: Payable) => (one.late === 1 ? t.late1 : fill(t.late, { n: formatNumber(one.late) }))
  const owed: DeskColumn<Payable>[] = [
    { id: 'pick', width: '2.5rem', sortable: false, header: <input type="checkbox" className="size-4 align-middle" aria-label={t.pickAll} disabled={!can.length} checked={can.length > 0 && can.every((one) => picked.has(one.id))} onChange={(event) => (event.target.checked ? pickAll() : setPicked(new Set()))} />,
      // One that cannot be ticked keeps the room of the tick, so the names stay in one line.
      cell: (one) => (one.free ? <label className="ws-buy-tick"><input type="checkbox" className="size-5 md:size-4" aria-label={fill(t.pick, { n: `${one.who} ${one.number}` })} checked={picked.has(one.id)} onChange={(event) => turn(one.id, event.target.checked)} data-tick={one.number} /></label> : <span className="ws-buy-tick" title={one.uneven ? t.uneven : one.asked?.agreed ? t.agreed : t.waits}><input type="checkbox" className="size-5 md:size-4 opacity-30" disabled aria-label={fill(t.pick, { n: `${one.who} ${one.number}` })} /></span>) },
    { id: 'who', header: t.supplier, value: (one) => one.who, cell: (one) => <Two who={one.who} top={one.who} under={<><span className="md:hidden">{one.late ? <span className="ws-cash-late">{lateSays(one)}</span> : one.due ? shortDay(one.due) : t.noDay} · </span>{one.asked ? <><a className="ws-cash-link" href={to('cash', 'pay', one.asked.bill)}>{one.asked.agreed ? t.agreed : t.waits}</a> · </> : null}{one.number}<BankWarning seller={one.from} /></>} /> },
    { id: 'due', header: t.due, sortable: true, priority: 2, value: (one) => one.due ?? '9', cell: (one) => <span className="ws-cash-due"><span className="text-muted-foreground tabular-nums">{one.due ? day(one.due) : t.noDay}</span>{one.late ? <small className="ws-cash-late">{lateSays(one)}</small> : null}</span> },
    { id: 'owes', header: t.left, numeric: true, sortable: true, phone: 'end', value: (one) => one.owes, cell: (one) => <><b className="ws-cash-sum">{exact(one.owes, one.currency)}</b>{one.uneven ? <small className="ws-cash-late"> {t.uneven}</small> : null}</> },
  ]
  const asks: DeskColumn<Run>[] = [
    { id: 'who', header: t.supplier, value: (one) => one.bill.who, cell: ({ bill, bills }) => <Two who={bill.who} top={whoSays(t, bills)} under={<>{[bills.length > 1 ? '' : bill.number, countSays(t, bills), people.get(bill.by) ? fill(t.asked, { who: people.get(bill.by)!.name }) : ''].filter(Boolean).join(' · ')}{bills.map(b => <BillWarning key={b.id} bill={b} />)}</>} /> },
    { id: 'due', header: t.due, priority: 2, sortable: true, value: (one) => one.bill.due, cell: ({ bill }) => <span className="text-muted-foreground tabular-nums">{day(bill.due)}</span> },
    { id: 'state', header: t.state, phone: 'sub', value: (one) => one.state, cell: (one) => <StateOf run={one} /> },
    { id: 'sum', header: t.sum, numeric: true, sortable: true, phone: 'end', value: (one) => one.sum, cell: (one) => <b className="ws-cash-sum">{exact(one.sum, one.bill.currency)}</b> },
  ]
  return (
    <section className="ws-cash-view">
      {closed ? <ClosedTop says={t.still} of={closed} /> : all.length ? <Top figure={minor(due.late + due.week + due.later, currency, undefined, true)} says={<>{fill(count === 1 ? t.toOne : t.toMany, { n: formatNumber(count) })}{others.length ? ` ${fill(t.plus, { v: sums(others) })}` : ''}</>} parts={[{ id: 'late', sum: due.late, shown: minor(due.late, currency, undefined, true), says: t.isLate, tone: 'crit' }, { id: 'week', sum: due.week, shown: minor(due.week, currency, undefined, true), says: t.dueWeek, tone: 'warn' }, { id: 'later', sum: due.later, shown: minor(due.later, currency, undefined, true), says: t.dueLater, tone: 'neutral' }]}
        line={waiting ? <button type="button" className="ws-cash-line" onClick={() => setLook('asks')}>{fill(waiting === 1 ? t.waitOne : t.waitMany, { n: formatNumber(waiting) })}</button> : undefined} /> : null}
      <div className="dk-tools ws-work-line" role="group" aria-label={t.look}>
        {closed ? null : <span className="ws-work-slide"><SegmentedControl label={t.look} value={now} onValueChange={(next) => setLook(next as 'owed' | 'asks')} options={[{ value: 'owed', label: `${t.owed} ${formatNumber(all.length)}` }, { value: 'asks', label: `${t.asks}${waiting ? ` ${formatNumber(waiting)}` : ''}` }]} /></span>}
        {now === 'owed' && all.length ? <SearchInput className="ws-work-long" value={asked} onValueChange={setAsked} label={t.search} placeholder={t.searchHint} /> : null}
      </div>
      {now === 'owed' ? <UnevenNote all={all.flatMap((one) => (one.uneven ? [{ number: one.number, uneven: one.uneven }] : []))} /> : null}
      {now === 'asks' ? (!runs.length ? <EmptyLine>{t.noAsks}</EmptyLine> : <DataTable<Run> label={t.asks} rows={runs} columns={asks} rowKey={(one) => one.id} openIn="who" columnFilters={false} maxHeight="none" state="ready" empty={{ title: t.noAsks }} onOpen={(one) => onOpen(one.id)} activeKey={open} />)
        : !all.length ? closed ? null : <Nothing card="owl-closes-ledger" under scene="all-done" title={t.none} line={t.noneWhy} />
          : !rows.length ? <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={() => setAsked('')}>{t.clear}</Button>} />
            : <><DataTable<Payable> label={t.owed} rows={rows} columns={can.length || ticked.length ? owed : owed.slice(1)} rowKey={(one) => one.id} openIn="who" columnFilters={false} maxHeight="none" state="ready" empty={{ title: t.none }} onOpen={(one) => (one.of === 'buy' ? go('buying', one.id) : go('money', one.id))} />
              <PickBar count={ticked.length} says={fill(t.picked, { n: ticked.length, sum: sums(ticked) })} total={Math.min(MOST, can.length)} onAll={pickAll} onNone={() => setPicked(new Set())} className="ws-buy-picked"><Button onClick={ask}>{t.ask}</Button></PickBar></>}
    </section>
  )
}
