// origin: siso build. Paid in several parts, written down in one go: each with how and on which day, and what is still open under them. All of it or nothing.
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button, DateField, SegmentedControl, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { useBox, useHouse } from '../base/box.ts'
import { newId, type PayWay } from '../base/model.ts'
import { toDay, typedCents } from '../cash/say.ts'
import { minor } from '../money/sums.ts'
import { WAYS } from '../order-rules/book.ts'
import { stopSays } from '../order-rules/say.ts'
import { isKept } from '../order-rules/acts.ts'
import { inDays } from '../money/sums.ts'
import { wayWords } from '../order-rules/words.ts'
import { partsSum, payParts, wrongParts, type PartsStop } from './parts.ts'
import { put, useT } from './say.ts'
import './proof.css'

interface Line { id: string; way: PayWay; typed: string; on: string }
export function PartsForm({ on, owes, currency, onDone }: { on: { order?: string; bill?: string }; owes: number; currency: string; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), names = wayWords(lang), half = Math.round(owes / 2), start = (way: PayWay, cents: number): Line => ({ id: newId(), way, typed: cents > 0 ? typedOf(cents, currency) : '', on: inDays(0) }), [lines, setLines] = useState(() => [start('transfer', half), start('cash', owes - half)])
  const parts = lines.map(({ id, way, typed, on: day }) => ({ id, way, on: day, amount: typedCents(typed, currency) ?? 0 })), sum = partsSum(parts), left = owes - sum, set = (id: string, part: Partial<Line>) => setLines(lines.map((one) => (one.id === id ? { ...one, ...part } : one))), said = { ...on, parts, owes }, stop = sum > 0 && parts.every((one) => one.amount) ? wrongParts(box, said) : undefined
  const says = ({ at, stop: why }: PartsStop) => put(t.partWrong, { n: at + 1, why: why === 'day' ? t.partDay : why === 'sum' ? t.partSum : stopSays(why, lang) })
  const write = () => { const done = payParts(box, said); if (!Array.isArray(done)) { toast({ type: 'error', title: says(done) }); return } onDone(); void isKept(box).then((kept) => { if (kept) toast({ type: 'success', title: put(t.wrote, { n: done.length }) }) }) }
  return (
    <form className="ws-proof-parts" onSubmit={(event) => { event.preventDefault(); write() }}>
      <ol>{lines.map((one, n) => (
        <li key={one.id} data-wrong={stop?.at === n || undefined}>
          <b>{put(t.part, { n: n + 1 })}</b>
          {lines.length > 1 ? <button type="button" aria-label={put(t.dropPart, { n: n + 1 })} onClick={() => setLines(lines.filter((other) => other.id !== one.id))}><X aria-hidden="true" /></button> : null}
          <MoneyBox label={t.amount} value={one.typed} onValueChange={(typed) => set(one.id, { typed })} currency={currency} />
          <DateField label={t.day} value={toDay(one.on)} onChange={(date) => date && set(one.id, { on: toDateKey(date) })} />
          <SegmentedControl label={t.way} value={one.way} onValueChange={(way) => set(one.id, { way: way as PayWay })} options={WAYS.map((value) => ({ value, label: names[value] }))} />
        </li>
      ))}</ol>
      {lines.length < 8 ? <button type="button" className="ws-quiet" onClick={() => setLines([...lines, start('card', left)])}><Plus aria-hidden="true" />{t.addPart}</button> : null}
      <p className="ws-proof-left" data-wrong={left < 0 || undefined} role="status">{stop ? says(stop) : left > 0 ? put(t.left, { sum: minor(left, currency) }) : left < 0 ? put(t.over, { sum: minor(-left, currency) }) : t.all}</p>
      <ActionFoot stick><Button type="submit" disabled={!sum || !!stop || parts.some((one) => !one.amount)}>{put(t.writeParts, { sum: minor(sum, currency) })}</Button></ActionFoot>
    </form>
  )
}
