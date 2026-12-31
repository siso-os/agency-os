// origin: siso build. The first page of the partners: what is to be paid and when, who brought what this month, what waits for an answer, and everybody with their level.
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { Bust } from '../base/bust.tsx'
import { Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { formatShare, go, to } from '../base/words.ts'
import { shortDay } from '../debts/say.ts'
import { isOwner } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { BOOKS, useClosed } from '../roles/sees.ts'
import { exact } from '../till/said.ts'
import { broughtIn, levelsOf, type DeskSummary, type PartnerRow } from './engine.ts'
import { Bar, daySays, monthSays, Shield, STATE, Word } from './parts.tsx'
import { AnswerForm } from './small.tsx'
import { useDeskKeys } from './use-desk-keys.ts'
import { waitsOf, type Wait } from './waits.ts'
import { fill, many, useT } from './words.ts'

function Month({ rows }: { rows: PartnerRow[] }) {
  const t = useT(), { currency } = useHouse(), month = dayKey(Date.now()).slice(0, 7), some = rows.map((row) => ({ row, ...broughtIn(row, month) })).filter((one) => one.sales).sort((a, z) => z.sold - a.sold), most = some[0]?.sold ?? 0, all = some.reduce((n, one) => n + one.sold, 0), sales = some.reduce((n, one) => n + one.sales, 0)
  return (
    <div className="ws-pr-month">
      <h2>{fill(t.month, { month: monthSays(month) })}{some.length ? <span>{many(sales, t.salesOne, t.salesMany)}, {exact(all, currency)}</span> : null}</h2>
      {some.length ? <ol>{some.slice(0, 4).map(({ row, sales: n, sold }) => <li key={row.id}><Bust name={row.name} size={32} /><b>{row.name}</b><span>{many(n, t.salesOne, t.salesMany)}</span><strong>{exact(sold, currency)}</strong><Bar part={most ? sold / most : 0} /></li>)}</ol> : <p>{t.monthNone}</p>}
    </div>
  )
}

function Waits({ all }: { all: Wait[] }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [answering, setAnswering] = useState<string>()
  if (!all.length) return null
  return (
    <section className="ws-pr-part">
      <h2>{t.waits}<span>{all.length}</span></h2>
      <ul className="ws-pr-waits">{all.map((one) => <li key={one.id}>
        <a href={to('partners', one.partner)}><Bust name={one.name} size={44} /><span className="ws-pr-two"><b>{one.title}</b>{one.line ? <span>{one.line}</span> : null}</span></a>
        {one.query ? <Button type="button" variant="outline" onClick={() => setAnswering(one.query)}>{t.answer}</Button> : one.yes ? <Button type="button" variant="outline" onClick={() => { one.yes!.run(box); toast({ type: 'success', title: t.saved }) }}>{one.yes.label}</Button> : <Button type="button" variant="outline" onClick={() => go('partners', one.partner)}>{t.look}</Button>}
      </li>)}</ul>
      <AnswerForm id={answering} onDone={() => setAnswering(undefined)} />
    </section>
  )
}

function Line({ row, at, closed }: { row: PartnerRow; at: boolean; /** Somebody else has all of what they sold: no part is shown as the sum. */ closed: boolean }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), v = (cents: number) => exact(cents, currency), levels = levelsOf(box), now = broughtIn(row, dayKey(Date.now()).slice(0, 7)), { due, holding } = row.ledger
  const quiet = row.quietDays !== undefined && row.quietDays >= 60, under = row.state !== 'active' ? <Word tone={STATE[row.state]}>{t[row.state]}</Word> : row.daysToFirst !== undefined ? fill(t.noSaleYet, { n: row.daysToFirst }) : quiet ? fill(t.quiet, { n: row.quietDays! }) : row.partner.code ?? ''
  return (
    <li data-at={at || undefined}><a href={to('partners', row.id)}>
      <Bust name={row.name} size={44} /><span className="ws-pr-two"><b>{row.name}</b><span>{under}</span></span>
      <span className="ws-pr-level">{row.level ? <><Shield levels={levels} level={row.level} progress={row.progress} size={44} /><span className="ws-pr-two"><b>{row.level.name}</b><span>{formatShare(row.level.bps / 100)}</span></span></> : formatShare(row.partner.bps / 100)}</span>
      {closed ? ['ws-pr-mid', 'ws-pr-far', ''].map((which) => <span key={which} className={`ws-pr-two ws-pr-end ${which}`} data-none><b aria-hidden="true">—</b></span>) : <>
        <span className="ws-pr-two ws-pr-end ws-pr-mid" data-none={!now.sales || undefined}><b>{now.sales ? v(now.sold) : t.nothing}</b>{now.sales ? <span>{many(now.sales, t.salesOne, t.salesMany)}</span> : null}</span>
        <span className="ws-pr-two ws-pr-end ws-pr-far" data-none={!row.sold || undefined}><b>{row.sold ? v(row.sold) : t.nothing}</b>{row.brought ? <span>{many(row.brought, t.customersOne, t.customers)}</span> : null}</span>
        <span className="ws-pr-two ws-pr-end" data-none={!due || undefined}><b>{row.unreadable ? t.unreadable : due < 0 ? `−${v(-due)}` : due ? v(due) : t.nothing}</b><span>{due < 0 ? t.takesOff : holding ? fill(t.nextFree, { sum: v(holding) }) : due ? null : row.ledger.paid ? t.paidUp : null}</span></span>
      </>}
      <ChevronRight aria-hidden="true" />
    </a></li>
  )
}
function Lines({ rows, at, closed }: { rows: PartnerRow[]; at?: string; closed: boolean }) {
  const t = useT()
  return <div className="ws-pr-all"><p aria-hidden="true"><span>{t.cName}</span><span>{t.cLevel}</span><span>{t.cMonth}</span><span className="ws-pr-far">{t.cAll}</span><span>{t.cOwed}</span></p><ul>{rows.map((row) => <Line key={row.id} row={row} at={row.id === at} closed={closed} />)}</ul></div>
}

