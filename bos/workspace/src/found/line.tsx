// origin: siso build. Where a word stood over time: the first place is on top. Small in a row, large on its page.
import { dateFormat, formatNumber, intlLocale } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import type { PhraseStand } from '../base/model.ts'
import { daysFrom } from './phrase.ts'

export function Line({ stands, wide = 96, high = 28, large, label }: { stands: readonly PhraseStand[]; wide?: number; high?: number; large?: boolean; label: string }) {
  const { lang } = useHouse(), all = [...stands].sort((a, z) => (a.day < z.day ? -1 : 1)), first = all[0], last = all.at(-1); if (!first || !last || all.length < 2) return null
  const known = all.flatMap((one) => one.at ?? []), deep = Math.max(large ? 10 : 3, ...known), floor = deep + (all.some((one) => one.at === null) ? deep * .15 : 0), long = Math.max(1, daysFrom(first.day, last.day)), room = large ? { left: 34, right: 12, top: 10, foot: 26 } : { left: 2, right: 4, top: 4, foot: 4 }
  const x = (day: string) => room.left + (daysFrom(first.day, day) / long) * (wide - room.left - room.right), y = (at: number | null) => room.top + (((at ?? floor) - 1) / Math.max(1, floor - 1)) * (high - room.top - room.foot)
  const steps = [1, 3, 10, 30, 100].filter((one) => one <= deep), months = large ? [0, 1, 2, 3].map((n) => new Date(Date.parse(`${first.day}T12:00:00Z`) + (long * n * 86_400_000) / 3)) : []
  return (
    <svg className="ws-fd-line" data-large={large || undefined} viewBox={`0 0 ${wide} ${high}`} role="img" aria-label={label}>
      {large ? steps.map((one) => <g key={one}><line x1={room.left} x2={wide - room.right} y1={y(one)} y2={y(one)} /><text x={room.left - 10} y={y(one) + 4} textAnchor="end">{formatNumber(one)}</text></g>) : null}
      {months.map((one, n) => <text key={n} x={room.left + ((wide - room.left - room.right) * n) / 3} y={high - 4} textAnchor={n === 0 ? 'start' : n === 3 ? 'end' : 'middle'}>{dateFormat(intlLocale(lang), { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(one)}</text>)}
      <polyline points={all.map((one) => `${x(one.day).toFixed(1)},${y(one.at).toFixed(1)}`).join(' ')} />
      <circle cx={x(last.day)} cy={y(last.at)} r={large ? 5 : 2.5} />
    </svg>
  )
}
