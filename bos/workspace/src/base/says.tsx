// origin: siso build. A setting said as a sentence. What stands in it can be pressed; a day is picked on a month that stands open.
import type { ReactNode } from 'react'
import { DayPicker, toDateKey } from '@siso-blocks/bos/ui'
import { dayAt } from '../fields/values.ts'
import { Fill } from './fill.tsx'
import './says.css'

/** The sentence. `small`: beside other things on a page, not the page itself. */
export const Says = ({ small, children }: { small?: boolean; children: ReactNode }) => <p className="ws-says" data-small={small || undefined}>{children}</p>
export const noon = (day: string) => new Date(dayAt(day) + 43_200_000)
export function DayFill({ label, said, day, least, onPick, children }: { label: string; said: string; day?: string | undefined; least?: string; onPick: (day: string) => void; children?: (close: () => void) => ReactNode }) {
  return <Fill label={label} said={said}>{(close) => <div className="ws-day-fill">{children?.(close)}<DayPicker {...(day ? { value: noon(day) } : {})} {...(least ? { minDate: noon(least) } : {})} weekStartsOn={1} showToday onChange={(date) => { if (date) { onPick(toDateKey(date)); close() } }} /></div>}</Fill>
}
/** A word that can be pressed, and the mark behind it: a line never begins with a full stop. */
export const Keep = ({ children }: { children: ReactNode }) => <span className="ws-says-end">{children}</span>
