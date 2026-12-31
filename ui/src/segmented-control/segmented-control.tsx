// uihub: arc:segmented-control (SegmentedControl wraps ./arc/segmented-control: a kit hook class and the phone tap floor)
// The Arc copy is left as ported. This wrapper only names its root `kit-segmented`, so the kit's sheets can reach it:
// 44 px segments on a phone (segmented-control.css) and one frame inside a drawer (drawer/drawer.css).
import ArcSegmentedControl, { type Segment, type SegmentedControlProps } from '../arc/segmented-control/segmented-control.tsx'
import './segmented-control.css'

export type { Segment, SegmentedControlProps }

/** Two to six choices side by side with a sliding pill. Same props as the Arc part. */
export function SegmentedControl({ className, ...props }: SegmentedControlProps) {
  return <ArcSegmentedControl {...props} className={['kit-segmented', className].filter(Boolean).join(' ')} />
}
