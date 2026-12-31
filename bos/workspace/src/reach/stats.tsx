// origin: siso build. "What works" view: one answer-rate figure on top, narrowing funnel bars sorted by what answers best, quiet group small-sample note, readable openers with Use button.
import { Button } from '@siso-blocks/bos/ui'
import { usePeople } from '../base/box.ts'
import { Top, type Part } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { statsOf, type DeskItem, type StatLine } from './queue.ts'
import { useReachT } from './words.ts'

export function StatsTab({ items, onUseOpener }: { items: DeskItem[]; onUseOpener: (sentence: string) => void }) {
  const t = useReachT(), people = usePeople()
  const stats = statsOf(items, people)
  const empty = !stats.bySource.length && !stats.bySender.length && !stats.byOpener.length
  if (empty) {
    return <Nothing under scene="sorting-letters" title={t.statsEmpty} line={t.statsEmptyLine} />
  }

  const parts: Part[] = [
    { id: 'written', sum: stats.overall.written, shown: String(stats.overall.written), says: t.statsWritten, tone: 'neutral' },
    { id: 'answered', sum: stats.overall.answered, shown: String(stats.overall.answered), says: t.statsAnswered, tone: 'action' },
    { id: 'calls', sum: stats.overall.calls, shown: String(stats.overall.calls), says: t.statsCall, tone: 'info' },
    { id: 'won', sum: stats.overall.won, shown: String(stats.overall.won), says: t.statsWon, tone: 'ok' },
  ]

  return (
    <div className="rc-stats">
      <Top
        figure={`${stats.overall.rate}%`}
        says={t.statsTopSays.replace('{n}', String(stats.overall.written))}
        parts={parts}
        apart
      />

      <StatsGroup title={t.statsBySource} rows={stats.bySource} />
      <StatsGroup title={t.statsBySender} rows={stats.bySender} />
      <StatsGroup title={t.statsByOpener} rows={stats.byOpener} isOpener onUse={onUseOpener} />
    </div>
  )
}

function StatsGroup({
  title,
  rows,
  isOpener,
  onUse,
}: {
  title: string
  rows: StatLine[]
  isOpener?: boolean
  onUse?: (sentence: string) => void
}) {
  const t = useReachT()
  if (!rows.length) return null
  const said = (row: StatLine) => [t.statsOf.replace('{a}', String(row.answered)).replace('{n}', String(row.written)), row.calls ? t.statsCalls.replace('{n}', String(row.calls)) : '', row.won ? t.statsWonN.replace('{n}', String(row.won)) : '', row.small ? t.statsSmall : ''].filter(Boolean).join(' · ')

  return (
    <section className="rc-stats-sec">
      <h3>{title}</h3>
      <ul className="rc-stats-rows">
        {rows.map((row) => (
          <li key={row.key} data-opener={isOpener || undefined}>
            <div><b>{row.label}</b><small>{said(row)}</small></div>
            <i className="rc-rate" aria-hidden="true"><i style={{ inlineSize: `${Math.min(100, row.rate)}%` }} data-small={row.small || undefined} /></i>
            <strong>{row.rate}%</strong>
            {isOpener && onUse ? <Button variant="outline" size="sm" onClick={() => onUse(row.label)}>{t.statsUseThis}</Button> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
