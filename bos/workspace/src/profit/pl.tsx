// origin: a partner's report, set on the box and drawn in our hand. Profit and loss of a month, a quarter or a year: one figure, the lines it is made of beside
// the time before and the year before, and behind each line the very rows that add up to it.
import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useBox, type Box } from '../base/box.ts'
import { hrefOf } from '../base/links.ts'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { Views } from '../books/views.tsx'
import { useMore } from '../goods/use.ts'
import { Big, CourseY, Pick } from './parts.tsx'
import { asMuchOf, courseOf, yearBefore } from './period.ts'
import { daySays, fill, monthShort, periodIn, periodSays, useSum, useT, type T } from './say.ts'
import { bridgeOf, rowsOf, statementOf, type Line, type Piece } from './statement.ts'
import { UnpaidPay } from './unpaid-pay.tsx'
import { useGoods, usePeriod, usePieces } from './use.ts'

const hrefTo = (box: Box, one: Piece) => (one.of === 'order' ? to('orders', one.id) : one.of === 'bill' ? to('money', one.id) : one.of === 'drawer' ? to('till', 'drawer', one.id) : one.of === 'asset' ? to('profit', 'books', 'things') : one.of === 'prepaid' ? to('profit', 'books', 'prepaid') : one.of === 'row' ? hrefOf(box, { of: 'row', id: one.id }) : to('cash'))
export function useLines() {
  const { pieces, costs, ...rest } = usePieces(), when = usePeriod(), { one, before, today } = when
  const spans = useMemo(() => ({ now: { from: one.from, until: one.until }, was: asMuchOf(before, one, today), ago: asMuchOf(yearBefore(one), one, today) }), [one, before, today]), all = useMemo(() => statementOf(pieces, spans.now, spans.was, spans.ago), [pieces, spans])
  return { pieces, costs, when, spans, all, ...rest }
}
const nameOf = (t: T, line: Line, name: (id: string) => string) => (line.cost ? name(line.cost) : t[`p_${line.part as 'sold'}`])

export function Statement({ path }: { path: string[] }) {
  const t = useT(), sum = useSum(), { pieces, costs, when, all } = useLines(), { one, before } = when, id = path.join(' ')
  if (id) return <Opened id={id} />
  const { lines, spend, now, was, ago } = all, points = courseOf(pieces, one, before, when.today), seen = (list: number[]) => list.map((one, n) => (all.any[n] ? one : undefined)), found = (line: Line) => line.cents || line.was || line.ago
  const row = (line: Line) => (found(line) ? <Row key={line.id} href={to('profit', 'profit', ...line.id.split(' '))} name={nameOf(t, line, costs.name)} all={seen([line.cents, line.was, line.ago])} /> : null)
  return <>
    <Pick when={when}><Views at="profit" /></Pick>
    {!all.any[0] ? <Nothing under scene="reading-room" title={t.emptyProfit} line={when.running ? t.emptyWhy : undefined}><UnpaidPay one={one} today={when.today} /></Nothing> : <>
      <Big name={now.profit < 0 ? t.loss : t.profit} quiet={now.profit >= 0} cents={now.profit} was={was.profit} when={when} line={all.any[2] ? fill(t.atThis, { p: periodSays(yearBefore(one)), v: sum(ago.profit) }) : undefined}>
        <CourseY key={one.id} points={points} label={t.line} names={{ now: periodIn(one, one), before: periodIn(before, one) }} format={sum} sayAt={(day) => (one.is === 'year' ? monthShort(day) : daySays(day))} ticks={(day, n) => (one.is === 'year' ? (n % 2 ? undefined : monthShort(day)) : one.is === 'quarter' ? (day.endsWith('-01') ? monthShort(day) : undefined) : n % 7 ? undefined : daySays(day))} />
      </Big>
      <UnpaidPay one={one} today={when.today} />
      <section className="ws-profit-lines" aria-label={t.title}>
        <Heads names={[t.what1, periodSays(one), ...headsOf(t, when)]} />
        <ul>
          {row(lines.sold)}{row(lines.back)}{row(lines.blind)}{row(lines.cost)}{row(lines.lost)}
          <Row sum name={t.gross} all={seen([now.gross, was.gross, ago.gross])} />
          {spend.map(row)}{row(lines.worn)}{row(lines.parted)}{row(lines.more)}{row(lines.till)}
          <Row sum name={now.profit < 0 ? t.loss : t.profit} all={seen([now.profit, was.profit, ago.profit])} />
        </ul>
      </section>
      <p className="ws-profit-note">{t.how}</p>
    </>}
  </>
}
/** While a month still runs, the ones before are counted to the same day, and say so. */
export const headsOf = (t: ReturnType<typeof useT>, when: ReturnType<typeof useLines>['when']) => [when.before, yearBefore(when.one)].map((each) => (when.running ? `${periodIn(each, when.one)} ${t.sofar}` : periodSays(each)))
export const Heads = ({ names }: { names: string[] }) => <div data-head="" aria-hidden="true">{names.map((one, n) => <span key={n}>{one}</span>)}<span /></div>
export function Row({ href, name, all: [now, ...rest], sum: total }: { href?: string; name: string; all: (number | undefined)[]; sum?: boolean }) {
  const sum = useSum(), inside = <><b>{name}</b><strong data-less={(total && now! < 0) || undefined}>{sum(now!)}</strong>{rest.map((one, n) => <small key={n}>{one === undefined ? '–' : sum(one)}</small>)}{href ? <ChevronRight aria-hidden="true" /> : <span />}</>
  return <li data-sum={total || undefined}>{href ? <a href={href}>{inside}</a> : <div>{inside}</div>}</li>
}

