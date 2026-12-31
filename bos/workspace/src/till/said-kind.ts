// origin: siso build. Words, history, worth, walls and role rules for Till. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { till, TradeIn } from './kinds.ts'

export const line: PageLine = {
  en: 'Sell at the counter',
  vi: 'Bán và thu tiền tại quầy',
}

export const said: SaidFor<typeof till> = {
  drawer: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    // The drawer that is open now is the one everybody at that till sells into.
    roleOwn: (one, { own }) => own(one.by) || !one.closed || own(one.closed.by),
    where: (id) => ({ path: `till/drawer/${id}`, of: 'drawer', item: id }),
    told: {
      en: {
        new: 'Opened the drawer of {name}|Open the drawer of {name}|Opened {n} drawers|Open {n} drawers',
        changed: 'Put cash in or took some out at {name}|Put cash in or take some out at {name}|Moved cash {n} times|Move cash {n} times',
        closed: 'Counted and closed {name}|Count and close {name}|Closed {n} drawers|Close {n} drawers',
      },
      vi: {
        new: 'Mở két của {name}|Mở {n} két',
        changed: 'Thêm hoặc lấy tiền mặt ở {name}|Thêm, lấy tiền mặt {n} lần',
        closed: 'Đếm và đóng {name}|Đếm và đóng {n} két',
      },
      about: (one, id, here) => ({ name: one.till, where: '', at: '', href: here ? to('till', 'drawer', id) : undefined }),
      says: (how, _was, now) => (how === 'changed' && now?.closed ? 'closed' : undefined),
    },
  },
  tradeIn: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    roleOwn: (one, { own }) => own(one.by) || own(one.receivedBy) || own(one.returnedBy),
    where: (id, box) => { const order = (box.one('tradeIn', id) as TradeIn | undefined)?.order; return order ? { path: `orders/${order}`, of: 'order', item: order } : { path: 'orders', of: 'tradeIn', item: id } },
    told: {
      en: {
        new: 'Recorded trade-in {name}|Record trade-in {name}|Recorded {n} trade-ins|Record {n} trade-ins',
        received: 'Received trade-in {name}|Receive trade-in {name}|Received {n} trade-ins|Receive {n} trade-ins',
        returned: 'Returned trade-in {name} to customer|Return trade-in {name}|Returned {n} trade-ins|Return {n} trade-ins',
        undone: 'Took trade-in {name} off again|Take trade-in {name} off|Took {n} trade-ins off again|Take {n} trade-ins off',
      },
      vi: {
        new: 'Ghi nhận thu cũ {name}|Ghi nhận {n} món thu cũ',
        received: 'Đã nhận máy cũ {name}|Đã nhận {n} món thu cũ',
        returned: 'Đã trả lại máy cũ {name} cho khách|Đã trả lại {n} món thu cũ',
        undone: 'Bỏ ghi thu cũ {name}|Bỏ ghi {n} món thu cũ',
      },
      about: (one, id, here) => ({ name: one.description || one.kindName, where: '', at: '', href: here ? to('orders', one.order) : undefined }),
      says: (how, was, now) =>
        how === 'changed' && was?.state !== now?.state ? (now?.state === 'waiting' ? undefined : now?.state) : undefined,
    },
  },
}
