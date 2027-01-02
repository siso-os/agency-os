// origin: a partner's screen, taken over as code and set on the box. The team's week: by page, by person and by kind of work, done against its target; and
// under it who did what. An owner changes a target where it stands.
import { useMemo, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { Button, Field, Input, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { FilterGroup, FilterMenu, MoreMenu } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import type { Person, StintKind, Tone } from '../base/model.ts'
import { to } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { Picture } from '../base/picture.tsx'
import { isOwner } from '../base/line.ts'
import type { Good } from '../till/goods.ts'
import { setAim } from './acts.ts'
import { ChannelFunnel } from './channel-funnel.tsx'
import { dayShort, hourOf, span } from './dates.ts'
import { useLeadWords, type LeadWords } from './lead-said.ts'
import { SPEC, addDays, spanOf, stamp } from './post.ts'
import { fill } from './said.ts'
import { AIMS, DIDS, HIGHEST, demoAims, doneOf, weekOf, type Done, type Line, type On } from './team.ts'

const onName = (t: LeadWords, on: On) => (on === 'web' ? t.o_web : on === 'others' ? t.o_others : SPEC[on].name)
export function Team({ today, goods, may }: { today: string; goods: Good[]; may: boolean }) {
  const t = useLeadWords(), me = useMe(), house = useHouse(), people = usePeople(), stints = useAll('stint'), pitches = useAll('pitch'), outlets = useAll('outlet'), [day, setDay] = useState(today), [edit, setEdit] = useState(false), owner = isOwner(me)
  const defaults = useBox().demo ? demoAims : AIMS, aims = house.aims ?? {}
  const done = useMemo(() => doneOf(stints, pitches, outlets), [stints, pitches, outlets])
  const week = useMemo(() => weekOf(done, aims, outlets, day, defaults), [done, aims, outlets, day, defaults])
  const now = week.span.from === spanOf(today, 'week').from, aimed = week.did.reduce((sum, one) => sum + (one.aim ?? 0), 0)
  const nameOf = (key: string) => { const [what, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]; return what === 'on' ? onName(t, id as On) : what === 'did' ? t[`d_${id as StintKind}`] : id === '*' ? t.everybody : people.get(id)?.name ?? id }
  const part = (title: string, lines: Line[]) => <section className="ws-mk-part"><header><h2>{title}</h2></header>{lines.length ? <ul className="ws-mk-rows">{lines.map((one) => <Aim key={one.key} line={one} name={nameOf(one.key)} person={one.key.startsWith('who:') ? people.get(one.key.slice(4)) : undefined} edit={edit && owner} />)}</ul> : <p>{t.noWho}</p>}{title === t.byWho && edit && owner ? <Common n={aims['who:*'] ?? defaults['who:*']!} /> : null}</section>
  return (
    <div className="ws-mk-week">
      <header>
        <h2>{span(week.span.from, week.span.until)}</h2>
        <Button variant="ghost" size="icon" aria-label={t.prev} title={t.prev} onClick={() => setDay(addDays(day, -7))}><ChevronLeft aria-hidden="true" /></Button>
        <Button variant="ghost" size="icon" aria-label={t.after} title={t.after} disabled={now} onClick={() => setDay(addDays(day, 7))}><ChevronRight aria-hidden="true" /></Button>
        {now ? null : <Button variant="ghost" onClick={() => setDay(today)}>{t.thisWeek}</Button>}
        <span>{owner ? <Button variant="ghost" aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? t.aimsDone : t.aims}</Button> : null}</span>
      </header>
      <Top figure={formatNumber(week.all)} says={aimed ? fill(week.all === 1 ? t.jobOneOf : t.jobsOf, { n: formatNumber(aimed) }) : week.all === 1 ? t.jobOne : t.jobs} parts={week.did.map((one) => ({ id: one.key, sum: one.done, shown: formatNumber(one.done), says: nameOf(one.key), tone: KIND[one.key.slice(4) as StintKind] }))} />
      <ChannelFunnel period={week.span} goods={goods} may={may} />
      <div className="ws-mk-board">
        <div className="ws-mk-team">{part(t.byWho, week.who)}<History done={done} goods={goods} from={week.span.from} until={week.span.until} who={week.who.map((one) => one.key.slice(4))} may={may} /></div>
        <div className="ws-mk-team">{part(t.byOn, week.on)}{part(t.byDid, week.did)}</div>
      </div>
    </div>
  )
}
/** One line: who or what, so many of so many, and a thin bar. */
function Aim({ line: { key, aim, done, percent, weeks }, name, person, edit }: { line: Line; name: string; person?: Person; edit: boolean }) {
  const t = useLeadWords(), [open, setOpen] = useState(false), before = weeks.some((one) => one.done) ? fill(t.fourWeeks, { list: weeks.map((one) => formatNumber(one.done)).join(', ') }) : undefined
  const progress = percent === undefined ? undefined : Math.min(100, percent)
  const count = progress === undefined ? formatNumber(done) : fill(t.ofAim, { aim: formatNumber(aim!), done: formatNumber(done) })
  return (
    <li className="ws-mk-aim" data-who={person ? '' : undefined} title={person ? undefined : before}>
      {person ? <Who person={person} size={44} /> : null}
      <b>{name}</b>
      <span>{count}{edit && !open && <EditTarget name={name} begin={() => setOpen(true)} />}</span>
      {progress !== undefined && <i role="progressbar" aria-label={name} aria-valuetext={count} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ inlineSize: progress + '%' }} />
      </i>}
      {person && before ? <small>{before}</small> : null}
      {open ? <SetAim id={key} name={name} aim={aim} onDone={() => setOpen(false)} /> : null}
    </li>
  )
}
function EditTarget({ name, begin }: { name: string; begin: () => void }) {
  const label = fill(useLeadWords().editAim, { name })
  return <Button type="button" title={label} aria-label={label} size="icon" variant="ghost" onClick={begin}><Pencil aria-hidden /></Button>
}

