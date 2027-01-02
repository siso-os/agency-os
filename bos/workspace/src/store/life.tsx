// origin: a partner's screen, taken over as code and drawn in our own hand.
// The life of one product in the store, in parts that stand on the page itself: how many are left and where, how it sells week by week, the batches, the
// next to be sold first, and what came and went. The product's own page and the drawer of the stock list show the same parts.
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowUpRight, TrendingDown, TrendingUp } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { TONE } from '../base/glyph.tsx'
import { daysTo, to, when } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import type { Lot } from '../stock/lots.ts'
import { dayAt } from '../fields/values.ts'
import { many, signed } from './bits.tsx'
import { movesOf, soldIn, type Lying, type Move, type What } from './lying.ts'
import { openStores, storeAt } from './stores.ts'
import type { Stock } from './use.ts'
import { fill, useT, type Said } from './words.ts'
import './life.css'

const SAYS: Record<What, keyof Said> = { sold: 'sold', back: 'cameBack', came: 'came', moreFound: 'moreFound', lessFound: 'lessFound', waste: 'waste', own: 'own', supplier: 'supplier', went: 'went', counted: 'counted', over: 'goneOver' }
const PLACE = ['action', 'info', 'ok', 'neutral'] as const, WEEKS = 13, FEW = 6
const dayIn = (t: Said) => (key: string) => (daysTo(dayAt(key)) === 0 ? t.today : when(dayAt(key)))

export function Piece({ title, n, aside, children }: { title: string; n?: ReactNode; aside?: ReactNode; children: ReactNode }) { return <section className="sl-piece" aria-label={title}><header><h2>{title}</h2>{n === undefined ? null : <span>{n}</span>}{aside}</header>{children}</section> }

/** How many are left, in which store, and the few things that change what one does about it. */
export function Where({ one, stock }: { one: Lying; stock: Stock }) {
  const t = useT(), house = useHouse(), low = one.thing.item?.low, level = one.level
  if (level === undefined) return <p className="sl-where" data-blank="">{t.nobody}</p>
  const places = [...openStores(stock.stores).map((store) => ({ id: store.id || 'main', name: store.name, n: one.at.get(store.id) ?? 0 })), ...(one.way ? [{ id: 'way', name: t.onWay, n: one.way }] : [])], some = places.filter((each) => each.n > 0)
  const lines = [one.held && fill(t.kept, { n: formatNumber(one.held) }), one.coming && fill(t.comes, { n: formatNumber(one.coming) }), one.month && fill(t.aMonth, { n: formatNumber(one.month) }), one.days && level > 0 && fill(t.oldest, { n: many(one.days, t.days) }), one.value !== undefined && level > 0 && fill(t.worthIt, { n: minor(one.value, house.currency, true) })].filter(Boolean)
  return (
    <div className="sl-where">
      <p data-none={level <= 0 || undefined}>{level === 0 ? t.noneNow : <><b>{formatNumber(level)}</b> {level < 0 ? t.aheadBy : some.length > 1 ? fill(t.leftIn, { n: some.length }) : places.length > 1 && some[0] ? fill(t.leftAt, { p: some[0].name }) : t.leftNow}</>}{one.low ? <em>{low === undefined ? t.isLow : fill(t.lowAt, { n: formatNumber(low) })}</em> : null}</p>
      {some.length > 1 ? <div className="ws-split" aria-hidden="true">{some.map((each, k) => <i key={each.id} style={{ flexGrow: each.n, ...TONE[PLACE[k % 4]!] }} />)}</div> : null}
      {some.length > 1 ? <ul>{some.map((each, k) => <li key={each.id} style={TONE[PLACE[k % 4]!]}><b>{formatNumber(each.n)}</b> {each.name}</li>)}</ul> : null}
      {lines.length ? <small>{lines.join(' · ')}</small> : null}
    </div>
  )
}

const useMoves = (one: Lying) => { const box = useBox(), rows = useAll('row'), trips = useAll('trip'), orders = useAll('order'), slips = useAll('slip'), buys = useAll('buy'); return useMemo(() => movesOf(box, one), [box, one, rows, trips, orders, slips, buys]) }

