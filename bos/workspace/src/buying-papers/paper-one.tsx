// origin: a partner's screen, taken over as code and set on the box. One paper of a supplier, in the drawer: who it is from, what stands in the way, and each
// line of theirs as the thing of ours it is. Once it all comes out, one press writes the purchase, as a draft.
import { useMemo, useState } from 'react'
import { Archive, ClipboardPaste, Languages, PackagePlus, RefreshCw } from 'lucide-react'
import { Button, DateField, Field, Input, SearchSelect, StateNotice, formatNumber, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu, Paper, Sums } from '@siso-blocks/bos/desk'
import { Face } from '@siso-blocks/bos'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useBox, useHouse, useOne } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { go, to } from '../base/words.ts'
import { useKept } from '../files/use-kept.ts'
import { dayAt } from '../fields/values.ts'
import { codeOf, pictureOf, sellersOf, thingsOf } from '../buying/find.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { COST, bought, foreignOn, inOurs, readAgain, sayLine, sumsOf, twinOf, writePaper, type Match, type Stop } from './papers.ts'
import { Words, nameOfPaper, needs, type Sheet } from './papers-list.tsx'
import { useP } from './paper-say.ts'
import { day, fill, sum, typedCents } from '../base/money-say.ts'
import type { May } from '../buying/use.ts'

