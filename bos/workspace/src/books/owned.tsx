// origin: a partner's list of what a business owns, set on the box and drawn in our hand. What each is still worth, what it wears off in a month, and what came of it.
import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button, DateField, Field, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer, SearchSelect } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import type { Asset, Bill } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { toDay } from '../debts/say.ts'
import { billSum } from '../money/sums.ts'
import { isOwner } from '../base/line.ts'
import { daySays, fill, useSum } from '../profit/say.ts'
import { useToday } from '../profit/use.ts'
import { billsFor, dropThing, letGo, setThing } from './owned.ts'
import { useB, type B } from './say.ts'
import { leftOf, wornBy, wornOut } from './things.ts'
import { BookViews } from './views.tsx'

const long = (b: B, months: number) => (months === 12 ? b.oneYear : months % 12 ? fill(b.months, { n: months }) : fill(b.years, { n: months / 12 }))
export function Things({ form, setForm }: { form: boolean; setForm: (open: boolean) => void }) {
  const b = useB(), sum = useSum(), today = useToday(), all = useAll('asset'), [shown, setShown] = useState<string | null>(null), [open, setOpen] = useState(false), one = all.find((each) => each.id === shown)
  const list = useMemo(() => [...all].sort((a, z) => Number(!!a.gone) - Number(!!z.gone) || (a.day > z.day ? -1 : 1)), [all]), worth = all.reduce((n, each) => n + leftOf(each, today), 0), much = sum(worth), shut = () => { setOpen(false); setForm(false) }
  const line = (each: Asset) => (each.gone && each.gone.day <= today ? [fill(b.goneOn, { d: daySays(each.gone.day, true) })] : [`${b.t_day} ${daySays(each.day, true)}`, long(b, each.months), wornBy(each, today) >= each.cents ? b.done : fill(b.aMonth, { v: sum(Math.round(each.cents / each.months)) })]).join(' · ')
  return <>
    <div className="ws-profit-when"><BookViews at="things" /></div>
    {list.length ? <>
      <section className="ws-profit-big" aria-label={b.worth}><header><h2>{b.worth}</h2><strong style={{ '--n': much.length } as Record<string, number>}>{much}</strong></header></section>
      <section className="ws-books-list" data-things="" aria-label={b.things}><ul>{list.map((each) => <li key={each.id} data-gone={each.gone ? '' : undefined}><button type="button" onClick={() => { setShown(each.id); setOpen(true) }}><span className="ws-books-name"><b>{each.name}</b><small>{line(each)}</small></span><span><strong>{sum(leftOf(each, today))}</strong><small>{fill(b.cost, { v: sum(each.cents) })}</small></span><ChevronRight aria-hidden="true" /></button></li>)}</ul></section>
    </> : <Nothing under scene="stock-room" title={b.noThings} line={b.noThingsWhy}><Button onClick={() => setForm(true)}>{b.addThing}</Button></Nothing>}
    <Drawer open={form || open} onClose={shut} title={open && one ? one.name : b.addThing} closeLabel={b.close}><One key={`${open ? shown : ''} ${form || open ? 1 : 0}`} one={open ? one : undefined} onClose={shut} /></Drawer>
  </>
}
function One({ one, onClose }: { one: Asset | undefined; onClose: () => void }) {
  const b = useB(), sum = useSum(), box = useBox(), today = useToday(), { currency } = useHouse(), { toast } = useToast(), me = useOne('person', box.me), kept = useAll('bill')
  const [name, setName] = useState(one?.name ?? ''), [typed, setTyped] = useState(one ? typedOf(one.cents, currency) : ''), [day, setDay] = useState(one?.day ?? today), [months, setMonths] = useState(String(one?.months ?? 36)), [bill, setBill] = useState<string | null>(one?.bill ?? null), [end, setEnd] = useState(today), [sold, setSold] = useState<string | null>(null)
  const says = (each: Bill) => ({ value: each.id, label: `${each.who || each.number} · ${sum(billSum(each).net)}`, line: daySays(each.paid ?? each.sent, true) }), bought = useMemo(() => billsFor(box, 'out', one?.id).slice(0, 400).map(says), [box, kept]), paid = useMemo(() => billsFor(box, 'in', one?.id).slice(0, 400).map(says), [box, kept])
  const wrong = { name: b.t_wrong, much: b.t_much, closed: b.shut }, tell = (said: ReturnType<typeof letGo>) => { if (typeof said === 'string') { toast({ type: 'error', title: wrong[said] }); return } toast({ type: 'success', title: b.saved }); onClose() }
  const pick = (id: string | null) => { setBill(id); const paper = id ? box.one('bill', id) : undefined; if (!paper) return; setDay(paper.paid ?? paper.sent); if (!typed) setTyped(typedOf(billSum(paper).net, currency)); if (!name.trim()) setName(paper.lines[0]?.words ?? '') }
  if (one?.gone) { const { gone } = one, left = gone.cents - (one.cents - wornOut(one)), path = gone.bill ?? one.bill; return <div className="ws-profit-form"><p className="ws-books-gone"><b>{fill(b.goneOn, { d: daySays(gone.day, true) })}</b><span>{left > 0 ? fill(b.gain, { v: sum(left) }) : left < 0 ? fill(b.lossOn, { v: sum(-left) }) : b.evenOn}</span></p>{path ? <a className="ws-profit-link" href={to('money', path)}>{b.open}<ChevronRight aria-hidden="true" /></a> : null}</div> }
  return <>
    <form className="ws-profit-form" onSubmit={(event) => { event.preventDefault(); tell(setThing(box, { name, cents: typedCents(typed, currency) ?? 0, day, months: Number(months), ...(bill ? { bill } : {}) }, one?.id)) }}>
      <Field label={b.t_name}>{(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} />}</Field>
      <SearchSelect label={b.t_bill} placeholder={b.t_none} emptyMessage={b.t_none} options={bought} value={bill} onValueChange={pick} />
      <MoneyBox label={b.t_cost} value={typed} onValueChange={setTyped} currency={currency} />
      <DateField label={b.t_day} value={toDay(day)} onChange={(date) => date && setDay(toDateKey(date))} />
      <Field label={b.t_months}>{(props) => <Input {...props} inputMode="numeric" value={months} onChange={(event) => setMonths(event.target.value.replace(/\D/g, ''))} />}</Field>
      <div className="ws-books-quick" role="group" aria-label={b.t_months}>{[12, 36, 60, 120].map((n) => <button key={n} type="button" aria-pressed={months === String(n)} onClick={() => setMonths(String(n))}>{long(b, n)}</button>)}</div>
      {one ? <p className="ws-profit-note">{fill(b.keptBy, { v: sum(wornBy(one, today)) })}</p> : null}
      <ActionFoot stick><Button type="submit">{b.save}</Button></ActionFoot>
    </form>
    {one ? <form className="ws-profit-form ws-books-end" onSubmit={(event) => { event.preventDefault(); tell(letGo(box, one.id, end, sold ?? undefined)) }}>
      <h3>{b.t_gone}</h3>
      <DateField label={b.t_goneDay} value={toDay(end)} onChange={(date) => date && setEnd(toDateKey(date))} />
      <SearchSelect label={b.t_goneBill} placeholder={b.t_goneNone} emptyMessage={b.t_goneNone} options={paid} value={sold} onValueChange={(id) => { setSold(id); const paper = id ? box.one('bill', id) : undefined; if (paper) setEnd(paper.paid ?? paper.sent) }} />
      <div className="ws-books-two"><Button type="submit" variant="outline">{b.gone}</Button>{me && isOwner(me) ? <Button type="button" variant="ghost" onClick={() => tell(dropThing(box, one.id))}>{b.t_drop}</Button> : null}</div>
    </form> : null}
  </>
}
