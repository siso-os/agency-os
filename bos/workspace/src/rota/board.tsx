// origin: siso build. The week as a picture: a line for each person (or each job), and on it every shift as long as it is, where it is
// in the day. A piece is taken with the hand or with the keys, and says what stands in its way before it is let go.
import { memo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ArrowLeftRight, Plus, TriangleAlert } from 'lucide-react'
import { useAll } from '../base/box.ts'
import { called } from '../base/called.ts'
import { TONE } from '../base/glyph.tsx'
import type { Lang, Leave, Post } from '../base/model.ts'
import { Who } from '../agents/face.tsx'
import { weekdayOf } from '@siso-blocks/bos'
import type { Put } from './fill.ts'
import { HARD, dayAt, type Axis } from './plan.ts'
import { brief, sayDay, sayHours, sayTimes } from './say.ts'
import { Shape, type Gap } from './shape.tsx'
import { nowOn, useHands, useHold, type Hands, type Held, type Hold } from './use-hold.ts'
import { across, type Item, type Line, type Week } from './use-week.ts'
import { sayMinutes, sayWhy, sayWrong, useT, type T } from './words.ts'

interface Drawn { days: string[]; axis: Axis; zone: string; lang: Lang; side: Week['side']; tight: boolean; posts: Map<string, Post>; people: Week['people'] }

/** What a piece says when it is read out. */
const spoken = (item: Item, { zone, lang, posts, people }: Drawn, t: T) => [item.kind === 'hole' ? `1 ${posts.get(item.one.post ?? '')?.name}: ${t.nobody}` : people.get(item.one.who ?? '')?.name ?? t.open, sayDay(dayAt(item.one.start, zone), { weekday: 'long', day: 'numeric', month: 'long' }, lang), sayTimes(item.kind === 'been' ? item.one.told! : item.one, zone), item.kind === 'hole' ? '' : posts.get(item.one.post ?? '')?.name, item.put ? sayWhy(item.put.why, lang) : '', item.wrong ? sayWrong(item.wrong, zone, lang) : ''].filter(Boolean).join(', ')

const Piece = memo(function Piece({ item, at, drawn, hands, hold, fresh, n }: { item: Item; at: string; drawn: Drawn; hands: Hands; hold: Hold; fresh?: boolean; n: number }) {
  const t = useT(), held = useHold(hold, (one) => one?.item?.id === item.id && !one.copy), { one, kind, truth, wrong } = item, { axis, days, zone, lang, side, posts, people } = drawn, post = posts.get(one.post ?? ''), place = { ...across({ axis, days }, item.day, item.from, item.until), '--lane-n': item.lane, '--n': n } as Record<string, string | number>
  if (kind === 'been') return <span className="ws-rota-been" style={{ ...place, ...TONE[post?.tone ?? 'neutral'] }} title={`${one.off ? t.takenOut : t.wasHere}: ${sayTimes(one.told!, zone)}`}>{item.clear ? <s>{brief(item.from, item.until)}</s> : null}</span>
  const person = people.get(one.who ?? ''), long = one.end - one.start, part = (at: number) => `${Math.max(0, Math.min(100, (at - one.start) / long * 100))}%`, times = brief(item.from, item.until), [begins, ends] = times.split('–'), told = <b data-long={times.length > 6 || undefined} data-odd={begins!.includes(':') || undefined}>{begins}<s>–{ends}</s></b>, said = spoken(item, drawn, t)
  return (
    <button type="button" tabIndex={-1} className="ws-rota-piece" data-id={item.id} data-at={at} data-by={side} data-kind={kind} data-open={(kind === 'duty' && !one.who) || undefined} data-draft={item.draft || undefined} data-held={held || undefined} data-fresh={fresh || undefined} data-wrong={wrong ? (HARD.has(wrong.what) ? 'hard' : 'soft') : undefined} data-missing={truth?.missing || undefined} data-now={(truth?.missing && truth.now) || undefined} style={{ ...place, ...TONE[post?.tone ?? 'neutral'] }} aria-label={said} title={said} onPointerDown={(event) => hands.take(event, item)} onClick={() => hands.open(item)}>
      {kind === 'put' ? <>{side === 'jobs' ? <span className="ws-rota-for"><Who person={person} size={20} /><b data-name="">{called(person)}</b></span> : told}<span>{sayWhy(item.put!.why, lang)}</span></> : side === 'jobs' && kind !== 'hole' ? <>{person ? <Who person={person} size={20} /> : null}<b data-name="">{person ? called(person) : t.open}</b><span>{times}</span></> : <>{told}{truth?.missing && truth.now ? <em>{sayMinutes(truth.late!, lang)} {t.late}</em> : <span>{kind === 'hole' && side === 'jobs' ? '' : post?.name}</span>}</>}
      {wrong && kind === 'duty' ? <TriangleAlert aria-hidden="true" /> : one.give ? <ArrowLeftRight aria-hidden="true" /> : null}
      {truth?.from !== undefined ? <i style={{ insetInlineStart: part(truth.from), insetInlineEnd: `calc(100% - ${part(truth.until!)})` }} data-late={truth.late || undefined} /> : null}
      {kind === 'duty' ? <><u data-edge="from" /><u data-edge="until" /></> : null}
    </button>
  )
})

