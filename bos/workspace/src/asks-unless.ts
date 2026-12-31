// origin: siso build. What happens to a shelf nobody orders for, in one sentence: how many things are out already, and how many more go within the week.
// It counts only what the shelf itself knows. A thing whose pace nobody can tell has no day, and with nothing known there is no sentence at all. Pure.
import { dateFormat } from '@siso-blocks/ui'
import type { Lang } from './base/kind.ts'
import { dayAt } from './fields/values.ts'
import { dayOn, type Item } from './stock/shelf.ts'

const WEEK = 7
/** "Friday", and "today" and "tomorrow" by their names. */
function dayName(day: string, today: string, lang: Lang): string {
  if (day <= today) return lang === 'vi' ? 'hôm nay' : 'today'
  if (day === dayOn(today, 1)) return lang === 'vi' ? 'ngày mai' : 'tomorrow'
  const name = dateFormat(lang, { weekday: 'long' }).format(dayAt(day))
  return lang === 'vi' ? name.toLowerCase() : name
}
export function runsOutSays(short: readonly Pick<Item, 'stand' | 'out'>[], lang: Lang, today: string): string | undefined {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), end = dayOn(today, WEEK - 1)
  const gone = short.filter((one) => one.stand === 'none').length
  const days = short.flatMap((one) => (one.stand !== 'none' && one.out && one.out <= end ? [one.out] : [])).sort(), next = days.length, last = next ? dayName(days.at(-1)!, today, lang) : ''
  // "Trước cuối hôm nay" is nobody's Vietnamese: a day that is today is said as such, any other as the latest it can be.
  const latest = next && days.at(-1)! <= today ? 'trong hôm nay' : `muộn nhất là ${last}`
  const by = next && days.at(-1)! <= today ? last : t(next === 1 && short.length === 1 ? last : `by ${last}`, last)
  if (short.length === 1) return gone ? t('It has run out.', 'Đã hết hàng.') : next ? t(`It runs out ${/^to/.test(last) ? last : `on ${last}`}.`, `Sẽ hết ${last}.`) : undefined
  if (gone && next) return t(`${gone} ${gone === 1 ? 'has' : 'have'} run out, and ${next} more will ${by}.`, `${gone} món đã hết, thêm ${next} món sẽ hết ${latest}.`)
  if (gone) return t(gone === short.length ? 'All of them have run out.' : `${gone} of them ${gone === 1 ? 'has' : 'have'} run out.`, gone === short.length ? 'Tất cả đã hết hàng.' : `${gone} món trong số đó đã hết.`)
  return next ? t(`${next} of them ${next === 1 ? 'runs' : 'run'} out ${by}.`, `${next} món sẽ hết ${latest}.`) : undefined
}
