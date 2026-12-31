// origin: siso build. Words, history, worth, walls and role rules for Post views. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { postViews } from './kinds.ts'

export const line: PageLine = {
  en: 'What each client’s posts were seen, month by month',
  vi: 'Lượt xem bài đăng của từng khách, theo tháng',
}

export const said: SaidFor<typeof postViews> = {
  viewaccount: {
    worth: 'free', reach: 'customers', says: 'no', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Added the account {name}|Add the account {name}|Added {n} accounts|Add {n} accounts', changed: 'Changed the account {name}|Change the account {name}|Changed {n} accounts|Change {n} accounts' },
      vi: { new: 'Thêm tài khoản {name}|Thêm {n} tài khoản', changed: 'Sửa tài khoản {name}|Sửa {n} tài khoản' },
      about: (one) => ({ name: one.handle || '…', where: '', at: '', href: to('post-views', 'accounts') }),
    },
  },
  viewsnap: {
    worth: 'free', reach: 'customers', says: 'no', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Wrote down the views of {name}|Write down the views of {name}|Wrote down the views of {n} posts|Write down the views of {n} posts', gone: 'Took out a reading of {name}|Take out a reading of {name}|Took out {n} readings|Take out {n} readings' },
      vi: { new: 'Ghi lượt xem của {name}|Ghi lượt xem của {n} bài', gone: 'Bỏ một lần ghi của {name}|Bỏ {n} lần ghi' },
      about: (one) => ({ name: one.post || '…', where: '', at: '', href: to('post-views') }),
    },
  },
}
