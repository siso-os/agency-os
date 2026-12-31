// origin: siso build. How the till is set up, once: which table it sells, which column is what, the names of the tills and how money is rounded.
import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Plus, Table2, X } from 'lucide-react'
import { basisPoints, defaults } from '../order-rules/selling.ts'
import { usePos } from './pos-words.ts'
import { Button, Select, Switch } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { LEAST, YEAR } from './along.ts'
import { BackRule } from './back-rule.tsx'
import { Do, DoLink } from '../base/do.tsx'
import { Glyph } from '../base/glyph.tsx'
import { Nothing } from '../base/nothing.tsx'
import type { Field, House, Sells, Table } from '../base/model.ts'
import { Pop, PickList } from '../base/pop.tsx'
import { count, to, words } from '../base/words.ts'
import { rateOf } from '../order-rules/order.ts'
import { notesOf } from './cash.ts'
import { tillsOf } from './drawer.ts'
import { goodsOf, guessSells, sells } from './goods.ts'
import { exact, fill, useT } from './said.ts'
import { OldThings } from './trade-in-list.tsx'
import { useCameWords } from '../came/words.ts'

export function NotReady() { const t = useT(); return <div className="ws-sheet"><Nothing card="fox-closes-till" scene="first-sale" title={t.setNone} line={t.setOther} /></div> }

