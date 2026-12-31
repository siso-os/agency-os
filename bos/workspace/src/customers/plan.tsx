// origin: a partner's screen, taken over as code and set on the box. What customers get for coming back, decided once: one point for so much paid, when points
// end, and what they buy. The counter gives what stands here and nothing else.
import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { ActionFoot, Fold } from '@siso-blocks/bos/desk'
import { Button, Field, Input, Switch, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { newId, type PointGift } from '../base/model.ts'
import { cents, major } from '../money/sums.ts'
import { offWords, readOff } from '../till/fold.tsx'
import { exact, fill, numbered } from '../till/said.ts'
import { plainPlan, pointsFor } from './points.ts'
import { useT } from './said.ts'

interface Typed { id: string; name: string; points: string; off: string; most: string; least: string; days: string }
const number = (typed: string) => Math.max(0, Math.round(Number(typed.replace(/\D/g, '')) || 0))
export function Plan({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), house = useHouse(), { currency } = house, { toast } = useToast(), had = house.points, sum = (n: number) => exact(n, currency), money = (n?: number) => (n ? major(n, currency) : '')
  const asTyped = (one: PointGift): Typed => ({ id: one.id, name: one.name, points: String(one.points), off: offWords(one.off, currency), most: money(one.most), least: money(one.least), days: one.days ? String(one.days) : '' })
  const [on, setOn] = useState(!!had), [per, setPer] = useState(money(had?.per)), [months, setMonths] = useState(had ? String(had.months ?? '') : '12'), [gifts, setGifts] = useState<Typed[]>(() => (had?.gifts ?? []).map(asTyped)), [fresh, setFresh] = useState(''), [wrong, setWrong] = useState(false)
  const set = (id: string, part: Partial<Typed>) => { setGifts((was) => was.map((one) => (one.id === id ? { ...one, ...part } : one))); setWrong(false) }, isWhole = (one: Typed) => !!one.name.trim() && number(one.points) > 0 && !!readOff(one.off, currency), step = cents(per, currency)
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (on && (step <= 0 || !gifts.every(isWhole))) return setWrong(true)
    box.patch('house', 'house', { points: on ? plainPlan({ per: step, months: number(months), gifts: gifts.map((one): PointGift => ({ id: one.id, name: one.name, points: number(one.points), off: readOff(one.off, currency)!, most: cents(one.most, currency), least: cents(one.least, currency), ...(number(one.days) > 0 ? { days: number(one.days) } : {}) })) }) : undefined })
    toast({ type: 'success', title: t.saved }); onDone()
  }
  const input = (one: Typed, key: Exclude<keyof Typed, 'id'>, label: string, help?: string) => <Field label={label} {...(help ? { help } : {})}>{(part) => <Input {...part} inputMode={key === 'name' || key === 'off' ? 'text' : 'decimal'} autoComplete="off" value={one[key]} onChange={(event) => set(one.id, { [key]: event.target.value })} />}</Field>
  return (
    <form className="ws-cust-form" onSubmit={save} aria-label={t.points}>
      <Switch label={t.pointsOn} checked={on} onCheckedChange={setOn} />
      {on ? <>
        <div className="ws-cust-pair">
          <Field label={t.pointsPer} {...(step > 0 ? { help: fill(t.pointsEg, { sum: sum(step * 10), n: numbered(pointsFor(step * 10, { per: step })) }) } : {})} {...(wrong && step <= 0 ? { error: t.need } : {})}>{(part) => <Input {...part} inputMode="decimal" autoComplete="off" value={per} onChange={(event) => { setPer(event.target.value); setWrong(false) }} />}</Field>
          <Field label={t.pointsEnd} help={t.pointsEndWhy}>{(part) => <Input {...part} inputMode="numeric" autoComplete="off" value={months} onChange={(event) => setMonths(event.target.value)} />}</Field>
        </div>
        <section><h2>{t.gifts}</h2>{gifts.length ? null : <p className="ws-cust-soft">{t.giftsNone}</p>}
          <div className="ds-folds">{gifts.map((one) => (
            <Fold key={one.id} open={one.id === fresh || (wrong && !isWhole(one))} title={one.name.trim() || t.giftNew} says={number(one.points) ? fill(t.pointsN, { n: numbered(number(one.points)) }) : ''}>
              <div className="ws-cust-fields">{input(one, 'name', t.giftName)}<div className="ws-cust-pair">{input(one, 'points', t.giftCosts)}{input(one, 'off', t.giftOff, t.giftOffWhy)}</div><div className="ws-cust-pair">{input(one, 'least', t.giftLeast)}{one.off.includes('%') ? input(one, 'most', t.giftMost) : null}</div>{input(one, 'days', t.giftDays, t.giftDaysWhy)}
                {wrong && !isWhole(one) ? <p className="text-crit" role="alert">{t.giftWrong}</p> : null}
                <span><Button type="button" variant="ghost" size="sm" onClick={() => setGifts((was) => was.filter((each) => each.id !== one.id))}>{t.giftDrop}</Button></span></div>
            </Fold>
          ))}</div>
          <Button type="button" variant="outline" size="sm" onClick={() => { const id = newId(); setFresh(id); setGifts((was) => [...was, { id, name: '', points: '', off: '', most: '', least: '', days: '' }]) }}><Plus aria-hidden="true" />{t.giftAdd}</Button>
        </section>
      </> : <p className="ws-cust-soft">{t.pointsOff}</p>}
      <ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot>
    </form>
  )
}
