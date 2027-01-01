// origin: siso build. Every invoice and every bill, in one list like the other places have: what is on its way to us as one figure, half a year of in and
// out beside it, and under it what is open, the late ones first. Which way the money goes, and what is late or a draft, stand behind "Filter".
import { ChevronRight, Users } from 'lucide-react'
import { type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Button, SearchInput, StateNotice, dateFormat, formatNumber, getLocale, intlLocale, numberFormat } from '@siso-blocks/bos/ui'
import { BarsPlot, useNow } from '@siso-blocks/bos'
import { DataTable, FilterGroup, FilterMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { useHas } from '../modules.tsx'
import { comingOf, weekEnds, type ComingPiece } from '../debts/owed.ts'
import { fold } from '../base/fold.ts'
import { PAGE_SIZE, pageControls, Top, Two } from '../base/list.tsx'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { Figured, Unread } from '../base/reading.tsx'
import { useClosed } from '../roles/sees.ts'
import type { Bill } from '../base/model.ts'
import { gather, go, to } from '../base/words.ts'
import { Views } from '../base/views.tsx'
import { parseIsoDate, parseEnum, readHashQuery, writeHashQuery } from '../base/url-state.ts'
import { backsBy } from '../buying/back.ts'
import { asksBy, owedOn } from '../buying/owed.ts'
import { onBill, viewTill, type Till } from '../order-rules/pay.ts'
import { dayAt, dayKey, dayWords } from '../fields/api.ts'
import { money } from '../fields/values.ts'
import { add, billKnown, hiddenAmount, knownSays, unpriced, type Known } from '../proof/known.ts'
import { askedFrom, settledOf, shownIn } from '../proof/papers.ts'
import { reasonSays } from '../proof/reasons.ts'
import { useT as useProof } from '../proof/say.ts'
import { NumberBand, numberAt, type NumberSelection } from '@siso-blocks/bos/ui'
import { ClaySpot } from '../base/art.tsx'
import { pictureAtSize } from '../sample/common/pictures.ts'
import { usePicture } from '../files/use-kept.ts'
import { usePictures } from '../orders/things.tsx'
import { DUE_PARTS, receivable } from './receivable.ts'
import { useT } from './say.ts'
import { cashMonthsFor } from './cash-months.ts'
import { daysLate, minor, open } from './sums.ts'

/** What was struck out stands under its own name, and is not among all of them. */
const SHOWS = { open, paid: (one: Bill) => one.state === 'paid', all: (one: Bill) => one.state !== 'void', void: (one: Bill) => one.state === 'void' } as const
type Show = keyof typeof SHOWS
const HEAPS = ['late', 'soon', 'later', 'draft'] as const
type Heap = (typeof HEAPS)[number]
type Proof = 'missing' | 'back'

const figures = new WeakMap<Till, { known: (one: Bill) => Known; covered: (one: Bill) => boolean }>()
function figuresFor(till: Till) {
  const previous = figures.get(till)
  if (previous) return previous
  const amounts = new WeakMap<Bill, Known>()
  // Its money is here, and only another invoice of the same order still waits: it reads as paid.
  const covered = (one: Bill) => one.way === 'in' && open(one) && onBill(till, one).paid
  const known = (one: Bill) => {
    const had = amounts.get(one)
    if (had) return had
    const all = billKnown(one)
    const value = one.way === 'in' && open(one) && !covered(one) ? { ...all, cents: Math.min(all.cents, onBill(till, one).left) } : all
    amounts.set(one, value)
    return value
  }
  figures.set(till, { known, covered })
  return figures.get(till)!
}

export function Bills() {
  const t = useT(), closed = useClosed(['order', 'bill', 'payment', 'openingDebt'], true)
  if (closed) return <section className="ws-money-view">
    <h1 className="sr-only">{t.money}</h1>
    <Top figure="—" says={<>{t.coming} · <Figured of={closed} say={() => null} /></>} />
  </section>
  return <OpenBills />
}

function OpenBills() {
  const box = useBox(), t = useT(), proof = (useAll('odd'), useProof()), written = useAll('entry'), house = useHouse(), bills = useAll('bill'), orders = useAll('order'), entries = useAll('payment'), olds = useAll('openingDebt'), ways = useAll('transit'), buys = useAll('buy'), drawers = useAll('drawer'), moved = useAll('transfer'), now = useNow(60_000), today = dayKey(now), week = weekEnds(today), lang = intlLocale(getLocale())
  const hidden = bills.some(one => one.amountHidden)
  const urlInit = useMemo(() => readHashQuery(), [])
  const [asked, setAsked] = useState(() => urlInit.get('q') ?? '')
  const [wants, setShow] = useState<Show | undefined>(() => { const s = urlInit.get('show'); return s && s in SHOWS ? (s as Show) : undefined })
  const [way, setWay] = useState(() => parseEnum(urlInit.get('way'), ['', 'in', 'out'] as const, ''))
  const [heap, setHeap] = useState<Heap | ''>(() => parseEnum(urlInit.get('heap'), ['', ...HEAPS] as const, ''))
  const [paper, setPaper] = useState<Proof | ''>(() => parseEnum(urlInit.get('paper'), ['', 'missing', 'back'] as const, ''))
  const filters = useMemo(() => ({ q: asked.trim(), show: wants ?? '', way, heap, paper }), [asked, wants, way, heap, paper])
  // What is still missing of an invoice: a deposit that came in is not on its way any more.
  const till = viewTill(box), figures = figuresFor(till), month = today.slice(0, 7)
  // The very months of the Cash page, and as soon as anything in its book changes.
  const cash = useMemo(() => cashMonthsFor(box, box.me, house.currency, dayAt(`${month}-01`)), [box, house, bills, orders, entries, written, buys, olds, drawers, moved, month])
  const { known, covered } = figures, waits = (one: Bill) => open(one) && !covered(one), isLate = (one: Bill) => waits(one) && one.due < today, shows: Record<Show, (one: Bill) => boolean> = { ...SHOWS, open: waits, paid: (one) => SHOWS.paid(one) || covered(one) }, missing = (one: Bill) => known(one).cents, all = (list: Bill[]) => add(list.map(known)), sum = (list: Bill[]) => all(list).cents, said = (cents: number, currency = house.currency) => minor(cents, currency, currency === house.currency, true), says = (what: Known, currency = house.currency) => { const base = knownSays(what, currency, house.lang, currency === house.currency), exact = said(what.cents, currency); return { ...base, text: what.missing ? (what.cents > 0 ? `${house.lang === 'vi' ? 'ít nhất' : 'at least'} ${exact}` : base.text) : exact } }
  const coming = bills.filter((one) => one.way === 'in' && waits(one)), own = coming.filter((one) => one.currency === house.currency), owed = bills.filter((one) => one.way === 'out' && open(one) && one.currency === house.currency).sort((a, z) => a.due.localeCompare(z.due)), others = [...gather(coming.filter((one) => one.currency !== house.currency), (one) => one.currency)]
  // Goods that came in are owed for before anybody asks for the money, so Buying and this page say the same.
  const asks = asksBy(bills), backs = backsBy(box), unasked = buys.reduce((n, one) => { if (one.holdKind || one.currency !== house.currency) return n; const on = owedOn(one, asks.get(one.id), today, backs.get(one.id)); return n + Math.max(0, on.owes - on.waits) }, 0), toPay = sum(owed) + unasked, blank = all(owed).missing + buys.reduce((n, one) => (!one.holdKind && one.state === 'in' && one.currency === house.currency ? n + unpriced(one) : n), 0)
  // Paid, and nobody can say with a paper what for; and what was turned back, with why.
  const from = askedFrom(box, today), shown = shownIn(box), lacks = new Map(bills.flatMap((one) => { if (one.amountHidden || one.state === 'draft' || one.state === 'void' || (one.paid ?? today) < from) return []; const had = settledOf(box, one, shown, till); return had.missing ? [[one.id, had.cents] as const] : [] })), lost = bills.reduce((n, one) => n + (one.currency === house.currency ? lacks.get(one.id) ?? 0 : 0), 0)
  const turned = new Map([...entries.flatMap((one) => (one.turns && one.bill ? [[one.bill, one.why] as const] : [])), ...bills.flatMap((one) => (one.turns ? [[one.turns, reasonSays(house, one.reason)] as const, [one.id, reasonSays(house, one.reason)] as const] : one.undone?.length ? [[one.id, one.undone.at(-1)!.why] as const] : []))]), proofs = { missing: lacks, back: turned }
  // What customers owe, old debts too, and what of it was sent already: the same sums as on Customers, on "Who owes" and on Home.
  const customerOwed = useMemo(() => comingOf(box, house.currency, today, week, till), [box, bills, orders, entries, olds, ways, house.currency, today, week])
  const total: Known = { cents: customerOwed.total, missing: all(own).missing }
  const series = useMemo(() => { const up = (word: string) => word.charAt(0).toLocaleUpperCase(lang) + word.slice(1); return receivable(customerOwed, { late: t.lates, soon: up(t.soon), later: up(t.later), undated: up(t.undated), sent: up(t.sent) }) }, [customerOwed, t, lang])
  const quiet = useQuietSince(), down = heldBack(says(total).text, quiet).is === 'unread'
  const heapOf = (one: Bill): Heap | '' => (one.state === 'draft' ? 'draft' : !waits(one) ? '' : isLate(one) ? 'late' : one.due <= week ? 'soon' : 'later'), names: Record<Heap, string> = { late: t.lates, soon: t.soon, later: t.later, draft: t.drafts }
  const rank = (one: Bill) => (isLate(one) ? 0 : waits(one) ? 1 : one.state === 'draft' ? 2 : 3), q = fold(asked).trim(), show = wants ?? (bills.some(waits) ? 'open' : 'all')
  const found = bills.filter((one) => (!q || fold(`${one.who} ${one.number} ${one.heap ?? ''} ${one.lines.map((line) => line.words).join(' ')}`).includes(q)) && (!way || one.way === way) && (!heap || heapOf(one) === heap) && (!paper || proofs[paper].has(one.id)))
  const rows = found.filter((one) => shows[show](one) || (paper === 'back' && show === 'all')).sort((a, z) => rank(a) - rank(z) || (rank(a) < 2 ? a.due.localeCompare(z.due) : z.sent.localeCompare(a.sent))), clear = () => { setWay(''); setHeap(''); setPaper('') }, onProof = (to: Proof | '') => { setPaper(to); if (to) { setHeap(''); setShow('all') } }
  const available = !down && !hidden && !total.missing
  const when = (one: Bill) => { const late = isLate(one), here = covered(one); return (
    <span className={paper === 'missing' ? 'text-warn' : late ? 'text-crit' : one.state === 'sent' && !here ? undefined : 'text-muted-foreground'}>{paper === 'missing' ? `${one.paid ? `${dayWords(one.paid)} · ` : ''}${proof.missing}` : paper ? turned.get(one.id) || proof.back : one.state === 'paid' ? `${t.paid} ${dayWords(one.paid)}` : here ? t.paid : late ? `${numberFormat(lang, { style: 'unit', unit: 'day', unitDisplay: 'long' }).format(daysLate(one, today))} ${t.days}` : one.state === 'sent' ? `${t.due} ${one.due === today ? t.today : dayWords(one.due)}` : t[one.state as 'draft' | 'void']}</span>) }
  const columns: DeskColumn<Bill>[] = [
    { id: 'who', header: t.who, value: (one) => one.who, cell: (one) => <Two who={one.who} {...(one.who && one.who === one.heap ? { mark: <Users /> } : {})} top={one.who || t.nobody} under={[...new Set([one.number, ...(one.lines[0]?.words || one.heap || '').split(' · ')])].filter(Boolean).slice(0, 3).join(' · ')} /> },
    { id: 'when', header: t.when, sortable: true, phone: 'sub', value: (one) => (one.state === 'paid' ? one.paid ?? one.sent : one.due), cell: when },
    { id: 'in', header: t.in, numeric: true, sortable: true, phone: 'end', value: (one) => (one.way === 'in' ? missing(one) : null), cell: (one) => (one.way === 'in' ? <b className="ws-money-sum tabular-nums" title={says(known(one), one.currency).why}>{says(known(one), one.currency).text}</b> : null) },
    { id: 'out', header: t.out, numeric: true, sortable: true, phone: 'end', value: (one) => (one.way === 'out' && !one.amountHidden ? missing(one) : null), cell: (one) => (one.amountHidden ? hiddenAmount(house.lang) : one.way === 'out' ? <span className="ws-money-sum tabular-nums" title={says(known(one), one.currency).why}>−{says(known(one), one.currency).text}</span> : null) },
  ]
  const facts = toPay || lost ? <>{toPay ? <><b title={says({ cents: 0, missing: blank }).why}>{says({ cents: toPay, missing: blank }).text}</b> {t.pay}</> : null}
          {owed[0] ? <a className="ws-money-fact" data-fact="due" href={to('money', owed[0].id)}><span>{isLate(owed[0]) ? t.oldest : t.next}</span> · {owed[0].who || t.nobody} · <span className="ws-money-due">{owed[0].due === today ? t.today : dayWords(owed[0].due)}</span></a> : null}
          {lost ? <button type="button" className="ws-money-fact" data-fact="receipts" onClick={() => { setAsked(''); setWay(''); onProof('missing') }}><span>{proof.lacks}</span> · <b>{said(lost)}</b></button> : null}</> : undefined
  const cashFlow = hidden ? <p className="ws-none">{house.lang === 'vi' ? 'Tổng không bao gồm các khoản được ẩn.' : 'Totals exclude hidden amounts.'}</p> : <BarsPlot label={t.chart} rows={cash ?? []} x="month" height={150} scale={(value) => (value === 0 ? money(0, house.currency, true) : numberFormat(lang, { style: 'currency', currency: house.currency, currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 1 }).format(value))} series={[{ key: 'in', label: t.came }, { key: 'out', label: t.went, colour: 'var(--sys-ink-faint)' }]} sayX={(month) => dateFormat(lang, { month: 'short' }).format(new Date(`${month}-15T12:00`))} format={(value) => money(value, house.currency, true, true)} short={(value) => numberFormat(lang, { notation: 'compact' }).format(value)} />
  return (
    <section className="ws-money-view">
      <h1 className="sr-only">{t.money}</h1>
      <Receivables available={available} series={series} today={today} filters={filters} urlInit={urlInit} fallback={<Top figure={down ? '—' : says(total).text} says={down ? <>{t.coming} <Unread since={quiet} /></> : <>{t.coming}{others.map(([currency, many]) => `, ${t.others} ${says(all(many), currency).text}`)}{total.missing ? ` · ${says(total).why}` : null}</>} line={facts}>{cashFlow}</Top>} facts={<>
        {others.map(([currency, many]) => <p key={currency}>{t.others} {says(all(many), currency).text}</p>)}
        {facts ? <p>{facts}</p> : null}
        <details><summary><ChevronRight aria-hidden="true" size={16} />{t.chart}</summary>{cashFlow}</details>
      </>}>
      <div className="dk-tools ws-work-line" role="group" aria-label={t.find}>
        {/* A search looks through all of it. */}
        <SearchInput value={asked} onValueChange={(next) => { if (!q && next.trim()) setShow('all'); setAsked(next) }} label={t.find} placeholder={t.findHint} />
        <div className="ws-work-slide"><Views label={t.find} value={show} onValueChange={(to) => { setShow(to as Show); if (to === 'paid') setHeap('') }} options={(['open', 'paid', 'all', 'void'] as const).filter((value) => value !== 'void' || bills.some(SHOWS.void)).map((value) => ({ value, label: `${t[value]} ${formatNumber(found.filter(shows[value]).length)}` }))} /></div>
        <FilterMenu count={Number(!!way) + Number(!!heap) + Number(!!paper)} onClear={clear}>
          <FilterGroup name={t.ways} options={(['in', 'out'] as const).map((value) => ({ value, label: t[value], count: bills.filter((one) => one.way === value && shows[show](one)).length }))} value={way} onValueChange={(value) => setWay(value as typeof way)} />
          <FilterGroup name={t.when} options={HEAPS.map((value) => ({ value, label: names[value], count: bills.filter((one) => heapOf(one) === value && (!way || one.way === way)).length }))} value={heap} onValueChange={(to) => { setHeap(to as Heap | ''); if (to) setPaper(''); if (to) setShow(to === 'draft' ? 'all' : 'open') }} />
          {lacks.size || turned.size ? <FilterGroup name={proof.papers} options={(['missing', 'back'] as const).map((value) => ({ value, label: value === 'missing' ? proof.lacks : proof[value], count: proofs[value].size }))} value={paper} onValueChange={(to) => onProof(to as Proof | '')} /> : null}
        </FilterMenu>
      </div>
      {rows.length ? <DataTable<Bill> key={JSON.stringify([q, show, way, heap, paper])} pageSize={PAGE_SIZE} pageControls={pageControls} label={t.bills} columns={columns} openIn="who" rows={rows} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" state="ready" onOpen={(one) => go('money', one.id)} />
        : <StateNotice kind="no-results" title={t.none} action={<Button variant="outline" size="sm" onClick={() => { setAsked(''); clear(); setShow('all') }}>{t.clear}</Button>} />}
      </Receivables>
    </section>
  )
}

/** Keep the expensive invoice totals and controls outside the drag, and defer the table independently. */
function Receivables({ series, today, available, filters, urlInit, fallback, facts, children }: {
  series: ReturnType<typeof receivable>; today: string; available: boolean; filters: Record<string, string>
  urlInit: URLSearchParams; fallback: ReactNode; facts: ReactNode; children: ReactNode
}) {
  const house = useHouse(), t = useT(), said = (n: number) => minor(n, house.currency, true, true)
  const has = useHas()
  const [asked, select] = useState<NumberSelection>(() => {
    const day = parseIsoDate(urlInit.get('due')), part = parseEnum(urlInit.get('part'), ['', ...DUE_PARTS] as const, '')
    return { ...(day && { day }), ...(part && { part }) }
  })
  // A part that holds nothing any more, such as money that has come since, is no part to stand in.
  const selection = useMemo(() => (asked.part && !series.parts.some((one) => one.id === asked.part) ? { ...(asked.day && { day: asked.day }) } : asked), [asked, series])
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    writeHashQuery({ ...filters, part: selection.part ?? '', due: selection.day ?? '' })
  }, [filters, selection])
  const selected = useMemo(() => available && (selection.day || selection.part) ? numberAt(series, selection).rows : undefined, [available, series, selection])
  const deferred = useDeferredValue(selected), picked = available ? deferred : undefined
  const pictures = usePictures()
  const picture = usePicture(selection.day && selected ? selected.map(one => pictures(one.pot.order?.lines[0]?.stock)).find(Boolean) : undefined)
  const dueColumns: DeskColumn<ComingPiece>[] = [
    { id: 'who', header: t.who, value: one => one.who, cell: one => <Two who={one.who} top={one.who || t.nobody} under={[one.number, one.pot.order?.lines[0]?.words].filter(Boolean).join(' · ')} /> },
    { id: 'when', header: t.when, phone: 'sub', sortable: true, value: one => one.due ?? null, cell: one => <span className={one.late ? 'text-crit' : one.due ? undefined : 'text-muted-foreground'}>{one.due ? dayWords(one.due) : t.undated}</span> },
    { id: 'in', header: t.in, numeric: true, sortable: true, phone: 'end', value: one => one.owes, cell: one => <b className="ws-money-sum">{said(one.owes)}</b> },
  ]
  return <>
      {available ? <section className="ws-top ws-money-number">
        <NumberBand today={today} series={series} selection={selection} onSelect={select} label={t.in} axis={house.lang === 'vi' ? 'Theo hạn thu' : 'By due date'}
          format={said} date={dayWords} count={n => house.lang === 'vi' ? `${formatNumber(n)} khoản phải thu` : `${formatNumber(n)} payment${n === 1 ? '' : 's'} due`}
          art={<ClaySpot name="wallet-coins" size={120} />} picture={picture ? pictureAtSize(picture, 320) ?? picture : picture} />
        {!picked ? facts : null}
      </section> : fallback}
      {picked ? <>
        {picked.length ? <DataTable<ComingPiece> pageSize={PAGE_SIZE} pageControls={pageControls} label={t.in} columns={dueColumns} openIn="who" rows={picked} rowKey={one => [one.in, one.of, one.id, one.part].join(':')} columnFilters={false} maxHeight="none" state="ready" onOpen={one => { if (one.of !== 'opening') go(one.of === 'bill' ? 'money' : 'orders', one.id); else if (has('debts')) go('debts', `${one.key}|${house.currency}`) }} /> : <StateNotice kind="no-results" title={t.none} />}
      </> : <>
        {children}
      </>}
  </>
}
