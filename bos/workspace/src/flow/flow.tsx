// origin: a partner's board of cases, its logic taken over and drawn in our hand. Work that goes through steps: every case that is on its way, whose turn
// it is and what is late (here); one case (case.tsx); and the ways they go, written down once (way.tsx).
import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, getLocale } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { DataTable, FilterGroup, FilterMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Glyph } from '../base/glyph.tsx'
import { Top } from '../base/list.tsx'
import { Marked } from '../base/marked.tsx'
import type { Case, Flow } from '../base/model.ts'
import { Faces, Head } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { clock, count, daysTo, fold, go, to, when } from '../base/words.ts'
import { flowsOf, linesOf, openCase, type Line } from './acts.ts'
import CasePage from './case.tsx'
import { mayOpen, standOf, waitsFor } from './run.ts'
import { lateFor, useT, type Said } from './say.ts'
import { WayList, WayPage } from './way.tsx'
import './flow.css'

export default function Flows({ path: [at, more] }: { path: string[] }) {
  useAll('person'); useAll('role')
  const linked = !at && typeof location !== 'undefined' && new URLSearchParams(location.search).get('case')
  if (linked) return <CasePage key={linked} id={linked} />
  if (at === 'way') return more ? <WayPage key={more} id={more} /> : <Ways />
  return at ? <CasePage key={at} id={at} /> : <Board />
}
type Show = 'all' | 'mine' | 'late' | 'approve' | 'ended'

/** So much of the way is behind it: one mark for each stage. */
export function Track({ stage, stages, late, over }: { stage: number; stages: number; late?: boolean; over?: boolean }) { return <span className="fl-track" aria-hidden="true">{Array.from({ length: stages }, (_, n) => <i key={n} data-is={over || n < stage ? 'done' : n === stage ? (late ? 'late' : 'now') : undefined} />)}</span> }
/** The same in the middle of a sentence, where a day is written small in one of the languages. */
export const inWhen = (at: number, says = byWhen(at)) => (getLocale() === 'vi' ? says[0]!.toLocaleLowerCase('vi') + says.slice(1) : says)
export const byWhen = (at: number) => { const days = daysTo(at); return days === 0 || (days === 1 && !/:/.test(when(at))) ? `${days ? `${when(at)} ` : ''}${clock(at)}` : when(at) }

