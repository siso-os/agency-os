// origin: siso build. The frame around Arc UI's charts (MIT, arcui.dev): they read one accent colour, and take the business's.
import type { CSSProperties, ReactNode } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import './charts.css'

export interface ArcCommon extends BosCommon {
  /** What is measured: "Takings by day". Said aloud, and drawn by the chart where it has a heading. */
  label: string
  format?: (value: number) => string
  /** The same figure where there is little room: an axis, a tile. "381 tr". */
  short?: (value: number) => string
  /** The one colour it is drawn in: a `--sys-*` role. */
  colour?: string
}
export const series = (i: number) => `var(--sys-series-${(i % 5) + 1})`
export function ArcBox({ status, why, onRetry, className, label, colour = series(0), kind, height = 240, children }: Pick<ArcCommon, 'status' | 'why' | 'onRetry' | 'className' | 'label' | 'colour'> & { kind: string; height?: number; children: () => ReactNode }) {
  const style = { '--accent': colour, '--accent-strong': `color-mix(in oklab, ${colour} 80%, var(--sys-ink))`, '--accent-subtle': `color-mix(in oklab, ${colour} 12%, transparent)`, '--series-1': series(0), '--series-2': series(1), '--series-3': series(2), '--series-4': series(3) } as CSSProperties
  return <BosFrame status={status} why={why} onRetry={onRetry} label={label} height={height}>{() => <div className={['bos bos-plot bos-arc kit-arc', className].filter(Boolean).join(' ')} data-kind={kind} style={style}>{children()}</div>}</BosFrame>
}
export const plain = (value: number) => formatNumber(value)
