// origin: siso build. One card: a question, its figure, how it moved, and the drawing that says it best. The same face stands on a board,
// in a page, in a message and on the wall.
import { createContext, memo, use, type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { useBox, useHouse, useOne } from '../base/box.ts'
import type { BoardFilter, Card, Goal, Question } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { Figured, Unread } from '../base/reading.tsx'
import { go, to } from '../base/words.ts'
import { Draw, FactRows, Spark } from './draw.tsx'
import { averages, moveOf, needs, refuseAsk, withFilter, type Answer } from './facts.ts'
import { drawnAs } from './fit.ts'
import { standingOf, type Standing } from './goals.ts'
import { useAnswer, useRoom, useSeen } from './hooks.ts'
import { figureOf, span, titleOf } from './names.ts'
import { Path } from './path.tsx'
import { MoveChip, movedBy, Roll } from './roll.tsx'
import { useClosed } from '../roles/sees.ts'
import { shortly } from './days.ts'
import { Track, useN, willSays } from './track.tsx'
import './numbers.css'

/** Set inside small static previews so figures render plain text instead of mid-roll digit stacks. */
export const StillContext = createContext(false)

/** The figure a card is about: this stretch as far as it has come, how things stand, or all of it. */
export function headOf(answer: Answer, box: Parameters<typeof moveOf>[0]): { value: number | null; when: 'day' | 'week' | 'month' | 'now' | null; move: ReturnType<typeof moveOf> } {
  if (!answer.step) {
    const move = answer.ask.only?.days ? moveOf(box, answer.ask, Date.now(), answer.ask.compare === 'year') : null
    return { value: answer.all, when: answer.stands ? 'now' : null, move }
  }
  const move = moveOf(box, answer.ask, Date.now(), answer.ask.compare === 'year')
  return { value: answer.stands || !move ? answer.all : move.now, when: answer.stands ? 'now' : answer.step, move }
}
/** The words beside a figure: which days it is about, and what it is held against. */
export function besideOf({ ask, stands }: Answer, { when, move }: Pick<ReturnType<typeof headOf>, 'when' | 'move'>, t: ReturnType<typeof useN>, l: 0 | 1): { when: string; vs: string } {
  const days = stands ? undefined : ask.only?.days
  return { when: days ? span('day', days, l) : when ? t[when] : '', vs: !move ? '' : ask.compare === 'year' ? t.vsyear : days ? t.vsdays.replace('{n}', String(days)) : t[`${stands ? 'ago' : 'vs'}${move.step}`] }
}
export function Head({ answer, big, still }: { answer: Answer; big?: boolean; still?: boolean }) {
  const box = useBox(), t = useN(), { lang } = useHouse(), inStill = use(StillContext), frozen = still || inStill, { value, when, move } = headOf(answer, box), beside = besideOf(answer, { when, move }, t, lang === 'vi' ? 1 : 0), moved = move && movedBy(move, answer.unit, answer.ask.of === 'table' ? undefined : figureOf(answer.ask), lang), since = useQuietSince(), said = value === null ? '–' : answer.unit.whole(value), read = heldBack(said, since), text = read.is === 'read' ? said : '—'
  if (read.is === 'unread') return <div className="ws-num-head" data-big={big || undefined}><strong>{text}</strong><p><Unread since={since} /></p></div>
  const extraCurs = answer.currencies.length > 1 ? answer.currencies.slice(1) : []
  return <div className="ws-num-head" data-big={big || undefined}>
    <strong>{frozen ? text : <Roll text={text} />}</strong>
    {extraCurs.length ? <div className="ws-num-curs">{extraCurs.map((c) => <span key={c.currency} className="ws-num-cur">{c.all === null ? '–' : c.unit.whole(c.all)}</span>)}</div> : null}
    <p>{moved ? <><MoveChip moved={moved} /> <span>{beside.vs}</span></> : beside.when ? <span>{beside.when}</span> : averages(answer.ask) ? <span>{t.average}</span> : null}</p>
  </div>
}

export function Turns({ is, unit }: { is: Standing; unit: string }) { return <ol className="ws-num-turns" aria-label={`${is.streak} ${unit}`}>{is.turns.map((one) => <li key={one.key} data-held={one.held} />)}</ol> }
function GoalFace({ goal, title, still }: { goal: Goal; title: ReactNode; still?: boolean }) {
  const box = useBox(), t = useN(), inStill = use(StillContext), frozen = still || inStill, [at, room] = useRoom(), since = useQuietSince(), is = standingOf(box, goal); if (!is) return <>{title}<p className="ws-num-empty">{t.gone}</p></>
  const read = heldBack(is.unit.whole(goal.won?.value ?? is.value), since), text = read.is === 'read' ? read.value : '—'
  return <>{title}<div className="ws-num-goal"><div className="ws-num-head"><strong>{frozen ? text : <Roll text={text} />}</strong><p>{read.is === 'unread' ? <Unread since={since} /> : <span>{t.of} {is.unit.whole(goal.to)}</span>}</p></div><div ref={at} className="ws-num-way">{is.adds && !goal.won && room.height > 130 ? <Path goal={goal} is={is} height={room.height} bare /> : null}</div><footer><Track is={is} goal={goal} /><p data-will={goal.won ? 'won' : is.will}><b>{willSays(goal, is, t)}</b><span>{goal.won ? null : is.landing !== null && is.will === 'no' ? `${t.ends} ${is.unit.whole(is.landing)}` : `${t.by} ${shortly(is.until)}`}</span><Faces ids={[goal.who]} size={24} /></p></footer></div></>
}

/** The drawing with its room measured, once it has come into sight. */
export function Drawing({ ask, as, label, onOpen, small = true, height, before, aim }: { ask: Question; as: Parameters<typeof Draw>[0]['as']; label: string; onOpen?: (key: string) => void; small?: boolean; height?: number; before?: (number | null)[]; aim?: number }) {
  const [at, room] = useRoom(), answer = useAnswer(ask)
  return <div ref={at} className="ws-num-room" style={height ? { blockSize: height } : undefined}>{answer && room.width > 20 ? <Draw answer={answer} as={as} label={label} width={room.width} height={height ?? room.height} small={small && room.width < 560} onOpen={onOpen} before={before} aim={aim} /> : null}</div>
}
export interface FaceProps { ask: Question; as?: Card['as']; name?: string; goal?: string; href?: string; still?: boolean; onOpen?: (key: string) => void; children?: ReactNode }
export function Face({ ask, as, name, goal: aim, href, still, onOpen, children }: FaceProps) {
  const box = useBox(), t = useN(), { lang } = useHouse(), [at, seen] = useSeen(), denied = refuseAsk(box, box.me, ask), answer = useAnswer(ask, seen && !denied), closed = useClosed(needs(box, ask)), since = useQuietSince(), goal = useOne('goal', aim), title = goal ? goal.name : titleOf(box, { ask, name }, lang, as), heading = <h3>{href ? <a href={href} draggable={false}>{title}</a> : title}</h3>
  const inside = (): ReactNode => {
    if (denied) return <>{heading}<p className="ws-num-empty ws-num-denied"><Lock aria-hidden="true" /><span>{denied}</span></p></>
    if (answer === undefined) return heading
    if (closed) return <>{heading}<p className="ws-num-empty"><Figured of={closed} say={() => null} /></p></>
    if (answer === null) return <>{heading}<p className="ws-num-empty">{t.gone}</p></>
    if (goal) return <GoalFace goal={goal} title={heading} still={still} />
    const drawn = drawnAs(answer, as)
    if (!answer.facts.length && !answer.stands) return <>{heading}<div className="ws-num-empty">{since === null ? <><strong>{answer.unit.whole(0)}</strong><p>{t.none}</p></> : <Figured of={{ is: 'unread', since }} say={() => null} />}</div></>
    if (drawn === 'number') return <>{heading}<Head answer={answer} still={still} />{answer.step ? <Spark answer={answer} /> : <div className="ws-num-few"><FactRows facts={answer.facts} answer={answer} most={5} /></div>}</>
    return <><header>{heading}{figureOf(ask) === 'both' || drawn === 'ring' || drawn === 'pivot' ? null : <Head answer={answer} still={still} />}</header><Drawing ask={ask} as={drawn} label={title} onOpen={onOpen} /></>
  }
  return <div ref={at} className="ws-num-face" data-as={goal ? 'goal' : (answer && drawnAs(answer, as)) || as}>{inside()}{children}</div>
}
export const openCard = (id: string) => (key: string) => { go('numbers', 'card', id, 'at', key || '-') }
export const CardFace = memo(function CardFace({ card, filter, href, onOpen, still, dragged }: { card: Card; filter?: BoardFilter; href?: string; onOpen?: (key: string) => void; /** Nothing to press: on the wall. */ still?: boolean; dragged?: () => boolean }) {
  const ask = withFilter(card.ask, filter)
  const link = href ?? (still ? undefined : card.goal ? to('numbers', 'goal', card.goal) : to('numbers', 'card', card.id))
  const open = onOpen ?? (still ? undefined : (key: string) => { if (!dragged?.()) openCard(card.id)(key) })
  return <Face ask={ask} as={card.as} name={card.name} goal={card.goal} still={still} href={link} onOpen={open} />
})
/** A card by its id, wherever it is carried: a page, a message. */
export function LiveCard({ id }: { id: string }) {
  const card = useOne('card', id), t = useN()
  if (!card) return <p className="ws-num-lost"><Lock aria-hidden="true" />{t.hidden}</p>
  return <section className="ws-num-live" data-tall={card.tall || undefined}><CardFace card={card} /></section>
}
