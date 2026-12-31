// origin: siso build. A day by its name, in the language of the house.
import { dateFormat, intlLocale } from '@siso-blocks/ui'
import type { House } from '../base/model.ts'

export const dayName = (key: string, lang: House['lang'], how: 'long' | 'short' | 'narrow') => dateFormat(intlLocale(lang === 'vi' ? 'vi' : 'en'), { weekday: how, timeZone: 'UTC' }).format(new Date(`${key.slice(0, 10)}T12:00:00Z`))
/** How long ago, in one word or two: "3 days", "2 hours". */
export function longSays(ms: number, lang: House['lang']): string {
  const vi = lang === 'vi', minutes = Math.max(1, Math.round(ms / 60_000)), hours = Math.round(minutes / 60), days = Math.floor(ms / 86_400_000), said = (n: number, one: string, viWord: string) => (vi ? `${n} ${viWord}` : `${n} ${one}${n === 1 ? '' : 's'}`)
  return minutes < 60 ? said(minutes, 'minute', 'phút') : hours < 36 ? said(hours, 'hour', 'giờ') : said(Math.max(2, days), 'day', 'ngày')
}
