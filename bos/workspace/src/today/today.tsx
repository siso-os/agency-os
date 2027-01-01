// origin: siso build, after a partner's screen. The first page of a business that sells: what came in so far as one figure and one line, the four figures beside
// it, then what waits for a yes with the button on the row, the orders of the day, what brings in most, what stands out of line, and one's own tasks.
// Where nothing is sold the figures are the business's own tables: how many members, and how they stand.
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Banknote, ChevronRight, CalendarClock, ClipboardCheck, Clock, Flag, HandCoins, PackageSearch, Plus, Receipt, ShoppingBag, Store } from 'lucide-react'
import { Button, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { minorDigits, useNow } from '@siso-blocks/bos'
import { Rolling } from '../base/art.tsx'
import { asksAgain, asksAre } from '../asks-late.ts'
import * as whole from '../asks.ts'
import type { Box } from '../base/box.ts'
import { useAll, useBox, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { late } from '../base/late.ts'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { Figured, Unread } from '../base/reading.tsx'
import { isWhole } from '../needs.ts'
import { Glyph, TONE } from '../base/glyph.tsx'
import { Head } from '../base/parts.tsx'
import type { Row, Table } from '../base/model.ts'
import { clock, count, dayStart, go, to, when } from '../base/words.ts'
import { timesIn } from '../calendar/times.ts'
import { live } from '../docs/pages.ts'
import { FirstWeek } from '../learn/door.tsx'
import { CustomizeMark } from '../dress/index.ts'
import { useThings } from '../goods/use.ts'
import { Picture } from '../base/picture.tsx'
import { TaskRow, useTaskRows } from '../mine/task-row.tsx'
import { quickAdd } from '../mine/quick.ts'
import { dayOf, heapsOf, workOf, type Work } from '../mine/work.ts'
import { useAsks, useHas, useNeeds, type Ask } from '../modules.tsx'
import { newOrder, useMayOrder } from '../order-rules/door.ts'
import { worthOf } from '../order-rules/order.ts'
import { isOwner } from '../base/line.ts'
import { does, ruleFor, type Hand } from '../rules/hand.ts'
import { useHandWork } from '../rules/use-hand.ts'
import { foremost } from '../tables/card.tsx'
import { dayAt, dayKey, groupsOf, say } from '../fields/api.ts'
import { daysOn } from '../time/hours.ts'
import { useClosed } from '../roles/sees.ts'
import { AskFace } from '../yes/face.tsx'
import { onlyYou } from '../yes/only.ts'
import { useYes } from '../yes/use-yes.ts'
import { SHOWN, agoOf, apart, cameIn, changeOf, daysUntil, eyesOf, ordersNow, owedLate, ownMoney, shelfOf, takingsOf, type Eye, type Overview, type Shown, type Takings } from './board.ts'
import { salesIn, salesOf } from './sales.ts'
import { Course } from './course.tsx'
import { takesOrders } from './is.ts'
import { OwnerMorningCard } from '../shop-jobs/door.tsx'
import { StoppedJobsBanner } from '../home/stopped-jobs.tsx'
import { WAYS, dayMonth, full, hourWords, longDay, short, shortDay, useT, weekday, type Words } from './say.ts'
import '../goods/goods.css'
import './today.css'
import { insteadIn } from '../money/moved.ts'

asksAre(whole)
const Goals = late(() => import('../numbers/here.tsx'))

/** As many rows as are read at a glance; the rest is behind the word at the head of the card. */
const MOST = 7, FEW = 5
const ICON: Record<Eye['id'], ReactNode> = { late: <Clock />, confirm: <ClipboardCheck />, spare: <HandCoins />, owe: <Receipt />, order: <PackageSearch />, date: <CalendarClock />, drawer: <Banknote />, bills: <Receipt />, wrong: <Flag /> }

function Figures({ span, came, owed, shelf, currency }: Pick<Overview, 'came' | 'owed' | 'shelf' | 'currency'> & { span: Shown }) {
  const box = useBox(), has = useHas(), t = useT(), tables = useAll('table')
  // A nought is only said when it was read.
  const kept = { came: useClosed(['order', 'payment'], true), owed: useClosed(['bill', 'order', 'payment'], true) }, since = useQuietSince(), noughtless = (said: string) => { const is = heldBack(said, since); return is.is === 'read' ? said : '—' }
  return <>
        {has('till') || has('money') ? <Figure name={span === 'last' ? t.cameLast : t.came} value={noughtless(short(came.cents, currency))} whole={full(came.cents, currency)} line={came.ways.slice(0, 3).map((one) => `${WAYS[box.one('house', 'house')?.lang ?? 'en'][one.way]} ${short(one.cents, currency)}`).join(' · ') || t.none} href={has('till') ? to('till', 'sales') : to('money')} closed={kept.came} /> : null}
        {has('money') ? <Figure name={t.owed} value={noughtless(short(owed.cents, currency))} whole={full(owed.cents, currency)} line={owed.bills ? `${count(owed.bills, t.bills)} · ${count(owed.who, t.who)}` : since === null ? t.noneLate : ''} loud={owed.cents > 0} href={has('debts') ? to('debts') : to('money')} closed={kept.owed} /> : null}
        {shelf.kinds && has('tables') ? <Figure name={t.out} value={noughtless(String(shelf.none))} line={shelf.order ? `${shelf.order} ${t.low}` : t.kinds} loud={shelf.none > 0} href={to('tables', shelf.table ?? tables.find((one) => one.stock)?.id)} /> : null}
  </>
}

/** While detail is in flight, only these figures can be read. No editable
 * component or local reducer receives an unfinished collection. */
export function OpeningToday({ summary, orders, children }: { summary: Overview | 'soon'; orders: number; children: ReactNode }) {
  return summary === 'soon' ? <OpeningSoon orders={orders}>{children}</OpeningSoon> : <OpeningFigures summary={summary} orders={orders}>{children}</OpeningFigures>
}
/** The figures are still being worked out. No number stands here until it is the right one. */
function OpeningSoon({ orders, children }: { orders: number; children: ReactNode }) {
  const t = useT(), has = useHas(), sells = useSells(), soon = { value: '…', line: t.soon }
  return <div className="ws-sheet ws-today">
    <Head title={t.title} line={longDay(Date.now())} />
    <div className="ws-today-figures" aria-busy="true">
      {orders && sells ? <Figure name={t.sold} {...soon} href={has('profit') ? to('profit') : has('till') ? to('till', 'sales') : to('orders')} /> : null}
      {has('till') || has('money') ? <Figure name={t.came} {...soon} href={has('till') ? to('till', 'sales') : to('money')} /> : null}
      {has('money') ? <Figure name={t.owed} {...soon} href={has('debts') ? to('debts') : to('money')} /> : null}
    </div>
    {children}
  </div>
}
function OpeningFigures({ summary, orders, children }: { summary: Overview; orders: number; children: ReactNode }) {
  const t = useT(), has = useHas(), sells = useSells(), { sales, now, currency, owed, shelf } = summary, sold = orders > 0 || SHOWN.some((one) => sales[one].sold.many > 0 || sales[one].was.many > 0)
  const quiet = !sales.day.sold.many && sales.last.sold.many > 0
  const [span, setSpan] = useState<Shown>(quiet ? 'last' : 'day')
  const badges = summary.badges.filter(one => has(one.page))
  return <div className="ws-sheet ws-today">
    <Head title={t.title} line={longDay(now)} />
    {sold && sells ? <Sold takings={sales[span]} currency={currency} span={span} onSpan={setSpan} now={now} quiet={quiet} /> : null}
    <div className="ws-today-figures"><Figures span={span} came={span === 'last' ? summary.last : summary.came} {...{ owed, shelf, currency }} /></div>
    {children}
    {badges.length ? <Part id="eye" title={t.eye}><ul className="ws-today-eyes">
      {badges.map(one => <li key={one.id}><a href={to(one.page)}><i aria-hidden="true" style={TONE[one.tone ?? 'neutral']}>{ICON[one.id]}</i><b>{count(one.many, t[`e_${one.id}`])}</b><ChevronRight aria-hidden="true" /></a></li>)}
    </ul></Part> : null}
  </div>
}

export default function Today({ first }: { /** The one thing to do now, over everything else (home/first.tsx). */ first?: ReactNode }) {
  const box = useBox(), t = useT(), now = useNow(60_000), today = dayKey(now), currency = ownMoney(box), has = useHas(), [picked, setPicked] = useState<Shown>()
  const orders = useAll('order'), payments = useAll('payment'), bills = useAll('bill'), old = useAll('openingDebt'), ways = useAll('transit'), rows = useAll('row'), tables = useAll('table'), drawers = useAll('drawer'), snags = useAll('snag'), docs = useAll('doc'), sells = useSells()
  const money = orders.length + payments.length + bills.length > 0, own = useMemo(() => (money ? [] : foremost(tables, rows, 4)), [money, tables, rows]), pages = useMemo(() => (money ? [] : live(docs).sort((a, z) => Number(!!z.star) - Number(!!a.star) || z.at - a.at).slice(0, 3)), [money, docs])
  // A day that has sold nothing yet opens on the whole day before it: a nought tells nobody how the shop does.
  const sales = useMemo(() => salesOf(box), [box, orders, bills]), day = useMemo(() => salesIn(sales, currency, now), [sales, currency, now])
  const previous = dayStart(now) - 1
  const last = useMemo(() => !day.sold.many || picked === 'last' ? salesIn(sales, currency, previous) : undefined, [day, picked, sales, currency, previous])
  const quiet = !day.sold.many && !!last?.sold.many, span = picked ?? (quiet ? 'last' : 'day'), till = span === 'last' ? previous : now
  const takings = useMemo(() => span === 'day' ? day : span === 'last' ? last! : salesIn(sales, currency, till, span), [day, last, sales, currency, till, span]), came = useMemo(() => cameIn(payments, currency, till, insteadIn(box)), [box, payments, currency, till])
  // What goes out most is asked of the orders: an invoice names no thing on a shelf.
  const best = useMemo(() => takingsOf(orders, currency, till, span === 'last' ? 'day' : span).best, [orders, currency, till, span])
  const owed = useMemo(() => owedLate(box, currency, today), [box, bills, orders, payments, old, ways, currency, today]), shelf = useMemo(() => shelfOf(box, today), [box, rows, tables, today])
  const eyes = useMemo(() => eyesOf(box, now, shelf), [box, orders, payments, bills, rows, tables, drawers, snags, now, shelf]).filter((one) => has(one.page))
  // What waits without a yes to press (a page to read, somebody in the inbox) stands here too, unless it is said on this page already.
  const asks = useAsks(), told = useMemo(() => { const said = new Set([...eyes.map((one) => one.href), ...workOf(box, box.me, now).map((one) => one.href)]); return asks.filter((one) => !one.yes && !said.has(one.href) && !(one.of === 'problems' && eyes.some((each) => each.id === 'wrong'))) }, [asks, eyes, box, now])
  const since = useQuietSince()
  return (
    <div className="ws-sheet ws-today">
      <Head title={t.title} line={longDay(now)} act={<CustomizeMark />} />
      <StoppedJobsBanner />
      <OwnerMorningCard />
      {first}
      <FirstWeek />
      {sells && sales.length ? <Sold takings={takings} currency={currency} span={span} onSpan={setPicked} now={now} quiet={quiet} /> : null}
      <div className="ws-today-figures" data-own={own.length ? '' : undefined}>
        {own.length ? own.map((one) => <Own key={one.id} table={one} rows={rows.filter((row) => row.table === one.id && !row.bin)} />) : <>
        <Figures {...{ span, came, owed, shelf, currency }} /></>}
      </div>
      <div className="ws-today-board">
        <div>{own.length && !asks.length ? null : <Decide now={now} />}{takesOrders(box) ? <Orders today={today} /> : null}<Tasks now={now} /></div>
        <div>
          {best.length ? <Best best={best} currency={currency} /> : null}
          {own.length && !eyes.length && !told.length ? null : <Part id="eye" title={t.eye}>
            {eyes.length || told.length ? <ul className="ws-today-eyes">
              {eyes.map((one) => { const end = endOf(one, t, currency); return <li key={one.id}><a href={one.href}><i aria-hidden="true" style={TONE[one.tone ?? 'neutral']}>{ICON[one.id]}</i><b>{count(one.many, t[`e_${one.id}`])}</b>{end ? <span data-tone={one.tone}>{end}</span> : null}<ChevronRight aria-hidden="true" /></a></li> })}
              {told.slice(0, 3).map((one) => <li key={one.id}><a href={one.href}><i>{one.icon}</i><b>{one.title}</b><ChevronRight aria-hidden="true" /></a></li>)}
            </ul> : since === null ? <p>{t.calm}</p> : <Unread since={since} />}
          </Part>}
          <ByHand today={today} />
          <Diary now={now} />
          {money || !has('numbers') ? null : <Suspense fallback={null}><Goals in={Part} /></Suspense>}
          {pages.length && has('docs') ? <Part id="pages" title={t.pages}><ul className="ws-today-eyes">{pages.map((one) => <li key={one.id}><a href={to('docs', one.id)}><i><Glyph icon={one.icon} size={18} /></i><b>{one.title}</b><span>{when(one.at)}</span></a></li>)}</ul></Part> : null}
        </div>
      </div>
    </div>
  )
}
const endOf = (one: Eye, t: Words, currency: string) => (one.since ? [one.name, `${t.since} ${shortDay(one.since)}`].filter(Boolean).join(' · ') : one.cents ? short(one.cents, currency) : undefined)

/** Stands still on the first look; its digits roll only when the sum changes while you are looking. */
export function ChangedMoney({ cents, currency, plain }: { cents: number; currency: string; plain: string }) {
  return <Rolling value={cents / 10 ** minorDigits(currency)} format="currency" locale={intlLocale(getLocale())} currency={currency} plain={plain} />
}
/** What was sold is orders and invoices in one sum: for whoever may read both whole, where one of the pages behind it is on. */
function useSells() { const has = useHas(), closed = useClosed(['order', 'bill'], 'money'); return !closed && (has('orders') || has('till') || has('money') || has('profit')) }
/** The one thing to see first: what was sold, how that stands beside the time before, and the way it came there. */
function Sold({ takings: { sold, was, course, others }, currency, span, onSpan, now, quiet }: { takings: Omit<Takings, 'best'>; currency: string; span: Shown; onSpan: (span: Shown) => void; now: number; /** Nothing sold yet today. */ quiet: boolean }) {
  const t = useT(), has = useHas(), change = changeOf(sold.cents, was.cents), hour = new Date(now).getHours(), figure = full(sold.cents, currency)
  const day = span === 'day' || span === 'last'
  const sayAt = (at: string) => (day ? hourWords(Number(at)) : longDay(dayAt(at))), every = span === 'month' ? 7 : day ? 3 : 1
  const ticks = (at: string, n: number) => (day ? (Number(at) % every ? undefined : hourWords(Number(at))) : n % every ? undefined : span === 'week' ? weekday(dayAt(at)) : dayMonth(dayAt(at)))
  return <section className="ws-today-sold" aria-label={t.sold}>
    <header>
      <div className="ws-layers" role="group" aria-label={t.sold}>{SHOWN.map((one) => <button key={one} type="button" aria-pressed={span === one} onClick={() => onSpan(one)}>{t[`s_${one}`]}</button>)}</div>
      <h2 className="sr-only">{t.sold}</h2>
      {has('profit') || has('orders') ? <a href={has('profit') ? to('profit') : to('orders')} title={`${figure}, ${t.basis}`} style={{ '--n': figure.length } as Record<string, number>}><ChangedMoney cents={sold.cents} currency={currency} plain={figure} /></a> : <strong title={figure} style={{ '--n': figure.length } as Record<string, number>}><ChangedMoney cents={sold.cents} currency={currency} plain={figure} /></strong>}
      <p>{change === undefined ? null : <span data-down={change < 0 || undefined}>{change < 0 ? <ArrowDownRight aria-hidden="true" /> : <ArrowUpRight aria-hidden="true" />}{change ? t[`${change < 0 ? 'down' : 'up'}_${span}`].replace('{n}', String(Math.abs(change))) : t.same}</span>}<small>{[sold.many ? count(sold.many, t.sales) : t.noSale, !sold.many && course.at(-1)?.before ? `${t[`b_${span}`]} ${full(course.at(-1)!.before, currency)}` : '', span === 'last' && quiet ? t.noneToday : '', others ? `${count(others, t.sales)} ${t.others}` : '', t.basis].filter(Boolean).join(' · ')}</small></p>
    </header>
    <Course key={`${span}${span === 'day' ? hour : ''}`} points={course} label={t.line} names={{ now: t[`s_${span}`], before: t[`b_${span}`] }} format={(cents) => full(cents, currency)} sayAt={sayAt} ticks={ticks} />
  </section>
}
/** One figure under it: its name, the sum and one line about it. All of it opens where it is dealt with. */
function Figure({ name, value, whole, line, href, loud, closed }: { name: string; value: string; whole?: string; line: string; href: string; /** Something is wrong with it. */ loud?: boolean; closed?: ReturnType<typeof useClosed> }) {
  if (closed) return closed.with ? <span data-closed=""><span>{name}</span><small><Figured of={closed} say={() => null} /></small></span> : null
  return <a href={href} data-loud={loud || undefined}><span>{name}</span><b title={whole}>{value}</b><small title={line}>{line}</small></a>
}
/** One of the business's own tables as a figure: how many there are, and how the most of them stand. */
function Own({ table, rows }: { table: Table; rows: Row[] }) {
  const box = useBox(), field = table.fields.find((one) => one.type === 'choice'), most = groupsOf(box, table, field, rows, '', false).filter((one) => one.choice && one.rows.length).sort((a, z) => z.rows.length - a.rows.length).slice(0, 2)
  return <Figure name={table.name} value={String(rows.length)} line={most.map((one) => `${one.rows.length} ${one.choice!.label.toLowerCase()}`).join(' · ')} href={to('tables', table.id)} />
}
/** A part of the page: its name and how many, its one way out at the end, its rows. */
function Part({ id, title, many, out, children }: { id: string; title: string; many?: number; out?: ReactNode; children: ReactNode }) {
  return <section className="ws-today-part" aria-labelledby={`ws-today-${id}`}><header><h2 id={`ws-today-${id}`}>{title}</h2>{many ? <span>{many}</span> : null}{out}</header>{children}</section>
}

function Best({ best, currency }: { best: Takings['best']; currency: string }) {
  const t = useT(), things = useThings(), of = useMemo(() => new Map(things.map((one) => [one.id, one])), [things]), list = best.flatMap((one) => { const thing = of.get(one.id); return thing ? [{ ...one, thing }] : [] }).slice(0, FEW), top = list[0]?.cents || 1
  return list.length ? <Part id="best" title={t.best}><ol className="ws-today-best">{list.map(({ id, many, cents, thing }, n) => <li key={id}><a href={to('tables', thing.table.id, 'row', id)}><Picture src={thing.pictures[0]} soon={n < 5} /><b>{thing.name}</b><small>{many} {t.pieces}</small><strong>{short(cents, currency)}</strong><i aria-hidden="true"><i style={{ inlineSize: `${Math.max(3, (cents / top) * 100)}%` }} /></i></a></li>)}</ol></Part> : null
}

function Decide({ now }: { now: number }) {
  const t = useT(), box = useBox(), every = useAsks(), asks = useMemo(() => every.filter((one) => one.yes), [every]), people = usePeople(), sayYes = useYes(), has = useHas()
  const needs = useNeeds(), since = useQuietSince(), whole = isWhole(needs, since), ago = (at: number) => { const { n, of } = agoOf(at, now); return n ? count(n, t[of]) : t.now }
  // For an owner: first what nobody else can answer, the oldest on top and with why; then the rest.
  const lang = box.one('house', 'house')?.lang ?? 'en', mine = useMemo(() => onlyYou(box, asks, lang), [box, asks, lang]), only = new Set(mine.map((one) => one.id)), rest = asks.filter((one) => !only.has(one.id))
  const list = (all: (Ask & { why?: string })[], most: number) => <ul className="ws-today-yes">{all.slice(0, most).map((one) => { const { title, sum, line: more } = apart(box, one), by = one.by && one.by !== box.me && !one.why?.includes(called(people.get(one.by)) || '\n') ? people.get(one.by)?.name : undefined, line = [one.why, more, by].filter(Boolean).join(' · '); return (
      <li key={one.id}>
        <a href={one.href} title={title}><AskFace id={one.id} href={one.href} by={one.by} /><b>{title}</b>{sum ? <strong>{sum}</strong> : <i />}<span>{line}</span><time dateTime={new Date(one.at).toISOString()}>{ago(one.at)}</time></a>
        <Button size="sm" variant="outline" aria-label={`${one.yes!.label}: ${one.title}`} onClick={() => { const deed = box.one('deed', one.id); if (deed) sayYes(deed); else one.yes!.run() }}>{one.yes!.label}</Button>
      </li>) })}</ul>
  const all = has('yes') ? <a href={to('yes')}>{t.all}<ChevronRight aria-hidden="true" /></a> : null
  return <>
    {mine.length ? <Part id="only" title={t.only} many={mine.length} out={all}>{list(mine, MOST)}</Part> : null}
    {rest.length || !mine.length ? <Part id="yes" title={t.waits} many={rest.length} out={rest.length && !mine.length ? all : null}>{rest.length ? list(rest, mine.length ? FEW : MOST) : whole ? <p>{t.clear}</p> : <Unread since={since} onAgain={asksAgain} />}</Part> : null}
  </>
}
/** What people did again and again by hand these seven days, for an owner, with the rule that would do it. */
function ByHand({ today }: { today: string }) {
  const t = useT(), box = useBox(), me = useMe(), rules = useAll('rule'), has = useHas(), work = useHandWork(isOwner(me) && has('rules'))
  // What a rule is there for already is no question any more, on or off.
  const all = (work?.all ?? []).filter((one) => !rules.some((rule) => does(one, rule))).slice(0, 3)
  if (!all.length) return null
  const make = (one: Hand) => go('rules', box.put('rule', ruleFor(one, me.id, Date.now(), today)).id)
  return <Part id="hand" title={t.hands}><ul className="ws-today-hand">{all.map((one) => { const { title, where } = handSays(box, one, t); return (
    <li key={title + where}><b title={title}>{title}</b><span>{[count(one.presses, t.times), where].filter(Boolean).join(' · ')}</span><Button size="sm" variant="ghost" aria-label={`${t.rule}: ${title}`} onClick={() => make(one)}>{t.rule}</Button></li>) })}</ul></Part>
}
const handSays = (box: Box, one: Hand, t: Words): { title: string; where: string } => {
  if (one.is === 'say') return { title: `“${one.words}”`, where: box.one('room', one.room)?.name ?? '' }
  if (one.is === 'write') return { title: `“${one.words}”`, where: t.toCustomers }
  const table = box.one('table', one.table), field = one.is === 'set' ? table?.fields.find((each) => each.id === one.field) : undefined
  if (one.is === 'add') return { title: `${t.added} “${one.words}”`, where: table?.name ?? '' }
  return { title: table && field ? `${field.name}: ${say(box, table, { id: '', table: table.id, order: 0, by: '', at: 0, made: 0, values: { [field.id]: one.value } }, field)}` : '', where: table?.name ?? '' }
}

function Orders({ today }: { today: string }) {
  const t = useT(), box = useBox(), asks = useAsks(), orders = useAll('order'), payments = useAll('payment'), has = useHas(), may = useMayOrder()
  const list = useMemo(() => ordersNow(box, today, new Set(asks.map((one) => one.href))), [box, orders, payments, today, asks])
  if (!has('orders')) return null
  // Before the first order the card says how one begins; afterwards it is there only while something is to be done.
  if (!orders.length) return !may ? null : <Part id="orders" title={t.todo}><p>{t.begin}</p><div className="ws-today-begin"><Button variant="outline" onClick={() => go('orders', box.put('order', newOrder(box)).id)}><ShoppingBag aria-hidden="true" />{t.newOrder}</Button>{has('till') ? <Button variant="outline" render={<a href={to('till')} />} nativeButton={false}><Store aria-hidden="true" />{t.toTill}</Button> : null}</div></Part>
  if (!list.length) return null
  return <Part id="orders" title={t.todo} many={list.length} out={<a href={to('orders')}>{t.allOrders}</a>}>
    <ul className="ws-today-orders">{list.slice(0, FEW).map(({ order, need }) => { const late = daysUntil(order.day!, today); return (
      <li key={order.id}><a href={to('orders', order.id)}><b>{order.who || order.number}</b><small>{order.lines.map((one) => one.words).filter(Boolean).join(', ')}</small><span data-late={late < 0 || undefined}>{late < 0 ? t.late.replace('{n}', count(-late, t.d)) : [need === 'confirm' ? t.confirm : need === 'make' ? t.make : t.hand, order.time].filter(Boolean).join(' · ')}</span><em>{full(worthOf(order), order.currency)}</em></a></li>) })}</ul>
  </Part>
}

function Tasks({ now }: { now: number }) {
  const t = useT(), has = useHas(), box = useBox(), me = useMe(), rows = useAll('row'), docs = useAll('doc'), rounds = useAll('round'), today = dayKey(now), { show } = useTaskRows()
  const { list, many } = useMemo(() => { const heaps = heapsOf(workOf(box, me.id, now), today, me.sort, me.dayPlan), all = (['today', 'late', 'week', 'later', 'none'] as const).flatMap((one) => heaps.get(one) ?? []); return { list: all.slice(0, FEW), many: all.length } }, [box, me, rows, docs, rounds, today])
  const says = (one: Work) => { const day = dayOf(one); if (!day) return ''; const n = daysUntil(day, today); return n < 0 ? t.late.replace('{n}', count(-n, t.d)) : n === 0 ? t.today : n === 1 ? t.tomorrow : n < 7 ? t.in.replace('{n}', count(n, t.d)) : shortDay(dayAt(day)) }
  const shown = show(list)
  return <Part id="mine" title={t.mine} many={many} out={<button type="button" onClick={quickAdd}><Plus aria-hidden="true" />{t.task}</button>}>
    {shown.length ? <ul className="ws-today-tasks">{shown.map(props => {
      const { one, leaving } = props, day = dayOf(one)
      return <li key={one.key} data-task-leaving={leaving || undefined} inert={leaving} data-when={!day ? undefined : day < today ? 'late' : day === today ? 'today' : undefined}>
        <TaskRow {...props}><a href={one.href} title={one.title}><b><span className="ws-task-name">{one.title}</span></b><span>{says(one)}</span></a></TaskRow>
      </li>
    })}</ul> : <p>{t.noTask}</p>}
    {many > list.length && has('day') ? <a className="ws-today-more" href={to('day')}>{t.more} ({many})</a> : null}
  </Part>
}

/** What is still to come in one's own calendar today. Nothing in it: no card. */
function Diary({ now }: { now: number }) {
  const t = useT(), has = useHas(), box = useBox(), me = useMe(); useAll('day')
  const list = timesIn(box, dayStart(now), daysOn(dayStart(now), 1)).filter((one) => one.people.includes(me.id) && one.says?.[me.id] !== 'no' && (one.all || one.end > now)).sort((a, z) => Number(!!z.all) - Number(!!a.all) || a.start - z.start)
  if (!list.length) return null
  return <Part id="diary" title={t.diary} out={has('calendar') ? <a href={to('calendar')}>{t.calendar}</a> : undefined}><ul className="ws-today-tasks">{list.slice(0, FEW).map((one) => { const body = <><b>{one.title}</b><span>{one.all ? t.allDay : clock(one.start)}</span></>; return <li key={one.id}>{has('calendar') ? <a href={to('calendar', one.id)} title={one.title}>{body}</a> : <div title={one.title}>{body}</div>}</li> })}</ul></Part>
}