/** What it says of itself when their paper left something out: the total, the number, the day. */
function Missing({ sheet: { paper, stops }, currency }: { sheet: Sheet; currency: string }) {
  const box = useBox(), t = useP(), [number, setNumber] = useState(''), [total, setTotal] = useState(''), lacks = (why: Stop['why']) => stops.some((one) => one.why === why)
  const keep = () => { const cents = typedCents(total, currency); if (cents !== undefined) box.patch('invoice', paper.id, { total: cents }) }
  if (!(['number', 'day', 'total'] as const).some(lacks)) return null
  return (
    <div className="ws-inv-missing">
      {lacks('total') ? <div onBlur={keep} onKeyDown={(event) => { if (event.key === 'Enter') keep() }}><MoneyBox label={t.theirTotal} value={total} currency={currency} onValueChange={setTotal} /></div> : null}
      {lacks('number') ? <Field label={t.theirNumber}>{(props) => <Input {...props} value={number} maxLength={100} onChange={(event) => setNumber(event.target.value)} onBlur={() => { if (number.trim()) box.patch('invoice', paper.id, { number: number.trim() }) }} />}</Field> : null}
      {lacks('day') ? <DateField label={t.theirDay} value={paper.day ? new Date(dayAt(paper.day)) : undefined} onChange={(one) => { if (one) box.patch('invoice', paper.id, { day: toDateKey(one) }) }} /> : null}
    </div>
  )
}
/** A line of theirs, and the thing of ours it is. Without one it asks at once; a sure one is changed by a press. */
function Line({ one, sheet, options, currency, own, still }: { one: Match; sheet: Sheet; options: { value: string; label: string }[]; currency: string; own: boolean; /** It is a purchase, or not theirs to say. */ still: boolean }) {
  const box = useBox(), t = useP(), [asks, setAsks] = useState(false), { line, row, cost, how } = one, count = [formatNumber(line.count), line.unit].filter(Boolean).join(' '), asked = asks || (!row && !cost), many = line.sum === undefined ? '' : `× ${count}`, theirs = [many, `“${line.name}”`, line.code].filter(Boolean).join(' · ')
  return (
    <li>
      <div><Two {...(cost ? {} : { picture: row ? pictureOf(box, row) : '' })} top={row ? box.one('row', row) ? options.find((each) => each.value === row)?.label ?? line.name : line.name : line.name} under={row ? <>{theirs}{how === 'name' && !still ? <em> · {t.byName}</em> : null}</> : cost ? t.costSays : [many, line.code].filter(Boolean).join(' · ')} /><span className="ws-inv-end">{line.sum === undefined ? <b>× {count}</b> : <b>{sum(line.sum, currency, own)}</b>}{(row || cost) && !still && !asks ? <button type="button" className="ws-inv-change" onClick={() => setAsks(true)} aria-label={`${t.change}: ${line.name}`}>{t.change}</button> : null}</span></div>
      {asked && !still ? <div className="ws-inv-pick"><SearchSelect label={fill(t.which1, { n: line.name })} hideLabel placeholder={t.whichHint} value={cost ? COST : row ?? null} onValueChange={(next) => { sayLine(box, sheet.paper, line.id, next ?? undefined); setAsks(false) }} options={options} /></div> : null}
    </li>
  )
}
export function PaperOne({ sheet, may }: { sheet: Sheet; may: May }) {
  const box = useBox(), t = useP(), house = useHouse(), { toast } = useToast(), { paper, read, matched, stops } = sheet, file = useOne('file', paper.file), url = useKept(file), [typed, setTyped] = useState<string | null>(null), [whose, setWhose] = useState(false), [busy, setBusy] = useState(false)
  const currency = read?.currency ?? house.currency, own = currency === house.currency, say = (n: number) => sum(n, currency, own), has = (why: Stop['why']) => stops.some((one) => one.why === why), done = bought(box, paper), still = !!done || !!paper.off || !may.write, twin = has('twice') ? twinOf(box, paper, matched.from?.id) : undefined, sums = read && sumsOf(read), money = may.money && !!read?.priced
  const options = useMemo(() => [...thingsOf(box).map((one) => { const code = codeOf(box, one.id); return { value: one.id, label: one.name, ...(code ? { hint: code } : {}) } }), { value: COST, label: t.cost }], [box, t]), sellers = sellersOf(box)
  const again = async (words?: string) => { setBusy(true); const wrong = await readAgain(box, paper.id, words); setBusy(false); if (wrong) toast({ type: 'error', title: t.still }); else setTyped(null) }
  const [ours, setOurs] = useState<Map<string, string>>(), foreign = foreignOn(read, house.lang ?? 'en')
  const translate = async () => { setBusy(true); const got = await inOurs(box, foreign); setBusy(false); if (got?.size) setOurs(got); else toast({ type: 'error', title: got ? t.noneRight : t.noModel }) }
  const write = () => { const buy = writePaper(box, paper.id, may.money); if (!buy) return; toast({ type: 'success', title: fill(t.wrote, { n: buy.number }) }); go('buying', buy.id) }
  const wrong = has('unread') ? { title: t.unread, why: t.unreadWhy } : has('layout') ? { title: t.layout, why: t.layoutWhy } : has('twice') ? { title: t.twice, why: twin?.buy ? fill(t.twiceBuy, { n: twin.buy.number }) : t.twicePaper } : has('money') ? { title: fill(t.money, { c: currency }), why: fill(t.moneyWhy, { c: house.currency }) } : has('sums') ? { title: t.sums, why: read!.lines.some((one) => one.sum === undefined) ? t.sumsNone : fill(t.sumsWhy, { a: say(sums!.whole), b: say(read!.all!) }) } : has('packs') ? { title: needs(t, box, sheet).says, why: t.packsWhy } : undefined
  const other = twin?.buy ? to('buying', twin.buy.id) : twin?.paper ? to('buying', 'papers', twin.paper.id) : '', first = stops[0] && needs(t, box, sheet)
  const more = [
    !!foreign.length && !!box.source.translateNames && { id: 'translate', label: t.translate, icon: <Languages aria-hidden="true" />, onSelect: () => void translate() },
    !still && !!paper.file && { id: 'again', label: t.again, icon: <RefreshCw aria-hidden="true" />, onSelect: () => void again() }, !still && { id: 'paste', label: t.paste, icon: <ClipboardPaste aria-hidden="true" />, onSelect: () => setTyped('') },
    !done && may.write && { id: 'off', label: paper.off ? t.back : t.aside, icon: <Archive aria-hidden="true" />, separated: true, onSelect: () => box.patch('invoice', paper.id, { off: paper.off ? undefined : true }) },
  ]
  return (
    <Paper>
      <header className="ws-buy-head"><Face name={nameOfPaper(sheet)} size={48} /><div><h3>{nameOfPaper(sheet)}</h3><p>{[read?.kind === 'list' ? t.list : '', read?.number, read?.day ? day(read.day) : ''].filter(Boolean).join(' · ')}{url ? <>{read ? ' · ' : ''}<a href={url} target="_blank" rel="noreferrer">{t.file}</a></> : null}</p></div>{matched.from && !still && !whose ? <button type="button" className="ws-inv-change" onClick={() => setWhose(true)}>{t.change}</button> : null}</header>
      {money && read ? <div className="ws-buy-fig"><strong>{say(read.all ?? sums!.whole)}</strong><p>{done ? fill(t.isDone, { n: done.number }) : t.whole}</p></div> : null}
      {wrong ? <StateNotice kind={has('unread') ? 'stale' : 'error'} title={wrong.title} why={wrong.why} {...(other ? { action: <Button variant="outline" size="sm" nativeButton={false} render={<a href={other} />}>{t.seeOther}</Button> } : has('unread') || has('layout') ? { action: <Button variant="outline" size="sm" onClick={() => setTyped('')}>{t.paste}</Button> } : {})} /> : null}
      {url && has('unread') && file?.type.startsWith('image/') ? <img className="ws-inv-photo" src={url} alt={paper.name} /> : null}
      {typed === null ? null : <Words value={typed} onChange={setTyped} onStop={() => setTyped(null)} onRead={() => void again(typed)} />}
      {read && !still && (has('seller') || whose) ? <div><SearchSelect label={t.from} placeholder={t.fromHint} emptyMessage={t.fromNone} value={matched.from?.id ?? null} onValueChange={(from) => { if (from) box.patch('invoice', paper.id, { from }); setWhose(false) }} options={sellers.map((one) => ({ value: one.id, label: one.name }))} />{read.who ? <p className="ws-inv-says">{fill(t.says, { n: read.who })}</p> : null}</div> : null}
      {still ? null : <Missing key={paper.id} sheet={sheet} currency={currency} />}
      {ours ? <dl className="ws-inv-says">{[...ours].map(([theirs, name]) => <div key={theirs}><dt>{theirs}</dt><dd>{name}</dd></div>)}</dl> : null}
      {read ? <ul className="ws-buy-items ws-inv-lines" aria-label={t.onIt}>{matched.lines.map((one) => <Line key={one.line.id} one={one} sheet={sheet} options={options} currency={currency} own={own} still={still} />)}</ul> : null}
      {money && read && (read.vat || read.off || read.extra) ? <Sums className="ws-buy-sums" rows={[{ id: 'goods', label: t.goods, value: say(sums!.net) }, read.off ? { id: 'off', label: t.off, value: say(-read.off) } : null, read.extra ? { id: 'extra', label: t.extra, value: say(read.extra) } : null, read.vat ? { id: 'vat', label: t.vat, value: say(read.vat) } : null]} /> : null}
      {money && read?.vat && !still ? <label className="ws-inv-taxed"><input type="checkbox" checked={!!paper.taxed} onChange={(event) => box.patch('invoice', paper.id, { taxed: event.target.checked || undefined })} /><span>{t.taxed}<small>{t.taxedWhy}</small></span></label> : null}
      {has('prices') && stops.length === 1 ? <p className="ws-buy-note">{t.pricesWhy}</p> : null}
      <ThingFoot note={!done && !paper.off && first && read ? <span className={first.bad ? 'text-crit' : 'text-warn'}>{first.says}</span> : undefined}>
        {more.some(Boolean) ? <MoreMenu label={t.more} items={more} /> : null}
        {done ? <Button onClick={() => go('buying', done.id)}>{fill(t.see, { n: done.number })}</Button> : paper.off || !may.write ? null : read && !has('money') ? <Button disabled={stops.length > 0 || busy} onClick={write}>{t.write}</Button> : <Button onClick={() => go('buying', 'new')}><PackagePlus aria-hidden="true" />{t.byHand}</Button>}
      </ThingFoot>
    </Paper>
  )
}