/** What the counter reads; the rest of `Sells` is for the shop front. */
type Read = 'price' | 'group' | 'picture' | 'code' | 'tax' | 'weighed' | 'model'
const READS: Record<Read, Field['type'][]> = { price: ['money', 'number', 'sum'], group: ['choice', 'text'], picture: ['picture'], code: ['text', 'number'], tax: ['percent', 'number', 'choice', 'text'], weighed: ['check'], model: ['url'] }
export function SetUp() {
  const box = useBox(), t = useT(), c = useCameWords(), house = useHouse(), tables = useAll('table'), rows = useAll('row'), on = tables.filter(sells), offered = tables.filter((one) => !sells(one) && guessSells(one)), till = house.till ?? {}, names = tillsOf(house), [fresh, setFresh] = useState('')
  // Keep a local draft only while editing. Another till can change the saved footer while this page stays mounted.
  const [foot, setFoot] = useState<string>()
  const many = useMemo(() => { const out = new Map<string, number>(), at = new Map(rows.map((one) => [one.id, one.table])); for (const one of goodsOf(box)) if (!one.foreign) { const table = at.get(one.id)!; out.set(table, (out.get(table) ?? 0) + 1) } return out }, [box, rows, tables, house])
  const set = (part: Partial<NonNullable<House['till']>>) => box.patch('house', 'house', { till: { ...till, ...part } }), rename = (n: number, name: string) => { const next = names.map((one, at) => (at === n ? name.trim() || one : one)); if (new Set(next).size === next.length) set({ names: next }) }, open = new Set(useAll('drawer').filter((one) => !one.closed).map((one) => one.till))
  const sell = (table: Table, how: Sells | undefined) => { const { sell: _, ...rest } = table; box.put('table', how ? { ...rest, sell: how } : rest) }, says: Record<Read, string> = { price: t.colPrice, group: t.colGroup, picture: t.colPicture, code: t.colCode, tax: t.colTax, weighed: t.colWeighed, model: t.colModel }
  if (!on.length && !offered.length) return <div className="ws-sheet"><Nothing card="fox-closes-till" scene="first-sale" title={t.setNone} line={t.noTable}><DoLink icon={<Table2 aria-hidden="true" />} label={t.makeTable} href={to('tables')} /></Nothing></div>
  if (!on.length) return <div className="ws-sheet"><Nothing card="fox-closes-till" scene="first-sale" title={t.setNone} line={t.setWhy}><div className="ws-till-offers">{offered.map((table, n) => (n ? <button key={table.id} type="button" className="ws-till-act" onClick={() => sell(table, guessSells(table))}><Glyph icon={table.icon} or="Table2" /><span>{fill(t.sellIt, { name: table.name })}</span></button> : <Do key={table.id} icon={<Check aria-hidden="true" />} label={fill(t.sellIt, { name: table.name })} onClick={() => sell(table, guessSells(table))} />))}</div></Nothing></div>
  return (
    <div className="ws-sheet"><div className="ws-till-page" data-setup="">
      {on.length ? <a className="ws-quiet" data-up="" href={to('till')}><ArrowLeft aria-hidden="true" />{t.toSell}</a> : null}
      <header><h1>{on.length ? t.set : t.setNone}</h1><p>{on.length ? t.whatWhy : t.setWhy}</p></header>
      {on.map((table) => <section key={table.id} className="ws-till-sells"><h2><Glyph icon={table.icon} or="Table2" />{table.name}<small>{fill(t.things_, { n: count(many.get(table.id) ?? 0, '|').trim() })}</small></h2>
        <dl>{(Object.keys(READS) as Read[]).map((part) => <div key={part}><dt><label htmlFor={`ws-till-${table.id}-${part}`}>{says[part]}</label></dt><dd><Select id={`ws-till-${table.id}-${part}`} className="ws-box" value={table.sell![part] ?? ''} onChange={(event) => { const { [part]: _, ...rest } = table.sell!; sell(table, { ...rest, ...(event.target.value ? { [part]: event.target.value } : {}) } as Sells) }}>{part === 'price' ? null : <option value="">{t.nothing_}</option>}{table.fields.slice(part === 'price' ? 0 : 1).filter((one) => READS[part].includes(one.type)).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></dd></div>)}</dl>
        <button type="button" className="ws-quiet" data-danger="" onClick={() => sell(table, undefined)}><X aria-hidden="true" />{t.turnOff}</button></section>)}
      {on.length && offered.length ? <Pop label={t.sellMore} trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{t.sellMore}</button>}>{(close) => <PickList label={t.sellMore} find={offered.length > 6} items={offered.map((one) => ({ id: one.id, label: one.name, mark: <Glyph icon={one.icon} or="Table2" /> }))} onPick={(id) => { const table = offered.find((one) => one.id === id)!; sell(table, guessSells(table)); close() }} />}</Pop> : offered.length ? <div className="ws-till-offers">{offered.map((table, n) => (n ? <button key={table.id} type="button" className="ws-till-act" onClick={() => sell(table, guessSells(table))}><Glyph icon={table.icon} or="Table2" /><span>{fill(t.sellIt, { name: table.name })}</span></button> : <Do key={table.id} icon={<Check aria-hidden="true" />} label={fill(t.sellIt, { name: table.name })} onClick={() => sell(table, guessSells(table))} />))}</div> : null}
      {on.length ? <>
        <section><h2>{t.tills}<small>{t.tillsWhy}</small></h2><ul className="ws-till-names">{names.map((one, n) => <li key={one}><input className="ws-box" aria-label={t.tillName} defaultValue={one} disabled={open.has(one)} onBlur={(event) => rename(n, event.target.value)} />{names.length > 1 && !open.has(one) ? <button type="button" className="ws-quiet" aria-label={`${t.drop}: ${one}`} onClick={() => set({ names: names.filter((each) => each !== one) })}><X aria-hidden="true" /></button> : null}</li>)}</ul>
          <form onSubmit={(event) => { event.preventDefault(); const name = fresh.trim(); if (name && !names.includes(name)) { set({ names: [...names, name] }); setFresh('') } }}><input className="ws-box" aria-label={t.addTill} placeholder={t.addTill} value={fresh} onChange={(event) => setFresh(event.target.value)} /><button type="submit" className="ws-quiet" disabled={!fresh.trim()}><Plus aria-hidden="true" />{t.add}</button></form></section>
        <SellingRules />
        <BackRule />
        <OldThings />
        <section><h2>{t.cashRule}</h2><dl><div><dt><label htmlFor="ws-till-round">{t.smallest}</label><small>{t.smallestWhy}</small></dt><dd><Select id="ws-till-round" className="ws-box" value={till.round ?? 1} onChange={(event) => set({ round: Number(event.target.value) > 1 ? Number(event.target.value) : undefined })}><option value={1}>{t.noRound}</option>{notesOf(house.currency).filter((one) => !one.note || house.currency === 'VND').map((one) => one.cents).filter((one) => one > 1 && one <= 5000).sort((a, z) => a - z).map((one) => <option key={one} value={one}>{exact(one, house.currency)}</option>)}</Select></dd></div></dl></section>
        <section><h2>{t.taxRule}</h2><dl><div><dt><label htmlFor="ws-till-tax">{t.taxRate}</label><small>{t.taxRateWhy}</small></dt><dd><span><input id="ws-till-tax" className="ws-box" inputMode="decimal" defaultValue={till.tax ?? ''} placeholder="0" onBlur={(event) => set({ tax: event.target.value.trim() ? rateOf(event.target.value) : undefined })} /> %</span></dd></div><div><dt>{t.inside}</dt><dd><Switch checked={till.taxIn !== false} hideLabel label={t.inside} onCheckedChange={(is: boolean) => set({ taxIn: is ? undefined : false })} /></dd></div></dl></section>
        {on.some((one) => one.sell!.weighed) ? <section><h2>{t.scale}<small>{t.scaleWhy}</small></h2><div className="ws-layers" role="group" aria-label={t.scale}>{(['weight', 'price'] as const).map((one) => <button key={one} type="button" aria-pressed={(till.scale ?? 'weight') === one} onClick={() => set({ scale: one })}>{one === 'weight' ? t.scaleWeight : t.scalePrice}</button>)}</div></section> : null}
        <section><h2>{t.together}<small>{t.togetherWhy}</small></h2><dl>{(['days', 'least'] as const).map((one) => <div key={one}><dt><label htmlFor={`ws-till-${one}`}>{one === 'days' ? t.togetherDays : t.togetherLeast}</label></dt><dd><input id={`ws-till-${one}`} className="ws-box" inputMode="numeric" defaultValue={till.along?.[one] ?? ''} placeholder={String(one === 'days' ? YEAR : LEAST)} onBlur={(event) => { const n = Number(event.target.value.trim()) || undefined, next = { ...till.along, [one]: n && Number.isInteger(n) && n > 0 ? n : undefined }; set({ along: next.days || next.least ? next : undefined }) }} /></dd></div>)}</dl></section>
        <section><h2>{c.askThem}<small>{c.asksWhy}</small></h2><dl>{(['till', 'chat'] as const).map((one) => <div key={one}><dt>{one === 'till' ? c.asksTill : c.asksChat}</dt><dd><Switch checked={house.found?.[one] !== false} hideLabel label={one === 'till' ? c.asksTill : c.asksChat} onCheckedChange={(is: boolean) => box.patch('house', 'house', { found: { ...house.found, [one]: is } })} /></dd></div>)}</dl></section>
        <section><h2><label htmlFor="ws-till-words">{t.foot}</label></h2><input id="ws-till-words" className="ws-box" value={foot ?? till.foot ?? ''} placeholder={t.footHint}
          onChange={event => setFoot(event.target.value)} onBlur={() => { if (foot !== undefined) set({ foot: foot.trim() || undefined }); setFoot(undefined) }} /></section>
      </> : null}
    </div></div>
  )
}

