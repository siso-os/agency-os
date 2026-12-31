// origin: siso build. The teams: a colour, whoever leads it, who is in it, and what somebody new in it begins with. Under them what everybody new begins
// with, the address to come in by, and the steps. Everybody reads the teams; an owner changes them.
import { useState } from 'react'
import { Check, ClipboardCopy, Plus, Trash2, UserRound, X } from 'lucide-react'
import { Button, Select, useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { TONE } from '../base/glyph.tsx'
import { newId, type House, type StayStep, type Team, type Tone } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { EditName, Faces } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { count, to } from '../base/words.ts'
import { newKey } from '../doors/keys.ts'
import { useCopied } from '../doors/use-window.ts'
import { PickPerson } from '../tables/fields.tsx'
import { useJoins } from './joins.ts'
import { isOwner, works } from '../base/line.ts'
import { PickRole } from './start.tsx'
import { teamKeeps } from '../customers/who.ts'
import { addTeam, dropTeam, membersOf, setTeam, TEAM, teamsOf } from '../base/teams.ts'
import { opensWhat, stepsFor } from './ways-in.ts'
import { firstName } from './who.tsx'
import './joins.css'

const TONES: Tone[] = ['action', 'ok', 'warn', 'info', 'crit', 'neutral']
export function AddTeam() {
  const box = useBox(), t = useJoins(), [wrong, setWrong] = useState(false)
  return isOwner(useMe()) ? <Pop label={t.newTeam} align="end" onOpen={() => setWrong(false)} trigger={<Do icon={<Plus aria-hidden="true" />} label={t.newTeam} />}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); const name = String(new FormData(event.currentTarget).get('name') ?? '').trim(); if (!name) return; if (addTeam(box, name)) close(); else setWrong(true) }}><input autoFocus name="name" className="ws-box" placeholder={t.teamName} aria-label={t.teamName} />{wrong ? <small role="alert">{t.taken}</small> : null}<footer><Button size="sm" type="submit">{t.add}</Button></footer></form>}</Pop> : null
}
export function Teams() {
  const box = useBox(), t = useJoins(), owner = isOwner(useMe()); useAll('person'); useAll('row'); useHouse()
  const teams = teamsOf(box), keeps = teamKeeps(box)
  return <>{teams.length ? <ul className="jn-teams">{teams.map((one) => <One key={one.id} team={one} owner={owner} keeps={keeps.get(one.id) ?? 0} />)}</ul> : <Nothing card="birds-name-cards" under scene="road-map" title={t.noTeams} line={t.noTeamsLine} />}{owner ? <Fresh /> : null}</>
}
function One({ team, owner, keeps }: { team: Team; owner: boolean; /** Customers its people look after. */ keeps: number }) {
  const box = useBox(), t = useJoins(), people = usePeople(), { toast } = useToast(), roles = useAll('role'), all = membersOf(box, team), lead = people.get(team.lead ?? ''), own = (team.roles ?? []).flatMap((id) => roles.find((one) => one.id === id)?.name ?? []), set = (part: Partial<Team>) => { if (!setTeam(box, team, part)) toast({ type: 'error', title: t.taken }) }
  const face = <>{lead ? <Face name={lead.name} src={lead.photo} size={32} /> : <UserRound aria-hidden="true" />}<span><small>{t.lead}</small><b>{lead ? firstName(lead) : t.noLead}</b></span></>
  return (
    <li style={TONE[team.tone]}>
      {owner ? <Pop label={t.colour} trigger={<button type="button" className="jn-tone" aria-label={`${t.colour}: ${team.name}`}><i /></button>}>{(close) => <div className="jn-tones">{TONES.map((one) => <button key={one} type="button" style={TONE[one]} aria-label={one} aria-pressed={one === team.tone} onClick={() => { set({ tone: one }); close() }}><i /></button>)}</div>}</Pop> : <span className="jn-tone"><i /></span>}
      <span>{owner ? <EditName key={team.name} value={team.name} label={t.teamName} placeholder={t.teamName} onChange={(name) => { if (name.trim() && name.trim() !== team.name) set({ name }) }} /> : <b>{team.name}</b>}<small>{all.length ? count(all.length, t.members) : t.nobody}{keeps ? <> · <a href={to('customers', 'all', TEAM + team.id)}>{count(keeps, t.keeps)}</a></> : null}</small></span>
      {owner ? <Pop label={t.lead} trigger={<button type="button" className="jn-lead">{face}</button>}>{(close) => <PickPerson label={t.lead} chosen={team.lead ? [team.lead] : []} only={works} onPick={(id) => { set({ lead: id === team.lead ? undefined : id }); close() }} />}</Pop> : <span className="jn-lead">{face}</span>}
      <Faces ids={all.map((one) => one.id)} size={30} most={6} />
      {owner && roles.length ? <Pop label={t.role} align="end" trigger={<button type="button" className="jn-lead"><span><small>{t.role}</small><b>{own.join(', ') || t.house}</b></span></button>}><PickRole chosen={team.roles ?? []} onPick={(ids) => set({ roles: ids.length ? ids : undefined })} /></Pop> : null}
      {owner ? <Pop label={t.drop} align="end" trigger={<button type="button" className="ws-quiet jn-out" aria-label={`${t.drop}: ${team.name}`}><Trash2 aria-hidden="true" /></button>}>{(close) => <div className="ws-field-form"><small>{t.dropLine}</small><footer><Button size="sm" variant="outline" onClick={() => { dropTeam(box, team); close(); toast({ type: 'info', title: team.name, action: { label: t.undo, onClick: () => { box.undo() } } }) }}>{t.drop}</Button></footer></div>}</Pop> : null}
    </li>
  )
}
/** What everybody new begins with. */
function Fresh() {
  const box = useBox(), t = useJoins(), house = useHouse(), roles = useAll('role'), joins = house.joins ?? {}, set = (part: NonNullable<House['joins']>) => box.patch('house', 'house', { joins: { ...box.one('house', 'house')!.joins, ...part } }), given = (joins.roles ?? []).filter((id) => roles.some((one) => one.id === id)), says = opensWhat(box, { access: 'member', roles: given }, house.lang)
  const link = joins.open ? new URL(to('door', joins.open.key), location.href).href : '', [copied, copy] = useCopied(link), steps = stepsFor(house), save = (next: StayStep[]) => set({ steps: next })
  return (
    <div className="jn-fresh">
      <header><h2>{t.fresh}</h2><p>{t.freshLine}</p></header>
      <section><h3>{t.gets}</h3><div><p data-open={says.open || undefined}>{says.open ? t.everything : says.words}</p>{roles.length ? <Pop label={t.give} align="end" trigger={<button type="button" className="ws-do" data-quiet="">{t.give}</button>}><PickRole chosen={given} onPick={(ids) => set({ roles: ids.length ? ids : undefined })} /></Pop> : <a className="ws-do" data-quiet="" href={to('settings', 'roles')}>{t.give}</a>}</div></section>
      {box.source.invite ? <section><h3>{t.address}</h3><div><p>{joins.open ? <>{t.addressOn}{given.length ? null : ` ${t.needsRole}`}</> : t.addressOff}</p>{joins.open ? <span><button type="button" className="ws-do" data-quiet="" onClick={copy}>{copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}{copied ? t.copied : t.copy}</button><button type="button" className="ws-quiet" onClick={() => set({ open: undefined })}>{t.turnOff}</button></span> : <button type="button" className="ws-do" data-quiet="" onClick={() => set({ open: { key: newKey(), by: box.me, at: Date.now() } })}>{t.turnOn}</button>}</div>
        {joins.open && given.length ? <div className="ws-two" role="group" aria-label={t.address}>{([false, true] as const).map((free) => <button key={String(free)} type="button" aria-pressed={!!joins.open!.free === free} onClick={() => set({ open: { key: joins.open!.key, by: joins.open!.by, at: joins.open!.at, ...(free ? { free: true } : {}) } })}>{free ? t.noYes : t.sayYes}</button>)}</div> : null}</section> : null}
      <section><h3>{t.steps}</h3><p>{t.stepsLine}</p>
        <ol className="jn-plan">{steps.map((one, n) => <li key={one.id}><b>{n + 1}</b><EditName key={one.words} value={one.words} label={t.stepWords} placeholder={t.stepWords} onChange={(words) => { if (words.trim()) save(steps.map((each) => (each.id === one.id ? { ...each, words: words.trim() } : each))) }} />{one.sees ? <small>{t.sees_}</small> : <Select className="ws-box" aria-label={`${t.whom}: ${one.words}`} value={one.whose} onChange={(event) => save(steps.map((each) => (each.id === one.id ? { ...each, whose: event.target.value as StayStep['whose'] } : each)))}>{(['them', 'above', 'owner'] as const).map((who) => <option key={who} value={who}>{t[`w_${who}`]}</option>)}</Select>}<button type="button" className="ws-quiet jn-out" aria-label={`${t.takeStep}: ${one.words}`} disabled={steps.length < 2} onClick={() => save(steps.filter((each) => each.id !== one.id).map((each) => (each.after?.includes(one.id) ? { ...each, after: each.after.filter((id) => id !== one.id) } : each)))}><X aria-hidden="true" /></button></li>)}</ol>
        <form onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget, words = String(new FormData(form).get('words') ?? '').trim(); if (words) { save([...steps, { id: newId(), words, whose: 'above' }]); form.reset() } }}><input name="words" className="ws-box" placeholder={t.stepWords} aria-label={t.newStep} /><button type="submit" className="ws-do" data-quiet=""><Plus aria-hidden="true" />{t.newStep}</button>{joins.steps ? <button type="button" className="ws-quiet" onClick={() => set({ steps: undefined })}>{t.usual}</button> : null}</form>
      </section>
    </div>
  )
}
