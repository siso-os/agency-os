// origin: siso build. Somebody who needs us, in one row. Who wrote is known by their own words and the way they came; whom to ring, by the reason and what
// they bought last. A name opens whose it is, the button does what is asked for.
import type { ReactNode } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { ContactFace } from '../base/bust.tsx'
import { ThingPicture } from '../base/thing-picture.tsx'
import { go } from '../base/words.ts'
import { turnsOf, useWait, WireMark, waitTone } from '../inbox/api.ts'
import type { Thing } from './last-thing.tsx'
import { useT } from './said.ts'
import type { Need } from './today.tsx'
import './needs.css'

export function WhoNeeds({ one, now, why, says, keeper, thing }: { one: Need; now: number; /** The reason, with what weighs in it. */ why: ReactNode; /** The same for a screen reader, where the eye has the clock. */ says: string; /** Who looks after them, for whoever sees everybody's. */ keeper?: string; thing?: Thing | undefined }) {
  const box = useBox(), t = useT(), wait = useWait(), turns = useAll('turn')
  const talk = one.why === 'waits' ? one.thread : undefined, said = talk ? wait.said(turnsOf(turns, talk.id).findLast((turn) => turn.way === 'in')) : one.words
  // Who only wrote and is not a customer yet has no page but the talk.
  const page = one.row?.id ?? (one.thread?.row && box.one('row', one.thread.row)?.id)
  const open = () => (page ? go('customers', page) : one.thread ? go('inbox', one.thread.id) : undefined)
  const beside = [keeper, one.inboxes && one.inboxes.length > 1 ? one.inboxes.join(' + ') : ''].filter(Boolean).join(' · ')
  return (
    <li className="ws-cust-need">
      <button type="button" onClick={open}>
        <span className="ws-on-wire"><ContactFace name={one.name} src={one.thread?.who.photo} size={44} />{talk ? <WireMark wire={talk.wire} /> : null}</span>
        <span className="ws-cust-need-in">
          <span className="ws-cust-need-top"><b>{one.name}</b>{beside ? <i>{beside}</i> : null}{talk ? <><span className="sr-only">{says}</span><time aria-hidden="true" data-wait={waitTone(one.share ?? 0)}>{wait.since(one.at, now)}</time></> : null}</span>
          {talk ? null : <span className="ws-cust-need-why">{why}</span>}
          {said ? <q><span>{said}</span></q> : null}
        </span>
      </button>
      {thing ? <span className="ws-cust-need-thing"><ThingPicture first={false} src={thing.src} name={thing.name} /></span> : null}
      <Button variant="outline" size="sm" onClick={() => (talk ? go('inbox', talk.id) : go('calls', one.id))}>{talk ? t.answer : t.ring}</Button>
    </li>
  )
}
