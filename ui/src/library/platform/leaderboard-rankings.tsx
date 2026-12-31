// uihub: siso:dashboard-standings
// SISO wrote this on 2026-12-30 to replace a vendored leaderboard.
import { useKitT } from '../../i18n/kit.ts'

export interface LeaderRow {
  id: string
  name: string
  byline?: string
  value: number
  change?: number
}

interface StandingsProps {
  rows: LeaderRow[]
  format: (value: number) => string
  unit?: string
  loading?: boolean
  onOpen?: (row: LeaderRow) => void
}

function RankChange({ places }: { places: number }) {
  const t = useKitT()
  const direction = places > 0 ? 'up' : places < 0 ? 'down' : 'same'
  return <small data-direction={direction}>{t(`leaderboard.${direction}`, { n: Math.abs(places) })}</small>
}

export function Standings({ rows, format, unit, loading, onOpen }: StandingsProps) {
  const t = useKitT()
  if (loading || !rows.length) return <p role="status">{t(loading ? 'loading.list' : 'empty.data')}</p>

  return (
    <ol role="list">
      {rows.map((row, index) => {
        const { change, value } = row
        const movement = change != null && Number.isFinite(change) ? change : undefined
        const content = (
          <>
            <span className="kit-place">
              <span className="sr-only">{t('leaderboard.rank', { n: index + 1 })}</span>
              <span aria-hidden="true">{index + 1}</span>
            </span>
            <span>{row.name}{row.byline && <small>{row.byline}</small>}</span>
            <span className="kit-score">
              {Number.isFinite(value) ? <>{format(value)}{unit && ' ' + unit}</> : '—'}
              {movement != null && <RankChange places={movement} />}
            </span>
          </>
        )
        return (
          <li key={row.id}>
            {onOpen
              ? <button type="button" className="kit-standing" onClick={() => onOpen(row)}>{content}</button>
              : <div className="kit-standing">{content}</div>}
          </li>
        )
      })}
    </ol>
  )
}