function Common({ n }: { n: number }) {
  const [editing, edit] = useState(false), t = useLeadWords()
  if (editing) return <SetAim id="who:*" aim={n} name={t.everybody} onDone={() => edit(false)} />
  return <p className="ws-mk-small ws-mk-common">{fill(t.common, { n: formatNumber(n) })}
    <EditTarget name={t.everybody} begin={() => edit(true)} />
  </p>
}

function SetAim({ id, name, aim, onDone }: { id: string; name: string; aim: number | undefined; onDone: () => void }) {
  const box = useBox(), t = useLeadWords(), [value, change] = useState(aim?.toString() ?? '')
  const target = Number(value), valid = /^[0-9]{1,4}$/.test(value.trim()) && target <= HIGHEST
  const custom = box.one('house', 'house')?.aims?.[id] !== undefined
  function apply(next?: number) { setAim(box, id, next); onDone() }
  function submit(event: FormEvent) { event.preventDefault(); if (valid) apply(target) }
  return <form onSubmit={submit} className="ws-mk-set">
    <Field label={fill(t.aimOf, { name })}>{props =>
      <Input {...props} name="aim" type="number" min={0} step={1} max={HIGHEST} inputMode="numeric" autoFocus
        value={value} onChange={event => change(event.currentTarget.value)} />}</Field>
    <Button variant="outline" type="submit" disabled={!valid}>{t.save}</Button>
    {custom && <Button type="button" variant="ghost" onClick={() => apply()}>{t.usual}</Button>}
    <Button type="button" variant="ghost" onClick={onDone}>{t.cancel}</Button>
  </form>
}
const KIND: Record<StintKind, Tone> = { web: 'action', photos: 'info', post: 'warn', again: 'neutral', other: 'ok' }, NONE = { week: true, who: '', on: '', did: '' }, PAGE = 20
function History({ done, goods, from, until, who, may }: { done: Done[]; goods: Good[]; from: string; until: string; who: string[]; may: boolean }) {
  const t = useLeadWords(), box = useBox(), { toast } = useToast(), me = useMe(), people = usePeople(), [only, setOnly] = useState(NONE), [most, setMost] = useState(PAGE), set = (part: Partial<typeof NONE>) => { setOnly({ ...only, ...part }); setMost(PAGE) }
  const within = done.filter((one) => !only.week || (one.day >= from && one.day <= until)), rows = within.filter((one) => (!only.who || one.by === only.who) && (!only.on || one.on === only.on) && (!only.did || one.did === only.did)), ons = [...new Set(done.flatMap((one) => (one.on ? [one.on] : [])))]
  const back = (one: Done) => { box.drop('stint', one.id); toast({ type: 'success', title: t.gone, action: { label: t.undo, onClick: () => { box.undo() } } }) }
  return (
    <section className="ws-mk-part" aria-label={t.logTitle}>
      <header><h2>{t.logTitle}</h2><span>{formatNumber(rows.length)}</span>
        <FilterMenu align="end" count={[!only.week, only.who, only.on, only.did].filter(Boolean).length} onClear={() => set(NONE)}>
          <FilterGroup name={t.time} value={only.week ? 'week' : 'all'} onValueChange={(value) => set({ week: value === '' ? !only.week : value === 'week' })} options={[{ value: 'week', label: `${dayShort(from)}–${dayShort(until)}` }, { value: 'all', label: t.allWeeks }]} />
          {who.length ? <FilterGroup name={t.person} value={only.who} onValueChange={(value) => set({ who: value })} options={who.map((id) => ({ value: id, label: people.get(id)?.name ?? id }))} /> : null}
          {ons.length ? <FilterGroup name={t.on} value={only.on} onValueChange={(value) => set({ on: value })} options={ons.map((value) => ({ value, label: onName(t, value) }))} /> : null}
          <FilterGroup name={t.kind} value={only.did} onValueChange={(value) => set({ did: value })} options={DIDS.map((value) => ({ value, label: t[`d_${value}`] }))} />
        </FilterMenu>
      </header>
      {rows.length ? <ul className="ws-mk-rows">{rows.slice(0, most).map((one) => (
        <li key={one.id} className="ws-mk-did"><Shown src={goods.find((good) => good.id === one.good)?.picture} person={people.get(one.by)} />
          <span><b>{one.words}</b><small>{[people.get(one.by)?.name, hourOf(stamp(new Date(one.at))), t[`d_${one.did}`], one.on && one.did !== 'web' ? onName(t, one.on) : '', one.to ? fill(t.to, { name: one.to }) : ''].filter(Boolean).join(' · ')}</small>{one.note ? <span>{one.note}</span> : null}</span>
          <MoreMenu items={[!!one.pitch && !!box.one('pitch', one.pitch) && { id: 'post', label: t.opened, render: <a href={to('posts', 'at', one.pitch)} /> }, may && one.own && (one.by === me.id || isOwner(me)) && { id: 'back', label: t.takeBack, onSelect: () => back(one) }]} />
        </li>
      ))}</ul> : <p>{done.length ? t.noLogHere : t.noLog}</p>}
      {rows.length > most ? <div><Button variant="outline" onClick={() => setMost(most + PAGE)}>{t.more}</Button></div> : null}
    </section>
  )
}
/** The product it was done for, or whoever did it. */
const Shown = ({ src, person }: { src?: string; person?: Person }) => (src || !person ? <Picture {...(src ? { src } : {})} /> : <Who person={person} size={44} />)