/** A line, opened: what is in it, and every row that adds up to it. */
export function Opened({ id, at = 'profit' }: { id: string; at?: 'profit' | 'costs' }) {
  const t = useT(), box = useBox(), sum = useSum(), goods = useGoods(), { pieces, costs, when, spans, all } = useLines(), line = [...Object.values(all.lines), ...all.spend, ...all.spend.flatMap((one) => one.has)].find((one) => one.id === id), up = id.split(' ').length > 2 ? id.split(' ').slice(0, 2) : []
  const rows = useMemo(() => rowsOf(pieces, spans.now, id), [pieces, spans, id]), { to: most, end } = useMore<HTMLLIElement>(rows.length, id), name = line ? nameOf(t, line, costs.name) : id.split(' ').slice(-1).map(costs.name)[0]!
  const href = (one: string) => (at === 'costs' ? to('profit', 'costs', ...one.split(' ').slice(1)) : to('profit', 'profit', ...one.split(' ').filter(Boolean)))
  // What was paid is said as an amount, not as less than nothing.
  const turn = line && !['sold', 'more', 'till', 'parted'].includes(line.part) ? -1 : 1
  return <>
    <nav className="ws-profit-up" aria-label={t.toProfit}><a href={href(up.join(' '))}><ChevronLeft aria-hidden="true" />{up.length ? costs.name(up[1]!) : at === 'costs' ? t.costs : t.toProfit}</a></nav>
    <Pick when={when} />
    <Big name={name} cents={(line?.cents ?? 0) * turn} was={(line?.was ?? 0) * turn} when={when} spent={turn < 0} />
    {line && line.has.length > 1 ? <section className="ws-profit-lines" aria-label={t.inIt}>
      <Heads names={[t.inIt, periodSays(when.one), ...headsOf(t, when)]} />
      <ul>{line.has.map((one) => <Row key={one.id} href={href(one.id)} name={costs.name(one.cost!)} all={[one.cents, one.was, one.ago].map((each, n) => (all.any[n] ? each * turn : undefined))} />)}</ul>
    </section> : null}
    {rows.length ? <section className="ws-profit-list" data-sales="" aria-label={t.theRows}>
      <div aria-hidden="true"><span>{t.theRows}</span><span>{sum(rows.reduce((n, one) => n + one.cents, 0) * turn)}</span></div>
      <ul>{rows.slice(0, most).map((one, n) => { const said = one.of === 'row' ? goods(one.id)?.name || t.w_row : one.name || t[`w_${one.of}`]; return <li key={one.key} ref={n === most - 1 && most < rows.length ? end : undefined}><a href={hrefTo(box, one)}><span className="ws-profit-name"><b>{said}</b><small>{[daySays(one.day), one.words && one.words !== said ? one.words : line && line.has.length && one.cost ? costs.name(one.cost) : ''].filter(Boolean).join(' · ')}</small></span><span>{sum(one.cents * turn)}</span></a></li> })}</ul>
    </section> : <Nothing under scene="finding-nothing" title={t.noRows} />}
  </>
}

/** Why the profit is not what came into the bank: every step from the one to the other. */
export function Bridge() {
  const t = useT(), sum = useSum(), box = useBox(), all = usePieces(), { today } = usePeriod(), bridge = useMemo(() => bridgeOf(box, all, today), [box, all, today])
  if (!bridge) return <Nothing under scene="road-map" title={t.noOpening} line={t.noOpeningWhy} />
  const lines = [['money', bridge.money], ['owed', bridge.owed], ['stock', bridge.stock], ['things', bridge.things], ['owing', -bridge.owing], ['tax', -bridge.tax], ['aside', -bridge.aside], ['shared', bridge.shared], ['blind', -bridge.blind]] as const
  return <section className="ws-profit-lines" data-two="" aria-label={t.bridge}>
    <ul>{lines.filter(([id, cents]) => cents || id === 'money').map(([id, cents]) => <Row key={id} name={t[`b_${id}`]} all={[cents]} />)}<Row sum name={t.b_profit} all={[bridge.profit]} /></ul>
    <p className="ws-profit-note">{bridge.off ? fill(t.bridgeOff, { v: sum(Math.abs(bridge.off)) }) : t.bridgeSays}</p>
  </section>
}
