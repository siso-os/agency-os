// origin: three shops we built. The sections that tell something: large pictures, reasons, steps, proof, numbers, points on a picture, and what people say.
import { useState, type FormEvent } from 'react'
import { Check, ChevronRight, X } from 'lucide-react'
import { wayOf, type Item, type Section } from '../front.ts'
import { useCloser } from '../move.ts'
import { useShop, type On } from '../shop.ts'
import { fill } from '../words.ts'
import { Head, Links, Lit, Mark, Pic, Price, Stars, ground } from './bits.tsx'

const toOf = (on: On, one: Item) => { const good = on.good(one.good); return good ? on.to.good(good) : on.go(one.to) }
/** Each fills the screen and holds still while the next slides over it. */
export function Rooms({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-rooms" id={of.id} aria-label={on.say(of.title)}>{of.items!.map((one, n) => <a key={n} className="br-room" href={toOf(on, one)}>{one.shot ? <div className="br-scene"><Pic of={one.shot} alt="" fills /></div> : null}<div className="br-room-in"><h2>{on.say(one.title)}</h2>{one.say ? <p>{on.say(one.say)}</p> : null}<span className="br-go">{on.t.inside}<ChevronRight aria-hidden="true" /></span></div></a>)}</section>
}
export function Feature({ of }: { of: Section }) {
  const on = useShop(), good = on.good(of.goods?.[0])
  return <section className="br-feature" id={of.id}><div className="br-scene"><Pic of={of.shot!} fills /></div><div className="br-feature-in" data-in><h2><Lit say={of.title} /></h2>{of.say ? <p>{on.say(of.say)}</p> : null}{good ? <div className="br-feature-buy"><a className="br-btn" data-as="light" href={on.to.good(good)}>{fill(on.t.see, { name: good.name })}</a><Price of={good} /></div> : <Links of={of.links} first="light" />}</div></section>
}
/** What it is, what it does, why it is different, why try it: in one strip. */
export function Answers({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-answers" id={of.id}><Head over={of.over} title={of.title} say={of.say} /><dl data-in>{of.items!.map((one, n) => <div key={n}><dt>{on.say(one.title)}</dt><dd>{on.say(one.say)}</dd></div>)}</dl></section>
}
export function Why({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-why" id={of.id}><Head over={of.over} title={of.title} say={of.say} /><ul>{of.items!.map((one, n) => <li key={n} data-in><span className="br-mark"><Mark icon={one.icon} /></span><h3>{on.say(one.title)}</h3><p>{on.say(one.say)}</p></li>)}</ul></section>
}
export function Steps({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-steps" id={of.id}><Head over={of.over} title={of.title} say={of.say} middle /><ol>{of.items!.map((one, n) => <li key={n} data-in data-shot={!!one.shot || undefined}>{one.shot ? <Pic of={one.shot} alt="" sizes="(min-width: 860px) 33vw, 100vw" /> : null}<h3>{on.say(one.title)}</h3><p>{on.say(one.say)}</p></li>)}</ol></section>
}
/** What was tested beside the words, or, as a list of its own, what is not in it. */
export function Proof({ of }: { of: Section }) {
  const on = useShop(), way = wayOf(of)
  return <section className="br-proof" id={of.id} data-way={way}><div><Head over={of.over} title={of.title} say={of.say} />{way === 'list' ? <Links of={of.links} first="light" /> : null}</div><ul data-in>{of.items!.map((one, n) => <li key={n} data-not={one.not || undefined}>{one.not ? <X aria-hidden="true" /> : <Check aria-hidden="true" />}<span>{on.say(one.title)}{one.not ? <span className="br-hide">, {on.t.not}</span> : null}{one.say ? <small>{on.say(one.say)}</small> : null}</span></li>)}</ul></section>
}
/** Three numbers on a picture that is slowly uncovered as the page goes by. */
export function Numbers({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-numbers" id={of.id} data-bare={!of.shot || undefined} aria-label={on.say(of.title) || undefined}><div className="br-numbers-in">{of.shot ? <div className="br-numbers-pic"><Pic of={of.shot} /></div> : null}{of.title ? <h2 className="br-hide">{on.say(of.title)}</h2> : null}<dl>{of.items!.map((one, n) => <div key={n}><dt>{on.say(one.say)}</dt><dd>{on.say(one.title)}</dd></div>)}</dl></div></section>
}
/** One big picture with points to press. The words of each also stand in a list, so nothing is hidden from anybody. */
export function Closer({ of }: { of: Section }) {
  const on = useShop(), points = of.items!, { box, view, pan, near, go } = useCloser(points.map(({ x = 50, y = 50 }) => ({ x, y })))
  return <section className="br-closer" id={of.id} ref={box} data-near={near >= 0 || undefined} data-studio={!!of.shot?.ground || undefined} style={{ ...ground(of.shot), '--br-n': points.length + 1 } as React.CSSProperties}><div className="br-closer-in">
    <div className="br-closer-view" ref={view}><div className="br-closer-pan" ref={pan}>{of.shot ? <Pic of={of.shot} alt="" sizes="(min-width: 1000px) 90vw, 160vw" /> : null}{points.map((one, n) => <button key={n} type="button" className="br-dot" style={{ insetInlineStart: `${one.x ?? 50}%`, insetBlockStart: `${one.y ?? 50}%` }} aria-label={on.say(one.title)} aria-pressed={near === n} onClick={() => go(n)} />)}</div></div>
    <div className="br-closer-words"><h2>{on.say(of.title) || on.t.inside}</h2><ol>{points.map((one, n) => <li key={n} data-on={near === n || undefined}><button type="button" onClick={() => go(n)}><b>{on.say(one.title)}</b><span><i>{on.say(one.say)}</i></span></button></li>)}</ol></div></div></section>
}
/** One sentence about it, and the facts beside it: thin lines, or a box for each. Without facts of its own it takes those of the thing. */
export function Story({ of, facts = [] }: { of: Section; facts?: [string, string][] }) {
  const on = useShop(), all = of.items?.length ? of.items.map((one): [string, string] => [on.say(one.title), on.say(one.say)]) : facts, way = wayOf(of)
  return of.title || of.say || all.length ? <section className="br-story" id={of.id} data-way={way}><div data-in>{of.over ? <p className="br-over">{on.say(of.over)}</p> : null}{of.title ? <h2><Lit say={of.title} /></h2> : null}{of.say ? <p className="br-story-say">{on.say(of.say)}</p> : null}</div>{all.length ? <dl>{all.map(([name, value]) => <div key={name} data-in><dt>{name}</dt><dd>{value}</dd></div>)}</dl> : null}</section> : null
}
export function Press({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-press" id={of.id}><Head over={of.over} title={of.title} middle /><ul>{of.items!.map((one, n) => <li key={n} data-in><blockquote>{on.say(one.say)}</blockquote>{one.to ? <a href={on.go(one.to)}>{on.say(one.title)}</a> : <cite>{on.say(one.title)}</cite>}</li>)}</ul></section>
}
export function Said({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-said" id={of.id}><Head over={of.over} title={of.title} say={of.say} middle /><ul>{of.items!.map((one, n) => <li key={n} data-in>{one.stars === undefined ? null : <Stars of={one.stars} />}<blockquote>{on.say(one.title)}</blockquote><p className="br-said-who">{one.shot ? <Pic of={one.shot} alt="" sizes="44px" /> : <i aria-hidden="true">{one.by?.slice(0, 1)}</i>}<span><b>{one.by}</b>{one.is ? <small>{on.say(one.is)}</small> : null}</span></p></li>)}</ul></section>
}
export function Banner({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-banner" id={of.id}><div className="br-banner-box" data-in><div>{of.over ? <p className="br-over">{on.say(of.over)}</p> : null}<h2><Lit say={of.title} /></h2>{of.say ? <p>{on.say(of.say)}</p> : null}<Links of={of.links} first="light" /></div>{of.items?.length ? <dl>{of.items.map((one, n) => <div key={n}><dt>{on.say(one.say)}</dt><dd>{on.say(one.title)}</dd></div>)}</dl> : null}</div></section>
}
export function Questions({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-questions" id={of.id}><Head over={of.over} title={of.title} say={of.say} /><div data-in>{of.items!.map((one, n) => <details key={n}><summary>{on.say(one.title)}</summary><p>{on.say(one.say)}</p></details>)}{on.to.ask ? <a className="br-more" href={on.to.ask()}>{on.t.askUs}<ChevronRight aria-hidden="true" /></a> : null}</div></section>
}
/** An address left for the letter. Without a way to keep it there is no box to type in. */
export function Letter({ of }: { of: Section }) {
  const on = useShop(), [state, set] = useState<'' | 'done' | 'bad' | 'failed'>('')
  const send = (e: FormEvent<HTMLFormElement>) => { if (!on.letter) return; e.preventDefault(); const mail = String(new FormData(e.currentTarget).get('mail') ?? '').trim(); if (!/^\S+@\S+\.\S+$/.test(mail)) { set('bad'); return } on.letter(mail).then((ok) => set(ok ? 'done' : 'failed'), () => set('failed')) }
  if (!on.letter && !on.post.letter) return null
  return <section className="br-letter" id={of.id}><div className="br-letter-in"><div><h2><Lit say={of.title} /></h2>{of.say ? <p>{on.say(of.say)}</p> : null}</div>
    {state === 'done' ? <p className="br-letter-done" role="status">{on.t.thanks}</p> : <form method="post" action={on.post.letter} onSubmit={send} noValidate={!!on.letter}><label className="br-hide" htmlFor={`mail-${of.id}`}>{on.t.mail}</label><input id={`mail-${of.id}`} name="mail" type="email" autoComplete="email" required placeholder={on.t.mail} aria-invalid={state === 'bad' || undefined} aria-describedby={state ? `mail-${of.id}-wrong` : undefined} /><button className="br-btn" data-as="main" type="submit">{on.t.join}</button>{state ? <p id={`mail-${of.id}-wrong`} role="alert">{state === 'bad' ? on.t.badMail : on.t.failed}</p> : null}</form>}</div></section>
}
export function Last({ of }: { of: Section }) {
  const on = useShop()
  return <section className="br-last" id={of.id}><div className="br-scene"><Pic of={of.shot!} fills /></div><div className="br-last-in" data-in><h2><Lit say={of.title} /></h2>{of.say ? <p>{on.say(of.say)}</p> : null}<Links of={of.links} first="light" /></div></section>
}
