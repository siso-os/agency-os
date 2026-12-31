// origin: a brand's shop we built ("build your own bundle", "every month"), and a partner shop's "pick for me". Several at once, again and again, and the thing that fits.
import { useState, type ButtonHTMLAttributes, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, Check, ChevronRight, Minus, Plus, X } from 'lucide-react'
import { nextPack, sumOf } from '../deals.ts'
import { find, isDone, offered, type Question } from '../finder.ts'
import type { Section } from '../front.ts'
import { useAwake, useFocus, useMoment } from '../move.ts'
import { useShop, type Built, type On } from '../shop.ts'
import { fill } from '../words.ts'
import { Drawn, Head, Pic } from './bits.tsx'
import { goodsIn, Tile, tintOf } from './range.tsx'

const everyOf = (on: On, weeks: number) => (weeks === 4 ? on.t.month : fill(on.t.every, { n: weeks }))
const FEW = 24
const START: Built = { aim: 0, weeks: 0, has: [] }
const packed = (has: readonly string[]) => [...new Set(has)].map((row) => ({ row, many: has.filter((one) => one === row).length }))
/** Places that are filled one by one; the price falls with each pack that is reached. Once, or every so many weeks. On a page of the server each press is a
    way on, with what is in it in its address (`still.built`). */
export function Bundle({ of }: { of: Section }) {
  const on = useShop(), deal = on.front.deal!, goods = goodsIn(on, of).flatMap((good) => (good.soon ? [] : good.choices.filter((one) => !one.gone && one.price !== undefined).slice(0, 12).map((one) => ({ good, one, name: good.choices.length > 1 ? `${good.name}, ${one.name}` : good.name })))), most = Math.max(...deal.packs.map((one) => one.many), 1)
  const [mine, set] = useState<Built>(START), [added, done] = useMoment(), said = on.still ? on.still.built?.[of.id] ?? START : mine, begun = said.aim > 0
  const aim = deal.packs.find((one) => one.many === said.aim)?.many ?? deal.packs[Math.min(1, deal.packs.length - 1)]?.many ?? most, has = (begun ? said.has.filter((id) => goods.some((one) => one.one.id === id)) : goods.slice(0, 1).map((one) => one.one.id)).slice(0, most), weeks = deal.again?.weeks.includes(said.weeks) ? said.weeks : 0, room = Math.max(aim, has.length)
  const counts = packed(has), sum = sumOf(deal, counts.map(({ row, many }) => ({ cost: goods.find((each) => each.one.id === row)!.one.price!, many })), weeks > 0), next = nextPack(deal, has.length), now: Built = { aim, weeks, has }
  if (!goods.length) return null
  // Of hundreds the first stand here, with whatever is in it already. The price for several counts for all of them, from the shelf as well.
  const offers = on.to.shelf && goods.length > FEW ? goods.filter((each, n) => n < FEW || has.includes(each.one.id)) : goods
  const press = (part: Partial<Built>): Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'name' | 'value' | 'onClick'> => { const to = { ...now, ...part }; return on.still ? { type: 'submit', name: `build.${of.id}`, value: `${to.aim}!${to.weeks}!${packed(to.has).map((one) => `${one.row}~${one.many}`).join('.')}` } : { type: 'button', onClick: () => set(to) } }
  const add = (e: FormEvent) => { if (!on.add) return; e.preventDefault(); void Promise.resolve(on.add(counts, weeks ? { weeks } : undefined)).then(() => { done(); set({ ...now, has: [] }) }, () => undefined) }
  const Pick = on.still ? 'form' : 'div', asks = on.still ? { method: 'get', action: `${on.still.here ?? on.to.home}#${of.id}`, 'data-ask': true } : {}
  return <section className="br-bundle" id={of.id}><div className="br-bundle-box"><Head over={of.over} title={of.title} say={of.say} middle />
    <div className="br-bundle-in" data-part={on.still ? `br-${of.id}` : undefined}><Pick className="br-bundle-in" {...asks}>
      <div className="br-pills" role="group" aria-label={on.t.choose}>{deal.packs.map((one) => <button key={one.many} aria-pressed={aim === one.many} {...press({ aim: one.many, has: has.slice(0, one.many) })}>{one.many === 1 ? on.t.single : fill(on.t.fill, { n: one.many })}{one.off ? <b>−{one.off}%</b> : null}</button>)}</div>
      <ol className="br-places" style={{ '--br-n': Math.min(room, 6) } as CSSProperties}>{Array.from({ length: room }, (_, n) => { const it = goods.find((each) => each.one.id === has[n]), shot = it?.one.shots[0] ?? it?.good.shots[0]; return <li key={n} data-full={!!it || undefined}>{it ? <button aria-label={`${on.t.take}: ${it.name}`} style={tintOf(on, it.good)} {...press({ has: has.filter((_, k) => k !== n) })}>{shot ? <Pic of={shot} alt="" sizes="160px" /> : <Drawn of={it.good} />}<Minus aria-hidden="true" /></button> : <span aria-label={on.t.empty}>{n + 1}</span>}</li> })}</ol>
      <ul className="br-bundle-goods">{offers.map(({ good, one, name }) => <li key={one.id}><button disabled={has.length >= most} style={tintOf(on, good)} {...press({ has: [...has, one.id] })}><i aria-hidden="true" /><span>{name}<small>{on.cost(one.price!)}</small></span><Plus aria-hidden="true" /></button></li>)}</ul>{offers.length < goods.length && on.to.shelf ? <a className="br-more" href={on.to.shelf}>{fill(on.t.allOf, { n: new Set(goods.map((each) => each.good.id)).size.toLocaleString(on.lang) })}<ChevronRight aria-hidden="true" /></a> : null}
      {deal.again ? <div className="br-again" role="group" aria-label={on.t.choose}>{[0, ...deal.again.weeks].map((n) => <button key={n} aria-pressed={weeks === n} {...press({ weeks: n })}>{n ? everyOf(on, n) : on.t.once}{n && deal.again!.off ? <b>−{deal.again!.off}%</b> : null}</button>)}</div> : null}</Pick>
      <p className="br-bundle-say" aria-live="polite">{next ? fill(on.t.more, { n: next.more, off: next.off }) : on.t.best}{sum.off ? <><br /><b>{fill(on.t.save, { sum: on.cost(sum.off) })}</b></> : null}{weeks ? <><br />{on.t.stop}</> : null}</p>
      <form method="post" action={on.post.basket} onSubmit={add} data-add={on.still ? true : undefined}>{counts.map((one) => <span key={one.row}><input type="hidden" name="add" value={one.row} /><input type="hidden" name="qty" value={one.many} /></span>)}{deal.again ? <input type="hidden" name="weeks" value={weeks} /> : null}<button className="br-btn" data-as="accent" data-done={added || undefined} data-add-button={on.still ? true : undefined} type="submit" disabled={!has.length && !added}><span>{added ? on.t.added : <>{sum.off ? <s>{on.cost(sum.full)}</s> : null}{fill(on.t.bundle, { n: has.length, sum: on.cost(sum.total) })}</>}</span></button></form></div></div></section>
}

