// origin: siso build. The marks of a quest: a ring that fills, and a card of eight weeks where each week kept is a postmark.
import type { CSSProperties, ReactNode } from 'react'
import { ArrowLeftRight, CalendarCheck, Check, CircleHelp, Clock, Eye, Heart, Handshake, ListChecks, MessageCircle, Package, Radio, RotateCcw, Scissors, Send, ShieldCheck, SquareCheck, Sun, UserPlus } from 'lucide-react'
import type { OwnRhythm, OwnWeek } from '@siso-blocks/bos'
import type { QuestWork } from '../base/model.ts'
import { words } from '../base/words.ts'
import type { Stand } from './quests.ts'
import { dayWord, fill } from './words.ts'
import './quests.css'

export function Ring({ share, size = 40, label, children }: { share: number; size?: number; label?: string; children?: ReactNode }) {
  return <span className="ws-quest-ring" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ '--share': Math.min(1, Math.max(0, share)), inlineSize: size, blockSize: size } as CSSProperties}>
    <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" pathLength="1" /><circle cx="20" cy="20" r="18" pathLength="1" /></svg><span>{children}</span>
  </span>
}
const WORK: Record<QuestWork, typeof Check> = { task: SquareCheck, check: ListChecks, answer: MessageCircle, line: MessageCircle, order: Package, cover: Handshake, thanks: Heart, clean: ShieldCheck, show: Radio, reach: Send, known: UserPlus, handover: ArrowLeftRight, commission: Scissors }
export function StandMark({ one }: { one: Stand }) {
  const { quest, is } = one, Icon = is === 'done' ? Check : is === 'looked' ? Clock : is === 'again' ? RotateCcw : is === 'unknown' ? CircleHelp : quest.counts.by === 'eye' ? Eye : WORK[quest.counts.what] ?? CalendarCheck
  return <span className="ws-quest-mark" data-is={is}><Ring share={is === 'done' ? 1 : is === 'looked' ? 0 : (one.have ?? 0) / quest.need}><Icon aria-hidden="true" /></Ring></span>
}

const useT = words(
  { title: 'Your rhythm', run: '{n} week in a row|{n} weeks in a row', begin: 'A good week to begin', fresh: 'A fresh start', now: '{n} of {all} days this week', free: 'Nothing is asked this week', set: 'Set by the house.', learned: 'Your own target, from your last weeks.', start: 'It learns your own target from your next weeks.', best: 'Longest: {n}.', grace: 'One short week a month is let pass.', used: 'This month\'s short week was let pass.',
    kept: 'kept', graced: 'let pass', away: 'days off', open: 'this week', short: 'a fresh start after it' },
  { title: 'Nhịp của bạn', run: '{n} tuần liền|{n} tuần liền', begin: 'Tuần đẹp để bắt đầu', fresh: 'Bắt đầu lại', now: '{n} trên {all} ngày tuần này', free: 'Tuần này không cần gì', set: 'Do công ty đặt.', learned: 'Mục tiêu của riêng bạn, theo những tuần gần đây.', start: 'Mục tiêu riêng sẽ có sau vài tuần tới.', best: 'Dài nhất: {n}.', grace: 'Mỗi tháng được bỏ qua một tuần thiếu.', used: 'Tuần thiếu của tháng này đã được bỏ qua.',
    kept: 'giữ nhịp', graced: 'được bỏ qua', away: 'nghỉ', open: 'tuần này', short: 'bắt đầu lại sau đó' },
)
/** Pressed by hand: each a little askew, and the same each time it is looked at. */
const askew = (start: string) => ((Date.parse(start) / 604_800_000) * 37) % 17 - 8
const SHOWN = 8
export function Stamps({ rhythm }: { rhythm: OwnRhythm }) {
  const t = useT(), { now, weeks, run } = rhythm, some = weeks.slice(-SHOWN), blank = SHOWN - some.length, says = { kept: t.kept, grace: t.graced, away: t.away, open: t.open, fresh: t.short }
  return <section className="ws-quest-stamps"><h2>{t.title}</h2>
    <p className="ws-quest-run"><strong>{run ? fill(t.run.split('|')[run === 1 ? 0 : 1]!, { n: run }) : rhythm.fresh ? t.fresh : t.begin}</strong><span>{now.goal ? fill(t.now, { n: Math.min(now.days.length, now.goal), all: now.goal }) : t.free}</span></p>
    <ol>{some.map((week) => <li key={week.start} data-is={week.state} title={`${dayWord(week.start, { day: 'numeric', month: 'long' })}: ${says[week.state]}`} style={{ '--askew': `${askew(week.start)}deg` } as CSSProperties}><Stamp week={week} /><span className="sr-only">{dayWord(week.start, { day: 'numeric', month: 'long' })}: {says[week.state]}</span></li>)}{Array.from({ length: blank }, (_, n) => <li key={n} data-is="blank" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="25" /></svg></li>)}</ol>
    <small>{[rhythm.from === 'set' ? t.set : rhythm.from === 'learned' ? t.learned : t.start, rhythm.best > run ? fill(t.best, { n: rhythm.best }) : '', rhythm.grace ? t.grace : t.used].filter(Boolean).join(' ')}</small>
  </section>
}
function Stamp({ week }: { week: OwnWeek }) {
  if (week.state === 'away') return <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="25" /><Sun x="21" y="21" width="22" height="22" /></svg>
  const [day, month] = [dayWord(week.start, { day: 'numeric' }), dayWord(week.start, { month: 'short' }).replace(/^(tháng|thg)\s*/i, 'Th')]
  return <svg viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="28" /><circle cx="32" cy="32" r="22" />
    {week.state === 'kept' ? <path d="M2 24q5-4 10 0t10 0 10 0 10 0 10 0 10 0M2 40q5-4 10 0t10 0 10 0 10 0 10 0 10 0" /> : null}
    <text x="32" y="33">{day}</text><text x="32" y="43">{month}</text>
  </svg>
}
