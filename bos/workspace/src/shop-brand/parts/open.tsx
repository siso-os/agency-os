// origin: three shops we built. How a shop opens: the thing in somebody's hand on flat colour, a picture as big as the screen, or a night street in a frame.
import { ArrowRight, Search } from 'lucide-react'
import type { CSSProperties } from 'react'
import { wayOf, type Section } from '../front.ts'
import { coloursOf, over } from '../looks.ts'
import { useShop } from '../shop.ts'
import { Drawn, Links, Lit, Pic } from './bits.tsx'

/** The first things of the shop, drawn: what stands in an opening that has no photo yet. */
function Things() {
  const on = useShop(), some = on.goods.filter((one) => !one.gone && !one.soon).slice(0, 3)
  return some.length ? <div className="br-drawn" aria-hidden="true">{some.map((one) => <Drawn key={one.id} of={one} />)}</div> : null
}
/** Words on the left, the thing on the right, one colour behind both. Apart: the picture keeps to its own half, whole, for a photo that leaves no room for words. */
export function Beside({ of }: { of: Section }) {
  // A photo that runs to its edge has no room for words: unless the house said so itself, it stands beside them. Without a photo the first things of the shop stand there.
  const on = useShop()
  return <section className="br-beside" id={of.id} data-apart={wayOf(of) === 'apart' || (!of.way && of.shot?.scene) || undefined} style={over(of.shot?.ground, coloursOf(on.front.look, on.front.mode, on.front.accent).accent) as CSSProperties}>{of.shot ? <div className="br-beside-pic"><Pic of={of.shot} first fills /></div> : <Things />}
    <div className="br-beside-in"><div className="br-beside-words">{of.over ? <p className="br-badge">{on.say(of.over)}</p> : null}<h1><Lit say={of.title} /></h1>{of.say ? <p className="br-lede">{on.say(of.say)}</p> : null}<Links of={of.links} /></div></div></section>
}
/** One picture, the words at its foot, and a point on every place in it that leads somewhere. */
export function Full({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-full" id={of.id}>{of.shot ? <div className="br-scene"><Pic of={of.shot} first fills /></div> : <Things />}
    {of.shot && of.items?.length ? <nav className="br-pins" aria-label={on.say(of.over) || on.t.menu}>{of.items.filter((one) => one.x !== undefined && one.y !== undefined).map((one) => <a key={`${one.x} ${one.y}`} style={{ insetInlineStart: `${one.x}%`, insetBlockStart: `${one.y}%` }} href={one.good ? on.good(one.good) ? on.to.good(on.good(one.good)!) : '#' : on.go(one.to)}><i /><b>{on.say(one.title)}</b></a>)}</nav> : null}
    <div className="br-full-words"><h1><Lit say={of.title} /></h1><div>{of.say ? <p>{on.say(of.say)}</p> : null}<Links of={of.links} first="light" /></div></div></section>
}
/** A frame with the night in it: badges, the question, a search, and a few facts under a line. */
export function Night({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-night" id={of.id}><div className="br-night-box">{of.shot ? <div className="br-scene"><Pic of={of.shot} first fills /></div> : null}
    <div className="br-night-in">{on.front.logo ? <img className="br-night-logo" src={on.front.logo} alt="" width="56" height="56" /> : null}{of.over ? <p className="br-night-chips">{on.say(of.over).split(' · ').map((one, n) => <span key={one} data-live={n === 0 || undefined}>{one}</span>)}</p> : null}
      <h1><Lit say={of.title} /></h1>{of.say ? <p className="br-lede">{on.say(of.say)}</p> : null}
      <a className="br-night-find" href={on.to.all}><Search aria-hidden="true" /><span>{on.goods.slice(0, 3).map((one) => one.name).join(', ')}</span></a>
      {of.links?.length ? <div className="br-links">{of.links.map((one, n) => <a key={one.to} className="br-btn" data-as={n ? 'glass' : 'main'} href={on.go(one.to)}>{on.say(one.say)}{n ? null : <ArrowRight aria-hidden="true" />}</a>)}</div> : null}
      {of.items?.length ? <dl className="br-night-facts">{of.items.map((one) => <div key={on.say(one.title)}><dt>{on.say(one.say)}</dt><dd>{on.say(one.title)}</dd></div>)}</dl> : null}</div></div></section>
}
