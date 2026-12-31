// origin: siso build. What has to be ordered, already written to whoever sells it. Change a number and the words change with it; one press opens
// your own WhatsApp or mail with them in it, and from then on it is on its way.
import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Copy, Mail, MessageCircle, Minus, PackageCheck, PencilLine, Plus } from 'lucide-react'
import { formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, type Box } from '../base/box.ts'
import type { Lang, Row, Table } from '../base/model.ts'
import { count, to } from '../base/words.ts'
import { digits } from '../base/phones.ts'
import { reachOf, type Way } from '../remind/remind.ts'
import { cash, dayKey, num } from '../fields/values.ts'
import { afterwards } from './hands.ts'
import { upFirst } from '../calendar/say.ts'
import { SetNumber } from './set.tsx'
import { plansOf } from './plan.ts'
import { byNeed, costOf, expect, itemsOf, toOrder, type Item } from './shelf.ts'
import { lasts, many, shortDay, unitOf, useStockWords } from './stock-words.ts'
import { stockOf } from './stock.ts'
import './stock.css'

/** Who sells it, and how they are written to. A supplier that is only a name can still be rung. */
function sellerOf(box: Box, table: Table, row: Row) {
  const field = table.fields.find((one) => one.id === table.stock?.from), there = field?.type === 'link' ? box.one('table', field.to) : undefined; if (!there || !field) return undefined
  const phone = there.fields.find((one) => one.type === 'phone')?.id, email = there.fields.find((one) => one.type === 'email')?.id
  return phone || email ? reachOf(box, row, [{ path: [field.id], table: there, ...(phone ? { phone } : {}), ...(email ? { email } : {}) } satisfies Way])[0] : undefined
}
const USUAL = { en: 'Hello {Supplier}, this is {House}. Please send us:\n\n{List}\n\nThank you!', vi: 'Chào {Supplier}, {House} đây. Cho bên mình đặt:\n\n{List}\n\nCảm ơn nhé!' }
export const orderWords = (box: Pick<Box, 'one'>, table: Table, who: string, lines: string, lang: Lang) => {
  const said = table.stock?.ask?.includes('{List}') ? table.stock.ask : USUAL[lang], facts: Record<string, string> = { Supplier: who, House: box.one('house', 'house')?.name ?? '', List: lines }
  return said.replace(/\{(\w+)\}/g, (as, name: string) => (name in facts ? facts[name]! : as)).replace(/Hello , /, 'Hello, ').replace(/Chào , /, 'Chào bạn, ')
}
export default function Supply({ table }: { table: Table }) {
  const box = useBox(), t = useStockWords(), { lang } = useHouse(), { toast } = useToast(), all = useAll('row'), today = dayKey(Date.now()), stock = stockOf(table), cost = costOf(table)
  const items = useMemo(() => itemsOf(box, table, all.filter((one) => one.table === table.id && !one.bin), today), [box, table, all, today]), plans = useMemo(() => new Map(plansOf(box, today).map((one) => [one.row.id, one.n])), [box, all, today]), [who, setWho] = useState<string>(), [set, setSet] = useState<Record<string, number>>({}), [edits, setEdits] = useState<string>()
  const heaps = [...new Set(items.filter((one) => one.order).map((one) => one.from))].sort((a, z) => Number(!a) - Number(!z) || items.filter((one) => one.order && one.from === z).length - items.filter((one) => one.order && one.from === a).length || a.localeCompare(z)), at = who !== undefined && heaps.includes(who) ? who : heaps[0], way = items.filter((one) => one.row.coming)
  if (!stock || at === undefined) return <div className="ws-supply" data-none=""><section className="ws-supply-say"><Up table={table} /><h1>{way.length ? t.sent : t.noOrder}</h1><p>{way.length ? '' : t.noLine}</p></section><div className="ws-supply-all"><Coming table={table} items={way} /></div></div>
  const heap = items.filter((one) => one.from === at), usual = (one: Item) => plans.get(one.row.id) || toOrder(one), size = (one: Item) => set[one.row.id] ?? (one.order ? usual(one) : 0), asked = byNeed(heap.filter((one) => one.order || size(one) > 0)), also = heap.filter((one) => !asked.includes(one) && one.stand !== 'blank').sort((a, z) => (a.days ?? 1e6) - (z.days ?? 1e6)).slice(0, 6), chosen = asked.filter((one) => size(one) > 0)
  const lines = chosen.map((one) => `${formatNumber(size(one))} × ${one.name}${one.unit ? ` (${unitOf(size(one), one.unit)})` : ''}`).join('\n'), text = orderWords(box, table, at, lines, box.one('house', 'house')?.lang === 'vi' ? 'vi' : lang), seller = sellerOf(box, table, heap[0]!.row), price = cost ? chosen.reduce((n, one) => n + size(one) * num(one.row.values[cost.id]), 0) : 0, body = encodeURIComponent(text)
  const change = (one: Item, by: number) => { const step = one.pack ?? 1, now = size(one); setSet({ ...set, [one.row.id]: Math.max(0, by > 0 ? (Math.floor(now / step) + 1) * step : (Math.ceil(now / step) - 1) * step) }) }
  const ordered = () => { box.together(() => { for (const one of chosen) expect(box, one.row, (one.row.coming?.n ?? 0) + size(one)) }); setSet({}); toast({ type: 'success', title: at ? `${t.ordered}: ${at}` : t.ordered }) }
  const after = () => afterwards(ordered), copy = () => { void navigator.clipboard?.writeText(text).then(() => toast({ type: 'success', title: t.copied })) }
  return (
    <div className="ws-supply">
      <section className="ws-supply-say">
        <Up table={table} />
        <header><h1>{at || (heaps.length > 1 ? t.nobody : upFirst(t.order))}</h1><p>{count(chosen.length, t.things)}{price ? `, ${t.about} ${cash(box, Math.round(price * 100) / 100, cost!.currency)}` : ''}</p></header>
        {edits === undefined ? <button type="button" className="ws-supply-words" onClick={() => setEdits(stock.ask ?? USUAL[lang])}><span>{text}</span><small><PencilLine aria-hidden="true" />{t.edit}</small></button>
          : <form className="ws-supply-words" onSubmit={(event) => { event.preventDefault(); box.patch('table', table.id, { stock: { ...stock, ask: edits.includes('{List}') ? edits : `${edits.trimEnd()}\n\n{List}` } }); setEdits(undefined) }}><textarea autoFocus value={edits} aria-label={t.edit} maxLength={1000} onChange={(event) => setEdits(event.target.value)} /><button type="submit">{t.kept}</button></form>}
        <footer>
          {seller?.number ? <a data-main="" href={`https://wa.me/${digits(seller.number)}?text=${body}`} target="_blank" rel="noreferrer" aria-disabled={!chosen.length || undefined} onClick={after}><MessageCircle aria-hidden="true" />{t.whatsapp}</a> : seller?.email ? <a data-main="" href={`mailto:${seller.email}?subject=${encodeURIComponent(box.one('house', 'house')?.name ?? '')}&body=${body}`} onClick={after}><Mail aria-hidden="true" />{t.mail}</a> : <button type="button" data-main="" disabled={!chosen.length} onClick={copy}><Copy aria-hidden="true" />{t.copy}</button>}
          {seller?.number && seller.email ? <a href={`mailto:${seller.email}?subject=${encodeURIComponent(box.one('house', 'house')?.name ?? '')}&body=${body}`} onClick={after}><Mail aria-hidden="true" />{t.mail}</a> : null}
          <button type="button" disabled={!chosen.length} onClick={ordered}><Check aria-hidden="true" />{t.mark}</button>
        </footer>
      </section>
      <div className="ws-supply-all">
        {heaps.length > 1 ? <nav aria-label={t.pick}>{heaps.map((one) => <button key={one} type="button" aria-pressed={one === at} onClick={() => { setWho(one); setEdits(undefined) }}>{one || t.nobody}<b>{items.filter((each) => each.order && each.from === one).length}</b></button>)}</nav> : null}
        <ol>{asked.map((one) => <Ask key={one.row.id} table={table} item={one} n={size(one)} onStep={(by) => change(one, by)} onSay={(n) => setSet({ ...set, [one.row.id]: n })} />)}</ol>
        {also.length ? <section><h2>{t.also}</h2><ol data-also="">{also.map((one) => <Ask key={one.row.id} table={table} item={one} n={0} onStep={() => setSet({ ...set, [one.row.id]: usual(one) })} onSay={(n) => setSet({ ...set, [one.row.id]: n })} />)}</ol></section> : null}
        <Coming table={table} items={way} />
      </div>
    </div>
  )
}
const Up = ({ table }: { table: Table }) => <a className="ws-supply-back" href={to('tables', table.id)}><ArrowLeft aria-hidden="true" />{table.name}</a>
function Ask({ table, item, n, onStep, onSay }: { table: Table; item: Item; n: number; onStep: (by: number) => void; onSay: (n: number) => void }) {
  const t = useStockWords(), { lang } = useHouse(), left = item.level === undefined ? '' : item.level > 0 ? `${many(item.level, item.unit)} ${t.left}` : t.none, when = item.level && item.level > 0 ? lasts(item, t, lang) : ''
  return (
    <li>
      <a href={to('tables', table.id, 'row', item.row.id)}><b>{item.name}</b><small>{[left, when].filter(Boolean).join(' · ')}</small></a>
      {n ? <span className="ws-supply-step"><button type="button" aria-label={`${t.less}: ${item.name}`} onClick={() => onStep(-1)}><Minus aria-hidden="true" /></button><input inputMode="numeric" value={n} aria-label={`${item.name}: ${t.howTook}`} onFocus={(event) => event.target.select()} onChange={(event) => { const next = Number(event.target.value.replace(/[^\d]/g, '')); onSay(Math.min(1e6, next)) }} /><button type="button" aria-label={`${t.plus}: ${item.name}`} onClick={() => onStep(1)}><Plus aria-hidden="true" /></button></span>
        : <button type="button" className="ws-supply-add" aria-label={`${t.plus}: ${item.name}`} onClick={() => onStep(1)}><Plus aria-hidden="true" /></button>}
    </li>
  )
}
function Coming({ table, items }: { table: Table; items: Item[] }) {
  const t = useStockWords(), { lang } = useHouse()
  return items.length ? <section><h2>{t.sent}</h2><ol data-way="">{items.map((one) => <li key={one.row.id}><a href={to('tables', table.id, 'row', one.row.id)}><b>{one.name}</b><small>{[many(one.row.coming!.n, one.unit), one.from, shortDay(dayKey(one.row.coming!.at), lang)].filter(Boolean).join(' · ')}</small></a><SetNumber table={table} item={one} start="arrived"><button type="button" className="ws-stock-in"><PackageCheck aria-hidden="true" />{t.came}</button></SetNumber></li>)}</ol></section> : null
}
