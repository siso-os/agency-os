// origin: a partner's screen, taken over as code and drawn in our own hand.
// Prices for some days: what holds, what is coming and what was; one more of them, for one product or for all that are ticked, with what each becomes shown
// before it is set; and ending one, with the reason.
import { useState } from 'react'
import { Button, DateBox, Field, formatNumber, getLocale, Input, intlLocale, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { Sheet } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import type { Deal } from '../base/model.ts'
import { minor } from '../money/sums.ts'
import { many } from '../store/bits.tsx'
import { fill } from '../store/words.ts'
import { readNumber } from '../base/number.ts'
import { dayKey } from '../fields/values.ts'
import { useDealT, type DealSaid } from './deal-words.ts'
import { endDeal, planDeals, putDeals, usualAt, type Against, type Loud } from './dealing.ts'
import { isOver, runs } from './deals.ts'
import { centsIn, type Price, type Thing } from '../goods/list.ts'
import { Picture } from '../base/picture.tsx'
import { useT } from '../goods/words.ts'
import { useMayChange } from '../goods/use.ts'
import './deal.css'
import { called } from '../base/called.ts'

const dayOf = (at: number) => new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'short', day: 'numeric', month: 'short' }).format(at), lastOf = (one: Deal) => dayOf(one.until - 1), FEW = 6
const useSays = (one: Thing | undefined) => { const house = useHouse(), currency = one?.currency ?? house.currency; return (cents: number) => minor(cents, currency, currency === house.currency, true) }

/** Beside the price on top of the page: how long it holds, and what comes after. */
export function DealNote({ price, one }: { price: Price; one: Thing }) { const d = useDealT(), says = useSays(one); return price.deal && price.usual !== undefined ? <p className="gx-note">{fill(d.usual, { d: lastOf(price.deal), p: says(price.usual) })}</p> : null }
/** The same in a line of a list. */
export function DealUntil({ price }: { price: Price }) { const d = useDealT(); return price.deal ? <>{fill(d.to, { d: lastOf(price.deal) })}</> : null }

