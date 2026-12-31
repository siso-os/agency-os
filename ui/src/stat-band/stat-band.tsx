// uihub: siso:stat-tile (StatBand: the glance band, drawn from ./stat-tile)
// The glance band at the top of a screen: three to five numbers that answer "how are we doing", one hairline frame,
// each tile a button to the part of the page it sums up (house rule 3: glance, then work, then detail; at most 12% of
// the fold). Loading draws the same tiles with skeleton values at the real size, so nothing jumps when data lands.
// Under 640 px `phone` says how the band sits: 'grid' (the default) two tiles to a row; 'row' one compact row that
// scrolls sideways inside itself (the band carries data-phone="row"; ./stat-band.css), so five numbers stay a glance.
import type { ReactNode } from 'react'
import { Stats, StatTile } from '../stat-tile/stat-tile.tsx'
import type { Tone } from '../status-badge/status-badge.tsx'
import './stat-band.css'
import { kitT, useKitT } from '../i18n/kit.ts'

export interface StatItem {
  id: string
  label: ReactNode
  value: ReactNode
  unit?: ReactNode
  /** A dot before the value in this tone (crit for overdue debt, warn for low stock). */
  tone?: Tone
  onClick?: () => void
}

export function StatBand({ items, loading, label = kitT('stats.label'), className, phone = 'grid' }: {
  items: StatItem[]
  loading?: boolean
  label?: string
  className?: string
  /** Under 640 px: 'grid' two tiles to a row (the default); 'row' one compact row that scrolls sideways inside itself. */
  phone?: 'grid' | 'row'
}) {
  useKitT()
  return (
    <Stats className={['kit-statband', className].filter(Boolean).join(' ')} role="group" aria-label={label} aria-busy={loading || undefined} data-phone={phone === 'row' ? 'row' : undefined}>
      {items.map((item) => (
        <StatTile
          key={item.id}
          label={item.label}
          value={loading ? <span className="kit-statband-skel" aria-hidden="true" /> : item.value}
          unit={loading ? undefined : item.unit}
          mark={!loading && item.tone ? <span className="kit-statband-dot" data-tone={item.tone} aria-hidden="true" /> : undefined}
          onClick={item.onClick}
          disabled={loading}
        />
      ))}
    </Stats>
  )
}
