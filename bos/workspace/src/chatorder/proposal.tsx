// origin: siso build. What a chat says about an order, as a list with ticks: what is wrong is left out, and the rest is taken over with one press.
import { useState } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { to } from '../base/words.ts'
import { fill, numbered } from '../till/said.ts'
import type { Piece } from './propose.ts'
import { useT } from './said.ts'

export function Proposal({ name, thread, from, pieces, onTake }: { name: string; thread: string; /** What its link says brought them. */ from?: string | undefined; pieces: Piece[]; onTake: (pieces: Piece[]) => void }) {
  const t = useT(), [out, setOut] = useState<ReadonlySet<string>>(new Set()), kept = pieces.filter((one) => !out.has(one.id)), heads = { who: t.theirName, phone: t.theirPhone, place: t.theirPlace, thing: t.theirThing }
  const flip = (id: string) => { const next = new Set(out); if (!next.delete(id)) next.add(id); setOut(next) }
  return (
    <section className="ws-co-says" aria-label={fill(t.from, { name })}>
      <div className="ws-co-title"><h2><a href={to('inbox', thread)}>{fill(t.from, { name })}</a></h2></div>
      <ul>
        {from ? <li><span /><small>{t.theirAd}</small><b>{from}</b><i>{t.p_link}</i></li> : null}
        {pieces.map((one) => <li key={one.id}><label><input type="checkbox" checked={!out.has(one.id)} onChange={() => flip(one.id)} /><small>{heads[one.of]}</small><b>{one.read && one.read.count !== 1 ? `${numbered(one.read.count)} × ` : ''}{one.shown}</b><i>{one.read && !one.read.good ? t.p_which : t[`p_${one.how}`]}</i></label></li>)}
      </ul>
      {pieces.some((one) => one.of === 'thing') ? null : <p>{t.p_none}</p>}
      <div><Button disabled={!kept.length} onClick={() => onTake(kept)}>{t.take}</Button></div>
    </section>
  )
}
