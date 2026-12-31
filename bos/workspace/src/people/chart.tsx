// origin: siso build. Who answers to whom, as a drawing you can move through. Whoever has people stands tall over them; drag somebody
// onto somebody else and they answer to them from then on. On a phone it is another page: you, who is above, who is below.
import { portraitOf } from '@siso-blocks/bos/ui'
import { useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ChevronDown, ChevronUp, Maximize2, Minus, Plus, Search, ArrowUpRight } from 'lucide-react'
import { Face } from '@siso-blocks/bos'
import { AgentFace } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import type { Person, Tone } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, words } from '../base/words.ts'
import { draw, fit, openFirst, over, shown, step, topsOf, zoomAt, type Spot, type Way } from './chart.ts'
import { above, awayNow, lineOf, stops, under } from '../base/line.ts'
import { focusOn, useMap, useSize, type Size } from './use-map.ts'
import { firstName, useSetBoss } from './who.tsx'

const useT = words(
  { find: 'Find somebody', whole: 'See all of it', near: 'Closer', far: 'Further', open: 'Show their people', fold: 'Put their people away', loose: 'Answer to nobody yet', self: 'That is the same person', loop: 'is under', gone: 'Nobody can answer to', rights: 'Not yours to move', under: 'under', page: 'Open the page', away: 'away', all: 'Everybody', chart: 'Who answers to whom', nobody: 'Nobody answers to', two: 'A look at the line' },
  { find: 'Tìm người', whole: 'Xem toàn bộ', near: 'Gần hơn', far: 'Xa hơn', open: 'Hiện người của họ', fold: 'Thu người của họ lại', loose: 'Chưa có cấp trên', self: 'Vẫn là người này', loop: 'đang dưới quyền', gone: 'Không ai có cấp trên là', rights: 'Bạn không được chuyển', under: 'dưới quyền', page: 'Mở trang', away: 'vắng mặt', all: 'Tất cả', chart: 'Ai dưới quyền ai', nobody: 'Chưa có ai dưới quyền', two: 'Sơ đồ' },
)
const TEAM: Tone[] = ['action', 'ok', 'warn', 'info']
/** The colour of each team, the same wherever the drawing is opened. */
function useTeams(people: Person[]) { return useMemo(() => new Map([...new Set(people.filter((one) => !one.agent && one.team).map((one) => one.team))].map((team, n) => [team, TEAM[n % TEAM.length]!])), [people]) }
function Portrait({ person, tone, small }: { person: Person; tone: Tone; small?: boolean }) {
  return person.photo && !person.agent ? <img src={person.photo} alt="" draggable={false} loading="lazy" /> : person.agent ? <AgentFace person={person} size={small ? 56 : 96} full /> : <em aria-hidden="true" style={TONE[tone]}><img src={portraitOf(person.name)} alt="" /></em>
}

export function Chart({ at }: { at?: string }) {
  const [ref, size] = useSize()
  return <div ref={ref} className="ws-company">{!size ? null : size.w < 520 ? <Walk at={at} /> : <Drawn size={size} at={at} />}</div>
}
/** All above somebody are open, so they can be seen. */
const opened = (people: Person[], open: Set<string>, id: string) => { const { boss } = lineOf(people), next = new Set(open); for (let up = boss.get(id); up; up = boss.get(up)) next.add(up); return next }

