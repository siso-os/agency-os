// origin: a partner's screen, taken over as code and set on the box. What everybody who buys all year gets, decided once by an owner: price groups, days to
// pay, and ways to pay in parts.
import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { ActionFoot, Fold, SearchSelect } from '@siso-blocks/bos/desk'
import { Button, Field, Input, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Ahead, type BuyerIs, type PartPlan, type PriceGroup } from '../base/model.ts'
import { cents } from '../money/sums.ts'
import { goodsOf } from '../till/goods.ts'
import { exact, numbered, typedSum } from '../till/said.ts'
import { bpsOf, Tick } from './firm.tsx'
import { useFirmT } from './firm-say.ts'
import { BUYERS } from './kind.ts'
import { fill, useT } from './say.ts'
import { wholeOf } from './set.ts'
import './trade.css'

interface Group { id: string; name: string; less: string; days: string; prices: Record<string, string>; is?: BuyerIs; hush?: string[] }
interface Rule { id: string; is?: BuyerIs; region: string; percent: string }
interface Way { id: string; months: string; first: string; fee: string; least: string; off?: true }
const percent = (typed: string, most: number) => { const said = typed.trim().replace(',', '.') || '0'; return /^\d{1,3}(\.\d{1,2})?$/.test(said) && Number(said) <= most ? String(Number(said)) : undefined }
export default function Groups({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), f = useFirmT(), roles = useAll('role'), house = useHouse(), { currency } = house, { toast } = useToast(), buyers = useAll('buyer'), goods = goodsOf(box), sum = (typed: string) => (typed.trim() ? cents(typed, currency) : undefined), name = (id: string) => goods.find((one) => one.id === id)?.name ?? '—'
  const [groups, setGroups] = useState<Group[]>(() => (house.groups ?? []).map((one) => ({ id: one.id, name: one.name, less: one.less, days: one.days === undefined ? '' : String(one.days), prices: Object.fromEntries(Object.entries(one.prices ?? {}).map(([id, n]) => [id, typedSum(n, currency)])), ...(one.is ? { is: one.is } : {}), ...(one.hush ? { hush: one.hush } : {}) }))), [days, setDays] = useState(house.days === undefined ? '' : String(house.days)), [ways, setWays] = useState<Way[]>(() => (house.plans ?? []).map((one) => ({ id: one.id, months: String(one.months), first: one.first, fee: one.fee, least: one.least ? typedSum(one.least, currency) : '', ...(one.off ? { off: true } : {}) }))), [rules, setRules] = useState<Rule[]>(() => (house.ahead ?? []).map((one) => ({ ...one, region: one.region ?? '' }))), [shares, setShares] = useState({ on: !!house.partners, part: String((house.partners?.bps ?? 500) / 100) }), [fresh, setFresh] = useState(''), [wrong, setWrong] = useState('')
  const put = (id: string, part: Partial<Group>) => { setGroups((was) => was.map((one) => (one.id === id ? { ...one, ...part } : one))); setWrong('') }, way = (id: string, part: Partial<Way>) => { setWays((was) => was.map((one) => (one.id === id ? { ...one, ...part } : one))); setWrong('') }
  const rule = (id: string, part: Partial<Rule>) => { setRules((was) => was.map((one) => (one.id === id ? { ...one, ...part } : one))); setWrong('') }, kinds = (none: string) => [{ value: 'none', label: none }, ...BUYERS.map((one) => ({ value: one, label: f[`i_${one}`] }))], pickedKind = (id: string | null) => (id && id !== 'none' ? id as BuyerIs : undefined)
  const used = (id: string) => buyers.filter((one) => one.group === id).length
  const save = (event: FormEvent) => {
    event.preventDefault(); if (groups.some((one) => !one.name.trim())) return setWrong(t.needName)
    const all = groups.map((one): PriceGroup | undefined => { const less = percent(one.less, 100), n = wholeOf(one.days), prices = Object.entries(one.prices).map(([id, typed]) => [id, sum(typed)] as const); return less === undefined || (one.days.trim() && n === undefined) || prices.some(([, cost]) => cost === undefined || cost < 0) ? undefined : { id: one.id, name: one.name.trim(), less, ...(prices.length ? { prices: Object.fromEntries(prices) as Record<string, number> } : {}), ...(n === undefined ? {} : { days: n }), ...(one.is ? { is: one.is } : {}), ...(one.hush ? { hush: one.hush.filter((id) => roles.some((role) => role.id === id)) } : {}) } })
    const plans = ways.map((one): PartPlan | undefined => { const months = wholeOf(one.months), first = percent(one.first, 99), fee = percent(one.fee, 100), least = sum(one.least); return !months || months > 60 || first === undefined || fee === undefined ? undefined : { id: one.id, months, first, fee, ...(least ? { least } : {}), ...(one.off ? { off: true } : {}) } }), own = wholeOf(days)
    const ahead = rules.map((one): Ahead | undefined => { const part = percent(one.percent, 100); return part === undefined || part === '0' ? undefined : { id: one.id, percent: part, ...(one.is ? { is: one.is } : {}), ...(one.region.trim() ? { region: one.region.trim() } : {}) } }), bps = bpsOf(shares.part)
    if (all.includes(undefined) || plans.includes(undefined) || (days.trim() && own === undefined) || ahead.includes(undefined) || (shares.on && !bps)) return setWrong(t.needRight)
    box.patch('house', 'house', { groups: all.length ? all as PriceGroup[] : undefined, days: own, plans: plans.length ? plans as PartPlan[] : undefined, ahead: ahead.length ? ahead as Ahead[] : undefined, partners: shares.on ? { bps: bps! } : undefined }); toast({ type: 'success', title: t.saved }); onDone()
  }
  const box_ = (label: string, value: string, set: (typed: string) => void, mode: 'text' | 'numeric' | 'decimal' = 'decimal', holder = '') => <Field label={label}>{(part) => <Input {...part} inputMode={mode} autoComplete="off" placeholder={holder} value={value} onChange={(event) => set(event.target.value)} />}</Field>
  return (
    <form className="ws-trade-form" onSubmit={save} aria-label={t.groups}>
      <p className="ws-trade-soft">{t.groupsWhy}</p>
      <section>{groups.length ? null : <p className="ws-trade-soft">{t.gNone}</p>}{groups.map((one) => <Fold key={one.id} title={one.name || t.gName} open={one.id === fresh} says={[Number(one.less.replace(',', '.')) ? `−${one.less}%` : '', one.days.trim() ? (Number(one.days) ? fill(t.days, { n: one.days }) : t.atOnce) : '', used(one.id) === 1 ? t.gUsedOne : used(one.id) ? fill(t.gUsed, { n: numbered(used(one.id)) }) : '', one.hush ? f.hushSays : ''].filter(Boolean).join(' · ')}><div className="ws-trade-form">
        {box_(t.gName, one.name, (name_) => put(one.id, { name: name_ }), 'text')}<div className="ws-trade-pair">{box_(t.gLess, one.less, (less) => put(one.id, { less }))}{box_(t.gDays, one.days, (n) => put(one.id, { days: n }), 'numeric', t.byHouse)}</div>
        <SearchSelect label={f.g_is} value={one.is ?? 'none'} onValueChange={(id) => put(one.id, { is: pickedKind(id) })} options={kinds(f.g_isNone)} />
        <Switch label={f.hush} checked={!!one.hush} onCheckedChange={(on: boolean) => put(one.id, { hush: on ? [] : undefined })} />{one.hush ? <div className="ws-trade-ticks"><p className="ws-trade-soft">{roles.length ? f.hushWhy : f.hushNone}</p>{roles.map((role) => <Tick key={role.id} label={role.name} on={one.hush!.includes(role.id)} onTick={(on) => put(one.id, { hush: on ? [...one.hush!, role.id] : one.hush!.filter((id) => id !== role.id) })} />)}</div> : null}
        <h3>{t.gPrices}</h3>{Object.keys(one.prices).length ? <ul className="ws-trade-prices">{Object.entries(one.prices).map(([id, typed]) => <li key={id}><span>{name(id)}</span><Input aria-label={name(id)} inputMode="decimal" autoComplete="off" value={typed} onChange={(event) => put(one.id, { prices: { ...one.prices, [id]: event.target.value } })} /><button type="button" aria-label={`${t.drop} ${name(id)}`} onClick={() => { const { [id]: _, ...rest } = one.prices; put(one.id, { prices: rest }) }}><X aria-hidden="true" /></button></li>)}</ul> : null}
        <SearchSelect label={t.prAdd} placeholder={t.prHint} emptyMessage={t.prNone} value={null} onValueChange={(id) => { const good = goods.find((each) => each.id === id); if (good) put(one.id, { prices: { ...one.prices, [good.id]: typedSum(good.price ?? 0, currency) } }) }} options={goods.filter((each) => !(each.id in one.prices)).map((each) => ({ value: each.id, label: each.name, hint: each.price === undefined ? '' : exact(each.price, currency) }))} />
        {used(one.id) ? null : <div><Button type="button" size="sm" variant="ghost" onClick={() => setGroups((was) => was.filter((each) => each.id !== one.id))}>{t.drop}</Button></div>}</div></Fold>)}
        <div><Button type="button" variant="outline" size="sm" onClick={() => { const id = newId(); setGroups((was) => [...was, { id, name: '', less: '', days: '', prices: {} }]); setFresh(id) }}><Plus aria-hidden="true" />{t.gAdd}</Button></div></section>
      <Field label={t.houseDays} help={t.houseDaysWhy}>{(part) => <Input {...part} inputMode="numeric" autoComplete="off" placeholder="14" value={days} onChange={(event) => { setDays(event.target.value); setWrong('') }} />}</Field>
      <section><h3>{t.plans}</h3>{ways.filter((one) => !one.off).length ? null : <p className="ws-trade-soft">{t.plansNone}</p>}{ways.filter((one) => !one.off).map((one) => <fieldset key={one.id} className="ws-trade-way">{box_(t.pMonths, one.months, (months) => way(one.id, { months }), 'numeric')}{box_(t.pFirst, one.first, (first) => way(one.id, { first }))}{box_(t.pFee, one.fee, (fee) => way(one.id, { fee }))}{box_(t.pLeast, one.least, (least) => way(one.id, { least }))}<button type="button" aria-label={t.drop} onClick={() => way(one.id, { off: true })}><X aria-hidden="true" /></button></fieldset>)}
        <div><Button type="button" variant="outline" size="sm" onClick={() => setWays((was) => [...was, { id: newId(), months: '3', first: '30', fee: '0', least: '' }])}><Plus aria-hidden="true" />{t.pAdd}</Button></div></section>
      <section><h3>{f.ahead}</h3><p className="ws-trade-soft">{rules.length ? f.aheadWhy : f.aheadNone}</p>{rules.map((one) => <fieldset key={one.id} className="ws-trade-way" data-rule=""><SearchSelect label={f.a_who} value={one.is ?? 'none'} onValueChange={(id) => rule(one.id, { is: pickedKind(id) })} options={kinds(f.a_all)} />{box_(f.a_part, one.percent, (percent_) => rule(one.id, { percent: percent_ }))}{box_(f.a_region, one.region, (region) => rule(one.id, { region }), 'text', f.a_regionHint)}<button type="button" aria-label={t.drop} onClick={() => setRules((was) => was.filter((each) => each.id !== one.id))}><X aria-hidden="true" /></button></fieldset>)}
        <div><Button type="button" variant="outline" size="sm" onClick={() => setRules((was) => [...was, { id: newId(), region: '', percent: '30' }])}><Plus aria-hidden="true" />{f.aheadAdd}</Button></div></section>
      <section><Switch label={f.shares} checked={shares.on} onCheckedChange={(on: boolean) => { setShares({ ...shares, on }); setWrong('') }} />{shares.on ? <><p className="ws-trade-soft">{f.sharesWhy}</p>{box_(f.sharesPart, shares.part, (part) => { setShares({ ...shares, part }); setWrong('') })}</> : null}</section>
      {wrong ? <p role="alert" className="ws-trade-wrong">{wrong}</p> : null}
      <ActionFoot stick><Button type="submit">{t.save}</Button></ActionFoot>
    </form>
  )
}
