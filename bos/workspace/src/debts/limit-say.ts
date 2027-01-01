// origin: siso build. What is said when somebody would have more on credit than they may: how much, how much it may be, and who has to say yes. The sum here
// has orders in it that nobody has handed over yet, so it is never called what they owe: that is `Owed now` (`order-rules/stands.ts`), and it is less.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { nameOf } from '../base/links.ts'
import type { Change } from '../base/model.ts'
import { isOwner, works } from '../base/line.ts'
import { exact, fill } from '../till/said.ts'
import { limitOf, overLimit, type Over } from './limit.ts'

const SAY = {
  en: { would: 'With this, {name} has {owes} on credit, orders not handed over too. Their limit is {limit}.', raise: 'The credit limit of {name} goes from {limit} to {to}. {owes} counts towards it, orders not handed over too.', none: 'The credit limit of {name} is taken away. It was {limit}, and {owes} counted towards it, orders not handed over too.', yes: '{who} has to say yes.', or: ' or ', owner: 'An owner', wait: 'It waits until then.' },
  vi: { would: 'Tính cả lần này, {name} có {owes} mua chịu, gồm cả đơn chưa giao. Hạn mức là {limit}.', raise: 'Hạn mức nợ của {name} tăng từ {limit} lên {to}. {owes} tính vào hạn mức, gồm cả đơn chưa giao.', none: 'Bỏ hạn mức nợ của {name}. Hạn mức cũ là {limit}, đã tính {owes}, gồm cả đơn chưa giao.', yes: 'Cần {who} đồng ý.', or: ' hoặc ', owner: 'chủ', wait: 'Đơn chờ đến lúc đó.' },
} as const
type Lang = keyof typeof SAY
export function overSays(box: Box, one: Over, lang: Lang, to?: number): string {
  const t = SAY[lang], sum = (n: number) => exact(n, one.currency)
  return fill(one.raised ? (to === undefined ? t.none : t.raise) : t.would, { name: nameOf(box)('row', one.row) ?? '', owes: sum(one.owes), limit: sum(one.limit), to: to === undefined ? '' : sum(to) })
}
/** The reason a step waits, where the limit is the reason. */
export function creditSays(box: Box, changes: Change[], lang: Lang): string {
  const one = overLimit(box, changes); if (!one) return ''
  const next = changes.findLast((each) => each.of === 'row' && each.item === one.row)?.now
  return overSays(box, one, lang, one.raised && next ? limitOf({ all: box.all.bind(box), one: ((of: 'row', id: string) => (of === 'row' && id === one.row ? next : box.one(of, id))) as Box['one'] }, one.row, one.currency) : undefined)
}
/** For whoever is about to do it: nothing when they may say yes by themselves. */
export function askSays(box: Box, lang: Lang): string | undefined {
  if (isOwner(box.one('person', box.me))) return
  const t = SAY[lang], names = box.all('person').filter((one) => isOwner(one) && works(one)).slice(0, 3).map((one) => called(one, lang))
  return `${fill(t.yes, { who: names.join(t.or) || t.owner })} ${t.wait}`
}