/** What sold, and beside it the weeks one by one. */
function Sells({ moves, t }: { moves: Move[]; t: Said }) {
  const day = dayIn(t), { weeks, n, before } = useMemo(() => soldIn(moves, WEEKS), [moves]), top = Math.max(1, ...weeks.map((one) => one.n)), off = before === undefined ? undefined : n - before, Arrow = (off ?? 0) < 0 ? TrendingDown : TrendingUp
  const said = (one: (typeof weeks)[number]) => fill(t.weekOf, { a: day(one.from), b: day(one.to), n: formatNumber(one.n) })
  if (n <= 0 && !before) return <Piece title={t.selling}><p className="sl-none">{fill(t.noneSold, { n: WEEKS })}</p></Piece>
  return (
    <Piece title={t.selling}>
      <div className="sl-sells">
        <p><strong>{formatNumber(n)}</strong><span>{fill(t.soldWeeks, { n: WEEKS })}</span>{off === undefined ? null : <small data-up={off > 0 || undefined}>{off ? <Arrow aria-hidden="true" /> : null}{fill(off > 0 ? t.moreSold : off < 0 ? t.fewerSold : t.asMany, { n: formatNumber(Math.abs(off)), w: WEEKS })}</small>}</p>
        <figure><div role="img" aria-label={weeks.map(said).join(', ')}>{weeks.map((one) => <i key={one.from} title={said(one)} data-none={one.n <= 0 || undefined}>{one.n > 0 ? <b>{formatNumber(one.n)}</b> : null}<span style={{ blockSize: `${(Math.max(0, one.n) / top) * 100}%` }} /></i>)}</div><figcaption aria-hidden="true"><span>{day(weeks[0]!.from)}</span><span>{day(weeks.at(-1)!.to)}</span></figcaption></figure>
      </div>
    </Piece>
  )
}
function Paper({ move, t }: { move: Move; t: Said }) {
  if (move.slip) return <a href={to('stock', 'slip', move.slip.id)}>{move.slip.number}</a>
  if (move.order) return <a href={to('orders', move.order.id)}>{move.order.number}</a>
  if (move.buy) return <a href={to('buying', move.buy.id)}>{move.buy.number}</a>
  return <>{move.words || move.batch?.from || t.byHand}</>
}
function Moves({ moves, t }: { moves: Move[]; t: Said }) {
  const day = dayIn(t), people = usePeople(), who = (move: Move) => (move.by ? called(people.get(move.by)) : ''), [all, setAll] = useState(false)
  return (
    <Piece title={t.wentCame} aside={moves.length > FEW && !all ? <button type="button" onClick={() => setAll(true)}>{fill(t.allMoves, { n: formatNumber(moves.length) })}</button> : undefined}>
      {moves.length ? <ul className="sl-rows">{(all ? moves : moves.slice(0, FEW)).map((move) => (
        <li key={move.id}><i data-in={move.n > 0 || undefined} aria-hidden="true">{move.n > 0 ? <ArrowDownToLine /> : <ArrowUpRight />}</i><div><b>{t[SAYS[move.what]]}</b><small>{day(move.day)}{move.what === 'counted' ? null : <> · <Paper move={move} t={t} /></>}{who(move) ? <> · {who(move)}</> : null}</small></div><div><b>{signed(move.n)}</b><small>{fill(t.leftAfter, { n: formatNumber(move.left) })}</small></div></li>
      ))}</ul> : <p className="sl-none">{t.noMoves}</p>}
    </Piece>
  )
}
/** The batches that have something left, the next to be sold first, under one bar of how old it all is. */
function Batches({ one, stock, t }: { one: Lying; stock: Stock; t: Said }) {
  const buys = useAll('buy'), house = useHouse(), day = dayIn(t), shelf = one.thing.item?.lots; if (!shelf) return null
  const lots = shelf.lots.filter((lot) => lot.left > 0), several = openStores(stock.stores).length > 1, bought = new Map(buys.flatMap((buy) => buy.lines.flatMap((line) => (line.batch ? [[line.batch, buy] as const] : [])))), edges = [t.upTo30, t.upTo60, t.upTo90, t.over90]
  const came = (lot: Lot) => shelf.went.reduce((n, each) => (each.batch.id === lot.batch.id && !each.undoes && each.trip?.do === 'in' ? n + each.n : n), 0)
  const lie = (lot: Lot) => { const at = new Map<string, number>(); for (const cell of lot.cells) if (cell.left > 0) { const name = stock.ways.has(cell.place) ? t.onWay : storeAt(stock.stores, cell.place).name; at.set(name, (at.get(name) ?? 0) + cell.left) } return [...at].map(([name, n]) => (at.size > 1 ? `${name} ${formatNumber(n)}` : name)).join(', ') }
  if (!lots.length) return null
  return (
    <Piece title={t.lying} n={lots.length > 1 ? (one.thing.row.lots!.by === 'soon' ? t.soonFirst : t.oldFirst) : undefined}>
      {lots.length > 1 ? <div className="sl-ages" role="img" aria-label={one.ages.flatMap((n, k) => (n ? [`${edges[k]}: ${formatNumber(n)}`] : [])).join(', ')}>{one.ages.map((n, k) => (n ? <span key={edges[k]} data-age={k} style={{ flexGrow: n }} title={`${edges[k]}: ${formatNumber(n)}`} /> : null))}</div> : null}
      <ul className="sl-rows">{lots.map((lot) => { const { batch, stopped, left } = lot, buy = bought.get(batch.id); return (
        <li key={batch.id}><div><b>{batch.first ? t.before : day(batch.came)}{stopped ? <em>{t.stopped}</em> : null}</b><small>{[batch.until && fill(t.until, { d: day(batch.until) }), several && lie(lot), batch.from].filter(Boolean).join(' · ')}{buy ? <> · <a href={to('buying', buy.id)}>{buy.number}</a></> : null}</small></div>
          <div><b>{formatNumber(left)} <span>{fill(t.ofCame, { n: formatNumber(Math.max(came(lot), left)) })}</span></b>{lot.cents === undefined ? null : <small>{fill(t.each, { n: minor(lot.cents, house.currency, true) })}</small>}</div></li>
      ) })}</ul>
    </Piece>
  )
}
export function Life({ one, stock }: { one: Lying; stock: Stock }) {
  const t = useT(), moves = useMoves(one)
  return <><Sells moves={moves} t={t} /><Moves moves={moves} t={t} /><Batches one={one} stock={stock} t={t} /></>
}
