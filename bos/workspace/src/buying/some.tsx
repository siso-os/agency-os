// origin: siso build. Two small steps of a purchase in its drawer: only a part of it came, and it was ordered. What did not come stays awaited.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, DateField, Input, formatNumber, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Buy } from '../base/model.ts'
import { dayAt } from '../fields/values.ts'
import { place, receive } from './acts.ts'
import { Item, Items } from './item.tsx'
import { useJump } from './jump.ts'
import { isAwaited } from './open.ts'
import { useW } from './open-say.ts'
import { fill, typedCount, useT } from './say.ts'
import { wrongWords } from './wrong.ts'

export function SomeCame({ buy, onClose }: { buy: Buy; onClose: () => void }) {
  const box = useBox(), t = useT(), w = useW(), { toast } = useToast(), [typed, setTyped] = useState<Record<string, string>>({}), [wrong, setWrong] = useState(''), waits = isAwaited(buy), jump = useJump()(box, box.me, buy)
  const n = (id: string) => typedCount(typed[id] ?? ''), left = buy.lines.reduce((all, one) => all + Math.max(0, one.count - n(one.id)), 0), set = (id: string, value: string) => { setWrong(''); setTyped((was) => ({ ...was, [id]: value.replace(/[^\d.,]/g, '') })) }
  const take = () => { if (!buy.lines.some((one) => n(one.id))) { setWrong(w.nothing); return } const no = receive(box, buy.id, new Map(buy.lines.map((one) => [one.id, n(one.id)]))); if (no) { setWrong(wrongWords(t, no)); return } toast({ type: 'success', title: fill(t.received, { n: buy.number }) }); onClose() }
  return (
    <section className="ws-buy-form" aria-label={fill(w.someTitle, { n: buy.number })}>
      <h3 className="ws-buy-h">{fill(w.someTitle, { n: buy.number })}</h3><p className="text-muted-foreground">{waits ? w.someNote : w.someOff}</p>
      <Items label={t.lines}>{buy.lines.map((line) => (
        <Item key={line.id} line={line} value={fill(w.of, { n: formatNumber(line.count) })}>
          <Input aria-label={fill(w.cameN, { n: line.words })} placeholder="0" inputMode="decimal" autoComplete="off" value={typed[line.id] ?? ''} onChange={(event) => set(line.id, event.target.value)} />
          <Button variant="ghost" onClick={() => set(line.id, formatNumber(line.count))}>{w.all}</Button>
        </Item>
      ))}</Items>
      <ActionFoot stick note={wrong ? <span className="text-crit" role="alert">{wrong}</span> : jump ? <span className="text-warn" role="status">{jump.says} {jump.check}</span> : waits && left ? fill(left === 1 ? w.stays1 : w.stays, { n: formatNumber(left) }) : undefined}><Button variant="ghost" onClick={onClose}>{w.stop}</Button><Button onClick={take}>{w.take}</Button></ActionFoot>
    </section>
  )
}
export function Placed({ buy, onClose }: { buy: Buy; onClose: () => void }) {
  const box = useBox(), t = useT(), w = useW(), { toast } = useToast(), [day, setDay] = useState(buy.placed?.for ?? ''), [wrong, setWrong] = useState('')
  const mark = () => { const no = place(box, buy.id, day || undefined); if (no) { setWrong(wrongWords(t, no)); return } toast({ type: 'success', title: fill(w.placed, { n: buy.number }) }); onClose() }
  return (
    <section className="ws-buy-form" aria-label={w.place}>
      <h3 className="ws-buy-h">{fill(w.placeTitle, { n: buy.who || t.noSupplier })}</h3>{buy.placed ? null : <p className="text-muted-foreground">{w.placeNote}</p>}
      <DateField label={w.day} value={day ? new Date(dayAt(day)) : undefined} onChange={(one) => setDay(one ? toDateKey(one) : '')} />
      <ActionFoot stick note={wrong ? <span className="text-crit" role="alert">{wrong}</span> : undefined}><Button variant="ghost" onClick={onClose}>{w.stop}</Button><Button onClick={mark}>{buy.placed ? w.again : w.placeDo}</Button></ActionFoot>
    </section>
  )
}
