// origin: siso build. What the pages of the profit draw the same way: the tabs, the period, the one large figure with its line, and the figures under it.
import type { ComponentProps, ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { minorDigits } from '@siso-blocks/bos'
import { Rolling } from '../base/art.tsx'
import { useHouse } from '../base/box.ts'
import { PageTabs } from '../base/list.tsx'
import { to } from '../base/words.ts'
import { changeOf } from '../today/board.ts'
import { Course } from '../today/course.tsx'
import { LENGTHS } from './period.ts'
import { fill, lengthSays, periodIn, periodSays, useShortSum, useSum, useT } from './say.ts'
import type { usePeriod } from './use.ts'

export type When = ReturnType<typeof usePeriod>
/** The pages of this place, for whoever may see them. */
export function Tabs({ label, at, all }: { label: string; at: string; all: { id: string; label: string }[] }) {
  return <PageTabs label={label} at={at} all={all.map((one) => ({ ...one, href: to('profit', one.id) }))} />
}
/** Month, quarter or year, and one step back or on. */
export function Pick({ when, children }: { when: When; children?: ReactNode }) {
  const t = useT()
  return <div className="ws-profit-when">
    <div className="ws-layers" role="group" aria-label={t.by}>{LENGTHS.map((one) => <button key={one} type="button" aria-pressed={when.one.is === one} onClick={() => when.set(one)}>{lengthSays(t, one)}</button>)}</div>
    <div className="ws-profit-step"><button type="button" aria-label={t.before} title={t.before} onClick={() => when.go(-1)}><ChevronLeft aria-hidden="true" /></button><b aria-live="polite">{periodSays(when.one)}</b><button type="button" aria-label={t.next} title={t.next} disabled={when.running} onClick={() => when.go(1)}><ChevronRight aria-hidden="true" /></button></div>
    {children}
  </div>
}
/** The figure to see first, how it stands beside the time before, and the way it came there. */
export function Big({ name, quiet, cents, was, when, line, more, spent, children }: { name: string; quiet?: boolean; cents: number; was: number; when: When; /** Less of it is better. */ spent?: boolean; line?: string; more?: string; children?: ReactNode }) {
  const t = useT(), { currency } = useHouse(), sum = useSum(), says = sum(cents), change = changeOf(cents, was), other = `${periodIn(when.before, when.one)}${when.running ? ` ${t.sofar}` : ''}`
  return <section className="ws-profit-big" aria-label={name}>
    <header><h2 className={quiet ? 'sr-only' : undefined}>{name}</h2><strong data-less={cents < 0 || undefined} style={{ '--n': says.length } as Record<string, number>}><Rolling value={cents / 10 ** minorDigits(currency)} format={() => says} plain={says} /></strong>
      <p>{change === undefined ? (was ? <span data-plain="">{fill(t.atThis, { p: other, v: sum(was) })}</span> : null) : <span data-down={spent ? undefined : change < 0 || undefined} data-plain={spent || !change ? '' : undefined}>{!change ? null : change < 0 ? <ArrowDownRight aria-hidden="true" /> : <ArrowUpRight aria-hidden="true" />}{change ? fill(change < 0 ? t.down : t.up, { n: Math.abs(change), p: other }) : fill(t.same, { p: other })}</span>}{line ? <small>{line}</small> : null}{more ? <small>{more}</small> : null}</p>
    </header>
    {children}
  </section>
}
/** Three or four figures in one row under a hairline. */
export const Under = ({ all }: { all: { id: string; name: string; value: string; line?: string }[] }) => <dl className="ws-profit-under">{all.map((one) => <div key={one.id}><dt>{one.name}</dt><dd>{one.value}</dd>{one.line ? <small title={one.line}>{one.line}</small> : null}</div>)}</dl>
/** `Course` with compact amounts along its left edge, using the same top/low range. */
export function CourseY(props: ComponentProps<typeof Course>) {
  const short = useShortSum(), { points } = props
  const maxVal = Math.max(0, ...points.map((one) => Math.max(one.now ?? 0, one.before)))
  const minVal = Math.min(0, ...points.map((one) => Math.min(one.now ?? 0, one.before)))
  const top = Math.max(1, maxVal) * 1.06, low = minVal * 1.06
  const at = (value: number) => Math.max(0, Math.min(100, (1 - (value - low) / (top - low)) * 100))
  const marks = [...new Set([maxVal, 0, ...(minVal < 0 ? [minVal] : [])])]
    .map((value) => ({ value, pct: at(value) }))
    .filter((one, i, list) => i === 0 || list.slice(0, i).every((prev) => Math.abs(prev.pct - one.pct) >= 18))
  return (
    <div className="ws-profit-course">
      <div className="ws-profit-axis" aria-hidden="true">
        <div className="ws-profit-axis-fit">{marks.map((one) => <span key={one.value}>{short(one.value)}</span>)}</div>
        {marks.map((one) => <span key={one.value} style={{ insetBlockStart: `${one.pct}%` }}>{short(one.value)}</span>)}
      </div>
      <Course {...props} />
    </div>
  )
}