export function Deals({ one }: { one: Thing }) {
  const box = useBox(), d = useDealT(), says = useSays(one), may = useMayChange(), [ending, setEnding] = useState<Deal>(), [old, setOld] = useState(false), now = Date.now(), all = [...(one.row.deals ?? [])].sort((a, z) => a.from - z.from), live = all.filter((each) => !isOver(each, now)), past = all.filter((each) => isOver(each, now)).reverse()
  const line = (each: Deal) => { const price = one.prices.find((some) => some.field === each.field), on = runs(each, now), over = isOver(each, now); return (
    <li key={each.id} data-over={over || undefined}>
      <div><b>{says(each.cents)}{one.prices.length > 1 && price ? <span>{price.name}</span> : null}</b><small>{on ? <em>{d.now}</em> : over ? null : <em data-soon="">{d.soon}</em>}{on ? fill(d.to, { d: lastOf(each) }) : fill(d.from, { a: dayOf(each.from), b: lastOf(each) })}</small><small>{each.off ? fill(d.off, { d: dayOf(each.off.at), w: each.off.why }) : fill(d.by, { n: called(box.one('person', each.by), box.one('house', 'house')?.lang), w: each.why })}</small></div>
      {over || !may(one.table, one.row, each.field) ? null : <Button size="sm" variant="outline" onClick={() => setEnding(each)}>{on ? d.end : d.drop}</Button>}
    </li>
  ) }
  if (!all.length) return null
  return (
    <div className="gx-all">
      {live.length ? <ul className="gx-list">{live.map(line)}</ul> : null}
      {past.length ? old ? <ul className="gx-list">{past.map(line)}</ul> : <button type="button" className="gx-old" onClick={() => setOld(true)}>{fill(d.earlier, { n: formatNumber(past.length) })}</button> : null}
      <EndIt key={ending?.id} deal={ending} one={one} d={d} says={says} onClose={() => setEnding(undefined)} />
    </div>
  )
}
function EndIt({ deal, one, d, says, onClose }: { deal: Deal | undefined; one: Thing; d: DealSaid; says: (cents: number) => string; onClose: () => void }) {
  const box = useBox(), { toast } = useToast(), [why, setWhy] = useState(''), [tried, setTried] = useState(false), on = !!deal && runs(deal, Date.now()), price = deal && one.prices.find((each) => each.field === deal.field), usual = price && usualAt(price)
  const end = () => { if (!why.trim()) { setTried(true); return } if (endDeal(box, one.id, deal!.id, why)) toast({ type: 'success', title: on ? d.ended : d.dropped }); onClose() }
  return (
    <Sheet open={!!deal} onClose={onClose} size="narrow" title={on ? d.endTitle : d.dropTitle} footer={<><Button variant="outline" onClick={onClose}>{d.keep}</Button><Button onClick={end}>{on ? d.end : d.drop}</Button></>}>
      <div className="gx-form"><p>{on ? fill(d.endLine, { p: usual === undefined ? '—' : says(usual) }) : d.dropLine}</p>
      <Field label={d.why} {...(tried && !why.trim() ? { error: d.sWhy } : {})}>{(own) => <Input {...own} autoFocus value={why} onChange={(event) => setWhy(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') end() }} />}</Field></div>
    </Sheet>
  )
}

/** One product, or all that are ticked: many can only go down by so much each. */
export function DealSheet({ some, open, onClose, onDone = onClose }: { some: Thing[]; open: boolean; onClose: () => void; onDone?: () => void }) { const d = useDealT(); return <Sheet open={open} onClose={onClose} title={d.title} description={d.line}>{open && some.length ? <DealForm some={some} d={d} onDone={onDone} /> : null}</Sheet> }
function DealForm({ some, d, onDone }: { some: Thing[]; d: DealSaid; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), may = useMayChange(), one = some[0]!, says = useSays(one), alone = some.length === 1, today = dayKey(Date.now())
  const places = [...new Map(some.flatMap((each) => each.prices.map((price) => [price.id, price.id === 'price' ? t.price : price.name] as const)))], [place, setPlace] = useState('price'), [how, setHow] = useState<'price' | 'percent'>(alone ? 'price' : 'percent'), [typed, setTyped] = useState(''), [from, setFrom] = useState(today), [until, setUntil] = useState(''), [why, setWhy] = useState(''), [sure, setSure] = useState(false), [tried, setTried] = useState(false)
  const n = typed.trim() ? readNumber(typed) : NaN, plan = planDeals(some, place, how === 'percent' ? { percent: n } : (() => { const cents = centsIn(n, one.currency); return cents === undefined ? {} : { cents } })(), { from, until }, why, (each, field) => may(each.table, each.row, field)), loud = (what: Loud) => plan.take.filter((each) => each.loud === what).length, noisy = plan.take.some((each) => each.loud)
  const against = (reason: Against, by?: Deal) => ({ blank: d.hBlank, same: d.hSame, may: d.hMay, way: by ? fill(d.hWay, { a: dayOf(by.from), b: lastOf(by) }) : '' })[reason]
  const stop = plan.stop ? { until: d.sUntil, days: d.sDays, past: d.sPast, number: d.sNumber, why: d.sWhy }[plan.stop] : !plan.take.length ? (alone && plan.held[0] ? `${one.name}: ${against(plan.held[0].why, plan.held[0].by)}` : d.sNone) : noisy && !sure ? d.confirm : ''
  const set = () => { if (stop) { setTried(true); return } const done = putDeals(box, plan, why); toast({ type: 'success', title: many(done, d.done), action: { label: d.undo, onClick: () => { box.undo() } } }); onDone() }
  return (
    <div className="gx-form">
      {places.length > 1 ? <SegmentedControl label={d.place} value={place} onValueChange={setPlace} options={places.map(([value, label]) => ({ value, label }))} /> : null}
      <div className="gx-two">
        {alone ? <SegmentedControl label={d.how} value={how} onValueChange={(next) => { setHow(next as 'price'); setTyped('') }} options={[{ value: 'price', label: d.price }, { value: 'percent', label: d.percent }]} /> : null}
        <Field label={how === 'percent' ? `${d.percent} (%)` : `${d.price} (${one.currency})`}>{(own) => <Input {...own} inputMode="decimal" value={typed} placeholder={how === 'percent' ? '10' : undefined} onChange={(event) => setTyped(event.target.value)} />}</Field>
      </div>
      <div className="gx-days"><Field label={d.first}>{(own) => <DateBox {...own} min={today} value={from} onChange={(event) => setFrom(event.target.value)} />}</Field><Field label={d.last}>{(own) => <DateBox {...own} min={from || today} value={until} onChange={(event) => setUntil(event.target.value)} />}</Field></div>
      <Field label={d.why} help={d.whyLine}>{(own) => <Input {...own} value={why} placeholder={d.whySay} onChange={(event) => setWhy(event.target.value)} />}</Field>
      {plan.take.length ? <section aria-label={d.each}><h3>{d.each}</h3><ul className="gx-becomes">{plan.take.slice(0, FEW).map((each) => <li key={each.one.id} data-loud={each.loud}><Picture src={each.one.pictures[0]} /><span>{each.one.name}</span><s>{says(usualAt(each.price)!)}</s><b>{says(each.cents)}</b></li>)}</ul>{plan.take.length > FEW ? <p>{fill(d.more, { n: formatNumber(plan.take.length - FEW) })}</p> : null}</section> : null}
      {!alone && plan.held.length ? <section aria-label={d.left}><h3>{d.left}</h3><ul className="gx-becomes">{plan.held.slice(0, FEW).map((each) => <li key={each.one.id}><Picture src={each.one.pictures[0]} /><span>{each.one.name}<small>{against(each.why, each.by)}</small></span></li>)}</ul>{plan.held.length > FEW ? <p>{fill(d.more, { n: formatNumber(plan.held.length - FEW) })}</p> : null}</section> : null}
      {noisy ? <div className="gx-loud">{loud('cost') ? <p>{many(loud('cost'), d.cost)}</p> : null}{loud('far') ? <p>{many(loud('far'), d.far)}</p> : null}<label><input type="checkbox" checked={sure} onChange={(event) => setSure(event.target.checked)} />{d.sure}</label></div> : null}
      <footer>{stop && tried ? <em role="alert">{stop}</em> : null}<Button onClick={set}>{alone ? d.set : fill(d.setMany, { n: formatNumber(plan.take.length || some.length) })}</Button></footer>
    </div>
  )
}
