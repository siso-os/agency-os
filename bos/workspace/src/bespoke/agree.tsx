// origin: siso build. Price, part ahead, day and maker, as one answer to a wish. The price list and the days of the makers write it out first; whoever answers changes what is different this time.
import { useState } from 'react'
import { Button, DateField, Field, Input, SearchSelect, toDateKey } from '@siso-blocks/bos/ui'
import { Switch } from '@siso-blocks/bos/desk'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Commission } from '../base/model.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { fill, typedCents } from '../base/money-say.ts'
import { works } from '../base/line.ts'
import { dayAt } from '../fields/values.ts'
import { agree, type PieceStop } from './piece.ts'
import { useSum } from './parts.tsx'
import { dayFor, fullOn, partOfCents, priceOf } from './price.ts'
import { noSays, useT } from './say.ts'

const noon = (day: string) => new Date(dayAt(day) + 43_200_000)
export function MakerPick({ value, onValueChange }: { value: string | undefined; onValueChange: (id: string | undefined) => void }) {
  const t = useT(), people = usePeople(), { made } = useHouse(), known = made?.makers ?? {}, options = [...people.values()].filter(works).sort((a, z) => Number(!!known[z.id]) - Number(!!known[a.id]) || a.name.localeCompare(z.name)).map((one) => ({ value: one.id, label: one.name, hint: one.role }))
  return <SearchSelect label={t.maker} placeholder={t.nobody} emptyMessage={t.none} value={value ?? null} onValueChange={(id) => onValueChange(id ?? undefined)} options={options} />
}
export function Full({ maker, day, not }: { maker: string | undefined; day: string; not: string }) { const box = useBox(), t = useT(), most = box.one('house', 'house')?.made?.makers[maker ?? ''], n = maker && day ? fullOn(box.all('commission').filter((one) => one.id !== not), maker, day) : 0; return most && n >= most ? <p className="ws-bsp-hint" role="status">{fill(t.full, { w: called(box.one('person', maker)), n })}</p> : null }
export function Agree({ one, today, onDone }: { one: Commission; today: string; onDone: () => void }) {
  const box = useBox(), t = useT(), sum = useSum(), { made, currency, lang } = useHouse(), list = priceOf(made, one), [start] = useState(() => dayFor(box, { days: list?.days ?? 3, from: today, maker: one.maker, not: one.id }))
  const [price, setPrice] = useState(() => (list?.cents ? typedOf(list.cents, currency) : '')), [free, setFree] = useState(false), [first, setFirst] = useState(String(made?.first ?? 50)), [day, setDay] = useState(one.wants && one.wants > start.day ? one.wants : start.day), [maker, setMaker] = useState(start.maker), [no, setNo] = useState<PieceStop>()
  const cents = free ? 0 : typedCents(price, currency), percent = Number(first.replace(',', '.') || 0), ahead = cents && percent >= 0 && percent <= 100 ? partOfCents(cents, percent) : 0
  const pick = (id: string | undefined) => { setMaker(id); if (id) { const fresh = dayFor(box, { days: list?.days ?? 3, from: today, maker: id, not: one.id }).day; if (fresh > day) setDay(fresh) } }
  const keep = () => { if (!free && !cents) return setNo('price'); const stop = agree(box, one.id, { cents: cents ?? 0, first: free ? 0 : percent, ...(day ? { day } : {}), ...(maker ? { maker } : {}) }); setNo(stop); if (!stop) onDone() }
  return (
    <form className="ws-bsp-form" onSubmit={(event) => { event.preventDefault(); keep() }}>
      {free ? null : <div className="ws-bsp-pair"><MoneyBox label={t.price} currency={currency} value={price} onValueChange={(to) => { setPrice(to); setNo(undefined) }} /><Field label={t.first}>{(props) => <Input {...props} inputMode="decimal" value={first} onChange={(event) => setFirst(event.target.value)} />}</Field></div>}
      {free || !cents ? null : <p className="ws-bsp-hint">{ahead >= cents ? fill(t.firstAll, { a: sum(cents) }) : ahead ? fill(t.firstLine, { a: sum(ahead), b: sum(cents - ahead) }) : fill(t.firstNone, { a: sum(cents) })}{list?.cents && list.cents !== cents ? `. ${fill(t.suggests, { s: sum(list.cents) })}` : ''}</p>}
      <label className="ws-bsp-turn"><span>{t.free}</span><Switch checked={free} onCheckedChange={(on) => { setFree(on); setNo(undefined) }} label={t.free} /></label>
      <div className="ws-bsp-pair"><DateField label={t.day} value={day ? noon(day) : undefined} onChange={(date) => setDay(date ? toDateKey(date) : '')} /><MakerPick value={maker} onValueChange={pick} /></div>
      <Full maker={maker} day={day} not={one.id} />
      {no ? <p className="text-crit" role="alert">{no === 'price' ? t.noPrice : noSays(lang, no)}</p> : null}
      <Button type="submit">{t.offer}</Button>
    </form>
  )
}
