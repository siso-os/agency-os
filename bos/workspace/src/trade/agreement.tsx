// origin: a partner's screen, taken over as code and set on the box. What was agreed for the year: written here as a draft, sent once an owner stands behind it,
// signed by them on their own page. What was sent is only read; to say something else it is taken back or ended.
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { ActionFoot, Fold, SearchSelect } from '@siso-blocks/bos/desk'
import { Button, DateField, Field, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import type { Accord } from '../base/model.ts'
import { shortDay, toDay } from '../debts/say.ts'
import { cents } from '../money/sums.ts'
import { isDeputy, isOwner, samePerson } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { goodsOf } from '../till/goods.ts'
import { exact, numbered, typedSum } from '../till/said.ts'
import { accordSays, draft, end, isAgreed, needsOwner, reopen, send, type No } from './accord.ts'
import { buyerOf, groupsIn } from './price.ts'
import { fill, useT } from './say.ts'
import { wholeOf } from './set.ts'

const STATES = ['draft', 'asks', 'sent', 'signed', 'off']
export function Agreement({ row, name, write }: { row: string; name: string; write: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), all = useAll('accord').filter((one) => one.row === row).sort((a, z) => STATES.indexOf(a.state) - STATES.indexOf(z.state) || z.at - a.at), open = all.filter((one) => one.state !== 'off'), over = all.filter((one) => one.state === 'off'), today = dayKey(Date.now())
  const tell = (no: No | undefined) => { if (no) toast({ type: 'error', title: accordSays(no, lang) }) }
  return (
    <div className="ws-trade-form">
      {all.length ? null : <p className="ws-trade-soft">{t.accordNone}</p>}
      {open.map((one) => (one.state === 'draft' && write ? <Draft key={one.id} one={one} /> : <section key={one.id} className="ws-trade-deal"><h3>{one.number}<small data-state={one.state}>{t[`a_${one.state}`]}</small></h3><Read one={one} />{write ? <Acts one={one} tell={tell} /> : null}</section>))}
      {write && !open.some((one) => one.state !== 'signed') ? <div><Button variant="outline" onClick={() => { const next = draft(box, row, name), had = open[0]; if (had) box.patch('accord', next.id, { ...(had.group ? { group: had.group } : {}), ...(had.prices ? { prices: had.prices } : {}), ...(had.days === undefined ? {} : { days: had.days }), ...(had.limit === undefined || had.currency !== next.currency ? {} : { limit: had.limit }), ...(had.until >= today ? yearAfter(had.until) : {}) }) }}><Plus aria-hidden="true" />{t.accordNew}</Button></div> : null}
      {over.length ? <Fold title={`${t.a_off} (${over.length})`}>{over.map((one) => <section key={one.id} className="ws-trade-deal"><h3>{one.number}<small>{shortDay(one.from)} – {shortDay(one.until)}</small></h3><p className="ws-trade-soft">{one.off?.why}</p></section>)}</Fold> : null}
    </div>
  )
}
/** The next one begins the day after this one ends, and runs a year. */
function yearAfter(until: string) { const from = new Date(`${until}T12:00`); from.setDate(from.getDate() + 1); const last = new Date(from); last.setFullYear(last.getFullYear() + 1); last.setDate(last.getDate() - 1); return { from: dayKey(from.getTime()), until: dayKey(last.getTime()) } }

export function Read({ one }: { one: Accord }) {
  const box = useBox(), t = useT(), group = groupsIn(box).find((each) => each.id === one.group), v = (n: number) => exact(n, one.currency)
  const facts: [string, string][] = [[t.runs, `${shortDay(one.from)} – ${shortDay(one.until)}`], ...(one.group ? [[t.group, group ? (Number(group.less) ? fill(t.less, { group: group.name, n: group.less }) : group.name) : '—'] as [string, string]] : []), ...(one.days === undefined ? [] : [[t.own, one.days ? numbered(one.days) : t.atOnce] as [string, string]]), ...(one.limit === undefined ? [] : [[t.most, v(one.limit)] as [string, string]]), ...Object.entries(one.prices ?? {}).map(([id, price]): [string, string] => [nameOf(box, id), v(price)]), ...(one.note ? [[t.note, one.note] as [string, string]] : []), ...(one.signed ? [['', fill(t.signedBy, { name: one.signed.name, day: shortDay(dayKey(one.signed.at)) })] as [string, string]] : [])]
  return <dl className="ws-trade-facts">{facts.map(([name, value], at) => <div key={at}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}
const nameOf = (box: ReturnType<typeof useBox>, id: string) => { const row = box.one('row', id), field = row && box.one('table', row.table)?.fields[0]; return field ? String(row.values[field.id] ?? '') : '—' }

function Acts({ one, tell }: { one: Accord; tell: (no: No | undefined) => void }) {
  const box = useBox(), t = useT(), me = useMe(), canDecide = isOwner(me) || (one.share === undefined && isDeputy(box, me) && !samePerson(me, box.one('person', one.by))), [ending, setEnding] = useState(false), [why, setWhy] = useState('')
  if (ending) return <form className="ws-trade-reason" onSubmit={(event) => { event.preventDefault(); tell(end(box, one.id, why)) }}><Input autoFocus aria-label={t.endWhy} placeholder={t.endWhy} value={why} onChange={(event) => setWhy(event.target.value)} /><Button size="sm" type="submit">{t.end}</Button></form>
  return <div className="ws-trade-acts">{one.state === 'asks' && canDecide ? <Button size="sm" onClick={() => { const said = send(box, one.id); tell(said === 'asks' || said === 'sent' ? undefined : said) }}>{t.sendOwner}</Button> : null}{one.state === 'asks' || one.state === 'sent' ? <Button size="sm" variant="outline" onClick={() => tell(reopen(box, one.id))}>{t.back}</Button> : null}{one.state === 'asks' ? null : <Button size="sm" variant="ghost" onClick={() => setEnding(true)}>{t.end}</Button>}</div>
}

function Draft({ one }: { one: Accord }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), owner = isOwner(useMe()), { currency } = one, [days, setDays] = useState(one.days === undefined ? '' : String(one.days)), [most, setMost] = useState(one.limit === undefined ? '' : typedSum(one.limit, currency)), [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(one.prices ?? {}).map(([id, n]) => [id, typedSum(n, currency)]))), [note, setNote] = useState(one.note ?? ''), [wrong, setWrong] = useState<string>()
  const groups = groupsIn(box), goods = goodsOf(box), put = (part: Partial<Accord>) => { box.patch('accord', one.id, part); setWrong(undefined) }, sum = (typed: string) => (typed.trim() ? cents(typed, currency) : undefined), shut = !buyerOf(box, one.row)?.page
  /** What stands in the boxes, as one set of terms; nothing: something in them is no number. */
  const read = (): Partial<Accord> | undefined => { const n = wholeOf(days), limit = sum(most), set = Object.entries(prices).map(([id, typed]) => [id, sum(typed)] as const); return (days.trim() && n === undefined) || (most.trim() && !/\d/.test(most)) || set.some(([, cost]) => cost === undefined || cost < 0) ? undefined : { days: n, limit, prices: set.length ? Object.fromEntries(set) as Record<string, number> : undefined, note: note.trim() || undefined } }
  const next: Accord = { ...one, ...read() }, asks = needsOwner(box, next), agreed = isAgreed(box, next)
  const go = () => { const part = read(); if (!part) return setWrong(t.needRight); box.together(() => { put(part); const said = send(box, one.id); if (said === 'asks' || said === 'sent') toast({ type: 'success', title: said === 'asks' ? t.askedNow : shut ? t.needPage : t.sentTo }); else setWrong(accordSays(said, lang)) }) }
  const keep = () => { const part = read(); if (part) put(part) }
  return (
    <form className="ws-trade-form" onSubmit={(event) => { event.preventDefault(); go() }} onBlur={keep}>
      <section className="ws-trade-deal"><h3>{one.number}<small data-state="draft">{t.a_draft}</small></h3></section>
      <div className="ws-trade-pair"><DateField label={t.from} value={toDay(one.from)} onChange={(day) => { if (day) put({ from: toDateKey(day) }) }} /><DateField label={t.until} value={toDay(one.until)} onChange={(day) => { if (day) put({ until: toDateKey(day) }) }} /></div>
      <SearchSelect label={t.group} value={one.group ?? 'none'} onValueChange={(id) => put({ group: id && id !== 'none' ? id : undefined })} options={[{ value: 'none', label: t.groupNone }, ...groups.map((each) => ({ value: each.id, label: each.name, hint: Number(each.less) ? `−${each.less}%` : '' }))]} />
      <div className="ws-trade-pair"><Field label={t.own}>{(part) => <Input {...part} inputMode="numeric" autoComplete="off" placeholder={t.ownHint} value={days} onChange={(event) => setDays(event.target.value)} />}</Field><Field label={t.most}>{(part) => <Input {...part} inputMode="decimal" autoComplete="off" value={most} onChange={(event) => setMost(event.target.value)} />}</Field></div>
      <section><h3>{t.prs}</h3>{Object.keys(prices).length ? <ul className="ws-trade-prices">{Object.entries(prices).map(([id, typed]) => <li key={id}><span>{nameOf(box, id)}</span><Input aria-label={nameOf(box, id)} inputMode="decimal" autoComplete="off" value={typed} onChange={(event) => setPrices((was) => ({ ...was, [id]: event.target.value }))} /><button type="button" aria-label={`${t.drop} ${nameOf(box, id)}`} onClick={() => setPrices(({ [id]: _, ...rest }) => rest)}><X aria-hidden="true" /></button></li>)}</ul> : <p className="ws-trade-soft">{t.prsNone}</p>}
        <SearchSelect label={t.prAdd} placeholder={t.prHint} emptyMessage={t.prNone} value={null} onValueChange={(id) => { const good = goods.find((each) => each.id === id); if (good) setPrices((was) => ({ ...was, [good.id]: was[good.id] ?? typedSum(good.price ?? 0, currency) })) }} options={goods.filter((each) => !(each.id in prices)).map((each) => ({ value: each.id, label: each.name, hint: each.price === undefined ? '' : exact(each.price, currency) }))} /></section>
      <Field label={t.note}>{(part) => <Input {...part} autoComplete="off" value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      {asks.length && !agreed && !owner ? <p className="ws-trade-note" role="status">{fill(t.needsOwner, { what: asks.map((why) => t[`w_${why}`]).join(', ') })}</p> : shut ? <p className="ws-trade-note" role="status">{t.needPage}</p> : null}
      {wrong ? <p role="alert" className="ws-trade-wrong">{wrong}</p> : null}
      <ActionFoot stick><Button type="button" variant="ghost" onClick={() => box.drop('accord', one.id)}>{t.drop}</Button><Button type="submit">{asks.length && !agreed ? (owner ? t.sendOwner : t.sendAsk) : t.send}</Button></ActionFoot>
    </form>
  )
}
