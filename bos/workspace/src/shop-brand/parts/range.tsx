// origin: three shops we built. The things of the shop: cards in the colour of each, a wall of pictures that change under the pointer, soft cards at night.
import type { CSSProperties } from 'react'
import { ChevronRight } from 'lucide-react'
import type { Section } from '../front.ts'
import { wayOf } from '../front.ts'
import { only, type Good } from '../good.ts'
import { coloursOf, tinted } from '../looks.ts'
import { useShop, type On } from '../shop.ts'
import { fill } from '../words.ts'
import { Add, Drawn, Head, Pic, Price, Quick, ground } from './bits.tsx'

/** Which things a section means, in the order it names them. What is not sold any more is left out. */
export function goodsIn(on: On, of: Pick<Section, 'goods' | 'group'>): Good[] {
  if (of.goods) return [...new Set(of.goods.map((id) => on.good(id)).filter((one) => one !== undefined))]
  return of.group ? on.goods.filter((one) => one.group === of.group) : [...on.goods]
}
export const tintOf = (on: On, one: Good) => tinted(one.tint, coloursOf(on.front.look, on.front.mode).card) as CSSProperties

function Card({ of }: { of: Good }) {
  const on = useShop(), href = on.to.good(of), shot = of.shots[0]
  return <article className="br-card" data-soon={of.soon || undefined} data-in style={tintOf(on, of)}>
    <a className="br-card-pic" href={href} tabIndex={-1} aria-hidden="true">{of.soon || of.gone || of.was ? <span className="br-flag" data-plain={!of.was || of.gone || of.soon || undefined}>{of.soon ? on.t.soon : of.gone ? on.t.gone : `−${Math.round((of.was! - of.price!) * 100 / of.was!)}%`}</span> : null}{shot ? <Pic of={shot} alt="" sizes="(min-width: 860px) 33vw, 100vw" /> : <Drawn of={of} />}</a>
    <div className="br-card-in"><p className="br-card-kind">{of.group}</p><h3><a href={href}>{of.name}</a></h3>{of.line ? <p className="br-card-line">{of.line}</p> : null}<div className="br-card-foot"><Price of={of} /><Quick of={of} full /></div></div></article>
}
/** Two pictures, name, line and price; its choices come up under the pointer, one press each. */
export function Tile({ of, sizes = '(min-width: 1000px) 25vw, 50vw' }: { of: Good; sizes?: string }) {
  const on = useShop(), href = on.to.good(of), plain = of.shots.find((one) => !one.worn) ?? of.shots[0], worn = of.shots.find((one) => one.worn && one !== plain), one = only(of), quick = !of.gone && !of.soon && of.price !== undefined && of.options.length <= 1 && of.choices.length <= 7
  return <article className="br-tile" data-in><a className="br-tile-pics" href={href} style={ground(plain)} tabIndex={-1} aria-hidden="true">{plain ? <Pic of={plain} alt="" sizes={sizes} className="br-plain" /> : <Drawn of={of} />}{worn ? <Pic of={worn} alt="" sizes={sizes} className="br-worn" /> : null}</a>
    {quick ? <div className="br-quick">{one ? <Add row={one.id} className="br-quick-one" /> : of.choices.map((each) => <Add key={each.id} row={each.id} className="br-quick-one" off={!!each.gone}><span className="br-hide">{on.t.add}: </span>{each.name}</Add>)}</div> : null}
    <div className="br-tile-in"><h3><a href={href}>{of.name}</a></h3><p>{of.gone ? on.t.gone : of.soon ? on.t.soon : <Price of={of} was={false} />}</p>{of.line ? <p className="br-tile-line">{of.line}</p> : null}</div></article>
}
/** A soft card at night: the thing gives the light. */
function Glow({ of }: { of: Good }) {
  const on = useShop()
  return <article className="br-glow" data-in style={tintOf(on, of)}><a href={on.to.good(of)}>{of.shots[0] ? <Pic of={of.shots[0]} alt="" sizes="(min-width: 1000px) 25vw, 50vw" /> : <Drawn of={of} />}{of.group ? <span className="br-glow-tag">{of.group}</span> : null}<h3>{of.name}</h3>{of.line ? <p>{of.line}</p> : null}</a><div className="br-glow-foot"><Price of={of} /><Quick of={of} /></div></article>
}
/** Three, four or two beside each other: it comes out even. */
const FIRST = 24
export function Range({ of }: { of: Section }) {
  const on = useShop(), all = goodsIn(on, of).filter((one) => one.id !== on.open), way = wayOf(of), more = way === 'cards' ? null : <a className="br-more" href={on.to.all}>{on.t.all}<ChevronRight aria-hidden="true" /></a>
  if (!all.length) return null
  // A shop with hundreds of things shows the first of them here, and all of them on the shelf, where they can be sorted.
  const some = on.to.shelf && all.length > FIRST ? all.slice(0, FIRST) : all
  return <section className="br-range" id={of.id} data-way={way}><Head over={of.over} title={of.title} say={of.say} middle={way === 'cards'} more={more} />
    <div className={way === 'wall' ? 'br-wall' : way === 'glow' ? 'br-glows' : 'br-cards'}>{some.map((one) => (way === 'wall' ? <Tile key={one.id} of={one} /> : way === 'glow' ? <Glow key={one.id} of={one} /> : <Card key={one.id} of={one} />))}</div>{some.length < all.length ? <p className="br-range-all"><a className="br-btn" data-as="line" href={on.to.shelf}>{fill(on.t.allOf, { n: all.length.toLocaleString(on.lang) })}</a></p> : null}</section>
}
