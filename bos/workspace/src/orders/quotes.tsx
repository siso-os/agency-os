// origin: siso build. The quotes by step: on top what waits for an answer and where the others stand, then each with the button for its next step and how long
// its price holds.
import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Button, buttonVariants, DateBox, Field, Input, SearchInput, SegmentedControl, Select, StateNotice, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { best, DataTable, FilterGroup, FilterMenu, MoreMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import { useSupplierWords, type SupplierTerms } from './supplier-words.ts'
import type { House, Notice, Order } from '../base/model.ts'
import { PAGE_SIZE, pageControls, Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { count, go, to, words } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { day } from '../base/money-say.ts'
import { inDays } from '../money/sums.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { channelWords, useDesk } from './desk-words.ts'
import {
  blankIn, isFilled, sumOf, conversionKey, convert, decideQuote, quoteDay, quoteText, reviewOf, isAsked,
  isOut, lacksWhy, nextStep, step, STEPS, stepOf, worthOfLine, yesRate, type Step,
} from '../order-rules/api.ts'
import { stopSays, useMayOrder } from '../order-rules/door.ts'
import { isAhead } from '../trade/versions.ts'
import { QuotePay, QuoteVersions } from '../trade/quote.tsx'
import { SalesBoard } from './board.tsx'
import { Goods, Things, usePictures, Whom } from './things.tsx'

/** The one tap that comes next. A price that holds no longer is given a new day first. */
const nextFor = (one: Order, today: string, plans?: House['plans']): Step | undefined => { const next = isAsked(one) ? nextStep[stepOf(one)] : undefined; return next === 'yes' && isOut(one, today) ? undefined : next === 'yes' && !one.quote?.took && isAhead(one, plans) ? 'sent' : next }
function useStep() {
  const box = useBox(), t = useDesk(), { lang } = useHouse(), { toast } = useToast()
  return (one: Order, next: Step, why?: string): boolean => { const result = next === 'yes' ? convert(box, one.id, conversionKey(one)) : step(box, one.id, next, why); const stop = typeof result === 'string' ? result : undefined; if (stop) toast({ type: 'error', title: stop === 'empty' ? t.needLines : stop === 'why' ? t.needWhy : stopSays(stop, lang) }); else if (next === 'yes') toast({ type: 'success', title: fill(t.yesNow, { who: one.who || t.noOne }) }); return !stop }
}
function At({ one, today }: { one: Order; today: string }) {
  const t = useDesk(), at = stepOf(one), until = one.quote?.until, left = until ? Math.round((dayAt(until) - dayAt(today)) / 86_400_000) : 0, holds = !until || at === 'no' || at === 'yes' ? '' : left < 0 ? t.out : left === 0 ? t.lastDay : left === 1 ? t.dayLeft : left <= 7 ? fill(t.daysLeft, { n: numbered(left) }) : fill(t.until, { day: day(until) })
  return <span className="ws-sale-at">{at === 'yes' ? <StatusBadge tone="ok">{t.s_yes}</StatusBadge> : t[`s_${at}`]}{at === 'no' && one.quote?.why ? <small>{one.quote.why}</small> : holds ? <small data-tone={left <= 7 ? 'warn' : undefined}>{holds}</small> : null}</span>
}
type Show = 'open' | 'all'
type View = 'board' | 'list'
export function Quotes({ id }: { id?: string }) {
  const t = useDesk(), may = useMayOrder(), { currency, lang, plans } = useHouse(), now = useNow(60_000), today = quoteDay(useBox(), now), move = useStep(), pictures = usePictures(), all = useAll('order').filter((one) => one.quote).sort((a, z) => z.at - a.at), [q, setQ] = useState(''), [picked, setPicked] = useState<Show>(), [at, setAt] = useState<Step | ''>(''), [view, setView] = useState<View>('board'), one = all.find((each) => each.id === id), [last, setLast] = useState(one)
  if (one && one !== last) setLast(one)
  const isOpen = (each: Order) => isAsked(each) && stepOf(each) !== 'no', show: Show = picked ?? (all.some(isOpen) ? 'open' : 'all'), found = q.trim() ? best(q.trim(), all, (each) => ({ label: each.who || t.noOne, codes: [each.number], more: [each.quote?.title ?? ''] })) : all, rows = found.filter((each) => (at ? stepOf(each) === at : show === 'all' || isOpen(each)))
  const sent = all.filter((each) => stepOf(each) === 'sent' && each.currency === currency), waiting = sent.filter((each) => !isOut(each, today)), ran = sent.filter((each) => isOut(each, today)), sum = (some: Order[]) => some.reduce((n, each) => n + sumOf(each).all, 0), rate = yesRate(all, now)
  const go_ = (each: Order) => { const next = nextFor(each, today, plans); return !next ? null : isFilled(each) ? <Button variant="outline" size="sm" onClick={() => move(each, next)}>{next === 'yes' ? t.n_yes : t.n_sent}</Button> : <Button variant="outline" size="sm" onClick={() => go('orders', each.id)}>{t.change}</Button> }
  const columns: DeskColumn<Order>[] = [
    { id: 'who', header: t.who, value: (each) => each.who, cell: (each) => <Whom who={each.who} none={t.noOne} under={[each.number, each.quote?.title].filter(Boolean).join(' · ')} /> },
    { id: 'what', header: t.what, priority: 3, sortable: false, cell: (each) => <Things lines={each.lines} pictures={pictures} /> },
    { id: 'state', header: t.state, phone: 'sub', value: (each) => STEPS.indexOf(stepOf(each)), cell: (each) => <At one={each} today={today} /> },
    { id: 'total', header: t.total, numeric: true, phone: 'end', value: (each) => sumOf(each).all, cell: (each) => (isFilled(each) ? <span className="ws-sale-sum"><b className="ws-sale-n">{exact(sumOf(each).all, each.currency)}</b>{blankIn(each) ? <small>{fill(t.unset, { n: numbered(blankIn(each)) })}</small> : null}</span> : <span className="ws-sale-soft">{t.noSum}</span>) },
    { id: 'do', header: <span className="sr-only">{t.acts}</span>, sortable: false, cell: (each) => <span className="ws-sale-do">{go_(each)}</span> },
  ]
  if (!all.length) return <Nothing card="quote-cover" under scene="sorting-letters" picture="orders" title={t.noQuotes} line={t.noQuotesWhy}>{may ? <Button onClick={() => go('orders', 'chat')}>{t.newQuote}</Button> : null}</Nothing>
  return (
    <div className="ws-sale-part">
      {view === 'list' && sent.length ? <Top figure={exact(sum(sent), currency)} says={count(sent.length, t.talks)} parts={[{ id: 'held', sum: sum(waiting), shown: exact(sum(waiting), currency), says: t.inTime, tone: 'action', go: () => setAt('sent') }, { id: 'out', sum: sum(ran), shown: exact(sum(ran), currency), says: t.out, tone: 'warn', go: () => setAt('sent') }]} {...(rate === undefined ? {} : { line: <><b>{numbered(Math.round(rate * 100))}%</b> {t.saidYes}</> })} /> : null}
      <div className="dk-tools" role="group" aria-label={t.quotes}>
        <SearchInput value={q} onValueChange={setQ} label={t.findQuote} placeholder={t.findQuote} />
        <SegmentedControl label={lang === 'vi' ? 'Cách xem' : 'View'} value={view} onValueChange={(next) => setView(next as View)} options={[{ value: 'board', label: lang === 'vi' ? 'Bảng' : 'Board' }, { value: 'list', label: lang === 'vi' ? 'Danh sách' : 'List' }]} />
        {view === 'list' ? <div className="ws-sale-views"><SegmentedControl label={t.state} value={show} onValueChange={(next) => { setPicked(next as Show); setAt('') }} options={(['open', 'all'] as const).map((value) => ({ value, label: `${value === 'open' ? t.openOnes : t.all} ${numbered(value === 'open' ? all.filter(isOpen).length : all.length)}` }))} /></div> : null}
        {view === 'list' ? <FilterMenu count={Number(!!at)} onClear={() => setAt('')}><FilterGroup name={t.state} value={at} onValueChange={(next) => setAt(next as Step | '')} options={STEPS.flatMap((value) => { const n = all.filter((each) => stepOf(each) === value).length; return n || value === at ? [{ value, label: t[`s_${value}`], count: n }] : [] })} /></FilterMenu> : null}
      </div>
      {view === 'board' ? <SalesBoard key={q} orders={found} now={now} onOpen={(toId) => go('orders', 'quotes', toId)} /> : !rows.length ? <StateNotice kind="no-results" title={t.noMatch} /> : <DataTable<Order> key={JSON.stringify([q, at, show])} pageSize={PAGE_SIZE} pageControls={pageControls} label={t.quotes} columns={columns} rows={rows} rowKey={(each) => each.id} columnFilters={false} state="ready" onOpen={(each) => go('orders', 'quotes', each.id)} activeKey={one?.id ?? null} />}
      <Opened open={!!one} onClose={() => go('orders', 'quotes')} title={last ? fill(t.quote, { n: last.number }) : ''}>{last ? <QuoteOpen key={last.id} one={last} today={today} /> : null}</Opened>
    </div>
  )
}
const useReviewWords = words(
  { channel: 'Sales channel', pending: 'Waiting for price approval', approved: 'Price approved', rejected: 'Price declined. Send a revised quote.', approve: 'Approve', approveWhy: 'Why this price may go below its cost or lowest price', decline: 'Decline', copy: 'Copy text', copied: 'Quote copied', error: 'Could not copy the quote' },
  { channel: 'Kênh bán hàng', pending: 'Chờ duyệt giá', approved: 'Đã duyệt giá', rejected: 'Giá bị từ chối. Hãy gửi bản mới.', approve: 'Duyệt', approveWhy: 'Lý do cho bán dưới giá vốn hoặc giá thấp nhất', decline: 'Từ chối', copy: 'Sao chép nội dung', copied: 'Đã sao chép báo giá', error: 'Không sao chép được báo giá' },
)
function QuoteOpen({ one, today }: { one: Order; today: string }) {
  const box = useBox(), t = useDesk(), people = usePeople(), pictures = usePictures(), move = useStep(), [why, setWhy] = useState<string>(), open = isAsked(one), next = nextFor(one, today, useHouse().plans), ran = open && isOut(one, today), all = sumOf(one), sum = (n: number) => exact(n, one.currency), lines = one.lines.filter((each) => each.words.trim())
  const { lang } = useHouse(), r = useReviewWords(), { toast } = useToast(), review = open ? reviewOf(box, one) : undefined, [low, setLow] = useState(''), asksWhy = !!review && lacksWhy(one, review)
  const supplier = useSupplierWords(), request = one.supplierReview
  const note = useOne('notice', request && request.request + '-' + box.me) as (Notice & { supplierTerms?: SupplierTerms }) | undefined
  const buying = open && request && request.n === review?.n
  const copy = async () => {
    try { await navigator.clipboard.writeText(quoteText(one, sum, t.total)); toast({ type: 'success', title: r.copied }) }
    catch { toast({ type: 'error', title: r.error }) }
  }
  return (
    <div className="ws-sale-one">
      <header><Whom who={one.who} none={t.noOne} under={[day(dayKey(one.at)), people.get(one.whose ?? one.by)?.name].filter(Boolean).join(' · ')} /><p className="ws-sale-big"><strong>{lines.length ? sum(all.all) : one.quote?.title || t.noSum}</strong>{lines.length && blankIn(one) ? <small className="ws-sale-owe">{fill(t.unset, { n: numbered(blankIn(one)) })}</small> : null}<At one={one} today={today} /></p></header>
      {lines.length && one.quote?.title ? <p>{one.quote.title}</p> : null}
      {lines.length ? <Goods pictures={pictures} lines={lines.map((each) => ({ id: each.id, words: each.words, ...(each.stock ? { stock: each.stock } : {}), sum: blankIn({ lines: [each] }) ? t.noSum : sum(worthOfLine(each)), under: [blankIn({ lines: [each] }) ? `× ${numbered(each.count)}` : fill(t.perOne, { n: numbered(each.count), sum: sum(each.price) }), each.note].filter(Boolean).join(' · ') }))} /> : <p className="ws-sale-soft">{t.empty}</p>}
      {all.off ? <dl className="ws-sale-sums"><div><dt>{t.less}</dt><dd>− {sum(all.off)}</dd></div><div data-main=""><dt>{t.total}</dt><dd>{sum(all.all)}</dd></div></dl> : null}
      {one.note ? <p className="ws-sale-soft">{one.note}</p> : null}
      {open ? <Field label={t.holds}>{(part) => <DateBox {...part} value={one.quote?.until ?? ''} onChange={(event) => { const { until: _, ...rest } = one.quote!; box.patch('order', one.id, { quote: { ...rest, ...(event.target.value ? { until: event.target.value } : {}) } }) }} />}</Field> : one.state !== 'draft' ? <p className="ws-sale-soft">{t.madeOrder}</p> : null}
      {open && next === 'yes' ? <label>{r.channel}<Select className="ws-box" value={one.from ?? 'direct'} onChange={event => {
        const from = (['chat', 'trade', 'web', 'market'] as const).find(id => id === event.target.value)
        box.patch('order', one.id, { from })
      }}>{(['direct', 'chat', 'trade', 'web', 'market'] as const).map(channel => <option key={channel} value={channel}>{channelWords(channel, lang)}</option>)}</Select></label> : null}
      {open && lines.length ? <QuotePay one={one} /> : null}
      {buying && note?.supplierTerms && <section>
        <strong>{supplier.compare}</strong>
        {note.supplierTerms.map(line => <p key={line.id}>{one.lines.find(l => l.id === line.id)?.words}<br />
          {sum(line.price)} · {sum(line.cost)} · {sum(line.profit)}</p>)}
      </section>}
      {review ? <div className="ws-trade-note" role="status">{buying ? review.approved ? supplier.approved : review.result ? supplier.declined : supplier.pending : review.approved ? r.approved : review.result ? r.rejected : r.pending}
        {!review.result && review.can(box.me) ? <div>{asksWhy ? <Field label={r.approveWhy}>{(part) => <Input {...part} required value={low} onChange={(event) => setLow(event.target.value)} />}</Field> : null}<Button variant="outline" onClick={() => decideQuote(box, one.id, false)}>{r.decline}</Button> <Button disabled={asksWhy && low.trim().length < 3} onClick={() => decideQuote(box, one.id, true, low)}>{r.approve}</Button></div> : null}
      </div> : null}
      <QuoteVersions one={one} open={open} onSend={() => { move(one, 'sent') }} />
      {why === undefined ? null : <form className="ws-sale-why" onSubmit={(event) => { event.preventDefault(); if (move(one, 'no', why)) setWhy(undefined) }}><label htmlFor="ws-quote-why"><b>{t.whyNo}</b></label><Input id="ws-quote-why" autoFocus autoComplete="off" value={why} onChange={(event) => setWhy(event.target.value)} /><Button type="submit" variant="outline" className="ws-sale-go">{t.keep}</Button></form>}
      <ThingFoot {...(ran ? { note: t.isOut } : {})}>
        <MoreMenu label={t.more} items={[{ id: 'copy', label: r.copy, onSelect: () => void copy() }, open && { id: 'change', label: t.change, onSelect: () => go('orders', one.id) }, open && stepOf(one) !== 'talk' && { id: 'talk', label: t.talk, onSelect: () => { move(one, 'talk') } }, open && stepOf(one) !== 'no' && { id: 'no', label: t.no, onSelect: () => setWhy('') }, !!one.row && { id: 'page', label: t.page, onSelect: () => go('customers', one.row) }]} />
        <a className={buttonVariants({ variant: 'outline' })} href={to('print', 'order', one.id)}><Printer aria-hidden="true" />{t.print}</a>
        {buying ? review?.approved && <Button onClick={() => go('orders', 'supplier', one.id)}>{supplier.title}</Button> : next ? <Button disabled={next === 'yes' && !!review && !review.approved} onClick={() => (isFilled(one) ? move(one, next) : go('orders', one.id))}>{!isFilled(one) ? t.change : next === 'yes' ? t.n_yes : t.n_sent}</Button> : ran ? <Button onClick={() => box.patch('order', one.id, { quote: { ...one.quote!, until: inDays(14) } })}>{t.n_day}</Button> : !open && one.state !== 'cancelled' ? <Button onClick={() => go('orders', one.id)}>{t.toOrder}</Button> : null}
      </ThingFoot>
    </div>
  )
}
