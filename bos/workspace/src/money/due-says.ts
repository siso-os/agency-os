// origin: siso build. By when a payment has to leave, said of each bill for what it is: one that is late makes the others no later. The question on the first page says it.
import type { Lang } from '../base/kind.ts'
import { dayAt } from '../fields/values.ts'
import { span } from '../time/hours.ts'
import type { Bill } from './kinds.ts'
import { daysLate, inDays } from './sums.ts'

/** Pure. Who is late and by how many days, then by when the rest is due. A date is never broken over two lines. */
export function dueSays(bills: readonly Bill[], lang: Lang, today = inDays(0)): string {
  const all = [...bills].sort((a, z) => a.due.localeCompare(z.due)), late = all.filter((one) => one.due < today), rest = all.slice(late.length), one = all[0]!, last = rest.at(-1)
  const vi = lang === 'vi', by = (each: Bill) => span(dayAt(each.due), dayAt(each.due)).replaceAll(' ', '\u00a0'), n = daysLate(one, today), days = vi ? `${n} ngày` : n === 1 ? '1 day' : `${n} days`
  if (all.length === 1) return last ? `${vi ? 'Hạn' : 'By'} ${by(one)}` : vi ? `Trễ ${days}` : `${days} late`
  if (!late.length) return one.due === last!.due ? `${vi ? 'Hạn' : 'By'} ${by(one)}: ${all.map((each) => each.who).join(', ')}` : vi ? `${one.who} hạn ${by(one)}, ${all.length - 1} nơi khác hạn ${by(last!)}` : `${one.who} by ${by(one)}, ${all.length - 1} more by ${by(last!)}`
  const more = last ? (vi ? `, ${rest.length} nơi khác hạn ${by(last)}` : `, ${rest.length} more by ${by(last)}`) : ''
  if (late.length === 1) return vi ? `${one.who} trễ ${days}${more}` : `${one.who} is ${days} late${more}`
  return vi ? `${last ? `${late.length} nơi trễ` : `Cả ${late.length} nơi đều trễ`}, ${one.who} trễ ${days}${more}` : `${last ? late.length : `All ${late.length}`} are late, ${one.who} by ${days}${more}`
}
