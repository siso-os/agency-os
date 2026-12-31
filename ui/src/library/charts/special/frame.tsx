// origin: SISO component library, revision 28ce326f2ae7 packages/ui/packages/siso-charts/src/special/frame.tsx (siso-vendor siso:contribution-heatmap, 2026-11-07)
// uihub: siso:charts
import { useId, type CSSProperties, type ReactNode } from 'react'
import { kitT, useKitT } from '../../../i18n/charts.ts'
export interface LibSpecialChartProps {
  title?: string
  description?: string
  className?: string
  style?: CSSProperties
  height?: number
  emptyLabel?: string
}
export const specialColors = ['var(--sys-series-1)', 'var(--sys-series-2)', 'var(--sys-series-3)', 'var(--sys-series-4)', 'var(--sys-series-5)', 'var(--sys-series-1)']
export function SpecialFrame({ title = kitT('chart.label'), description, className, style, height = 260, emptyLabel = kitT('empty.data'), empty, children, summary }: LibSpecialChartProps & { empty: boolean; children: ReactNode; summary: string }) {
  useKitT()
  const id = useId()
  return <div className={className} style={{ color: 'var(--sys-ink)', ...style }}>
    {empty ? <p role="status">{emptyLabel}</p> : <svg role="img" aria-labelledby={`${id}-title ${id}-description`} viewBox="0 0 600 300" width="100%" height={Number.isFinite(height) && height > 0 ? height : 260} style={{ display: 'block' }}>
      <title id={`${id}-title`}>{title}</title><desc id={`${id}-description`}>{[description, summary].filter(Boolean).join('. ')}</desc>{children}
    </svg>}
  </div>
}
