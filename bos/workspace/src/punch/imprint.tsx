// uihub: siso:agency-os
import type { Shift } from '../base/model.ts'
import { angle } from './stroke.ts'
function ink(at: number) {
  const date = new Date(at)
  return (
    <time key={at} dateTime={date.toISOString()} style={{ rotate: angle(at) + 'deg' }}>
      {String(date.getHours()).padStart(2, '0')}:{String(date.getMinutes()).padStart(2, '0')}
    </time>
  )
}
export function Imprint({ shift, day, until, by }: { shift: Shift; day: number; until: number; by?: string }) {
  const fix = shift.fixes?.at(-1),
    old = fix?.was,
    removed = shift.end !== undefined && shift.end <= shift.start
  return (
    <>
      <span>
        {old && (removed || old.start !== shift.start) && <s>{ink(old.start)}</s>}
        {!removed && (shift.start < day ? '↳' : ink(shift.start))}
      </span>
      <span>
        {old?.end && (removed || old.end !== shift.end) && <s>{ink(old.end)}</s>}
        {!removed && shift.end && (shift.end > until ? '→' : ink(shift.end))}
      </span>
      {by && <small>{by}</small>}
    </>
  )
}
