// origin: siso build. Orders search results and quick-starts for `finds-kinds.tsx`.
import { ShoppingBag } from 'lucide-react'
import { forgive, freshBoost, openedBoost } from '../base/alike.ts'
import type { Lang } from '../base/kind.ts'
import type { Order } from '../base/model.ts'
import { to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import type { Module } from '../modules.tsx'
import { mayOrder, newOrder } from '../order-rules/door.ts'
import { sumOf } from '../order-rules/api.ts'

const ORDER_TEXT = new WeakMap<Order, { head: string; body: string }>()
const MAX_HITS = 80

function orderText(one: Order): { head: string; body: string } {
  let cached = ORDER_TEXT.get(one)
  if (!cached) {
    const head = one.number ? `${one.who} ${one.number}` : one.who
    let lines = ''
    for (let i = 0; i < one.lines.length; i++) lines += ` ${one.lines[i]!.words}`
    cached = { head, body: lines ? `${head}${lines}` : head }
    ORDER_TEXT.set(one, cached)
  }
  return cached
}

export const ordersFinds = (_lang: Lang, t: (en: string, vi: string) => string): Pick<Module, 'find' | 'starts'> => ({
  find: (box, words) => {
    const orders = box.all('order')
    const hits: { one: Order; worth: number; rank: number; href: string }[] = []
    const now = Date.now()
    for (let i = 0; i < orders.length; i++) {
      const one = orders[i]!
      const { head, body } = orderText(one)
      const headScore = forgive(head, words)
      const bodyScore = headScore || body === head ? 0 : forgive(body, words)
      if (!headScore && !bodyScore) continue
      const worth = headScore ? 4 + Math.min(6, headScore * 0.5) : 2 + Math.min(4, bodyScore * 0.35)
      const href = to('orders', one.id)
      hits.push({ one, worth, rank: worth + freshBoost(one.at, now) + openedBoost(href, now), href })
    }
    const chosen = hits.length > MAX_HITS ? hits.sort((a, z) => z.rank - a.rank || (z.one.at ?? 0) - (a.one.at ?? 0)).slice(0, MAX_HITS) : hits
    return chosen.map(({ one, worth, href }) => ({ id: one.id, title: [one.who, one.number].filter(Boolean).join(' · '), line: minor(sumOf(one).all, one.currency), icon: <ShoppingBag />, href, worth, at: one.at }))
  },
  starts: [{ id: 'order', label: t('New order', 'Đơn hàng mới'), icon: <ShoppingBag />, run: (box) => to('orders', box.put('order', newOrder(box)).id), may: (box) => mayOrder(box, box.me) }],
})