function Drawn({ size, at }: { size: Size; at?: string }) {
  const box = useBox(), t = useT(), people = useAll('person'), byId = usePeople(), teams = useTeams(people), move = useSetBoss(), [team, setTeam] = useState(''), [finding, setFinding] = useState(false), [found, setFound] = useState('')
  const [open, setOpen] = useState(() => (at ? opened(people, openFirst(people), at) : openFirst(people))), drawing = useMemo(() => draw(people, open), [people, open]), spots = useMemo(() => new Map(drawing.spots.map((one) => [one.id, one])), [drawing]), [now, setNow] = useState(() => at ?? drawing.spots[0]?.id ?? '')
  const { view, fly, moving, held, frame, on } = useMap(() => { const start = at ? spots.get(at) : undefined, whole = fit(drawing, size); return start ? over(start, size, whole.k) : whole }, (who, onto) => { if (stops(box, box.me, who, onto) || byId.get(who)?.boss === onto) return; stay(onto, new Set(open).add(onto), () => move(who, onto)) })
  /** Something changes and this one stays where it is on the screen. */
  function stay(id: string, next: Set<string>, run?: () => void) {
    const was = spots.get(id); run?.(); setOpen(next)
    const is = draw(box.all('person'), next).spots.find((one) => one.id === id)
    if (was && is) fly((one) => ({ ...one, x: one.x + (was.x + was.w / 2 - is.x - is.w / 2) * one.k, y: one.y + (was.y - is.y) * one.k }))
  }
  const turn = (id: string) => { const next = new Set(open); if (!next.delete(id)) next.add(id); stay(id, next) }
  const show = (id: string, near = true) => { const next = opened(people, open, id), spot = draw(people, next).spots.find((one) => one.id === id); setOpen(next); setNow(id); if (spot) fly((was) => { const x = was.x + spot.x * was.k, y = was.y + spot.y * was.k; return near || x < 20 || y < 20 || x + spot.w * was.k > size.w - 20 || y + spot.h * was.k > size.h - 20 ? over(spot, size, near ? was.k : Math.min(was.k, .85)) : was }) }
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-person]')?.dataset.person
    if (!id) return
    const way = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, Way>)[event.key]
    if (way) { event.preventDefault(); const next = step(people, id, way); if (next) { show(next, false); focusOn(frame.current, next) } }
    else if (event.key === ' ' && (spots.get(id)?.many ?? 0)) { event.preventDefault(); turn(id) }
    else if (event.key === 'Home') { event.preventDefault(); const top = topsOf(people).tops[0]; if (top) { show(top.id, false); focusOn(frame.current, top.id) } }
  }
  const carried = held && byId.get(held.id), aim = held?.over ? byId.get(held.over) : undefined, stop = held && aim ? stops(box, box.me, held.id, aim.id) : undefined, same = !!aim && carried?.boss === aim.id
  const why = stop && carried && aim ? (stop === 'loop' ? `${firstName(aim)} ${t.loop} ${firstName(carried)}` : stop === 'gone' ? `${t.gone} ${firstName(aim)}` : t[stop]) : ''
  return (
    <>
      <div className="ws-company-teams" role="group" aria-label={t.chart}>{[...teams].map(([one, tone]) => <button key={one} type="button" aria-pressed={team === one} onClick={() => setTeam(team === one ? '' : one)}><i className="ws-dot" style={TONE[tone]} />{one}</button>)}</div>
      <div ref={frame} className="ws-map" onPointerDownCapture={() => setFound('')} data-held={!!held || undefined} {...on}>
        <div role="tree" aria-label={t.chart} data-moving={moving || !!held || undefined} data-far={view.k < .5 || undefined} data-mid={(view.k >= .5 && view.k < .8) || undefined} style={{ ...sizeOf(view.k), inlineSize: drawing.w, blockSize: drawing.h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }} onKeyDown={keys}>
          <svg width={drawing.w} height={drawing.h} aria-hidden="true">{drawing.threads.map((one) => <path key={one.id} d={one.d} style={TONE[teams.get(one.team) ?? 'neutral']} data-dim={(!!team && one.team !== team) || undefined} />)}</svg>
          {drawing.loose ? <p className="ws-loose" style={{ translate: `${drawing.loose.x}px ${drawing.loose.y}px` }}>{t.loose}</p> : null}
          {drawing.spots.map((spot) => { const one = byId.get(spot.id); return one ? <Stand key={one.id} spot={spot} tone={teams.get(one.team) ?? 'neutral'} person={one} away={!!awayNow(box, one)} open={open.has(one.id)} now={one.id === now} dim={!!team && one.team !== team} found={one.id === found} is={held ? (one.id === held.id ? 'held' : one.id === aim?.id && !same ? (stop ? 'no' : 'yes') : undefined) : undefined} onTurn={() => turn(one.id)} onNow={() => setNow(one.id)} says={{ open: t.open, fold: t.fold, away: t.away }} /> : null })}
        </div>
        {held && carried ? <div className="ws-lifted" data-no={!!stop || undefined} style={{ translate: `${held.x}px ${held.y}px` }}><span>{carried.agent ? <AgentFace person={carried} size={46} /> : <Face name={carried.name} src={carried.photo} size={46} />}</span><b>{carried.name}</b>{aim && !same ? <small>{why || `${t.under} ${firstName(aim)}`}</small> : null}</div> : null}
        <div className="ws-map-do" data-still="" role="toolbar" aria-label={t.two}>
          <Pop label={t.find} side="top" align="end" open={finding} onOpen={setFinding} trigger={<button type="button" aria-label={t.find}><Search aria-hidden="true" /></button>}><PickList label={t.find} items={shown(people).map((one) => ({ id: one.id, label: one.name, line: one.role, mark: one.agent ? <AgentFace person={one} size={26} /> : <Face name={one.name} src={one.photo} size={26} /> }))} onPick={(id) => { setFinding(false); show(id); setFound(id) }} /></Pop>
          <button type="button" aria-label={t.far} onClick={() => fly((was) => zoomAt(was, was.k / 1.35, size.w / 2, size.h / 2))}><Minus aria-hidden="true" /></button><button type="button" aria-label={t.near} onClick={() => fly((was) => zoomAt(was, was.k * 1.35, size.w / 2, size.h / 2))}><Plus aria-hidden="true" /></button>
          <button type="button" aria-label={t.whole} title={t.whole} onClick={() => fly(fit(drawing, size))}><Maximize2 aria-hidden="true" /></button>
        </div>
      </div>
    </>
  )
}
/** Words keep their size on the screen while the drawing shrinks, as far as a card can hold them. */
const sizeOf = (k: number) => ({ '--t': Math.round(Math.min(2.1, Math.max(1, .96 / k)) * 20) / 20 }) as CSSProperties
function Stand({ spot, person, tone, away, open, now, dim, found, is, onTurn, onNow, says }: { spot: Spot; person: Person; tone: Tone; away: boolean; open: boolean; now: boolean; dim: boolean; found: boolean; is?: 'held' | 'yes' | 'no'; onTurn: () => void; onNow: () => void; says: { open: string; fold: string; away: string } }) {
  return (
    <div className="ws-stand" data-person={person.id} data-carry={person.id} data-big={spot.big || undefined} data-agent={person.agent || undefined} data-away={away || undefined} data-now={now || undefined} data-dim={dim || undefined} data-found={found || undefined} data-is={is} style={{ inlineSize: spot.w, blockSize: spot.h, translate: `${spot.x}px ${spot.y}px` }}>
      <a role="treeitem" aria-level={spot.level} aria-expanded={spot.many ? open : undefined} aria-label={`${person.name}, ${person.role}`} tabIndex={now ? 0 : -1} draggable={false} href={to(person.agent ? 'agents' : 'people', person.id)} onFocus={onNow}><span><Portrait person={person} tone={tone} small={!spot.big} /></span><div><b>{person.name}</b><small>{away ? says.away : person.role}</small></div></a>
      {spot.many ? <button type="button" data-still="" tabIndex={-1} aria-expanded={open} aria-label={`${open ? says.fold : says.open}: ${person.name}`} onClick={onTurn}>{spot.many}{open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}</button> : null}
    </div>
  )
}

