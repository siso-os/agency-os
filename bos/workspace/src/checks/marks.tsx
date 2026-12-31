// origin: siso build. How far a round is, as a ring; how the last ones went, as one mark each; a figure over the days, as a line in its band.
import type { ReactNode } from 'react'
import { words } from '../base/words.ts'
import { dayWords } from '../fields/values.ts'
import type { Step } from '../base/model.ts'
import type { State } from './rounds.ts'

const useT = words({ done: 'done', begun: 'begun', missed: 'missed', ahead: 'today', off: 'something was wrong' }, { done: 'xong', begun: 'đang làm', missed: 'bỏ lỡ', ahead: 'hôm nay', off: 'có điều bất thường' })
const LONG = 2 * Math.PI * 21
export function Ring({ part, size = 60, children }: { part: number; size?: number; children?: ReactNode }) {
  return <span className="ws-ring" data-full={part >= 1 || undefined} style={{ inlineSize: size, blockSize: size }}><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" /><circle cx="24" cy="24" r="21" strokeDasharray={LONG} strokeDashoffset={LONG * (1 - Math.min(1, part))} data-none={part <= 0 || undefined} /></svg>{children}</span>
}
export interface Mark { day: string; state: State; off: boolean }
export function Marks({ marks }: { marks: Mark[] }) {
  const t = useT(), done = marks.filter((one) => one.state === 'done').length
  return <span className="ws-marks-line" role="img" aria-label={`${done}/${marks.length} ${t.done}`}>{marks.map((one) => <i key={one.day} data-is={one.state} data-off={one.off || undefined} title={`${dayWords(one.day)}: ${t[one.state]}${one.off ? `, ${t.off}` : ''}`} />)}</span>
}
/** The band is what the figure should be in; a point outside it is drawn in its own colour. */
export function Figures({ step, points }: { step: Step; points: { day: string; value: number }[] }) {
  const all = [...points.map((one) => one.value), step.least, step.most].filter((one) => one !== undefined), low = Math.min(...all), high = Math.max(...all), room = (high - low) * .16 || 1, y = (value: number) => 72 - ((value - low + room) / (high - low + room * 2)) * 72, x = (n: number) => (points.length < 2 ? 150 : 5 + (n / (points.length - 1)) * 290)
  const top = step.most === undefined ? 0 : y(step.most), foot = step.least === undefined ? 72 : y(step.least), last = points.at(-1), wrong = (value: number) => (step.least !== undefined && value < step.least) || (step.most !== undefined && value > step.most)
  return (
    <figure className="ws-figures"><figcaption><b>{step.words}</b>{last ? <span data-off={wrong(last.value) || undefined}>{last.value}{step.unit ? ` ${step.unit}` : ''}</span> : null}</figcaption>
      <svg viewBox="0 0 300 72" role="img" aria-label={`${step.words}: ${points.map((one) => one.value).join(', ')}`}>{step.least !== undefined || step.most !== undefined ? <rect x="0" y={top} width="300" height={Math.max(2, foot - top)} rx="5" /> : null}<polyline points={points.map((one, n) => `${x(n)},${y(one.value)}`).join(' ')} />{points.map((one, n) => (wrong(one.value) || n === points.length - 1 ? <circle key={one.day} cx={x(n)} cy={y(one.value)} r="3.6" data-off={wrong(one.value) || undefined}><title>{`${dayWords(one.day)}: ${one.value}`}</title></circle> : null))}</svg>
    </figure>
  )
}
