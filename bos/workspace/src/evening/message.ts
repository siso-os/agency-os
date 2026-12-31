// Historical source recorded in partner.jsonl.
import type { Evening, House, Order } from '../base/model.ts'
import { sumOf } from '../order-rules/order.ts'
import { sumIn } from '../till/slip.ts'

export function messageFor({ lang, zone }: Pick<House, 'lang' | 'zone'>, order: Order, link: string,
  evening?: Pick<Evening, 'shows'>, owes = sumOf(order).all): string {
  const vi = lang === 'vi', price = sumIn(order.currency, lang)
  const lines = sumOf(order).lines, codes = new Map(evening?.shows.map(show => [show.id, show.code]))
  const receipt = order.lines.map(({ id, words, count }, index) => {
    const { full, cut } = lines[index]!
    const product = [codes.get(id), words].filter(Boolean).join(' ')
    return product + ' × ' + count + ' = ' + price(full - cut)
  })
  const heading = vi ? 'Đơn ' + order.number + ' của ' + order.who : 'Order ' + order.number + ' for ' + order.who
  const summary = [heading, (vi ? 'Số tiền cần trả ' : 'Balance due ') + price(owes), ...receipt]
  const deadline = order.evening?.until
  if (deadline && owes > 0) {
    const clock = new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' })
    summary.push((vi ? 'Hạn giữ hàng ' : 'Reserved until ') + clock.format(deadline))
  }
  summary.push((vi ? 'Xem và thanh toán đơn ' : 'Review and pay ') + link)
  return summary.join('\n')
}
