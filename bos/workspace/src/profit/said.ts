// origin: siso build. Words, history, worth, walls and role rules for Profit. Never imported by the first page.
import type { Box } from '../base/box.ts'
import { to } from '../base/kind.ts'
import type { Account, House } from '../base/model.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import { monthSays } from './closed.ts'
import { costsOf } from './costs.ts'
import type { profit } from './kinds.ts'

export const line: PageLine = {
  en: 'What is left after every cost',
  vi: 'Còn lại bao nhiêu sau mọi chi phí',
}

const langOf = (box: { one(of: string, id: string): unknown }) => ((box.one('house', 'house') as House | undefined)?.lang ?? 'en')

export const said: SaidFor<typeof profit> = {
  cost: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    where: () => ({ path: 'profit/costs/sort' }),
    told: {
      en: {
        new: 'Made a kind of cost: {name}|Make a kind of cost: {name}|Made {n} kinds of cost|Make {n} kinds of cost',
        changed: 'Sorted the cost {name}|Sort the cost {name}|Sorted {n} costs|Sort {n} costs',
      },
      vi: {
        new: 'Tạo loại chi phí {name}|Tạo {n} loại chi phí',
        changed: 'Xếp lại chi phí {name}|Xếp lại {n} chi phí',
      },
      about: (one, _id, here) => ({ name: one.name, where: '', at: '', href: here ? to('profit', 'costs', 'sort') : undefined }),
    },
  },
  budget: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    where: () => ({ path: 'profit/budget' }),
    told: {
      en: {
        new: 'Set a budget for {name}|Set a budget for {name}|Set {n} budgets|Set {n} budgets',
        changed: 'Changed the budget for {name}|Change the budget for {name}|Changed {n} budgets|Change {n} budgets',
      },
      vi: {
        new: 'Đặt ngân sách {name}|Đặt {n} ngân sách',
        changed: 'Sửa ngân sách {name}|Sửa {n} ngân sách',
      },
      about: (one, _id, here, box) => ({ name: costsOf(box as unknown as Box).name(one.cost), where: one.month, at: '', href: here ? to('profit', 'budget') : undefined }),
    },
  },
  closing: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    where: () => ({ path: 'profit/closing' }),
    told: {
      en: {
        new: 'Asked to close {name}|Ask to close {name}|Asked to close {n} months|Ask to close {n} months',
        changed: 'Answered on closing {name}|Answer on closing {name}|Answered on closing {n} months|Answer on closing {n} months',
      },
      vi: {
        new: 'Đề nghị khoá sổ {name}|Đề nghị khoá sổ {n} tháng',
        changed: 'Trả lời khoá sổ {name}|Trả lời khoá sổ {n} tháng',
      },
      about: (_one, id, here, box) => ({ name: monthSays(id, langOf(box)), where: '', at: '', href: here ? to('profit', 'closing') : undefined }),
    },
  },
  transfer: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    where: () => ({ path: 'profit/moves' }),
    told: {
      en: {
        new: 'Moved money: {name}|Move money: {name}|Moved money {n} times|Move money {n} times',
      },
      vi: {
        new: 'Chuyển tiền {name}|Chuyển tiền {n} lần',
      },
      about: (one, _id, here, box) => {
        const lang = langOf(box)
        const at = (place: string) => (place === 'cash' ? (lang === 'vi' ? 'tiền mặt' : 'cash') : (box.one('account', place) as Account | undefined)?.name ?? '…')
        return { name: `${at(one.from)} → ${at(one.to)}`, where: '', at: '', href: here ? to('profit', 'moves') : undefined }
      },
    },
  },
  journal: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    where: () => ({ path: 'profit/books/journal' }),
    told: {
      en: {
        new: 'Wrote the books of {name}|Write the books of {name}|Wrote {n} pages of the books|Write {n} pages of the books',
      },
      vi: {
        new: 'Ghi sổ {name}|Ghi {n} trang sổ',
      },
      about: (one, _id, here, box) => ({ name: monthSays((one.entries[0]?.day ?? one.upto).slice(0, 7), langOf(box)), where: '', at: '', href: here ? to('profit', 'books', 'journal') : undefined }),
    },
  },
  asset: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    where: () => ({ path: 'profit/books/things' }),
    told: {
      en: {
        new: 'Put down as ours: {name}|Put down as ours: {name}|Put down {n} things of ours|Put down {n} things of ours',
        changed: 'Changed {name}|Change {name}|Changed {n} things of ours|Change {n} things of ours',
      },
      vi: {
        new: 'Ghi tài sản {name}|Ghi {n} tài sản',
        changed: 'Sửa tài sản {name}|Sửa {n} tài sản',
      },
      about: (one, _id, here) => ({ name: one.name, where: '', at: '', href: here ? to('profit', 'books', 'things') : undefined }),
    },
  },
  handed: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    // It is a file for the accountant, whole, with every name in it.
    wall: () => true,
    where: () => ({ path: 'profit/books/out' }),
    told: {
      en: {
        new: 'Sent out {name}|Send out {name}|Sent out {n} files|Send out {n} files',
      },
      vi: {
        new: 'Xuất tệp {name}|Xuất {n} tệp',
      },
      about: (one, _id, here) => ({ name: one.name, where: '', at: '', href: here ? to('profit', 'books', 'out') : undefined }),
    },
  },
  plan: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    where: () => ({ path: 'profit/budget/sales' }),
    told: {
      en: {
        new: 'Set the plan for {name}|Set the plan for {name}|Set {n} plans|Set {n} plans',
        changed: 'Changed the plan for {name}|Change the plan for {name}|Changed {n} plans|Change {n} plans',
      },
      vi: {
        new: 'Đặt kế hoạch {name}|Đặt {n} kế hoạch',
        changed: 'Sửa kế hoạch {name}|Sửa {n} kế hoạch',
      },
      about: (one, _id, here, box) => ({ name: monthSays(one.month, langOf(box)), where: '', at: '', href: here ? to('profit', 'budget', 'sales') : undefined }),
    },
  },
  saleCheck: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    where: () => ({ path: 'profit/checks' }),
    told: {
      en: {
        new: 'Checked sale {name}|Check sale {name}|Checked {n} sales|Check {n} sales',
        changed: 'Updated check on {name}|Update check on {name}|Updated checks on {n} sales|Update checks on {n} sales',
      },
      vi: {
        new: 'Kiểm đơn {name}|Kiểm {n} đơn',
        changed: 'Cập nhật kiểm đơn {name}|Cập nhật kiểm {n} đơn',
      },
      about: (one, _id, here) => ({ name: one.sale, where: '', at: '', href: here ? to('profit', 'checks') : undefined }),
    },
  },
  prepaid: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    where: () => ({ path: 'profit/books/prepaid' }),
    told: {
      en: {
        new: 'Spread paid-ahead cost: {name}|Spread paid-ahead cost: {name}|Spread {n} paid-ahead costs|Spread {n} paid-ahead costs',
        changed: 'Updated paid-ahead cost {name}|Update paid-ahead cost {name}|Updated {n} paid-ahead costs|Update {n} paid-ahead costs',
      },
      vi: {
        new: 'Ghi chi phí trả trước {name}|Ghi {n} chi phí trả trước',
        changed: 'Cập nhật chi phí trả trước {name}|Cập nhật {n} chi phí trả trước',
      },
      about: (one, _id, here) => ({ name: one.name, where: '', at: '', href: here ? to('profit', 'books', 'prepaid') : undefined }),
    },
  },
}
