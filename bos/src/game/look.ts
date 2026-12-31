// What a level looks like, and days said in words. Shared by the game's parts.
import { getLocale, intlLocale } from '@siso-blocks/ui'
import type { EmblemProps, EmblemShape, EmblemTone } from '../art/index.ts'

/** Every five levels the emblem changes metal, and every tenth it gains more round it. */
export function levelLook(level: number): Pick<EmblemProps, 'shape' | 'tone' | 'tier' | 'mark'> {
  const band = Math.min(5, Math.floor(level / 5))
  return { shape: 'hex', mark: String(level), tone: (['action', 'bronze', 'silver', 'gold', 'platinum', 'violet'] as const)[band], tier: ([1, 1, 2, 3, 4, 5] as const)[band] }
}
/** How a rule of the plan (plain words) becomes an emblem's props. */
export const lookOf = (x: { shape?: string; mark?: string; tone?: string; tier?: 1 | 2 | 3 | 4 | 5 }): Pick<EmblemProps, 'shape' | 'tone' | 'tier' | 'mark'> =>
  ({ shape: (x.shape ?? 'hex') as EmblemShape, tone: (x.tone ?? 'action') as EmblemTone, tier: x.tier ?? 1, mark: x.mark ?? 'star' })

const say = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intlLocale(getLocale()), { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
/** Day and month, with the year when it is not this one. */
export const shortDay = (day: string, today?: string) => say(day, { day: 'numeric', month: 'short', ...(today && today.slice(0, 4) !== day.slice(0, 4) ? { year: 'numeric' } : {}) })
export const longDay = (day: string) => say(day, { weekday: 'long', day: 'numeric', month: 'long' })
/** "M" or "T2": what stands over a column of a week. */
export const dayLetter = (day: string) => (getLocale() === 'vi' ? say(day, { weekday: 'narrow' }) : say(day, { weekday: 'narrow' }))
