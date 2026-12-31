// origin: a partner's screen, taken over as code and set on the box. A purchase that is in, put right: how many came, a price, a line too many or one that
// was forgotten, the day, their number, what came off. Never without a reason. Under it, folded, every time that was done: who, when, why, and what it was before.
import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { Button, DateField, Field, Input, Textarea, formatNumber, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Fold } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { newId, type Buy, type BuyLine } from '../base/model.ts'
import { when } from '../base/words.ts'
import { dayAt } from '../fields/values.ts'
import { useBoxT } from '../stock/box-say.ts'
import { putRight, toPutRight } from './acts.ts'
import { thingsOf, type Thing } from './find.ts'
import { needsRate, readExtras, typedExtras, useKnow, type Extras } from './extras.ts'
import { Item, Items } from './item.tsx'
import { FindThing } from './lines.tsx'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { day, fill, sum, typedCents, typedCount, useT } from './say.ts'
import { sumOf } from './sums.ts'
import { same as alike } from '../base/merge.ts'
import { useK } from './top-say.ts'
import { Costs } from './tops-box.tsx'
import { wrongWords } from './wrong.ts'

/** A line as it is typed. `out`: it is taken off, and can still be put back. */
interface Typing { line: BuyLine; count: string; price: string; fresh?: true; out?: boolean }
export function PutRight({ buy, onClose }: { buy: Buy; onClose: () => void }) {
  const box = useBox(), t = useT(), b = useBoxT(), k = useK(), house = useHouse(), { toast } = useToast(), say = (n: number) => sum(n, buy.currency, buy.currency === house.currency), rows = useAll('row'), tables = useAll('table'), things = useMemo(() => thingsOf(box), [box, rows, tables]), [why, setWhy] = useState(''), [wrong, setWrong] = useState('')
  const [all, setAll] = useState<Typing[]>(() => buy.lines.map((line) => ({ line, count: formatNumber(line.count), price: typedOf(line.price, buy.currency) }))), [top, setTop] = useState({ day: buy.day, due: buy.due ?? '', bill: buy.bill ?? '', off: typedOf(buy.off, buy.currency), vat: typedOf(buy.vat, buy.currency) }), [costs, setCosts] = useState<Extras>(() => typedExtras(buy, house.lang))
  const stays = all.filter((one) => !one.out), know = useKnow(top.day, stays.map((one) => one.line)), { extra, tops } = readExtras(costs, buy.currency, know), blank = needsRate(costs, know)
  const next = { off: typedCents(top.off, buy.currency) || undefined, extra, tops, vat: typedCents(top.vat, buy.currency) || undefined }, lines = know.weigh(stays.map(({ line, count, price }): BuyLine => { const cents = typedCents(price, buy.currency); return { ...line, count: count === formatNumber(line.count) ? line.count : typedCount(count), price: cents } }), tops, costs.kg)
  const same = lines.length === buy.lines.length && lines.every((one, n) => { const was = buy.lines[n]!; return one.id === was.id && one.count === was.count && one.price === was.price && one.kg === was.kg }) && top.day === buy.day && top.due === (buy.due ?? '') && top.bill.trim() === (buy.bill ?? '') && next.off === buy.off && next.extra === buy.extra && alike(next.tops, buy.tops) && next.vat === buy.vat
  const right = { day: top.day, due: top.due || undefined, bill: top.bill.trim() || undefined, ...next, lines }, put = toPutRight(box, buy.id, right), now = (() => { try { return sumOf(right).all } catch { return null } })(), before = sumOf(buy).all
  const set = (id: string, part: Partial<Typing>) => { setAll((was) => was.map((one) => (one.line.id === id ? { ...one, ...part } : one))); setWrong('') }
  // Taken again, it is one more of the line that is there.
  const take = (thing: Pick<Thing, 'id' | 'name'>) => { setWrong(''); setAll((was) => { const had = was.find((one) => one.line.stock === thing.id); return had ? was.map((one) => (one === had ? { ...one, out: false, count: formatNumber(one.out ? typedCount(one.count) : typedCount(one.count) + 1) } : one)) : [...was, { line: { id: newId(), stock: thing.id, words: thing.name, count: 1 }, count: '1', price: '', fresh: true }] }) }
  const save = () => {
    if (blank) { setWrong(fill(k.needRate, { n: blank.words || k.plain, c: blank.money })); return }
    if (!('why' in put) && !why.trim()) { setWrong(t.fixNeed); return }
    const stops = 'why' in put ? put : putRight(box, buy.id, right, why); if (stops) { setWrong(wrongWords(t, stops, say)); return }
    toast({ type: 'success', title: fill(t.fixDone, { n: buy.number }) }); onClose()
  }
  const date = (key: string) => (key ? new Date(dayAt(key)) : undefined)
  const notes = wrong ? <span className="text-crit" role="alert">{wrong}</span> : [now !== null && now !== before ? fill(t.fixOther, { n: t.total, a: say(before), b: say(now) }) : '', 'asks' in put && put.asks.length ? t.fixAsk : ''].filter(Boolean).join('. ') || undefined
  return (
    <section aria-label={fill(t.fixTitle, { n: buy.number })} className="ws-buy-form">
      <p className="text-muted-foreground">{[buy.lines.some((one) => one.price === undefined) ? t.fixFirst : '', buy.lines.some((one) => one.price !== undefined) ? t.fixNote : ''].filter(Boolean).join(' ')}</p>
      <Items label={t.lines}>
        {all.map(({ line, count, price, out, fresh }) => { const n = line.words; return out ? (
          <Item key={line.id} line={line} out value={<Button variant="ghost" size="sm" onClick={() => set(line.id, { out: false })}>{t.fixBack}</Button>} says={t.fixOut} />
        ) : (
          <Item key={line.id} line={line} {...(line.by ? { says: fill(b.of, { k: formatNumber(line.by) }) } : {})} value={<Button variant="ghost" size="icon" aria-label={fill(t.remove, { n })} onClick={() => (fresh ? setAll((was) => was.filter((one) => one.line.id !== line.id)) : set(line.id, { out: true }))}><X aria-hidden="true" /></Button>}>
            <Field label={t.countFull}>{(props) => <Input {...props} value={count} inputMode="decimal" autoComplete="off" onChange={(event) => set(line.id, { count: event.target.value.replace(/[^\d.,]/g, '') })} />}</Field>
            <MoneyBox label={t.price} value={price} currency={buy.currency} onValueChange={(value) => set(line.id, { price: value })} />
          </Item>
        ) })}
      </Items>
      <div className="ws-buy-fix-more"><p>{t.fixAdd}</p><FindThing things={things} label={t.fixAdd} onTake={take} /></div>
      <div className="ws-buy-fix-nums">
        <MoneyBox label={t.allOff} value={top.off} currency={buy.currency} onValueChange={(off) => setTop((was) => ({ ...was, off }))} /><Costs value={costs} onChange={(part) => { setCosts((was) => ({ ...was, ...part })); setWrong('') }} currency={buy.currency} know={know} lines={stays.map((one) => one.line)} />
        {buy.vat ? <MoneyBox label={t.vat} value={top.vat} currency={buy.currency} onValueChange={(vat) => setTop((was) => ({ ...was, vat }))} /> : null}
        <DateField label={t.day} value={date(top.day)} onChange={(one) => { if (one) setTop((was) => ({ ...was, day: toDateKey(one) })) }} /><DateField label={t.dueDay} value={date(top.due)} onChange={(one) => setTop((was) => ({ ...was, due: one ? toDateKey(one) : '' }))} />
      </div>
      <Field label={t.number}>{(props) => <Input {...props} translate="no" className="notranslate" value={top.bill} maxLength={100} onChange={(event) => setTop((was) => ({ ...was, bill: event.target.value }))} />}</Field>
      <Field label={t.fixWhy}>{(props) => <Textarea {...props} value={why} maxLength={500} rows={2} onChange={(event) => { setWhy(event.target.value); setWrong('') }} />}</Field>
      <ActionFoot stick label={t.total} value={<span>{now === null ? '—' : say(now)}</span>} note={notes}>
        <Button variant="ghost" onClick={onClose}>{t.stop}</Button><Button disabled={same} onClick={save}>{t.fixSave}</Button>
      </ActionFoot>
    </section>
  )
}
/** What was put right, the newest first: each time against how it stood after it. */
export function Fixes({ buy, money }: { buy: Buy; money: boolean }) {
  const box = useBox(), t = useT(), k = useK(), house = useHouse(), say = (n: number | undefined) => (n === undefined ? t.nothing : sum(n, buy.currency, buy.currency === house.currency)), fixes = buy.fixes ?? []
  const now = { day: buy.day, due: buy.due, bill: buy.bill, note: buy.note, off: buy.off, extra: buy.extra, tops: buy.tops, vat: buy.vat, prices: Object.fromEntries(buy.lines.map((one) => [one.id, one.price])) }
  const names = new Map([...fixes.flatMap((one) => one.was.lines ?? []), ...buy.lines].map((one) => [one.id, one.words]))
  const said = fixes.map((fix, n) => {
    const after = fixes[n + 1]?.was ?? now, was = fix.was, line = (name: string, a: string, b: string) => (a === b ? [] : [fill(t.fixOther, { n: name, a, b })]), when = (key?: string) => (key ? day(key) : t.nothing)
    // How many stood on it after: as the next time the goods were put right found it, or as it is now.
    const had = was.lines, has: Pick<BuyLine, 'id' | 'words' | 'count'>[] = had ? fixes.slice(n + 1).find((one) => one.was.lines)?.was.lines ?? buy.lines : [], many = (one: { words: string; count: number }) => ({ n: one.words, k: formatNumber(one.count) })
    const goods = had ? [...had.flatMap((one) => { const then = has.find((each) => each.id === one.id); return then ? line(one.words, formatNumber(one.count), formatNumber(then.count)) : [fill(t.fixGone, many(one))] }), ...has.filter((one) => !had.some((each) => each.id === one.id)).map((one) => fill(t.fixCame, many(one)))] : []
    const prices = Object.keys(was.prices).filter((id) => id in after.prices).flatMap((id) => line(names.get(id) ?? '', say(was.prices[id]), say(after.prices[id])))
    return { fix, what: [...goods, ...(money ? prices : []), ...(money ? [...line(t.allOff, say(was.off), say(after.off)), ...line(t.extra, say(was.extra), say(after.extra)), ...(was.extra === after.extra && !alike(was.tops, after.tops) ? [k.spread] : []), ...line(t.vat, say(was.vat), say(after.vat))] : []), ...line(t.day, when(was.day), when(after.day)), ...line(t.dueDay, when(was.due), when(after.due)), ...line(t.number, was.bill ?? t.nothing, after.bill ?? t.nothing), ...(money && fix.gone ? [fill(fix.gone > 0 ? t.fixMore : t.fixLess, { n: say(Math.abs(fix.gone)) })] : [])] }
  }).reverse()
  return (
    <Fold title={t.history} says={fixes.length === 1 ? t.timesOne : fill(t.times, { n: fixes.length })}>
      <ol className="ws-buy-fixes" aria-label={t.history}>{said.map(({ fix, what }) => <li key={fix.at}><p>{fix.why}<small>{fill(t.fixBy, { who: nameOf(box)('person', fix.by), when: when(fix.at) })}</small></p><ul>{what.map((one) => <li key={one}>{one}</li>)}</ul></li>)}</ol>
    </Fold>
  )
}