export function Desk({ summary, free }: { summary: DeskSummary; /** Nothing lies over the page, so its keys work. */ free: boolean }) {
  const box = useBox(), t = useT(), closed = useClosed(BOOKS, true), house = useHouse(), owner = isOwner(useMe()), v = (cents: number) => exact(cents, house.currency), { rows, daysToPayDay: days, nextPayDay } = summary
  const active = rows.filter((one) => one.state === 'active'), resting = rows.filter((one) => one.state === 'paused' || one.state === 'ended'), [at, setAt] = useState<string>()
  useDeskKeys(active.map((one) => one.id), at, setAt, (id) => go('partners', id), free)
  if (!rows.length) return <Nothing scene="team-table" under title={t.emptyTitle} line={t.emptyBody}><Button type="button" onClick={() => go('partners', 'join')}>{t.invite}</Button></Nothing>
  const disputed = rows.reduce((n, one) => n + one.ledger.disputed, 0), hold = house.partners?.holdDays
  const says = nextPayDay && days !== undefined ? (days === 0 ? t.toPayToday : fill(days === 1 ? t.toPayTomorrow : t.toPayOn, { day: daySays(nextPayDay), n: days })) : t.toPay
  return (
    <>
      {closed ? <ClosedTop says={t.toPay} of={closed} /> : <Top figure={v(summary.totalDue)} says={says} parts={[{ id: 'due', sum: summary.totalDue, shown: v(summary.totalDue), says: t.pReady, tone: 'action' }, { id: 'held', sum: summary.totalHolding, shown: v(summary.totalHolding), says: hold ? fill(t.pHeld, { n: hold }) : t.pHeldPlain, tone: 'neutral' }, { id: 'asked', sum: disputed, shown: v(disputed), says: t.pAsked, tone: 'warn' }]}><Month rows={rows} /></Top>}
      <Waits all={waitsOf(box, rows, t, { owner, day: shortDay })} />
      {active.length ? <section className="ws-pr-part"><h2>{t.all}<span>{active.length}</span></h2><Lines rows={active} at={at} closed={!!closed} /></section> : null}
      {resting.length ? <details className="ws-pr-rest"><summary>{t.resting}<span>{resting.length}</span></summary><Lines rows={resting} closed={!!closed} /></details> : null}
    </>
  )
}