/** One question after another, big answers, and then the three things that fit, with the reason. */
export function Quiz({ of }: { of: Section }) {
  const on = useShop()
  // Asked is only what somebody can find here today.
  const all = offered(on.goods, on.front.ask!)
  return !all.length ? null : on.still ? <Asked of={of} all={all} said={on.still.said} /> : <Asks of={of} all={all} />
}
/** What fits, with the reason. */
function Found({ all, said, children }: { all: Question[]; said: Record<string, string>; children: ReactNode }) {
  const on = useShop()
  return <div className="br-quiz-found" role="status"><ul>{find(on.goods, all, said).map(({ good, fits, misses }) => <li key={good.id}><Tile of={good} sizes="(min-width: 860px) 33vw, 100vw" />{fits.length || misses.length ? <dl>{fits.length ? <div data-fits><dt><Check aria-hidden="true" />{on.t.because}</dt><dd>{fits.map(on.say).join(', ')}</dd></div> : null}{misses.length ? <div><dt><X aria-hidden="true" />{on.t.misses}</dt><dd>{misses.map(on.say).join(', ')}</dd></div> : null}</dl> : null}</li>)}</ul>{children}</div>
}
/** The same questions as pages of the server: each answer is a way on, with the ones before it in its address. */
function Asked({ of, all, said }: { of: Section; all: Question[]; said: Record<string, string> }) {
  const on = useShop(), open = all.findIndex((one) => !one.answers.some((each) => each.id === said[one.id])), at = open < 0 ? all.length : open, one = all[at], here = `${on.to.home}#${of.id}`
  const had = (n: number) => all.slice(0, n).map((each) => <input key={each.id} type="hidden" name={`ask.${each.id}`} value={said[each.id]} />)
  return <section className="br-quiz" id={of.id}><Head over={of.over} title={of.title} say={of.say} middle /><div tabIndex={-1} data-part={`br-${of.id}`}>
    {one ? <fieldset className="br-quiz-ask"><legend><small>{fill(on.t.step, { n: at + 1, all: all.length })}</small>{on.say(one.ask)}</legend><form method="get" action={here} data-ask>{had(at)}<div>{one.answers.map((each) => <button key={each.id} type="submit" name={`ask.${one.id}`} value={each.id}>{on.say(each.say)}</button>)}</div></form>{at ? <form method="get" action={here} data-ask>{had(at - 1)}<button className="br-back" type="submit"><ArrowLeft aria-hidden="true" />{on.t.back}</button></form> : null}</fieldset>
      : <Found all={all} said={said}><form method="get" action={here} data-ask><button className="br-btn" data-as="line" type="submit">{on.t.anew}</button></form></Found>}</div></section>
}
function Asks({ of, all }: { of: Section; all: Question[] }) {
  const on = useShop(), awake = useAwake(), [at, go] = useState(0), [said, say] = useState<Record<string, string>>({}), over = at >= all.length && isDone(all, said), one = all[Math.min(at, all.length - 1)]!, top = useFocus<HTMLDivElement>(at)
  return <section className="br-quiz" id={of.id}><Head over={of.over} title={of.title} say={of.say} middle /><div ref={top} tabIndex={-1}>
    {over ? <Found all={all} said={said}><button className="br-btn" data-as="line" type="button" onClick={() => { say({}); go(0) }}>{on.t.anew}</button></Found>
      : <fieldset key={one.id} className="br-quiz-ask"><legend><small>{fill(on.t.step, { n: at + 1, all: all.length })}</small>{on.say(one.ask)}</legend><div>{one.answers.map((each) => <button key={each.id} type="button" disabled={!awake} aria-pressed={said[one.id] === each.id} onClick={() => { say({ ...said, [one.id]: each.id }); go(at + 1) }}>{on.say(each.say)}</button>)}</div>{at ? <button className="br-back" type="button" onClick={() => go(at - 1)}><ArrowLeft aria-hidden="true" />{on.t.back}</button> : null}</fieldset>}</div></section>
}
