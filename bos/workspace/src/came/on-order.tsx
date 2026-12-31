// origin: siso build. Where one order came from, and how we know: a person's word, what the order itself carries, or worked out from the same customer. The word
// can be put down or put right here, and goes before the rest.
import { useState } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { Mark } from '../marketing/mark.tsx'
import { to } from '../base/words.ts'
import { HEARD, heardWords } from '../till/heard.ts'
import { useSources } from './use.ts'
import { fromSays, useCameWords } from './words.ts'
import './came.css'

/** How somebody heard of us, one tap each. The same tap again takes it off. */
export function Heard({ value, onChange, label }: { value: string; onChange: (word: string) => void; label: string }) {
  const { lang } = useHouse()
  return <div className="ws-came-heard" role="group" aria-label={label}>{HEARD.map((one) => <button key={one} type="button" aria-pressed={value === one} onClick={() => onChange(value === one ? '' : one)}>{heardWords(one, lang)}</button>)}</div>
}
export function CameFrom({ order }: { order: Order }) {
  const t = useCameWords(), box = useBox(), from = useSources().of(order), { name, line, net } = fromSays(t, box, from), link = from.advert ? to('adverts', 'at', from.advert) : from.route ? to('posts', 'links', from.route) : from.evening ? to('orders', 'live', from.evening) : undefined, [told, setTold] = useState(false), none = from.how === 'none'
  return <section className="ws-came-from" data-none={none || undefined}><h2>{t.came}</h2>
    <p>{net ? <Mark net={net} /> : null}<span><b>{link ? <a href={link}>{name}</a> : name}</b>{line || from.how !== 'none' ? <small>{[line, from.how === 'none' ? '' : t[`h_${from.how}`]].filter(Boolean).join(' · ')}</small> : null}</span></p>
    <Pop label={t.ask} trigger={<button type="button" className="ws-quiet"><span>{none ? t.ask : t.change}</span></button>}>{(close) => <Heard label={t.ask} value={order.heard ?? ''} onChange={(heard) => { box.patch('order', order.id, { heard: heard || undefined }); setTold(true); close() }} />}</Pop>
    <span className="sr-only" role="status">{told ? name : ''}</span>
  </section>
}
