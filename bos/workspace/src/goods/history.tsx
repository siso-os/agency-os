// origin: a partner's price history, its rules taken over and drawn in our own hand. On the page of a product: its price and its cost as two lines that
// stay level between changes, and under them each change with who or what made it.
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, CalendarClock, Minus } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { to, when } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { Piece } from '../store/life.tsx'
import { fill } from '../store/words.ts'
import { usePast } from '../tables/use-past.ts'
import { lineOf, turnsOf, type Point, type Turn } from './history.ts'
import { useHistoryT } from './history-words.ts'
import type { Thing } from './list.ts'
import './history.css'

const FEW = 5, WIDE = 600, HIGH = 120
/** A line that goes level and then up or down, in a drawing `WIDE` by `HIGH`. */
const pathOf = (line: Point[], from: number, until: number, top: number) => { const x = (at: number) => Math.round(((at - from) / Math.max(1, until - from)) * WIDE * 10) / 10, y = (cents: number) => Math.round((HIGH - 6 - (cents / Math.max(1, top)) * (HIGH - 16)) * 10) / 10; return line.map((one, n) => (n ? `H${x(one.at)}V${y(one.cents)}` : `M${x(one.at)} ${y(one.cents)}`)).join('') }

export function History({ one }: { one: Thing }) {
  const box = useBox(), t = useHistoryT(), house = useHouse(), people = usePeople(), changes = usePast(one.row), batches = useAll('batch'), trips = useAll('trip'), [all, setAll] = useState(false)
  const turns = useMemo(() => turnsOf(box, one, changes ?? []), [box, one, changes, batches, trips]); if (turns.length < 2 && !turns.some((turn) => turn.how !== 'first')) return null
  const says = (cents: number) => minor(cents, one.currency, one.currency === house.currency, true), now = Date.now(), price = lineOf(turns, 'price', now, one.price), cost = lineOf(turns, 'cost', now, undefined), lines = [price, cost].filter((line) => line.length > 1), from = Math.min(...lines.map((line) => line[0]!.at)), top = Math.max(...lines.flatMap((line) => line.map((each) => each.cents))) * 1.05
  const name = (turn: Turn) => (turn.what === 'cost' ? t.cost : turn.what === 'price' ? t.price : one.prices.find((each) => each.id === turn.what)?.name ?? t.price), who = (id: string) => called(people.get(id))
  const why = (turn: Turn) => (turn.how === 'file' ? fill(t.file, { w: turn.words ?? '' }) : turn.how === 'rule' ? fill(t.rule, { w: turn.words ?? '' }) : turn.how === 'bought' ? (turn.words ? fill(t.bought, { w: turn.words }) : t.boughtIt) : turn.how === 'after' ? [t.after, turn.words].filter(Boolean).join(': ') : turn.how === 'first' ? t.first : turn.how === 'days' ? [turn.words, fill(turn.off ? t.ended : t.days, { d: when(turn.until! - 1) })].filter(Boolean).join(', ') : turn.words ?? '')
  return (
    <Piece title={t.title} aside={turns.length > FEW && !all ? <button type="button" onClick={() => setAll(true)}>{fill(t.all, { n: formatNumber(turns.length) })}</button> : undefined}>
      {lines.length && now - from > 86_400_000 ? <figure className="gh-chart">
        <svg viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" role="img" aria-label={t.graph}>{cost.length > 1 ? <path d={pathOf(cost, from, now, top)} data-cost="" /> : null}{price.length > 1 ? <path d={pathOf(price, from, now, top)} /> : null}</svg>
        <figcaption><span>{when(from)}</span>{price.length > 1 ? <b>{fill(t.holds, { w: t.price, n: says(price.at(-1)!.cents) })}</b> : null}{cost.length > 1 ? <b data-cost="">{fill(t.holds, { w: t.cost, n: says(cost.at(-1)!.cents) })}</b> : null}</figcaption>
      </figure> : null}
      <ul className="sl-rows gh-rows">{(all ? turns : turns.slice(0, FEW)).map((turn) => { const off = turn.was !== undefined && turn.now !== undefined ? turn.now - turn.was : 0, by = turn.yes ? fill(t.yes, { a: who(turn.by), b: who(turn.yes) }) : who(turn.by), Mark = turn.how === 'days' ? CalendarClock : off > 0 ? ArrowUp : off < 0 ? ArrowDown : Minus; return (
        <li key={turn.id}><i aria-hidden="true"><Mark /></i>
          <div><b>{name(turn)}{off ? <span> {fill(off > 0 ? t.more : t.less, { n: says(Math.abs(off)) })}</span> : null}</b><small>{[when(turn.at), by, why(turn)].filter(Boolean).join(' · ')}{turn.buy ? <> · <a translate="no" className="notranslate" href={to('buying', turn.buy.id)}>{turn.buy.number}</a></> : null}</small></div>
          <div><b>{turn.now === undefined ? t.gone : says(turn.now)}</b>{turn.how === 'first' ? null : <small>{turn.was === undefined ? t.none : fill(t.from, { n: says(turn.was) })}</small>}</div></li>
      ) })}</ul>
    </Piece>
  )
}
