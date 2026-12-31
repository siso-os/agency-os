// origin: own build. When a story was written, short: "12 min", "3 h", then the day.
import { getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { when } from '../base/words.ts'
export function ago(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000)), say = (n: number, unit: 'minute' | 'hour') => new Intl.RelativeTimeFormat(intlLocale(getLocale()), { style: 'short', numeric: 'auto' }).format(-n, unit)
  return minutes < 60 ? say(minutes, 'minute') : minutes < 12 * 60 ? say(Math.round(minutes / 60), 'hour') : when(at)
}
