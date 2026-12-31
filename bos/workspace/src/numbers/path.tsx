// origin: siso build. The way to a goal: what came in day by day, where an even pace would be, and where it goes on like this.
import { Field, type FieldProps } from '@siso-blocks/bos'
import { useBox } from '../base/box.ts'
import type { Goal } from '../base/model.ts'
import { dayAfter, zoneOf } from '../calendar/times.ts'
import { words } from '../base/words.ts'
import { dayOf, gap, inStretch, sayDay, shortly } from './days.ts'
import type { Standing } from './goals.ts'

const useT = words({ far: 'So far', pace: 'Even pace', like: 'At this speed', goal: 'Goal' }, { far: 'Đến nay', pace: 'Nhịp đều', like: 'Với nhịp này', goal: 'Mục tiêu' })
export function Path({ goal, is, height, bare, onOpen }: { goal: Goal; is: Standing; height: number; bare?: boolean; onOpen?: (day: string) => void }) {
  const t = useT(), { unit } = is, today = dayOf(Date.now(), zoneOf(useBox())), all = Math.max(1, gap(is.from, is.until)), step = Math.max(1, Math.ceil(all / 92)), days = Array.from({ length: Math.floor(all / step) + 1 }, (_, n) => dayAfter(is.from, Math.min(all, n * step))), begin = is.adds ? 0 : goal.start
  const upTo = (day: string) => is.facts.reduce((n, one) => (one.day && one.day <= day ? n + one.n : n), 0) / unit.scale, had = days.map((day) => (day <= today ? upTo(day) : null)), last = had.findLastIndex((one) => one !== null), pace = (n: number) => begin + ((goal.to - begin) * (n + 1)) / days.length, end = is.landing ?? is.value
  return <Field label={goal.name} height={height} y={[0, Math.max(goal.to, end, is.value) * 1.04]} names={days.map(shortly)} format={unit.say} short={unit.short} bare={bare} onOpen={onOpen}>{({ x, y, on, bottom, right }) => {
    const marks: ReturnType<FieldProps['children']>['marks'] = days.map((day, n) => { const value = had[n] ?? null, will = value === null && last >= 0 ? had[last]! + ((end - had[last]!) * (n - last)) / Math.max(1, days.length - 1 - last) : null; return { id: day, x: x(n), y: y(value ?? will ?? 0), said: `${sayDay(day)}: ${value === null ? `${t.like} ${unit.say(will ?? 0)}` : unit.say(value)}, ${t.pace} ${unit.say(pace(n))}`, tip: <><b>{sayDay(day)}</b><span>{value === null ? t.like : t.far}<i>{unit.short(value ?? will ?? 0)}</i></span><span>{t.pace}<i>{unit.short(pace(n))}</i></span></> } })
    const line = had.reduce((d, value, n) => (value === null ? d : `${d}${n ? `H${x(n)}V${y(value)}` : `M${x(n)} ${y(value)}`}`), ''), nought = y(0)
    return { marks, drawing: <g className="ws-num-path" data-will={goal.won ? 'won' : is.will}>
      <line x1={x(0)} x2={right} y1={y(goal.to)} y2={y(goal.to)} className="ws-num-aim" /><text x={x(0)} y={y(goal.to) - 8} className="ws-num-said">{unit.whole(goal.to)}</text>
      <path d={`M${x(0)} ${y(pace(0))}L${x(days.length - 1)} ${y(goal.to)}`} className="ws-num-ghost" />
      {line ? <><path d={`${line}V${nought}H${x(0)}Z`} className="ws-num-under" /><path d={line} pathLength={1} className="ws-num-line" /></> : null}
      {last >= 0 && last < days.length - 1 && is.landing !== null && !goal.won ? <path d={`M${x(last)} ${y(had[last]!)}L${x(days.length - 1)} ${y(end)}`} className="ws-num-ahead" /> : null}
      {last >= 0 ? <circle cx={x(last)} cy={y(had[last]!)} r={6} className="ws-num-end" /> : null}
      {on === null ? null : <line x1={x(on)} x2={x(on)} y1={8} y2={bottom} className="ws-num-cross" />}
    </g> }
  }}</Field>
}
/** The weeks or months of a goal that comes round again: what each came to, and whether it held. */
export function Rounds({ goal, is }: { goal: Goal; is: Standing }) {
  const most = Math.max(goal.to, ...is.turns.map((one) => one.value ?? 0)) * 1.08 || 1, today = dayOf(Date.now(), zoneOf(useBox()))
  return <ol className="ws-num-rounds">{is.turns.map((one) => <li key={one.key} data-held={one.held} data-now={one.key === inStretch(today, goal.every!) || undefined}><b>{one.value === null ? '–' : is.unit.short(one.value)}</b><span><i style={{ blockSize: `${((one.value ?? 0) / most) * 100}%` }} /><u style={{ insetBlockEnd: `${(goal.to / most) * 100}%` }} /></span><small>{shortly(one.key)}</small></li>)}</ol>
}
