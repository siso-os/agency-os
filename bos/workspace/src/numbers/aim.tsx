// origin: siso build. Setting a goal: a figure, by when, and who looks after it. It starts from where things would end up by themselves.
import { useState } from 'react'
import { Target } from 'lucide-react'
import { Button, formatCount } from '@siso-blocks/bos/ui'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import type { Goal, Question } from '../base/model.ts'
import { readNumber } from '../base/number.ts'
import { Faces } from '../base/parts.tsx'
import { words } from '../base/words.ts'
import { dayAfter, zoneOf } from '../calendar/times.ts'
import { dayOf, firstDay, inStretch, lastDay, moveStretch } from './days.ts'
import { answerTo, averages, moveOf, standsNow } from './facts.ts'
import { newGoal, roundUp } from './goals.ts'
import { figureOf, subject } from './names.ts'

const useT = words(
  { to: 'The figure to reach', less: 'No more than', reach: 'Reach', when: 'By when', month: 'This month', months: 'Every month', weeks: 'Every week', quarter: 'In three months', year: 'By the end of the year', who: 'Who looks after it', set: 'Set this goal', wrong: 'Write a figure', hours: 'hours', minutes: 'minutes' },
  { to: 'Con số cần đạt', less: 'Không quá', reach: 'Đạt', when: 'Khi nào', month: 'Tháng này', months: 'Mỗi tháng', weeks: 'Mỗi tuần', quarter: 'Trong ba tháng', year: 'Hết năm nay', who: 'Ai theo dõi', set: 'Đặt mục tiêu', wrong: 'Hãy nhập một con số', hours: 'giờ', minutes: 'phút' },
)
const WHEN = ['month', 'weeks', 'months', 'quarter', 'year'] as const
export function Aim({ ask, onDone }: { ask: Question; onDone: (goal: Goal) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), bare: Question = { ...ask, by: undefined, step: undefined, many: undefined, figure: ask.figure === 'both' ? 'left' : ask.figure }, answer = answerTo(box, bare), less = ['late', 'waiting', 'wait', 'cost', 'out'].includes(figureOf(ask)) && ask.of !== 'table', settled = !!answer && (averages(ask) || standsNow(ask))
  const month = moveOf(box, { ...bare, step: 'month', many: 2 }), guess = settled ? (answer.all ?? 0) : Math.max(month?.whole ?? 0, month?.now ?? 0, 0), first = answer?.unit.is === 'percent' ? 95 : roundUp(guess, less)
  const [amount, setAmount] = useState(formatCount(first)), [when, setWhen] = useState<(typeof WHEN)[number]>(settled ? 'months' : 'month'), [who, setWho] = useState(box.me), [wrong, setWrong] = useState(false)
  const set = () => {
    const to = readNumber(amount), today = dayOf(Date.now(), zoneOf(box)), at = inStretch(today, 'month'); if (!Number.isFinite(to)) return setWrong(true)
    const time = when === 'weeks' ? { every: 'week' as const, from: today } : when === 'months' ? { every: 'month' as const, from: today } : { from: when === 'month' ? firstDay(at) : when === 'year' ? `${today.slice(0, 4)}-01-01` : today, until: when === 'month' ? lastDay(at, 'month') : when === 'year' ? `${today.slice(0, 4)}-12-31` : dayAfter(firstDay(moveStretch(at, 'month', 3)), Number(today.slice(8)) - 1) }
    onDone(newGoal(box, { name: subject(box, ask, lang), ask: JSON.parse(JSON.stringify(bare)) as Question, ...time, start: settled || (ask.of === 'table' && !ask.date) ? (less ? Math.max(answer?.all ?? 0, to + 1) : Math.min(answer?.all ?? 0, to)) : 0, to, who }))
  }
  return <form className="ws-num-aimer" onSubmit={(event) => { event.preventDefault(); set() }}>
    <label><span>{less ? t.less : t.reach}{answer?.unit.is === 'hours' ? `, ${t.hours}` : answer?.unit.is === 'wait' ? `, ${t.minutes}` : ''}</span><input autoFocus inputMode="decimal" value={amount} aria-label={t.to} aria-invalid={wrong || undefined} style={{ inlineSize: `${Math.max(3, amount.length + .6)}ch` }} onFocus={(event) => { event.target.select() }} onChange={(event) => { setAmount(event.target.value); setWrong(false) }} /></label>
    {wrong ? <p role="alert">{t.wrong}</p> : null}
    <div role="radiogroup" aria-label={t.when}>{WHEN.map((one) => <button key={one} type="button" role="radio" aria-checked={when === one} onClick={() => { setWhen(one) }}>{t[one]}</button>)}</div>
    <div role="radiogroup" aria-label={t.who} className="ws-num-keepers">{[...people.values()].filter((one) => !one.left && !one.agent && one.access !== 'guest').map((one) => <button key={one.id} type="button" role="radio" aria-checked={who === one.id} aria-label={one.name} title={one.name} onClick={() => { setWho(one.id) }}><Faces ids={[one.id]} size={34} /></button>)}</div>
    <Button type="submit"><Target aria-hidden="true" />{t.set}</Button>
  </form>
}
