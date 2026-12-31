// origin: a partner's screen, set on the box and drawn in our hand. What each cost may come to this month, how far it is, and where it ends if it goes on like
// this. An owner sets it; whoever else keeps the books asks, and it waits for a yes.
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Target } from 'lucide-react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer } from '@siso-blocks/bos/desk'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import { BudgetViews } from '../books/views.tsx'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { isOwner } from '../base/line.ts'
import { budgetId, budgetsOf, type Kept } from './budgets.ts'
import { monthOn, periodOf } from './period.ts'
import { daySays, fill, periodSays, useSum, useT } from './say.ts'
import { useMore } from './say-more.ts'
import { answerToBudget, sayBudget } from './tell.ts'
import { usePieces, useToday } from './use.ts'
import { dayKey } from '../fields/values.ts'

export function Budgets({ path: [said] }: { path: string[] }) {
  const t = useT(), m = useMore(), sum = useSum(), box = useBox(), { toast } = useToast(), today = useToday(), people = usePeople(), kept = useAll('budget'), { pieces, costs } = usePieces(), month = said && periodOf(said)?.is === 'month' ? said : today.slice(0, 7), one = periodOf(month)!, owner = isOwner(box.one('person', box.me))
  const all = useMemo(() => budgetsOf(box, pieces, costs, month, today), [box, pieces, costs, month, today, kept]), set = all.filter((each) => each.budget !== undefined), rest = all.filter((each) => each.budget === undefined), asks = all.filter((each) => each.asks), may = set.reduce((n, each) => n + each.budget!, 0), spent = set.reduce((n, each) => n + each.spent, 0)
  const [open, setOpen] = useState<string | null>(null), [shown, setShown] = useState<string>(''), show = (id: string) => { setShown(id); setOpen(id) }, its = all.find((each) => each.cost === shown), much = sum(spent), empty = !set.length && !asks.length
  const usual = () => { const list = rest.filter((each) => each.usual > 0 && !each.asks); box.together(() => { for (const each of list) sayBudget(box, month, each.cost, each.usual) }); toast({ type: 'success', title: owner ? fill(m.filled, { n: list.length }) : m.sent }) }
  return <>
    <div className="ws-profit-when"><div className="ws-profit-step"><button type="button" aria-label={t.before} title={t.before} onClick={() => go('profit', 'budget', monthOn(month, -1))}><ChevronLeft aria-hidden="true" /></button><b aria-live="polite">{periodSays(one)}</b><button type="button" aria-label={t.next} title={t.next} disabled={month > monthOn(today.slice(0, 7), 11)} onClick={() => go('profit', 'budget', monthOn(month, 1))}><ChevronRight aria-hidden="true" /></button></div><BudgetViews at="costs" /></div>
    {empty ? <Nothing under scene="road-map" title={m.none} line={m.noneWhy}>{rest.some((each) => each.usual > 0) ? <Button onClick={usual}><Target aria-hidden="true" />{m.fillUsual}</Button> : null}</Nothing> : <section className="ws-profit-big" aria-label={m.spent}><header><h2>{fill(m.budgetOf, { v: sum(may) })}</h2><strong style={{ '--n': much.length } as Record<string, number>}>{much}</strong><p>{spent > may ? <span data-down="">{fill(m.overBy, { v: sum(spent - may) })}</span> : <span data-plain="">{fill(m.leftOver, { v: sum(may - spent) })}</span>}</p></header></section>}
    {asks.length ? <section className="ws-profit-asks" aria-label={m.waits}><h3>{m.waits} <small>{asks.length}</small></h3><ul>{asks.map((each) => <Asked key={each.cost} one={each} month={month} owner={owner} name={costs.name(each.cost)} who={people.get(each.asks!.by)} />)}</ul></section> : null}
    {set.length ? <section className="ws-profit-budgets" aria-label={t.budget}><ul>{set.map((each) => <Bar key={each.cost} one={each} name={costs.name(each.cost)} onOpen={() => show(each.cost)} />)}</ul></section> : null}
    {rest.length ? <section className="ws-profit-budgets" aria-label={m.rest}><h3>{m.rest}</h3><ul>{rest.map((each) => <Bar key={each.cost} one={each} name={costs.name(each.cost)} onOpen={() => show(each.cost)} />)}</ul></section> : null}
    <Drawer open={!!open} onClose={() => setOpen(null)} title={shown ? costs.name(shown) : ''} closeLabel={m.close}>{its ? <Set key={`${shown} ${month} ${open ? 1 : 0}`} one={its} month={month} onClose={() => setOpen(null)} /> : null}</Drawer>
  </>
}
function Bar({ one, name, onOpen }: { one: Kept; name: string; onOpen: () => void }) {
  const m = useMore(), sum = useSum(), { budget, run, spent } = one, full = Math.max(budget ?? one.usual, spent, 1), going = spent && run.ends !== spent && one.pace.share < 1
  return <li><button type="button" onClick={onOpen} data-is={run.is}>
    <span className="ws-profit-name"><b>{name}</b><small>{run.is === 'over' ? <em data-crit="">{fill(m.overBy, { v: sum(spent - budget!) })}</em> : run.is === 'ahead' ? <em data-crit="">{m.b_ahead}: {fill(m.ends, { v: sum(run.ends) })}</em> : budget === undefined ? one.usual ? fill(m.usualIs, { v: sum(one.usual) }) : m.noBudget : going ? fill(m.ends, { v: sum(run.ends) }) : fill(m.leftOver, { v: sum(budget - spent) })}</small>
      <i aria-hidden="true"><i style={{ inlineSize: `${Math.max(0, Math.min(100, (spent / full) * 100))}%` }} />{run.allowed !== undefined && run.allowed < full ? <u style={{ insetInlineStart: `${(run.allowed / full) * 100}%` }} /> : null}</i></span>
    <span><strong>{sum(spent)}</strong>{budget === undefined ? null : <small>/ {sum(budget)}</small>}</span>
  </button></li>
}
function Asked({ one, month, name, who, owner }: { one: Kept; month: string; name: string; who: ReturnType<ReturnType<typeof usePeople>['get']>; owner: boolean }) {
  const m = useMore(), sum = useSum(), box = useBox(), { toast } = useToast(), [no, setNo] = useState(false), [why, setWhy] = useState(''), id = budgetId(month, one.cost), mine = one.asks!.by === box.me
  const say = (yes: boolean) => { const said = answerToBudget(box, id, yes, why); toast(typeof said === 'string' ? { type: 'error', title: said === 'own' ? m.own : m.backWhy } : { type: 'success', title: m.saved }) }
  return <li><div className="ws-profit-ask"><Who person={who} size={40} /><p><b>{name}</b><small>{[fill(m.asked, { w: who?.name ?? '…', v: sum(one.asks!.cents) }), one.asks!.why].filter(Boolean).join(' · ')}</small></p>{mine ? <small>{m.own}</small> : owner ? <span><Button size="sm" variant="outline" onClick={() => setNo(!no)}>{m.back}</Button><Button size="sm" variant="outline" onClick={() => say(true)}>{m.agree}</Button></span> : null}</div>
    {no ? <form className="ws-profit-why" onSubmit={(event) => { event.preventDefault(); say(false) }}><Input aria-label={m.why} placeholder={m.backWhy} value={why} onChange={(event) => setWhy(event.target.value)} /><Button type="submit" size="sm" disabled={!why.trim()}>{m.send}</Button></form> : null}</li>
}
function Set({ one, month, onClose }: { one: Kept; month: string; onClose: () => void }) {
  const m = useMore(), sum = useSum(), box = useBox(), people = usePeople(), { currency } = useHouse(), { toast } = useToast(), owner = isOwner(box.one('person', box.me)), [typed, setTyped] = useState(typedOf(one.budget ?? (one.usual || undefined), currency)), [why, setWhy] = useState(''), cents = typedCents(typed, currency) ?? 0, steps = box.one('budget', budgetId(month, one.cost))?.steps ?? []
  const put = () => { const said = sayBudget(box, month, one.cost, cents, why); if (typeof said === 'string') { toast({ type: 'error', title: m.wrongAmount }); return } toast({ type: 'success', title: said.asks ? m.sent : m.saved }); onClose() }
  return <form className="ws-profit-form" onSubmit={(event) => { event.preventDefault(); if (cents > 0) put() }}>
    <MoneyBox label={`${m.amount}, ${periodSays(periodOf(month)!)}`} value={typed} onValueChange={setTyped} currency={currency} />
    <p className="ws-profit-note">{[one.usual ? `${fill(m.usualIs, { v: sum(one.usual) })}.` : '', one.pace.by === 'months' ? fill(m.byMonths, { n: Math.round(one.pace.share * 100), m: one.pace.months }) : m.byDays].filter(Boolean).join(' ')}</p>
    {owner ? null : <Field label={m.why}>{(props) => <Input {...props} value={why} onChange={(event) => setWhy(event.target.value)} />}</Field>}
    <a className="ws-profit-link" href={to('profit', 'costs', one.top, one.cost)}>{m.spent}: {sum(one.spent)}<ChevronRight aria-hidden="true" /></a>
    {steps.length ? <section className="ws-profit-steps"><h3>{m.before}</h3><ul>{[...steps].reverse().map((step) => <li key={step.at}><b>{sum(step.cents)}</b><small>{[people.get(step.by)?.name, daySays(dayKey(step.at)), step.no ? `${m.refused}: ${step.no.why}` : ''].filter(Boolean).join(' · ')}</small></li>)}</ul></section> : null}
    <ActionFoot stick><Button type="submit" disabled={cents <= 0}>{owner ? (one.budget === undefined ? m.set : m.change) : m.ask}</Button></ActionFoot>
  </form>
}
