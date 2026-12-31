// uihub: siso:stat-tile
// Rebuilt on the kit's tokens (--sys roles, tokens/default.css) from the source app's copy,
// (PROVENANCE.md names it).
// The S widget (operator ui/StatTile): value, unit, label, and it is a button. Tiles sit in one Stats strip joined by
// hairlines, so a stat strip never adds a card per number. Here a tile takes you to the part of the page it sums up.
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Live } from '../touch/index.ts'
import './stat-tile.css'

export function Stats({ className, ...rest }: ComponentPropsWithoutRef<'div'>) {
  return <div className={['st-stats', className].filter(Boolean).join(' ')} {...rest} />
}

export function StatTile({ label, value, unit, mark, className, ...rest }: {
  label: ReactNode
  value: ReactNode
  unit?: ReactNode
  /** A leading mark beside the value, such as a status dot. */
  mark?: ReactNode
} & Omit<ComponentPropsWithoutRef<'button'>, 'value'>) {
  return (
    <button type="button" className={['st-tile', className].filter(Boolean).join(' ')} {...rest}>
      <span className="st-value">{mark}{typeof value === 'string' || typeof value === 'number' ? <Live>{String(value)}</Live> : value}{unit != null && <small>{unit}</small>}</span>
      <span className="st-label">{label}</span>
    </button>
  )
}
