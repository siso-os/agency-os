// origin: siso build, on a partner's rules. What to push today: one product large with why and the one button, then the others as rows, each a press away
// from a post about it. How they are ranked stands folded at the end.
import { PencilLine } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { Ground } from '../base/art.tsx'
import { Marked } from '../base/marked.tsx'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { Picture } from '../base/picture.tsx'
import { minor } from '../money/sums.ts'
import type { Good } from '../till/goods.ts'
import { groundFor } from './ground.ts'
import { useLeadWords, type LeadWords } from './lead-said.ts'
import { SHOWN, type Push, type Pushes, type Why } from './push.ts'
import { fill } from './said.ts'

export const whyWords = (t: LeadWords, one: Why) => (one.is === 'season' ? fill(one.years > 1 ? t.r_seasons : t.r_season, { n: formatNumber(one.n), years: one.years }) : one.is === 'selling' ? fill(t.r_selling, { n: formatNumber(one.n) }) : one.is === 'sits' ? fill(t[`r_${one.how}`], { n: formatNumber(one.n) }) : fill(t.r_margin, { n: formatNumber(one.percent) }))
const goodOf = (goods: Good[], id: string) => goods.find((one) => one.id === id)
/** The first of them. */
export function First({ push: { list }, goods, may }: { push: Pushes; goods: Good[]; may: boolean }) {
  const t = useLeadWords(), has = useHas(), house = useHouse(), one = list[0], good = one && goodOf(goods, one.id)
  if (!one) return goods.length ? <Nothing scene="road-map" under title={t.noPush} line={t.noPushWhy} /> : <Nothing scene="first-sale" under title={t.nothingSold} line={t.nothingSoldWhy}>{has('tables') ? <Button render={<a href={to('tables')} />} nativeButton={false}>{t.openTable}</Button> : null}</Nothing>
  return (
    <section className="ws-mk-hero" aria-label={t.push}>
      {good?.picture ? <Picture src={good.picture} name={one.name} soon /> : <span className="ws-mk-nopic" data-hero="" aria-hidden="true"><Ground name={groundFor('campaign', one.id)} quiet still /><Marked id="emptyPhoto" icon={null} size={56} /></span>}
      <div>
        <p>{t.push}</p>
        <h2>{one.name}</h2>
        <ul>{one.why.slice(0, 3).map((why) => <li key={why.is}>{whyWords(t, why)}</li>)}</ul>
        <p>{t[`a_${one.angle}`]}</p>
        <footer>{may && has('posts') ? <Button size="lg" render={<a href={to('posts', 'new', one.id)} />} nativeButton={false}><PencilLine aria-hidden="true" />{t.write}</Button> : null}{good?.price === undefined ? null : <span>{[minor(good.price, house.currency, true), one.level === undefined || one.sits ? '' : fill(t.inStock, { n: formatNumber(one.level) })].filter(Boolean).join(' · ')}</span>}</footer>
      </div>
    </section>
  )
}
export function Then({ push: { list, of, years, costs }, goods, may }: { push: Pushes; goods: Good[]; may: boolean }) {
  const t = useLeadWords(), has = useHas(), house = useHouse(), rest = list.slice(1, SHOWN)
  if (!rest.length) return null
  return (
    <section className="ws-mk-part" aria-label={t.then}>
      <header><h2>{t.then}</h2></header>
      <ul className="ws-mk-rows">{rest.map((one) => { const good = goodOf(goods, one.id), thumb = good?.picture ? <Picture src={good.picture} /> : <span className="ws-mk-nopic" aria-hidden="true"><Marked id="emptyPhoto" icon={null} size={28} quiet /></span>, inside = <>{thumb}<b>{one.name}</b><strong>{good?.price === undefined ? '' : minor(good.price, house.currency, true)}</strong><span>{one.why.map((why) => whyWords(t, why)).join(' · ')}</span><small>{one.level === undefined ? '' : fill(t.inStock, { n: formatNumber(one.level) })}</small></>; return <li key={one.id}>{may && has('posts') ? <a className="ws-mk-good" href={to('posts', 'new', one.id)} aria-label={fill(t.writeOf, { name: one.name })}>{inside}</a> : <div className="ws-mk-good">{inside}</div>}</li> })}</ul>
      <details className="ws-mk-how"><summary>{t.how}</summary><p>{fill(t.ranked, { m: rest.length + 1, n: formatNumber(of) })}{costs ? t.andMargin : '.'}{years ? '' : t.noSeason}</p></details>
    </section>
  )
}
