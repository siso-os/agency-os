// origin: three shops we built. What stands round every page of a brand's shop: the thin line, the bar with its menu, the foot, and the question of age at the door.
import { Menu as MenuIcon, ShoppingBag, X } from 'lucide-react'
import { useAge } from '../move.ts'
import { useShop } from '../shop.ts'
import { fill } from '../words.ts'
import { Pic, Price } from './bits.tsx'

const Name = () => { const { front } = useShop(); return front.logo ? <img src={front.logo} alt={front.name} height="28" /> : <b>{front.name}</b> }
/** How many things are in the basket: one part, so that the script puts the new one where the old one stands. */
export const Count = () => { const on = useShop(); return <b data-part="br-count" data-cart-count aria-live="polite">{on.inside}</b> }
export function Top() {
  const on = useShop(), { front } = on
  return <><a className="br-skip" href="#br-main">{on.t.skip}</a>{front.notice?.length ? <ul className="br-notice">{front.notice.map((one) => <li key={on.say(one)}>{on.say(one)}</li>)}</ul> : null}
    <header className="br-top"><div className="br-top-in"><a className="br-name" href={on.to.home} aria-label={front.name}><Name /></a><nav className="br-nav" aria-label={on.t.menu}>{front.menu.map((one) => <a key={one.to} href={on.go(one.to)}>{on.say(one.say)}</a>)}</nav>
      <a className="br-bag" href={on.to.basket} data-cart-link><ShoppingBag aria-hidden="true" /><span>{on.t.bag}</span><Count /></a>
      {front.menu.length ? <details className="br-burger"><summary aria-label={on.t.menu}><MenuIcon aria-hidden="true" /><X aria-hidden="true" /></summary><nav aria-label={on.t.menu}>{front.menu.map((one) => <a key={one.to} href={on.go(one.to)}>{on.say(one.say)}</a>)}</nav></details> : null}</div></header></>
}
export function Foot() {
  const on = useShop(), { foot, name } = on.front
  return <footer className="br-foot"><div className="br-foot-in"><div className="br-foot-top"><div><p className="br-name"><Name /></p>{on.to.quote && <a className="br-more" href={on.to.quote.link()}>{on.to.quote.title}</a>}{foot.line ? <p className="br-foot-line">{on.say(foot.line)}</p> : null}</div>{foot.columns.map((one) => <nav key={on.say(one.title)} aria-label={on.say(one.title)}><h2>{on.say(one.title)}</h2><ul>{one.links.map((each) => <li key={`${each.to} ${on.say(each.say)}`}><a href={on.go(each.to)}>{on.say(each.say)}</a></li>)}</ul></nav>)}</div>
    <div className="br-foot-low"><p>© {name}. {on.say(foot.small) || on.t.rights}</p>{on.langs?.length ? <ul aria-label={on.t.langs}>{on.langs.map((one) => <li key={one.lang}><a href={one.to} hrefLang={one.lang} lang={one.lang}>{one.name}</a></li>)}</ul> : null}{foot.social?.length ? <ul>{foot.social.map((one) => <li key={one.to}><a href={on.go(one.to)}>{one.name}</a></li>)}</ul> : null}</div></div></footer>
}
/** What just went into the bag, on a page of the server: its script opens it, over the page on a phone and under the bag on a wide screen. */
export function Went() {
  const on = useShop(); if (!on.still) return null
  const all = (on.still.went ?? []).flatMap((id) => { const good = on.good(id), one = good?.choices.find((each) => each.id === id); return good && one ? [{ good, one }] : [] })
  return <div data-part="br-went">{all.length ? <dialog className="br-went" data-added-moment aria-labelledby="br-went-title"><button type="button" data-added-close aria-label={on.t.close}><X aria-hidden="true" /></button><h2 id="br-went-title">{on.t.went}</h2>
    <ul>{all.map(({ good, one }) => { const shot = one.shots[0] ?? good.shots[0]; return <li key={one.id}>{shot ? <Pic of={shot} alt="" sizes="72px" /> : null}<div><h3>{good.name}</h3>{good.choices.length > 1 ? <p>{one.name}</p> : null}<Price of={{ choices: [one], ...(one.price === undefined ? {} : { price: one.price }), ...(one.was === undefined ? {} : { was: one.was }) }} /></div></li> })}</ul>
    <a className="br-btn" data-as="main" href={on.to.basket}>{on.t.toBag}</a><button className="br-btn" data-as="line" type="button" data-added-close>{on.t.onward}</button></dialog> : null}</div>
}
/** What did not work, said where it is seen from every place of the page. */
export const Note = () => { const { still } = useShop(); return still ? <p className="br-note" role="status" data-part="note">{still.note}</p> : null }
/** Stands before the whole shop. The server asks again at the basket: this is a question, not a lock. */
export function Gate() {
  const on = useShop(), gate = on.front.gate, { door, state: asked, shut, yes, no } = useAge(gate?.age), state = on.still ? on.still.gate ?? 'in' : asked
  if (!gate || state === 'in') return null
  const n = gate.age, younger = <button className="br-btn" data-as="line" type={on.still ? 'submit' : 'button'} name="old" value="no" onClick={no}>{on.t.no}</button>, older = <button className="br-btn" data-as="main" type={on.still ? 'submit' : 'button'} name="old" value="yes" onClick={yes}>{on.t.yes}</button>
  return <dialog className="br-gate" ref={door} open aria-labelledby="br-gate-title" onCancel={(e) => e.preventDefault()} onClose={shut}>{gate.shot ? <div className="br-scene"><Pic of={gate.shot} alt="" fills /></div> : null}<div className="br-gate-in"><p className="br-name"><Name /></p>
    {state === 'asks' ? <><h2 id="br-gate-title">{fill(on.t.ageTitle, { n })}</h2><p>{on.say(gate.say) || fill(on.t.ageSay, { n })}</p>{on.still ? <form className="br-links" method="post" action={on.post.age}>{older}{younger}</form> : <div className="br-links">{older}{younger}</div>}</>
      : <><h2 id="br-gate-title">{on.t.young}</h2><p>{fill(on.t.youngSay, { n })}</p><div className="br-links"><a className="br-btn" data-as="main" href={gate.else ? on.go(gate.else) : 'about:blank'}>{on.t.leave}</a></div></>}</div></dialog>
}