/** On a phone: one person, and one tap to whoever is above, beside or below. */
function Walk({ at }: { at?: string }) {
  const box = useBox(), t = useT(), people = usePeople(), all = useAll('person'), teams = useTeams(all), person = people.get(at ?? box.me) ?? people.get(box.me)!, up = above(box, person.id).reverse(), down = under(box, person.id), { loose } = topsOf(all), walk = (id: string) => go('people', 'chart', id)
  return (
    <div className="ws-walk" key={person.id}>
      {up.length ? <ol aria-label={t.chart}>{up.map((one) => <li key={one.id} data-away={!!awayNow(box, one) || undefined}><button type="button" onClick={() => walk(one.id)}><Face name={one.name} src={one.photo} size={44} /><span><b>{one.name}</b><small>{awayNow(box, one) ? t.away : one.role}</small></span></button></li>)}</ol> : null}
      <a href={to(person.agent ? 'agents' : 'people', person.id)} aria-label={`${t.page}: ${person.name}`}><span><Portrait person={person} tone={teams.get(person.team) ?? 'neutral'} /></span><b>{person.name}<ArrowUpRight aria-hidden="true" /></b><small>{person.role}{awayNow(box, person) ? <i> · {t.away}</i> : null}</small></a>
      {down.length ? <ul>{down.map((one) => { const many = under(box, one.id).length; return <li key={one.id} data-away={!!awayNow(box, one) || undefined}><button type="button" onClick={() => walk(one.id)}>{one.agent ? <AgentFace person={one} size={48} /> : <Face name={one.name} src={one.photo} size={48} />}<span><b>{one.name}</b><small>{awayNow(box, one) ? t.away : one.role}</small></span>{many ? <em>{many}<ChevronDown aria-hidden="true" /></em> : null}</button></li> })}</ul> : null}
      {!up.length && loose.length && person.access === 'owner' ? <section><h2>{t.loose}</h2><ul>{loose.map((one) => <li key={one.id}><button type="button" onClick={() => walk(one.id)}><Face name={one.name} src={one.photo} size={48} /><span><b>{one.name}</b><small>{one.role}</small></span></button></li>)}</ul></section> : null}
    </div>
  )
}
