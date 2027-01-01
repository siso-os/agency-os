// origin: siso build. The goals, the shelf of what was reached with the faces of those who did it, and what held week after week.
import { createPortal } from 'react-dom'
import { ArrowLeft, Ellipsis, Flame, LayoutDashboard, Target, Trash2 } from 'lucide-react'
import { Button, formatCount } from '@siso-blocks/bos/ui'
import { Celebrate, Emblem, type EmblemProps } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import type { Goal, Question } from '../base/model.ts'
import { readNumber } from '../base/number.ts'
import { NotHere, Nothing as Empty } from '../base/nothing.tsx'
import { Faces, Head as PageHead } from '../base/parts.tsx'
import { Pop, PickList } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { count, go, to, words } from '../base/words.ts'
import { useRound } from '../every-page/api.ts'
import { Aim } from './aim.tsx'
import { Drawing } from './card.tsx'
import { dayOf, sayDay } from './days.ts'
import { FactRows } from './draw.tsx'
import { answerTo, averages, standsNow } from './facts.ts'
import { readyFor } from './fit.ts'
import { runningIn, standingOf, type Standing } from './goals.ts'
import { useAnswer, useNews } from './hooks.ts'
import { titleOf } from './names.ts'
import { Nothing } from './new.tsx'
import { Path, Rounds } from './path.tsx'
import { Roll } from './roll.tsx'
import { addCard, panelsOf } from './start.ts'
import { zoneOf } from '../calendar/times.ts'
import { Track, useN, willSays } from './track.tsx'

const useT = words(
  { title: 'Goals', add: 'New goal', none: 'No goal yet', shelf: 'On the shelf', row: 'Week after week', back: 'Reports', pick: 'Which figure should get somewhere?', each: 'a day from here', should: 'Even pace today', like: 'At this speed', gone: 'This goal is not here any more, or not for you to see.', more: 'More', away: 'Take this goal away', board: 'Put it on a board', made: 'What it is made of', name: 'Name of this goal', to: 'The figure to reach', who: 'Who looks after it', hooray: 'Reached', again: 'week in a row|weeks in a row', rows: 'row|rows', best: 'To the shelf' },
  { title: 'Mục tiêu', add: 'Mục tiêu mới', none: 'Chưa có mục tiêu nào', shelf: 'Trên kệ', row: 'Giữ đều từng tuần', back: 'Báo cáo', pick: 'Con số nào cần đi tới đâu?', each: 'mỗi ngày kể từ đây', should: 'Nhịp đều đến hôm nay', like: 'Với nhịp này', gone: 'Mục tiêu này không còn nữa, hoặc bạn không được xem.', more: 'Thêm', away: 'Bỏ mục tiêu này', board: 'Đặt lên bảng', made: 'Gồm những gì', name: 'Tên mục tiêu', to: 'Con số cần đạt', who: 'Ai theo dõi', hooray: 'Đã đạt', again: 'tuần liên tiếp', rows: 'dòng', best: 'Xem trên kệ' },
)
const SHAPES = ['hex', 'shield', 'seal', 'crest', 'gem', 'burst'] as const, TONES = ['gold', 'violet', 'ruby', 'bronze', 'platinum', 'info'] as const, MARKS = { orders: 'coin', lines: 'flag', buyers: 'flag', money: 'coin', payments: 'coin', stock: 'flag', hours: 'clock', customers: 'chat', checks: 'check', agents: 'bolt', table: 'flag' } as const
/** The same goal has the same trophy, on every screen and for ever. */
export function trophyOf(goal: Goal): Pick<EmblemProps, 'shape' | 'mark' | 'tone' | 'tier'> { const n = [...goal.id].reduce((sum, one) => sum + one.charCodeAt(0), 0); return { shape: SHAPES[n % SHAPES.length], tone: TONES[(n >> 2) % TONES.length], mark: MARKS[goal.ask.of], tier: 4 } }