const sameItem = (a: Item, z: Item) => a.id === z.id && a.one === z.one && a.kind === z.kind && a.day === z.day && a.from === z.from && a.until === z.until && a.lane === z.lane && a.draft === z.draft && a.clear === z.clear && a.put === z.put && a.wrong?.what === z.wrong?.what && a.wrong?.hours === z.wrong?.hours && a.truth?.late === z.truth?.late && a.truth?.until === z.truth?.until && a.truth?.missing === z.truth?.missing
interface RowProps { line: Line; n: number; drawn: Drawn; hands: Hands; hold: Hold; off: string; asked: string; fresh: string; name: ReactNode }
const Row = memo(function Row({ line, n, drawn, hands, hold, off, asked, fresh, name }: RowProps) {
  const t = useT(), { days, lang } = drawn, offs = new Set(off.split(' ')), asks = new Set(asked.split(' ')), news = new Set(fresh.split(' ')), full = new Set(line.items.map((one) => one.day)), who = line.person?.name ?? line.post?.name ?? t.open
  return (
    <div className="ws-rota-row" data-row={line.id} data-kind={line.person ? 'person' : line.post ? 'post' : 'open'} data-puts={line.items.some((one) => one.kind === 'put') || undefined} style={{ '--lanes': line.lanes } as Record<string, number>}>
      {name}
      <div className="ws-rota-track" data-track="" onPointerDown={(event) => { if ((event.target as HTMLElement).dataset.cell) hands.draw(event, line.id) }}>
        {days.map((day, d) => <button key={day} type="button" tabIndex={-1} data-cell="1" data-at={`${n}:${d}`} data-off={offs.has(day) ? 'yes' : asks.has(day) ? 'asked' : undefined} style={{ insetInlineStart: `${d / days.length * 100}%`, inlineSize: `${100 / days.length}%` }} aria-label={`${t.add}, ${who}, ${sayDay(day, { weekday: 'long', day: 'numeric' }, lang)}${offs.has(day) ? `, ${t.off}` : ''}`} onClick={() => hands.add(line.id, d)}>{offs.has(day) ? (full.has(d) ? null : <span>{t.off}</span>) : asks.has(day) ? (full.has(d) ? null : <span>{t.asked}</span>) : <Plus aria-hidden="true" />}</button>)}
        {line.items.map((item, i) => <Piece key={item.id} item={item} at={`${n}:${item.day}`} drawn={drawn} hands={hands} hold={hold} fresh={news.has(item.one.id)} n={i + item.day} />)}
      </div>
    </div>
  )
}, (a, z) => a.n === z.n && a.drawn === z.drawn && a.hands === z.hands && a.off === z.off && a.asked === z.asked && a.fresh === z.fresh && a.name === z.name && a.line.person === z.line.person && a.line.post === z.line.post && a.line.lanes === z.line.lanes && a.line.items.length === z.line.items.length && a.line.items.every((one, n) => sameItem(one, z.line.items[n]!)))