const useCreditMode = words({ noRoles: 'Allow a role to give discounts in Roles to set its limit here.', mode: 'Over the trade credit limit', warn: 'Warn only', block: 'Require owner approval' }, { noRoles: 'Cho phép giảm giá trong mục Vai trò để đặt giới hạn tại đây.', mode: 'Vượt hạn mức công nợ', warn: 'Chỉ cảnh báo', block: 'Yêu cầu chủ duyệt' })
function SellingRules() {
  const c = useCreditMode(), mode = useHouse().creditLimitMode ?? 'block'
  const box = useBox(), p = usePos(), till = useHouse().till, rules = till?.selling ?? defaults
  const roles = useAll('role').filter(role => role.cuts)
  const [draft, setDraft] = useState<Record<string, string>>({}), [zero, setZero] = useState<boolean>(), policy = useHouse().sellingPolicy
  const dirty = Object.keys(draft).length > 0 || zero !== undefined
  const reset = () => { setDraft({}); setZero(undefined) }
  const amount = (id: string) => draft[id] ?? String((id === '' ? rules.band : rules.caps[id] ?? 0) / 100)
  const invalid = Object.values(draft).some(value => basisPoints(value) === undefined)
  const save = () => {
    if (invalid) return
    const caps = { ...rules.caps }
    for (const role of roles) caps[role.id] = basisPoints(amount(role.id))!
    box.patch('house', 'house', { till: { ...till, selling: { caps, band: basisPoints(amount(''))!, sellZero: zero ?? rules.sellZero } } })
    reset()
  }
  return <section id="selling-rules"><h2>{p.rules}<small>{p.cap}</small></h2><dl>
    {[{ id: '', name: p.band }, ...roles].map(({ id, name }) => {
      const value = amount(id), n = basisPoints(value), band = basisPoints(amount(''))
      return <div key={id}><dt><label htmlFor={'discount-' + id}>{name}</label>
        {n === undefined ? <small role="alert">{p.valid}</small> : id && band !== undefined ? <small>{fill(p.upTo, { n: String(Math.max(n, band) / 100) })}</small> : null}</dt>
        <dd><span><input id={'discount-' + id} className="ws-box" inputMode="decimal" value={value} aria-invalid={n === undefined} onChange={event => setDraft({ ...draft, [id]: event.target.value })} /> %</span></dd></div>
    })}
    {!roles.length ? <div><dt><small>{c.noRoles}</small></dt></div> : null}
    <div className="ws-till-policy"><dt><label htmlFor="credit-policy">{c.mode}</label></dt><dd><Select className="ws-box" id="credit-policy" value={mode} onChange={event => box.patch('house', 'house', { creditLimitMode: event.target.value === 'warn' ? 'warn' : 'block' })}><option value="block">{c.block}</option><option value="warn">{c.warn}</option></Select></dd></div>
    <div><dt>{p.sellZero}</dt><dd><Switch hideLabel label={p.sellZero} checked={zero ?? rules.sellZero} onCheckedChange={setZero} /></dd></div>
    <div><dt>{p.lowAsk}<small>{p.lowAskWhy}</small></dt><dd><Switch hideLabel label={p.lowAsk} checked={policy?.priceExceptionApproval === true} onCheckedChange={(on) => box.patch('house', 'house', { sellingPolicy: { ...policy, priceExceptionApproval: on } })} /></dd></div>
  </dl>{dirty ? <div><Button variant="ghost" onClick={reset}>{p.discard}</Button><Button disabled={invalid} onClick={save}>{p.saveRules}</Button></div> : null}</section>
}
