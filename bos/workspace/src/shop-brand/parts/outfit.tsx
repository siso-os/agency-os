// origin: a brand's shop we built. A picture and everything in it beside it: choose what has to be chosen, take all of it with one press.
import { useState, type FormEvent } from 'react'
import type { Section } from '../front.ts'
import { only } from '../good.ts'
import { useMoment } from '../move.ts'
import { useShop } from '../shop.ts'
import { fill } from '../words.ts'
import { Add, Pic, Price, ground } from './bits.tsx'
import { goodsIn } from './range.tsx'

export function Outfit({ of }: { of: Section }) {
  const on = useShop(), all = goodsIn(on, of), [took, take] = useState<Record<string, string>>({}), [wrong, say] = useState(false), [added, done] = useMoment()
  const there = all.filter((one) => !one.gone && !one.soon && one.price !== undefined), picks = there.map((one) => only(one) ?? one.choices.find((each) => each.id === took[one.id])), sum = there.reduce((cents, one, n) => cents + (picks[n]?.price ?? one.price ?? 0), 0)
  if (!all.length) return null
  const add = (e: FormEvent) => { if (!on.add && picks.every(Boolean)) return; e.preventDefault(); if (!picks.every((one) => one !== undefined)) { say(true); return } void Promise.resolve(on.add?.(picks.map((one) => ({ row: one!.id, many: 1 })))).then(done, () => undefined) }
  return <section className="br-outfit" id={of.id}>{of.shot ? <div className="br-outfit-pic"><Pic of={of.shot} sizes="(min-width: 1000px) 62vw, 100vw" /></div> : null}
    <div className="br-outfit-in"><h2>{on.say(of.title)}</h2>{of.say ? <p className="br-outfit-say">{on.say(of.say)}</p> : null}
      <ul>{all.map((one) => { const single = only(one); return <li key={one.id}><a href={on.to.good(one)} tabIndex={-1} aria-hidden="true" style={ground(one.shots[0])}>{one.shots[0] ? <Pic of={one.shots[0]} alt="" sizes="72px" /> : null}</a><div><h3><a href={on.to.good(one)}>{one.name}</a></h3><p>{one.gone ? on.t.gone : one.soon ? on.t.soon : <Price of={one} was={false} />}</p></div>
        {one.gone || one.soon || one.price === undefined ? null : single ? <Add row={single.id}>{on.t.short}</Add> : <label className="br-pick" data-wrong={wrong && !took[one.id] ? true : undefined}><span className="br-hide">{fill(on.t.size, { name: one.name })}</span><select {...(on.still ? { name: 'add', form: `add-${of.id}`, required: true, defaultValue: '' } : { value: took[one.id] ?? '' })} onChange={(e) => { take({ ...took, [one.id]: e.target.value }); say(false) }}><option value="">{on.t.choose}</option>{one.choices.map((each) => <option key={each.id} value={each.id} disabled={!!each.gone}>{each.name}</option>)}</select></label>}</li> })}</ul>
      {there.length > 1 ? <form id={`add-${of.id}`} method="post" action={on.post.basket} data-add onSubmit={add}>{picks.map((one, n) => (one ? <input key={there[n]!.id} type="hidden" name="add" value={one.id} /> : null))}<button className="br-btn" data-as="main" data-wide data-done={added || undefined} type="submit"><span aria-live="polite">{added ? on.t.added : fill(on.t.together, { n: there.length, sum: on.cost(sum) })}</span></button>{wrong ? <p className="br-wrong" role="alert">{on.t.chooseAll}</p> : null}</form> : null}</div></section>
}
