// uihub: siso:bos-kpi-row
// origin: siso build. The figures at the head of a page side by side: one, or up to six, always from edge to edge, with a hair between them and no box
// round any (a page is a sheet already, and a box in a box is noise). Three a row at most from the fifth on; on a phone two, and an odd one leads.
import { Children, type ReactNode } from 'react'
import './kpi.css'

export interface KpiRowProps {
  /** What these figures are, for whoever hears the page. */
  label: string
  /** KpiSparks, the one looked at most first. */
  children: ReactNode
  className?: string
}
export function KpiRow({ label, children, className }: KpiRowProps) {
  const all = Children.toArray(children)
  if (!all.length) return null
  return <section className={['bos bos-kpi-row', className].filter(Boolean).join(' ')} aria-label={label}><div role="list" data-many={Math.min(all.length, 6)}>{all.map((one, n) => <div role="listitem" key={n}>{one}</div>)}</div></section>
}
