// origin: siso build. One month out of a list, for what is agreed, counted or billed by the month. A month is written `2026-12` everywhere.
import { useMemo } from 'react'
import { SearchSelect } from '@siso-blocks/bos/ui'
import { fill } from './money-say.ts'
import { formatDate, words } from './words.ts'
import './pick.css'

/** `short`: how a month stands in the pick, where its whole name ("tháng 12 năm 2026") is too long for a phone. */
const useT = words({ month: 'Month', short: '' }, { month: 'Tháng', short: 'Tháng {m}/{y}' })
export const monthOf = (at: number, zone?: string): string => new Intl.DateTimeFormat('en-CA', { ...(zone ? { timeZone: zone } : {}), year: 'numeric', month: '2-digit' }).format(at).slice(0, 7)
export const monthAfter = (month: string, by: number): string => { const n = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}` }
export const monthSays = (month: string): string => formatDate(`${month}-01T12:00:00Z`, undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
/** The months from `back` ago to `ahead` from now, the newest first. */
export function MonthPick({ value, onPick, now, back = 12, ahead = 0, label }: { value: string; onPick: (month: string) => void; now: string; back?: number; ahead?: number; label?: string }) {
  const t = useT(), all = useMemo(() => Array.from({ length: back + ahead + 1 }, (_, n) => monthAfter(now, ahead - n)), [now, back, ahead])
  return <SearchSelect className="ws-always" label={label ?? t.month} options={all.map((one) => ({ value: one, label: t.short ? fill(t.short, { m: Number(one.slice(5)), y: one.slice(0, 4) }) : monthSays(one) }))} value={value} onValueChange={(next) => { if (next) onPick(next) }} />
}