/** What is in the hand: it stands where it would be let go, and says what a rule says to that. */
function Ghost({ hold, drawn }: { hold: Hold; drawn: Drawn }) {
  const t = useT(), held = useHold(hold, (one) => one)
  if (!held) return null
  const { axis, days, zone, lang, side, posts, people } = drawn, post = posts.get(held.one.post ?? ''), [wrong, other] = held.wrong, at = across({ axis, days }, held.day, held.from, held.until), told = held.item?.kind === 'duty' && !held.copy ? held.item.one.told : undefined, moved = told && (told.start !== held.one.start || told.end !== held.one.end || told.who !== held.one.who), person = people.get(held.one.who ?? '')
  return (
    <>
      <i className="ws-rota-aim" style={{ insetBlockStart: held.top, blockSize: held.tall }} />
      <div className="ws-rota-ghost" data-wrong={wrong ? (HARD.has(wrong.what) ? 'hard' : 'soft') : undefined} data-up={held.up || undefined} data-end={held.day / days.length > .6 || undefined} style={{ ...at, translate: `0 ${held.top}px`, ...TONE[post?.tone ?? 'action'] }}>
        <div>{side === 'jobs' && person ? <Who person={person} size={20} /> : null}<b>{brief(held.from, held.until)}</b>{held.copy ? <Plus aria-hidden="true" /> : null}</div>
        <p><strong>{sayDay(days[held.day]!, { weekday: 'short' }, lang)} {sayTimes(held.one, zone)}</strong>{wrong ? <span data-hard={HARD.has(wrong.what) || undefined}><TriangleAlert aria-hidden="true" />{sayWrong(wrong, zone, lang)}</span> : null}{other ? <span>{sayWrong(other, zone, lang)}</span> : null}{moved ? <em>{t.wasHere} {sayTimes(told, zone)}</em> : null}</p>
      </div>
      <span role="status" className="ws-rota-said">{held.keys ? [people.get(held.one.who ?? '')?.name ?? post?.name ?? t.open, sayDay(days[held.day]!, { weekday: 'long' }, lang), sayTimes(held.one, zone), wrong ? sayWrong(wrong, zone, lang) : ''].join(', ') : ''}</span>
    </>
  )
}

