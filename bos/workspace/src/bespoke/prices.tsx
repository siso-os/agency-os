// origin: siso build. What can be ordered and what it costs: sorts, sizes, faster, how much is paid first, and how many each of us finishes in a day. Everybody who works here reads it; an owner writes it.
import { useState } from 'react'
import { Link2, Plus, X } from 'lucide-react'
import { Drawer, Switch } from '@siso-blocks/bos/desk'
import { Button, Field, Input, SearchSelect, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { newId, type Made, type MadeSort } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { fill, typedCents } from '../base/money-say.ts'
import { newKey } from '../doors/keys.ts'
import { isOwner, works } from '../base/line.ts'
import { emptyMade, wrongMade } from './price.ts'
import { useSum } from './parts.tsx'
import { useT } from './say.ts'
import { linkOf } from './use.ts'

const whole = (typed: string) => (/^\d{1,4}$/.test(typed.trim()) ? Number(typed) : NaN)
export function Prices() {
  const box = useBox(), t = useT(), sum = useSum(), house = useHouse(), people = usePeople(), may = isOwner(useMe()), { toast } = useToast(), [fresh] = useState(newKey), made = house.made ?? emptyMade(fresh), [opens, setOpens] = useState<MadeSort | 'new'>()
  const set = (part: Partial<Made>) => { const next = { ...made, ...part }, wrong = wrongMade(next); if (wrong) toast({ type: 'error', title: t[`wrong_${wrong}`] }); else box.patch('house', 'house', { made: next }); return !wrong }
  const days = (n: number) => (n === 0 ? t.days0 : n === 1 ? t.days1 : fill(t.daysN, { n })), makers = Object.entries(made.makers).filter(([id]) => people.has(id)), others = [...people.values()].filter((one) => works(one) && !(one.id in made.makers))
  const figure = (label: string, key: 'first' | 'fast') => <label className="ws-bsp-figure"><span>{label}</span><Input key={made[key]} defaultValue={String(made[key])} readOnly={!may} inputMode="numeric" onBlur={(event) => { const n = whole(event.target.value); if (n !== made[key] && !set({ [key]: n })) event.target.value = String(made[key]) }} /><i>{t.percent}</i></label>
  return (
    <div className="ws-bsp-prices">
      <p className="ws-bsp-hint">{t.pricesLine}{may ? '' : ` ${t.onlyOwner}`}</p>
      <section>
        {made.sorts.length ? <ul className="ws-bsp-list">{made.sorts.map((one) => <li key={one.id}><button type="button" disabled={!may} onClick={() => setOpens(one)}><span><b>{one.name}</b><small>{[days(one.days), one.sizes?.length ? fill(t.sizesN, { n: one.sizes.length + 1 }) : ''].filter(Boolean).join(' · ')}</small></span><strong>{one.sizes?.length ? fill(t.from, { s: sum(one.cents) }) : sum(one.cents)}</strong></button></li>)}</ul> : <p className="ws-bsp-none"><b>{t.noSorts}</b>{t.noSortsLine}</p>}
        {may ? <Button variant={made.sorts.length ? 'outline' : 'default'} onClick={() => setOpens('new')}><Plus aria-hidden="true" />{t.sortNew}</Button> : null}
      </section>
      <section>{figure(t.firstPart, 'first')}{figure(t.fastPart, 'fast')}</section>
      <section><h2>{t.makersT}</h2>
        {makers.length ? <ul className="ws-bsp-list">{makers.map(([id, n]) => <li key={id} className="ws-bsp-figure"><Faces ids={[id]} size={32} names /><Input key={n} aria-label={`${people.get(id)!.name}, ${t.perDay}`} defaultValue={String(n)} readOnly={!may} inputMode="numeric" onBlur={(event) => { const many = whole(event.target.value); if (many !== n && !set({ makers: { ...made.makers, [id]: many } })) event.target.value = String(n) }} /><i>{t.perDay}</i>{may ? <Button variant="ghost" size="icon" aria-label={`${t.drop}: ${people.get(id)!.name}`} onClick={() => { const { [id]: _gone, ...rest } = made.makers; set({ makers: rest }) }}><X aria-hidden="true" /></Button> : null}</li>)}</ul> : null}
        {may && others.length ? <SearchSelect key={makers.length} label={t.makerAdd} placeholder={t.makerAdd} emptyMessage={t.none} value={null} onValueChange={(id) => { if (id) set({ makers: { ...made.makers, [id]: 1 } }) }} options={others.map((one) => ({ value: one.id, label: one.name, hint: one.role }))} /> : null}
      </section>
      <section><label className="ws-bsp-turn"><span><b>{t.ask}</b><small>{t.askLine}</small></span><Switch checked={!!made.open} disabled={!may} onCheckedChange={(on) => { const { open: _open, ...rest } = made; box.patch('house', 'house', { made: on ? { ...rest, open: true } : rest }) }} label={t.ask} /></label>
        {made.open ? <div className="ws-bsp-acts"><Button variant="outline" onClick={() => { void navigator.clipboard?.writeText(linkOf(box, made.key)).then(() => toast({ type: 'success', title: t.linkCopied })) }}><Link2 aria-hidden="true" />{t.askCopy}</Button><Button variant="ghost" onClick={() => go('outside', 'see', made.key)}>{t.askSee}</Button></div> : null}
      </section>
      <Drawer open={!!opens} onClose={() => setOpens(undefined)} title={opens && opens !== 'new' ? opens.name : t.sortNew} closeLabel={t.close}>{opens ? <Sort key={opens === 'new' ? 'new' : opens.id} one={opens === 'new' ? undefined : opens} onKeep={(next) => { if (set({ sorts: made.sorts.some((each) => each.id === next.id) ? made.sorts.map((each) => (each.id === next.id ? next : each)) : [...made.sorts, next] })) setOpens(undefined) }} onDrop={(id) => { set({ sorts: made.sorts.filter((each) => each.id !== id) }); setOpens(undefined) }} /> : null}</Drawer>
    </div>
  )
}
function Sort({ one, onKeep, onDrop }: { one: MadeSort | undefined; onKeep: (next: MadeSort) => void; onDrop: (id: string) => void }) {
  const t = useT(), { currency } = useHouse(), [name, setName] = useState(one?.name ?? ''), [price, setPrice] = useState(one ? typedOf(one.cents, currency) : ''), [days, setDays] = useState(String(one?.days ?? 3)), [sizes, setSizes] = useState(() => (one?.sizes ?? []).map((each) => ({ id: each.id, name: each.name, price: typedOf(each.cents, currency) })))
  const size = (id: string, part: Partial<(typeof sizes)[number]>) => setSizes((all) => all.map((each) => (each.id === id ? { ...each, ...part } : each)))
  const keep = () => { const all = sizes.filter((each) => each.name.trim() || each.price.trim()).map((each) => ({ id: each.id, name: each.name.trim(), cents: typedCents(each.price, currency) ?? 0 })); onKeep({ id: one?.id ?? newId(), name: name.trim(), cents: typedCents(price, currency) ?? NaN, days: whole(days), ...(all.length ? { sizes: all } : {}) }) }
  return (
    <form className="ws-bsp-form" onSubmit={(event) => { event.preventDefault(); keep() }}>
      <Field label={t.sortName}>{(props) => <Input {...props} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />}</Field>
      <div className="ws-bsp-pair"><MoneyBox label={t.sortPrice} currency={currency} value={price} onValueChange={setPrice} /><Field label={t.sortDays}>{(props) => <Input {...props} inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value)} />}</Field></div>
      <h3>{t.sizes}</h3>
      {sizes.map((each) => <div key={each.id} className="ws-bsp-size"><Field label={t.sizeName}>{(props) => <Input {...props} value={each.name} maxLength={60} onChange={(event) => size(each.id, { name: event.target.value })} />}</Field><MoneyBox label={t.sizeMore} currency={currency} value={each.price} onValueChange={(to) => size(each.id, { price: to })} /><Button type="button" variant="ghost" size="icon" aria-label={t.drop} onClick={() => setSizes((all) => all.filter((some) => some.id !== each.id))}><X aria-hidden="true" /></Button></div>)}
      <Button type="button" variant="ghost" onClick={() => setSizes((all) => [...all, { id: newId(), name: '', price: '' }])}><Plus aria-hidden="true" />{t.sizeAdd}</Button>
      <div className="ws-bsp-acts">{one ? <Button type="button" variant="ghost" onClick={() => onDrop(one.id)}>{t.sortDrop}</Button> : null}<Button type="submit">{t.save}</Button></div>
    </form>
  )
}
