// origin: siso build. Everybody who was invited: when, by whom, and how far it came. One that still opens is called back here and stops at once; one that is
// over is sent again or cleared for good. Beside it whoever left, to be found by name and brought back to their own old record.
import { useState } from 'react'
import { Search, Trash2, Undo2, X } from 'lucide-react'
import { Button, DateBox, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Person } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { useNow } from '@siso-blocks/bos'
import { fill } from '../profit/say.ts'
import { dayKey, dayWords } from '../fields/api.ts'
import { clearInvite, invitesOf, stillOpens } from './asking.ts'
import { InviteLink } from './invite.tsx'
import { useJoins } from './joins.ts'
import { comeBack } from './leaving.ts'
import { firstName } from './who.tsx'
import './joins.css'

/** More than fit in one look are searched. */
const LOOKED = 5
export function Invites() {
  const box = useBox(), t = useJoins(), { toast } = useToast(), people = usePeople(), now = useNow(60_000); useAll('stay'); useAll('person')
  const day = (at: number) => dayWords(dayKey(at)), wrong = (error: unknown) => toast({ type: 'error', title: error instanceof Error ? error.message : String(error) })
  return (
    <ul className="jn-band jn-asked">{invitesOf(box, now).map(({ person, link, is }) => {
      const by = people.get(link.by), open = stillOpens(is), ended = is === 'over' || is === 'off'
      return <li key={person.id} data-is={is}><a href={to('people', person.id)}><Who person={person} size={44} /><span><b>{person.name}</b><small>{fill(t[`v_${is}`], { d: day(link.at), who: by ? firstName(by) : t.somebody, o: day(link[is === 'over' ? 'until' : is === 'sent' ? 'at' : is] ?? link.at), u: day(link.until) })}</small></span></a>
        {open && box.source.uninvite ? <button type="button" className="ws-quiet" onClick={() => { box.source.uninvite!(person.id).then(() => toast({ type: 'info', title: fill(t.calledBack, { who: person.name }) }), wrong) }}><X aria-hidden="true" />{t.callBack}</button> : null}
        {ended ? <span>{box.source.invite ? <InviteLink person={person} trigger={<button type="button" className="ws-quiet">{t.sendAgain}</button>} /> : null}<button type="button" className="ws-quiet jn-out" aria-label={`${t.clear}: ${person.name}`} title={t.clear} onClick={() => clearInvite(box, person.id)}><Trash2 aria-hidden="true" /></button></span> : null}</li>
    })}</ul>
  )
}
export function Gone({ people }: { people: Person[] }) {
  const t = useJoins(), box = useBox(), [asked, setAsked] = useState(''), words = fold(asked.trim()).split(/\s+/), owner = box.one('person', box.me)?.access === 'owner'
  const shown = people.filter((one) => { const all = fold(`${one.name} ${one.role} ${one.team} ${one.email}`); return words.every((word) => all.includes(word)) }).sort((a, z) => z.left! - a.left!)
  return <>
    {people.length > LOOKED ? <label className="jn-find"><Search aria-hidden="true" /><input type="search" value={asked} placeholder={t.findGone} aria-label={t.findGone} onChange={(event) => setAsked(event.target.value)} /></label> : null}
    {shown.length ? <ul className="jn-band jn-asked">{shown.map((one) => <li key={one.id}><a href={to('people', one.id)} data-left=""><Who person={one} size={44} /><span><b>{one.name}</b><small>{one.role ? `${one.role} · ` : ''}{fill(t.wentOn, { d: dayWords(dayKey(one.left!), true) })}</small></span></a>{owner ? <Back person={one} /> : null}</li>)}</ul> : <Nothing scene="road-map" title={t.noGone} />}
  </>
}
/** From which day somebody is here again. */
export function Back({ person }: { person: Person }) {
  const box = useBox(), t = useJoins(), [on, setOn] = useState(dayKey(Date.now()))
  return <Pop label={t.bringBack} align="end" trigger={<button type="button" className="ws-quiet"><Undo2 aria-hidden="true" />{t.bringBack}</button>}>{(close) => <form className="ws-field-form ws-away-form" onSubmit={(event) => { event.preventDefault(); if (!on) return; comeBack(box, person.id, on, t.areBack); close(); go('people', person.id, 'start') }}><label>{t.fromDay}<DateBox required className="ws-box" value={on} onChange={(event) => setOn(event.target.value)} /></label><footer><Button size="sm" type="submit">{t.bringBack}</Button></footer></form>}</Pop>
}
