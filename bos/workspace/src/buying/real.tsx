// origin: siso build. What the goods of a purchase really cost to get here: line by line what the goods came to, each cost's share of it, and what one of them
// costs in the end. The shares of a line add up to the cent.
import { formatNumber } from '@siso-blocks/bos/ui'
import { Fold } from '@siso-blocks/bos/desk'
import { useHouse } from '../base/box.ts'
import type { Buy } from '../base/model.ts'
import { rateSays } from '../pay/say.ts'
import { day, fill, sum } from './say.ts'
import { costs, lineSum, sharesOf } from './sums.ts'
import { topsOf } from './tops.ts'
import { useK, type K } from './top-say.ts'
import './tops.css'

type Say = (cents: number) => string
const wayOf = (k: K) => ({ value: k.byValue, count: k.byCount, weight: k.byWeight })
/** Each cost a row of the sums, by what it was for and how it is shared out. */
export const topRows = (k: K, buy: Buy, plain: string, say: Say) => topsOf(buy).map((one) => ({ id: one.id, label: buy.tops ? `${one.words || plain}, ${wayOf(k)[one.by]}` : plain, value: say(one.cents) }))
export function Real({ buy, say }: { buy: Buy; say: Say }) {
  const k = useK(), house = useHouse(), shares = buy.extra || buy.off ? sharesOf(buy) : undefined; if (!shares) return null
  const each = costs(buy), abroad = topsOf(buy).filter((one) => one.of), others = shares.rest.some((one) => one !== 0)
  return (
    <Fold title={k.real} says={k.realNote}>
      <ul className="bt-real">{buy.lines.map((line, n) => (
        <li key={line.id}>
          <b>{fill(k.line, { n: line.words, k: formatNumber(line.count) })}</b><strong>{each[n] === undefined ? '' : fill(k.oneCosts, { v: say(each[n]) })}</strong>
          <p>{[fill(k.goods, { v: say(lineSum(line) ?? 0) }), ...shares.tops.map(({ top, parts }) => `${top.words || k.plain} ${say(parts[n]!)}`), others ? `${shares.rest[n]! < 0 ? k.less : k.rest} ${say(Math.abs(shares.rest[n]!))}` : ''].filter(Boolean).join(' · ')}</p>
        </li>
      ))}</ul>
      {abroad.length ? <ul className="bt-abroad">{abroad.map((one) => <li key={one.id}>{one.words || k.plain}: {sum(one.of!.cents, one.of!.currency)}, {rateSays(house.currency, one.of!)}, {day(one.of!.on)}</li>)}</ul> : null}
    </Fold>
  )
}
