// origin: siso build. Words, history, worth, walls and role rules for Who owes. Never imported by the first page.
import { short } from '../base/cut.ts'
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { debts } from './kinds.ts'

export const line: PageLine = {
  en: 'Who owes you, and whom to chase',
  vi: 'Công nợ và nhắc thanh toán',
}

export const said: SaidFor<typeof debts> = {
  transit: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: (one, look) => look.ofThem(one),
    where: (id) => ({ path: `debts/way/${id}`, of: 'transit', item: id }),
    told: {
      en: {
        new: 'Wrote down that money from {name} is on its way|Write down that money from {name} is on its way|Wrote down {n} amounts on their way|Write down {n} amounts on their way',
        changed: 'Asked after the money from {name}|Ask after the money from {name}|Asked after {n} amounts|Ask after {n} amounts',
      },
      vi: {
        new: 'Ghi tiền của {name} đang về|Ghi {n} khoản tiền đang về',
        changed: 'Giục khoản tiền của {name}|Giục {n} khoản tiền',
      },
      about: (one, id, here, box) => ({
        name: (box.one('order', one.order) as { who?: string } | undefined)?.who || (box.one('bill', one.bill) as { who?: string } | undefined)?.who || one.holder || one.code || '…',
        where: '',
        at: '',
        href: here ? to('debts', 'way', id) : undefined,
      }),
    },
  },
  odd: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: (one, { on }) => on(one.on),
    where: (id) => ({ path: 'bank/odd', of: 'odd', item: id }),
    told: {
      en: {
        new: 'Let {name} through as an exception|Let {name} through as an exception|Let {n} exceptions through|Let {n} exceptions through',
        changed: 'Looked at the exception {name}|Look at the exception {name}|Looked at {n} exceptions|Look at {n} exceptions',
      },
      vi: {
        new: 'Duyệt ngoại lệ {name}|Duyệt {n} ngoại lệ',
        changed: 'Xem ngoại lệ {name}|Xem {n} ngoại lệ',
      },
      about: (one, _id, here) => ({ name: short(one.why, 60), where: '', at: '', href: here ? to('bank', 'odd') : undefined }),
    },
  },
  openingDebt: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: (one, look) => look.row(one.row),
    where: (id) => ({ path: 'debts', of: 'openingDebt', item: id }),
    told: {
      en: {
        new: 'Recorded opening balance for {name}|Record opening balance for {name}|Recorded {n} opening balances|Record {n} opening balances',
        changed: 'Updated opening balance for {name}|Update opening balance for {name}|Updated {n} opening balances|Update {n} opening balances',
      },
      vi: {
        new: 'Ghi số dư đầu kỳ cho {name}|Ghi {n} số dư đầu kỳ',
        changed: 'Cập nhật số dư đầu kỳ cho {name}|Cập nhật {n} số dư đầu kỳ',
      },
      about: (one, _id, here) => ({ name: one.who || one.number, where: '', at: '', href: here ? to('debts') : undefined }),
    },
  },
}