const daysOff = (leaves: Leave[], who: string, days: string[], state: Leave['state']) => days.filter((day) => leaves.some((one) => one.who === who && one.state === state && one.from <= day && one.until >= day))
export interface BoardProps {
  week: Week; hold: Hold; offer: Put[]; only?: string; board: RefObject<HTMLDivElement | null>
  /** Just put there: they arrive. */ fresh: string; told?: boolean
  corner: ReactNode; foot?: ReactNode; head: (day: string, shown: ReactNode) => ReactNode; /** Asked again only when a line itself changes. */ name: (line: Line, shown: ReactNode) => ReactNode; gap: (one: Gap, piece: ReactNode, style: object) => ReactNode
  /** What stands open beside a piece. */ pop?: ReactNode
  onDrop: (held: Held) => void; onOpen: (item: Item) => void; onOut: (item: Item) => void; onNew: (row: string, day: number) => void
}
export function Board({ week, hold, offer, only, board, fresh, told, corner, foot, head, name, gap, pop, onDrop, onOpen, onOut, onNew }: BoardProps) {
  const t = useT(), { days, axis, zone, lang, side, tight, postBy, people, lines } = week, leaves = useAll('leave'), hands = useHands(hold, board, week, { onDrop, onOpen, onOut, onNew }), now = nowOn(week), today = dayAt(week.now, zone)
  const drawn = useStill<Drawn>({ days, axis, zone, lang, side, tight, posts: postBy, people }), names = useStillNames(lines, side, tight, lang, t, name), news = new Set(fresh.split(' '))
  return (
    <div className="ws-rota-board" data-days={days.length} data-tight={tight || undefined} data-offer={offer.length ? '' : undefined} data-told={told || undefined} data-side={side} style={{ '--days': days.length, '--hours': axis.span / 60 } as Record<string, number>}>
      <div className="ws-rota-top" data-top="">
        <div className="ws-rota-corner">{corner}</div>
        <Shape week={week} offer={offer} hold={hold} only={only} gap={gap} />
        <span />
        <div className="ws-rota-days">{days.map((day) => head(day, <><b>{sayDay(day, { weekday: days.length > 1 ? 'short' : 'long' }, lang)}</b><span data-today={day === today || undefined}>{Number(day.slice(8))}</span></>))}</div>
      </div>
      {/* The keys are at home on the pieces: this one hands them to the first. */}
      <div className="ws-rota-rows" ref={board} role="group" aria-label={t.rota} aria-describedby="ws-rota-keys" tabIndex={0} onKeyDown={hands.keys} onFocus={(event) => { event.currentTarget.tabIndex = event.target === event.currentTarget ? 0 : -1; hands.enter(event) }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.tabIndex = 0 }}>
        <div className="ws-rota-back" aria-hidden="true">{days.map((day) => <i key={day} data-today={day === today || undefined} data-past={day < today || undefined} data-weekend={weekdayOf(day) > 5 || undefined} />)}{now ? <b style={{ insetInlineStart: `${(now.day + now.at) / days.length * 100}%` }} /> : null}</div>
        {lines.map((line, n) => { const { person } = line, away = person?.away && person.away.until >= today ? days.filter((day) => day >= today && day <= person.away!.until) : []; return <Row key={line.id} line={line} n={n} drawn={drawn} hands={hands} hold={hold} fresh={fresh && line.items.some((one) => news.has(one.one.id)) ? fresh : ''} off={person ? [...daysOff(leaves, person.id, days, 'yes'), ...away].join(' ') : ''} asked={person ? daysOff(leaves, person.id, days, 'asked').join(' ') : ''} name={names.get(line.id)} /> })}
        <div className="ws-rota-air"><Ghost hold={hold} drawn={drawn} />{pop}</div>
      </div>
      {foot}
      <p id="ws-rota-keys" className="ws-rota-said">{t.held}</p>
    </div>
  )
}
/** The same object while all in it is the same. */
function useStill<V extends object>(next: V): V { const [kept, setKept] = useState(next); if (kept !== next && Object.keys(next).some((key) => kept[key as keyof V] !== next[key as keyof V])) { setKept(next); return next } return kept }

/** The names keep still while shifts move beside them. */
function useStillNames(lines: Line[], side: Week['side'], tight: boolean, lang: Lang, t: T, name: BoardProps['name']): Map<string, ReactNode> {
  const kept = useRef(new Map<string, { key: string; line: Line; shown: ReactNode }>()), out = new Map<string, ReactNode>()
  for (const line of lines) {
    const { person, post } = line, key = [side, tight, lang, line.hours, line.agreed].join(), had = kept.current.get(line.id)
    if (had && had.key === key && had.line.person === person && had.line.post === post) { out.set(line.id, had.shown); continue }
    const over = line.hours > line.agreed + .01, shown = person ? <><Who person={person} size={tight ? 24 : 34} /><span><b>{person.name}</b><small data-over={over || undefined}><i><u style={{ inlineSize: `${line.agreed ? Math.min(100, line.hours / line.agreed * 100) : 0}%` }} /></i>{sayHours(line.hours, lang)}{tight ? '' : ` / ${sayHours(line.agreed, lang)}`}</small></span></> : post ? <><i className="ws-rota-dot" style={TONE[post.tone]} /><span><b>{post.name}</b><small>{sayHours(line.hours, lang)} {t.h}</small></span></> : <><i className="ws-rota-dot" /><span><b>{side === 'jobs' ? t.any : t.open}</b></span></>
    const whole = name(line, shown); kept.current.set(line.id, { key, line, shown: whole }); out.set(line.id, whole)
  }
  return out
}