function columnsFor(t: Said, waits: (line: Line) => string[], now: number): DeskColumn<Line>[] {
  return [
    { id: 'name', header: t.case, value: (one) => one.one.name, cell: (one) => <span className="ws-faced"><Glyph icon={one.flow?.icon} or="Route:neutral" size={20} tile /><span className="ws-duo"><span>{one.one.name}</span><span>{one.flow?.name}</span></span></span> },
    { id: 'where', header: t.where, priority: 2, value: (one) => one.stage / one.stages, cell: (one) => <span className="fl-where"><span>{one.turns.map((turn) => turn.step.words).join(' + ')}</span><Track stage={one.stage} stages={one.stages} late={one.late} /></span> },
    { id: 'who', header: t.who, priority: 2, value: (one) => waits(one).join(' '), cell: (one) => { const who = waits(one); return who.length && who.length < 5 ? <Faces ids={who} size={28} names={who.length === 1} /> : <span className="fl-quiet">{t.anyone}</span> } },
    { id: 'due', header: t.due, numeric: true, sortable: true, phone: 'end', value: (one) => one.due ?? null, cell: (one) => (one.due === undefined ? <span className="fl-quiet">–</span> : <time dateTime={new Date(one.due).toISOString()} data-late={one.due < now || undefined} className="fl-due">{one.due < now ? lateFor(now - one.due, t) : byWhen(one.due)}</time>) },
  ]
}
function Board() {
  const box = useBox(), t = useT(), now = useNow(60_000), cases = useAll('case'), flows = useAll('flow').filter((one) => !one.bin), [text, setText] = useState(''), [show, setShow] = useState<Show>('all'), [kind, setKind] = useState('')
  const lines = linesOf(box, now), late = lines.filter((one) => one.late), mine = lines.filter((one) => one.mine), ended = cases.filter((one) => standOf(one).state !== 'on').sort((a, z) => z.at - a.at), said = fold(text).split(/\s+/).filter(Boolean)
  const approve = mine.filter(line => line.one.by !== box.me && line.turns.some(turn => turn.step.yes && turn.asked !== box.me && waitsFor(box,line.one,turn).includes(box.me)))
  const fits = (one: Case) => (!kind || one.flow === kind) && said.every((word) => fold(`${one.name} ${flows.find((each) => each.id === one.flow)?.name ?? ''}`).includes(word)), rows = (show === 'approve' ? approve : show === 'mine' ? mine : show === 'late' ? late : lines).filter((one) => fits(one.one)), waits = (line: Line) => [...new Set(line.turns.flatMap((turn) => waitsFor(box, line.one, turn)))]
  if (!flows.length && !cases.length) return <div className="ws-sheet fl-page"><Head title={t.title} /><div className="ws-nothing fl-empty" data-under=""><Marked id="flow" icon={null} size={76} /><h2>{t.wayNone}</h2><p>{t.noneLine}</p></div><WayList /></div>
  return (
    <div className="ws-sheet fl-page">
      <Head title={t.title} act={<Begin />} />
      {lines.length ? <Top figure={formatNumber(lines.length)} says={count(lines.length, t.onWay.split('|').reverse().join('|')).replace(/^\S+ /, '')} parts={[{ id: 'late', sum: late.length, shown: formatNumber(late.length), says: t.nLate, tone: 'crit', go: () => setShow('late') }, { id: 'mine', sum: mine.filter((one) => !one.late).length, shown: formatNumber(mine.filter((one) => !one.late).length), says: t.nMine, tone: 'action', go: () => setShow('mine') }, { id: 'rest', sum: lines.filter((one) => !one.late && !one.mine).length, shown: formatNumber(lines.filter((one) => !one.late && !one.mine).length), says: t.nOthers, tone: 'neutral' }]} /> : null}
      {cases.length ? <div className="dk-tools fl-tools" role="group" aria-label={t.show}>
        <SearchInput label={t.find} placeholder={t.find} value={text} onValueChange={setText} />
        <SegmentedControl label={t.show} value={show} onValueChange={(next) => setShow(next as Show)} options={([['all', lines.length], ['mine', mine.length], ['late', late.length], ...(approve.length ? [['approve',approve.length]] : []), ['ended', ended.length]] as [Show, number][]).map(([value, n]) => ({ value, label: `${t[value]} ${formatNumber(n)}` }))} />
        {flows.length > 1 ? <FilterMenu label={t.filter} count={Number(!!kind)} onClear={() => setKind('')}><FilterGroup name={t.kind} all={t.any} value={kind} onValueChange={setKind} options={flowsOf(box).map((one) => ({ value: one.id, label: one.name, count: lines.filter((line) => line.one.flow === one.id).length }))} /></FilterMenu> : null}
      </div> : null}
      {show === 'ended' ? <Ended all={ended.filter(fits)} />
        : rows.length ? <DataTable label={t.title} rows={rows} columns={columnsFor(t, waits, now)} rowKey={(one) => one.one.id} columnFilters={false} onOpen={(one) => go('flow', one.one.id)} maxHeight="none" pageSize={50} />
          : lines.length ? <StateNotice kind="no-results" title={t.nothing} action={<Button variant="outline" size="sm" onClick={() => { setText(''); setKind(''); setShow('all') }}>{t.clear}</Button>} /> : <div className="ws-nothing fl-empty" data-under=""><Marked id="flow" icon={null} size={76} /><h2>{t.none}</h2><p>{t.noneLine}</p></div>}
      <WayList />
    </div>
  )
}
function Ended({ all }: { all: Case[] }) {
  const box = useBox(), t = useT()
  if (!all.length) return <StateNotice kind="no-results" title={t.nothing} />
  return <ul className="fl-rows">{all.slice(0, 100).map((one) => { const stand = standOf(one), flow = box.one('flow', one.flow); return <li key={one.id}><a href={to('flow', one.id)}><Glyph icon={flow?.icon} or="Route:neutral" size={20} tile /><span><b>{one.name}</b><small>{flow?.name}{stand.state === 'off' ? ` · ${t.wasStopped}${stand.ended?.why ? `: ${stand.ended.why}` : ''}` : ''}</small></span><Faces ids={stand.ended ? [stand.ended.by] : []} size={26} /><time>{when(stand.ended?.at ?? one.at)}</time></a></li> })}</ul>
}
/** The one thing to do: which way it goes, what it is about, and it is on its way. */
function Begin() {
  const box = useBox(), t = useT(), mine = flowsOf(box).filter((one) => mayOpen(box, one, box.me)), [flow, setFlow] = useState<Flow>()
  if (!mine.length) return null
  return <Pop label={t.begin} align="end" onOpen={(open) => { if (!open) setFlow(undefined) }} trigger={<Do icon={<Plus aria-hidden="true" />} label={t.begin} />}>{(close) => (flow ? <BeginForm flow={flow} onDone={close} /> : <PickList label={t.begin} find={mine.length > 7} items={mine.map((one) => ({ id: one.id, label: one.name, line: one.line, mark: <Glyph icon={one.icon} size={18} tile /> }))} onPick={(id) => setFlow(mine.find((one) => one.id === id))} />)}</Pop>
}
export function BeginForm({ flow, onDone }: { flow: Flow; onDone: () => void }) {
  const box = useBox(), t = useT(), [name, setName] = useState('')
  return <form className="ws-field-form fl-begin" onSubmit={(event) => { event.preventDefault(); if (!name.trim()) return; const { id } = openCase(box, flow, name); onDone(); go('flow', id) }}><b>{flow.name}</b><label>{t.about}<input autoFocus className="ws-box" value={name} placeholder={t.aboutEg} onChange={(event) => setName(event.target.value)} /></label><footer><Button size="sm" type="submit" disabled={!name.trim()}>{t.go}</Button></footer></form>
}
function Ways() { const t = useT(); return <div className="ws-sheet fl-page"><Head title={t.title} act={<Begin />} /><nav className="fl-up"><a href={to('flow')}>{t.title}</a><ChevronRight aria-hidden="true" /><span>{t.ways}</span></nav><WayList whole /></div> }