function Row({ goal, is }: { goal: Goal; is: Standing }) {
  const n = useN()
  return <li><a href={to('numbers', 'goal', goal.id)} data-will={is.will}><h2><Faces ids={[goal.who]} size={26} />{goal.name}</h2><strong><Roll text={is.unit.whole(is.value)} /></strong><p>{n.of} {is.unit.whole(goal.to)}</p><Track is={is} goal={goal} /><footer><b>{willSays(goal, is, n)}</b>{goal.every && is.streak > 1 ? <span><Flame aria-hidden="true" />{count(is.streak, goal.every === 'week' ? n.weeks : n.months)}</span> : <span>{is.landing !== null && is.will === 'no' ? `${n.ends} ${is.unit.whole(is.landing)}` : `${n.by} ${sayDay(is.until)}`}</span>}</footer></a></li>
}
export function Goals() {
  const box = useBox(), t = useT(), n = useN(), all = useAll('goal'), lists = useAll('list'); useAll('round'); useAll('bill'); useAll('row')
  const running = runningIn(box, all), won = all.filter((one) => one.won).sort((a, z) => z.won!.at - a.won!.at), next = running.filter(({ goal, is }) => !goal.every && is.will !== 'over')
  const held = lists.filter((one) => !one.bin && !one.page).flatMap((list) => { const answer = answerTo(box, { of: 'checks', table: list.id, figure: 'share', step: 'week', many: 12 }); if (!answer) return []; const weeks = answer.dots.map((one, n) => ({ key: one.key, held: one.value === null ? (n === 11 ? undefined : null) : one.value === 100 ? true : n === 11 ? undefined : false })); let run = 0; for (const one of [...weeks].reverse()) { if (one.held) run += 1; else if (one.held === false) break } return run > 1 && !weeks.some((one, n) => one.held === null && weeks[n - 1]?.held !== null && n > 0) ? [{ list, weeks, run }] : [] }).sort((a, z) => z.run - a.run).slice(0, 6)
  return <div className="ws-sheet ws-num-goals">
    <a data-up="" className="ws-num-back" href={to('numbers')}><ArrowLeft aria-hidden="true" />{t.back}</a><PageHead title={t.title}><Do icon={<Target aria-hidden="true" />} label={t.add} onClick={() => { go('numbers', 'goal', 'new') }} /></PageHead>
    {running.length ? <ul className="ws-num-running">{running.map(({ goal, is }) => <Row key={goal.id} goal={goal} is={is} />)}</ul> : won.length ? null : <Empty scene="celebration" title={t.none} under><Button onClick={() => { go('numbers', 'goal', 'new') }}><Target aria-hidden="true" />{t.add}</Button></Empty>}
    {won.length || next.length ? <section><h2>{t.shelf}</h2><ul className="ws-num-shelf">{won.map((goal) => { const is = standingOf(box, goal); return <li key={goal.id}><a href={to('numbers', 'goal', goal.id)}><Emblem {...trophyOf(goal)} size={132} /><b>{goal.name}</b><strong>{is?.unit.whole(goal.won!.value)}</strong><small>{sayDay(dayOf(goal.won!.at, zoneOf(box)))}</small><Faces ids={goal.won!.who} size={26} most={6} /></a></li> })}{next.map(({ goal, is }) => <li key={goal.id} data-next=""><a href={to('numbers', 'goal', goal.id)}><Emblem {...trophyOf(goal)} size={132} locked progress={is.share} /><b>{goal.name}</b><strong>{is.unit.whole(goal.to)}</strong><small>{n.by} {sayDay(is.until)}</small></a></li>)}</ul></section> : null}
    {held.length ? <section><h2>{t.row}</h2><ul className="ws-num-held">{held.map(({ list, weeks, run }) => <li key={list.id}><a href={to('checks', list.id)}><b>{run}</b><span>{list.name}<small>{count(run, t.again).replace(/^\S+ /, '')}</small></span><ol aria-hidden="true">{weeks.map((one) => <li key={one.key} data-held={one.held ?? undefined} data-none={one.held === null || undefined} data-now={one.held === undefined || undefined} />)}</ol><Faces ids={list.who} size={24} most={4} /></a></li>)}</ul></section> : null}
  </div>
}
/** Every figure there is, large; pressing one asks how far it should get. */
export function NewGoal() {
  const box = useBox(), t = useT(), { lang } = useHouse(), tables = useAll('table'), found = new Map<string, Question>()
  // One of each figure. Where a day can be told, that one: only then can a goal be for a month.
  for (const { ask } of [...(['money', 'customers', 'checks', 'hours', 'agents'] as const).flatMap((of) => readyFor(box, of)), ...tables.flatMap((one) => readyFor(box, 'table', one.id))]) { if (ask.figure === 'both') continue; const one: Question = { ...ask, by: undefined, step: undefined, many: undefined }, key = JSON.stringify({ ...one, date: undefined }); if (!found.has(key) || (one.date && !found.get(key)!.date)) found.set(key, one) }
  const ideas = [...found.values()]
  return <div className="ws-sheet ws-num-goals"><a data-up="" className="ws-num-back" href={to('numbers', 'goals')}><ArrowLeft aria-hidden="true" />{t.title}</a><PageHead title={t.pick} />{ideas.length ? null : <Nothing />}<ul className="ws-num-picks">{ideas.map((ask) => { const answer = answerTo(box, ask); return answer && answer.all !== null ? <li key={JSON.stringify(ask)}><Pop label={t.add} trigger={<button type="button"><span>{titleOf(box, { ask }, lang)}</span><strong>{answer.unit.whole(answer.all)}</strong></button>}><Aim ask={ask} onDone={(goal) => { go('numbers', 'goal', goal.id) }} /></Pop></li> : null })}</ul></div>
}
export function OpenGoal({ id, at }: { id: string; at?: string }) {
  const goal = useOne('goal', id), t = useT()
  return goal ? <Whole goal={goal} at={at} /> : <NotHere title={t.gone} back={['numbers', 'goals']} backLabel={t.title} />
}
function Whole({ goal, at }: { goal: Goal; at?: string }) {
  const box = useBox(), t = useT(), n = useN(), people = usePeople(), cards = useAll('card'); useAnswer(goal.ask)
  const is = standingOf(box, goal), panels = panelsOf(box), away = () => { box.drop('goal', goal.id); go('numbers', 'goals') }, day = at && is?.facts.some((one) => one.day === at) ? at : undefined, facts = is ? (day ? is.facts.filter((one) => one.day === day) : is.facts) : [], answer = answerTo(box, goal.ask)
  return <div className="ws-sheet ws-num-open" data-goal="">
    <nav><a data-up="" className="ws-num-back" href={to('numbers', 'goals')}><ArrowLeft aria-hidden="true" />{t.title}</a><span><Pop label={t.more} align="end" className="ws-menu" trigger={<button type="button" className="ws-tool" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}>{(close) => <>
      {cards.some((one) => one.goal === goal.id) || !panels[0] ? null : <button type="button" onClick={() => { close(); go('numbers', 'board', panels[0]!.id, 'at', addCard(box, panels[0]!.id, { ask: goal.ask, as: 'number', goal: goal.id }).id) }}><LayoutDashboard aria-hidden="true" />{t.board}</button>}
      <button type="button" data-danger="" onClick={() => { close(); away() }}><Trash2 aria-hidden="true" />{t.away}</button></>}</Pop></span></nav>
    {!is || !answer ? <NotHere bare title={n.gone} onBack={away} backLabel={t.away} /> : <>
      <header>
        <div><input key={goal.name} className="ws-num-name" defaultValue={goal.name} aria-label={t.name} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} onBlur={(event) => { const name = event.target.value.trim(); if (name && name !== goal.name) box.patch('goal', goal.id, { name }) }} />
          <strong><Roll text={is.unit.whole(goal.won?.value ?? is.value)} /></strong>
          <p><label className="ws-num-to">{n.of}<input key={goal.to} inputMode="decimal" aria-label={t.to} readOnly={!!goal.won} defaultValue={formatCount(goal.to)} style={{ inlineSize: `${formatCount(goal.to).length + .4}ch` }} onBlur={(event) => { const next = readNumber(event.target.value); if (Number.isFinite(next) && next !== goal.to) box.patch('goal', goal.id, { to: next }) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /></label><span>{n.by} {sayDay(goal.won ? dayOf(goal.won.at, zoneOf(box)) : is.until)}</span>
            <Pop label={t.who} trigger={<button type="button" className="ws-num-keeper" aria-label={t.who}><Faces ids={[goal.who]} size={28} names /></button>}>{(close) => <PickList label={t.who} chosen={[goal.who]} items={[...people.values()].filter((one) => !one.left && !one.agent && one.access !== 'guest').map((one) => ({ id: one.id, label: one.name, mark: <Faces ids={[one.id]} size={22} /> }))} onPick={(who) => { box.patch('goal', goal.id, { who }); close() }} />}</Pop></p></div>
        {goal.won ? <section className="ws-num-won"><Emblem {...trophyOf(goal)} size={210} /><Faces ids={goal.won.who} size={34} most={9} /></section>
          : <section data-will={is.will}><h2>{willSays(goal, is, n)}</h2><ol>{is.landing !== null ? <li><b>{is.unit.whole(is.landing)}</b><span>{t.like}</span></li> : null}{is.adds ? <li><b>{is.unit.whole(is.should)}</b><span>{t.should}</span></li> : null}{is.perDay ? <li><b>{(is.unit.is === 'plain' ? is.unit.say : is.unit.whole)(is.perDay)}</b><span>{t.each}</span></li> : null}{is.streak > 1 ? <li><b>{is.streak}</b><span>{count(is.streak, goal.every === 'week' ? n.weeks : n.months).replace(/^\S+ /, '')}</span></li> : null}</ol></section>}
      </header>
      {is.adds ? <Path goal={goal} is={is} height={340} onOpen={(one) => { go('numbers', 'goal', goal.id, 'at', one) }} /> : goal.every ? null : <><Track is={is} goal={goal} />{averages(goal.ask) || standsNow(goal.ask) || goal.ask.date ? <Drawing ask={{ ...goal.ask, step: 'week', many: 12 }} as="line" label={goal.name} small={false} height={300} aim={goal.to} /> : null}</>}
      {goal.every ? <Rounds goal={goal} is={is} /> : null}
      <section className="ws-num-made"><header><h2>{day ? sayDay(day) : t.made}</h2><span>{count(facts.length, t.rows)}</span></header><FactRows facts={facts} answer={answer} most={30} links /></section></>}
  </div>
}
/** A goal was reached: seen once by everybody, whenever they next come by. Not in the middle of the round through every page: it would lie over the
 *  button that goes on. It waits, and comes when the round is over. */
export function Moment() {
  const box = useBox(), t = useT(), [goal, seen] = useNews(), round = useRound(); if (!goal || round) return null
  const is = standingOf(box, goal)
  return createPortal(<div className="ws-num-moment" role="dialog" aria-modal="true" aria-label={goal.name}><Celebrate title={goal.name} text={is ? is.unit.whole(goal.won!.value) : ''} emblem={trophyOf(goal)} gains={goal.won!.who.length ? [<Faces key="who" ids={goal.won!.who} size={34} most={8} />] : []} onGo={seen} onMore={() => { seen(); go('numbers', 'goals') }} /></div>, document.body)
}
