// origin: siso build. Words, history, worth, walls and role rules for Made to order. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { bespoke } from './kinds.ts'

const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)

export const line: PageLine = {
  en: 'Things made for one customer',
  vi: 'Món làm riêng cho một khách',
}

export const said: SaidFor<typeof bespoke> = {
  commission: {
    worth: 'any',
    reach: 'rows',
    // What something made to order costs, and that it goes on unpaid, is said by a person.
    opensUp: (was, now) => now.order !== was?.order || now.free !== was?.free || now.steps.slice(was?.steps.length ?? 0).some((one) => one.past),
    says: (was, now) => (!!was && !!now && was.state !== now.state) || (was?.tries.length ?? 0) !== (now?.tries.length ?? 0) || !same(was?.tries.map((one) => one.said), now?.tries.map((one) => one.said)),
    wall: (one, look) => look.ofThem(one),
    // What is made to order is for whoever took it in, looks after it or makes it, and stands with its order.
    roleSees: (one, { partOf, ours, one: get, sees }) => {
      const order = get('order', one.order)
      return partOf('orders') !== 'none' && (ours(one.by) || ours(one.whose) || ours(one.maker) || (order ? sees('order', order) : partOf('orders') === 'all'))
    },
    where: (id) => ({ path: `bespoke/${id}`, of: 'commission', item: id }),
    told: {
      en: {
        new: 'Wrote down the wish {name}|Write down the wish {name}|Wrote down {n} wishes|Write down {n} wishes',
        changed: 'Changed the piece {name}|Change the piece {name}|Changed {n} pieces|Change {n} pieces',
        gone: 'Threw away the wish {name}|Throw away the wish {name}|Threw away {n} wishes|Throw away {n} wishes',
        agreed: 'Agreed the price and the day of {name}|Agree the price and the day of {name}|Agreed {n} pieces|Agree {n} pieces',
        making: 'Began to make {name}|Begin to make {name}|Began {n} pieces|Begin {n} pieces',
        again: 'Took {name} back to change it|Take {name} back to change it|Took {n} pieces back to change them|Take {n} pieces back to change them',
        check: 'Showed {name} to the customer|Show {name} to the customer|Showed {n} pieces to customers|Show {n} pieces to customers',
        ready: 'Made {name} ready|Make {name} ready|Made {n} pieces ready|Make {n} pieces ready',
        over: 'Handed over {name}|Hand over {name}|Handed over {n} pieces|Hand over {n} pieces',
        off: 'Called off {name}|Call off {name}|Called off {n} pieces|Call off {n} pieces',
      },
      vi: {
        new: 'Ghi yêu cầu {name}|Ghi {n} yêu cầu',
        changed: 'Sửa món {name}|Sửa {n} món',
        gone: 'Bỏ yêu cầu {name}|Bỏ {n} yêu cầu',
        agreed: 'Chốt giá và ngày cho {name}|Chốt {n} món',
        making: 'Bắt đầu làm {name}|Bắt đầu làm {n} món',
        again: 'Lấy lại {name} để sửa|Lấy lại {n} món để sửa',
        check: 'Cho khách xem {name}|Cho khách xem {n} món',
        ready: 'Làm xong {name}|Làm xong {n} món',
        over: 'Giao {name}|Giao {n} món',
        off: 'Huỷ {name}|Huỷ {n} món',
      },
      about: (one, id, here) => ({ name: one.title, where: one.number, at: '', href: here ? to('bespoke', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && was && now && now.state !== was.state ? (now.state === 'making' && was.state !== 'agreed' ? 'again' : now.state) : undefined),
    },
  },
}
