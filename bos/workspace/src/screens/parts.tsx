// origin: siso build. Every part a screen can have, each with its head and its body. A part of your own: a new `is` in `PartOf`
// (base/model.ts), its words in read.ts and say.ts, and its drawing here.
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { ArrowUpRight, Clock, Hourglass, Lock, MessageCircle, Play, Plus, Square, Unlink } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { Button, SkeletonText, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import { late } from '../base/late.ts'
import { Glyph, TONE } from '../base/glyph.tsx'
import { hrefOf, rowName } from '../base/links.ts'
import { newId, type Part, type PartOf, type Person, type Press, type Table } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { clock, dayStart, to } from '../base/words.ts'
import { DAY, MINUTE, timesIn } from '../calendar/times.ts'
import { RoundPage } from '../checks/round.tsx'
import { ownOf, roundId, roundOf, today as dayNow } from '../checks/rounds.ts'
import { Asks } from '../home/asks.tsx'
import { owed } from '../inbox/owe.ts'
import { turnsOf } from '../inbox/threads.ts'
import { Face } from '../numbers/card.tsx'
import { Change } from '../tables/fields.tsx'
import { FormView } from '../tables/views.tsx'
import { makeRow } from '../fields/values.ts'
import { Talk } from '../talk/room.tsx'
import { sayIn, seesRoom } from '../talk/rooms.ts'
import { hm, running } from '../time/hours.ts'
import { pageOfHref, useHas } from '../modules.tsx'
import { Empty, PickedPart, RowsPart, useAge } from './rows.tsx'
import { saysPart } from './say.ts'
import { useRows } from './use-parts.ts'
import { useT } from './words.ts'

const Editor = late(() => import('../docs/editor.tsx'))
type Of<K extends PartOf['is']> = Extract<PartOf, { is: K }>
const big = (words: string) => words.replace(/^./, (one) => one.toUpperCase())

function Frame({ title, href, count, children, actions }: { title: ReactNode; href?: string; count?: number; children: ReactNode; actions?: ReactNode }) {
  const has = useHas(), page = pageOfHref(href), open = !page || has(page)
  return <><header><h2>{href && open ? <a href={href}>{title}</a> : title}{count ? <small>{count}</small> : null}</h2>{actions}</header><div className="ws-scr-body">{children}</div></>
}
function Lost() { const t = useT(); return <p className="ws-scr-empty"><Unlink aria-hidden="true" />{t.lost}</p> }

/** What stands in one part. Buttons and words stand above them (`Presses`). */
export function PartBody({ part }: { part: Part }) {
  const { what } = part
  switch (what.is) {
    case 'rows': return <Rows what={what} />
    case 'picked': return <Picked what={what} />
    case 'number': return <Figure what={what} />
    case 'form': return <Form what={what} />
    case 'talk': return <Room what={what} />
    case 'round': return <Round what={what} />
    case 'page': return <Page what={what} />
    case 'team': return <Team />
    case 'today': return <Today />
    case 'asks': return <div className="ws-scr-body ws-scr-asks"><Asks />{<Nothing />}</div>
    case 'waits': return <Waits />
    default: return null
  }
}
/** Shown by the stylesheet where nothing waits. */
function Nothing() { const t = useT(); return <Empty words={t.clear} /> }

/** Named by the words it was asked for with, less the "how many": "Late projects". */
function Figure({ what }: { what: Of<'number'> }) {
  const box = useBox(), has = useHas(), { lang } = useHouse(), says = what.ask.tests?.length ? big(saysPart(box, { ...what, as: 'number' }, lang).replace(/^(?:how many|bao nhiêu) /, '')) : undefined
  const href = what.ask.of === 'table' && what.ask.table ? (has('tables') ? to('tables', what.ask.table) : undefined) : has('numbers') ? to('numbers') : undefined
  return <Face ask={what.ask} as={what.as} name={says} href={href} />
}
function Rows({ what }: { what: Of<'rows'> }) {
  const box = useBox(), { lang } = useHouse(), table = useOne('table', what.table), rows = useRows(what, table)
  if (!table) return <Lost />
  return <Frame title={<><Glyph icon={table.icon} size={16} />{big(saysPart(box, { ...what, as: 'queue', group: undefined, sort: undefined }, lang).replace(/^(?:all |tất cả )/, ''))}</>} href={to('tables', table.id)} count={rows.length} actions={<AddRow table={table} />}><RowsPart what={what} table={table} /></Frame>
}
function Picked({ what }: { what: Of<'picked'> }) { const table = useOne('table', what.table); return table ? <Frame title={<><Glyph icon={table.icon} size={16} />{table.one}</>}><PickedPart table={table} /></Frame> : <Lost /> }
function Form({ what }: { what: Of<'form'> }) {
  const t = useT(), table = useOne('table', what.table); if (!table) return <Lost />
  const view = table.views.find((one) => one.kind === 'form') ?? { id: 'part', name: `${t.other} ${table.one.toLowerCase()}`, kind: 'form' as const, tests: [], sort: [], hidden: table.fields.filter((one) => ['live', 'sum', 'link', 'percent', 'long'].includes(one.type)).map((one) => one.id) }
  return <div className="ws-scr-body ws-scr-form"><FormView table={table} view={view} rows={[]} small /></div>
}
function Room({ what }: { what: Of<'talk'> }) {
  const box = useBox(), t = useT(), room = useOne('room', what.room); if (!room) return <Lost />
  return <Frame title={<><MessageCircle aria-hidden="true" />{room.name}</>} href={to('talk', room.id)}>{seesRoom(room, box.me) ? <Talk key={room.id} room={room} onThread={(id) => { location.hash = to('talk', room.id, id) }} /> : <p className="ws-scr-empty"><Lock aria-hidden="true" />{t.noRoom}</p>}</Frame>
}
function Round({ what }: { what: Of<'round'> }) {
  const list = useOne('list', what.list), day = dayNow(useNow(MINUTE)), box = useBox(), who = list && ownOf(list, box.me), kept = useOne('round', roundId(what.list, day, who)); if (!list || list.bin) return <Lost />
  return <div className="ws-scr-body ws-scr-round"><RoundPage key={day} list={list} round={roundOf(list, day, kept, who)} /></div>
}
function Page({ what }: { what: Of<'page'> }) {
  const doc = useOne('doc', what.doc); if (!doc || doc.bin) return <Lost />
  return <Frame title={<><Glyph icon={doc.icon} size={16} />{doc.title}</>} href={to('docs', doc.id)}><div className="ws-scr-page"><Suspense fallback={<SkeletonText lines={5} />}><Editor id={doc.id} body={doc.body} readOnly /></Suspense></div></Frame>
}
function Team() {
  const box = useBox(), t = useT(), has = useHas(), now = useNow(MINUTE), people = usePeople(), shifts = useAll('shift'), duties = useAll('duty'), leaves = useAll('leave'), day = dayStart(now)
  const told = duties.flatMap(({ told }) => (told?.who ? [{ ...told, who: told.who }] : [])), works = [...people.values()].filter((one) => !one.agent && !one.left && one.access !== 'guest'), key = dayNow(now)
  const on = works.flatMap((one) => { const run = running(shifts, one.id), duty = told.find((each) => each.who === one.id && each.start <= now && each.end > now); return run || duty ? [{ one, line: run?.on ? rowName(box, run.on) : duty ? box.one('post', duty.post)?.name ?? '' : one.role, time: duty ? `${t.until} ${clock(duty.end)}` : `${t.since} ${clock(run!.start)}`, run: !!run }] : [] })
  const soon = works.flatMap((one) => { const duty = on.some((each) => each.one === one) ? undefined : told.filter((each) => each.who === one.id && each.start > now && each.start < day + DAY).sort((a, z) => a.start - z.start)[0]; return duty ? [{ one, at: duty.start, line: box.one('post', duty.post)?.name ?? '', time: clock(duty.start) }] : [] }).sort((a, z) => a.at - z.at)
  const off = works.filter((one) => leaves.some((each) => each.who === one.id && each.state === 'yes' && each.from <= key && each.until >= key))
  const line = ({ one, line, time, run }: { one: Person; line: string; time: string; run?: boolean }) => { const body = <><Who person={one} size={36} /><span><b>{one.name}</b><small>{line}</small></span><time>{time}</time></>; return <li key={one.id} data-run={run || undefined}>{has('people') ? <a href={to('people', one.id)}>{body}</a> : <div>{body}</div>}</li> }
  return <Frame title={<><Clock aria-hidden="true" />{t.on}</>} href={to('rota')} count={on.length}>
    {on.length ? <ul className="ws-scr-team">{on.map(line)}</ul> : <p className="ws-scr-none">{t.nobody}</p>}
    {soon.length ? <><h3>{t.later}</h3><ul className="ws-scr-team" data-soon="">{soon.map(line)}</ul></> : null}
    {off.length ? <div className="ws-scr-away"><h3>{t.away2}</h3><Faces ids={off.map((one) => one.id)} size={28} most={6} /></div> : null}
  </Frame>
}
function Today() {
  const box = useBox(), t = useT(), has = useHas(), now = useNow(MINUTE), start = dayStart(now); useAll('day')
  const all = timesIn(box, start, start + DAY).sort((a, z) => a.start - z.start)
  return <Frame title={t.today} href={to('calendar')} count={all.length}>{all.length ? <ol className="ws-scr-times">{all.map((one) => { const on = !one.all && one.start <= now && one.end > now, body = <><time>{one.all ? '' : clock(one.start)}</time><span><b>{one.title}</b>{one.place ? <small>{one.place}</small> : null}</span><Faces ids={one.people} size={24} most={3} /></>; return <li key={one.id} data-on={on || undefined} data-past={(!one.all && one.end <= now) || undefined} style={TONE[one.tone]}>{has('calendar') ? <a href={to('calendar', one.id)}>{body}</a> : <div>{body}</div>}</li> })}</ol> : <Empty words={t.free} />}</Frame>
}
function Waits() {
  const t = useT(), has = useHas(), age = useAge(), threads = useAll('thread'), turns = useAll('turn'), box = useBox(), now = useNow(MINUTE), lives = useAll('evening'), house = useHouse(), all = useMemo(() => owed(box, now, threads), [box, now, threads, lives, house])
  return <Frame title={<><Hourglass aria-hidden="true" />{t.waits}</>} href={to('inbox')} count={all.length}>{all.length ? <ul className="ws-scr-waits">{all.slice(0, 30).map(({ id, name, since, share, thread, live }) => { const href = live ? (has('orders') ? to('orders', 'live', live.id, 'comments') : undefined) : has('inbox') ? to('inbox', id) : undefined, body = <><Who person={{ name, photo: thread?.who.photo } as Person} size={36} /><span><b>{name}</b><small>{live?.words ?? turnsOf(turns, id).findLast((each) => each.way === 'in')?.words}</small></span><time data-late={share >= 1 || undefined}>{age(since ?? thread!.at)}</time></>; return <li key={id}>{href ? <a href={href}>{body}</a> : <div>{body}</div>}</li> })}</ul> : <Empty words={t.nowait} />}</Frame>
}

/** A new row without leaving the screen: its name, and the two or three things worth asking. */
function NewRow({ table, set, onMade }: { table: Table; set?: Record<string, unknown>; onMade: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), first = table.fields[0]!, [values, setValues] = useState<Record<string, unknown>>(set ?? {})
  const ask = table.fields.slice(1).filter((one) => ['person', 'date', 'phone', 'email', 'money', 'number', 'link', 'choice'].includes(one.type) && set?.[one.id] === undefined).sort((a, z) => Number(!!z.due) - Number(!!a.due)).slice(0, 4), name = String(values[first.id] ?? '')
  return (
    <form className="ws-scr-new" onSubmit={(event) => { event.preventDefault(); if (!name.trim()) return; const row = makeRow(box, table, { ...values, [first.id]: name.trim() }); onMade(); toast({ type: 'success', title: `${t.made}: ${name.trim()}`, action: { label: t.open, onClick: () => { location.hash = hrefOf(box, { of: 'row', id: row.id }) } } }) }}>
      <input autoFocus className="ws-box" value={name} placeholder={first.name} aria-label={first.name} onChange={(event) => setValues({ ...values, [first.id]: event.target.value })} />
      <dl>{ask.map((field) => <div key={field.id}><dt>{field.name}</dt><dd><Change table={table} row={{ id: 'draft', table: table.id, order: 0, values, by: box.me, at: 0, made: 0 }} field={field} none="–" onChange={(value) => setValues({ ...values, [field.id]: value })} /></dd></div>)}</dl>
      <Button type="submit" disabled={!name.trim()}><Plus aria-hidden="true" />{t.add}</Button>
    </form>
  )
}
function AddRow({ table }: { table: Table }) { const t = useT(); return <Pop label={`${t.other} ${table.one}`} align="end" className="ws-scr-pop" trigger={<button type="button" className="ws-scr-add" aria-label={`${t.other} ${table.one.toLowerCase()}`} title={`${t.other} ${table.one.toLowerCase()}`}><Plus aria-hidden="true" /></button>}>{(close) => <NewRow table={table} onMade={close} />}</Pop> }

/** The buttons, as large as a thumb wants them. */
export function PressButton({ words, does }: { words: string; does: Press }) {
  const box = useBox(), t = useT(), has = useHas(), me = useMe(), { toast } = useToast(), table = useOne('table', does.way === 'row' ? does.table : undefined), room = useOne('room', does.way === 'say' ? does.room : undefined), run = running(useAll('shift'), me.id), now = useNow(MINUTE), [said, setSaid] = useState(0)
  switch (does.way) {
    case 'row': return table ? <Pop label={words} className="ws-scr-pop" trigger={<button type="button" className="ws-scr-press" data-main=""><Plus aria-hidden="true" /><span>{words}</span></button>}>{(close) => <NewRow table={table} set={does.set} onMade={close} />}</Pop> : null
    case 'say': return room && seesRoom(room, box.me) ? <button type="button" className="ws-scr-press" data-said={said || undefined} key={said} onClick={() => { sayIn(box, room, does.words); setSaid(said + 1); toast({ type: 'success', title: `${t.told} ${room.name}`, description: does.words }) }}><MessageCircle aria-hidden="true" /><span>{words}</span></button> : null
    case 'clock': return <button type="button" className="ws-scr-press" data-run={run ? '' : undefined} onClick={() => { if (run) box.patch('shift', run.id, { end: Math.max(Date.now(), run.start + MINUTE) }); else box.put('shift', { id: newId(), who: me.id, start: Date.now() }) }}>{run ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}<span>{run ? t.out : words}</span>{run ? <small>{hm((now - run.start) / MINUTE)}</small> : null}</button>
    case 'go': return has(does.to.split('/')[0]!) ? <a className="ws-scr-press" href={to(...does.to.split('/'))}><ArrowUpRight aria-hidden="true" /><span>{words}</span></a> : null
  }
}
