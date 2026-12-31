// origin: siso build. The times money is spoken of: the hour of something that was written down, and the day an account is new since.
import { dateFormat } from '@siso-blocks/ui'
import type { Lang } from '../base/model.ts'

const tag = (lang: Lang) => (lang === 'vi' ? 'vi-VN' : 'en-GB'), DAY = 86_400_000
export const timeOf = (at: number, zone: string | undefined, lang: Lang) => dateFormat(tag(lang), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(zone ? { timeZone: zone } : {}) }).format(at)
/** Tuesday, while that says it; a date after a week. */
export const sinceOf = (at: number, zone: string | undefined, lang: Lang, now = Date.now()) => dateFormat(tag(lang), { ...(now - at < 6 * DAY ? { weekday: 'long' as const } : { day: 'numeric' as const, month: 'long' as const }), ...(zone ? { timeZone: zone } : {}) }).format(at)
