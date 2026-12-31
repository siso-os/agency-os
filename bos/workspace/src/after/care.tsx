// origin: siso build. The care that is due: how many and what that is worth on top, then each with whoever has it. Three words end
// one: they bought it, not this time, never again.
import { useState } from 'react'
import { Ban, CalendarPlus, Check, Phone, ReceiptText, X } from 'lucide-react'
import { Button, SegmentedControl } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { rowName } from '../base/links.ts'
import { go, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { useMoney } from '../deliver/use.ts'
import { newLine, newOrder } from '../order-rules/new.ts'
import { usePictures } from '../orders/things.tsx'
import { listed } from '../till/cuts.ts'
import { numbered } from '../till/said.ts'
import { careDone, isDue, type CareDue } from './care.ts'
import { deedSays, useT } from './say.ts'
import { today } from './sold.ts'
import type { After } from './use.ts'

export function CareList({ all: { care, due, today: on } }: { all: After }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), money = useMoney(), pictures = usePictures(), [show, setShow] = useState<'open' | 'all'>('open'), rows = show === 'open' ? due : care, sum = due.reduce((n, one) => n + (one.worth ?? 0), 0)
  if (!care.length) return <Nothing under scene="road-map" title={t.noCare} line={t.noCareLine} />
  // What they would buy goes into an order of theirs, to be looked over before it is anything.
  const sell = (one: CareDue) => { const price = one.good ? listed(box, one.good.id) : undefined, order = box.put('order', newOrder(box, { who: one.who, ...(one.row ? { row: one.row } : {}), lines: [newLine({ words: one.good ? rowName(box, one.good.id) : one.rule.words, count: one.count, price: price ?? 0, ...(one.good ? { stock: one.good.id } : {}) }, one.line.tax)], ...(one.order.taxIn ? { taxIn: true } : {}), currency: one.order.currency })); go('orders', order.id) }
  return (
    <div className="ws-dlv-part">
      <Top figure={numbered(due.length)} says={due.length === 1 ? t.dueOne : t.due} {...(sum ? { line: fill(t.worth, { v: money(sum) }) } : {})} />
      {care.length > due.length ? <div className="ws-dlv-views"><SegmentedControl label={t.state} value={show} onValueChange={(to) => setShow(to as 'open')} options={[{ value: 'open', label: `${t.open} ${numbered(due.length)}` }, { value: 'all', label: `${t.all} ${numbered(care.length)}` }]} /></div> : null}
      <ul className="ws-aft-care">{rows.map((one) => { const last = one.care?.did.at(-1); return (
        <li key={one.id}>
          <Two picture={pictures(one.good?.id ?? one.line.stock) ?? ''} top={one.row ? <a href={to('customers', one.row)}>{one.who}</a> : one.who} under={`${one.rule.words} · ${one.what}`} />
          <span className="ws-aft-when"><b className={one.day < on && isDue(one) ? 'text-warn' : undefined}>{day(one.day)}</b><small>{last ? `${deedSays(lang, last.is)}, ${day(today(box, last.at))}` : one.worth ? money(one.worth) : ''}</small></span>
          {isDue(one) ? <span className="ws-dlv-do">
            {one.phone ? <a className="ws-aft-ring" href={`tel:${one.phone.replace(/[^\d+]/g, '')}`} aria-label={`${t.phoneIt}: ${one.who}`} onClick={() => { careDone(box, one, 'called') }}><Phone aria-hidden="true" /></a> : null}
            {one.rule.visit ? <Button variant="outline" size="sm" onClick={() => go('after', 'go', 'care', one.id)}>{t.goThere}</Button> : <Button variant="outline" size="sm" onClick={() => sell(one)}>{t.sell}</Button>}
            <MoreMenu label={t.more} items={[{ id: 'bought', label: t.bought, icon: <Check aria-hidden="true" />, onSelect: () => careDone(box, one, 'bought') }, one.rule.visit ? { id: 'sell', label: t.sell, icon: <ReceiptText aria-hidden="true" />, onSelect: () => sell(one) } : { id: 'go', label: t.goThere, icon: <CalendarPlus aria-hidden="true" />, onSelect: () => go('after', 'go', 'care', one.id) }, { id: 'no', label: t.no, icon: <X aria-hidden="true" />, separated: true, onSelect: () => careDone(box, one, 'no') }, { id: 'never', label: t.never, icon: <Ban aria-hidden="true" />, onSelect: () => careDone(box, one, 'never') }]} />
          </span> : <span className="ws-dlv-soft">{deedSays(lang, one.is === 'due' || one.is === 'told' ? 'called' : one.is)}</span>}
        </li>) })}</ul>
    </div>
  )
}
