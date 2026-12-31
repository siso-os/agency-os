// origin: own build. Words, history, worth, walls and role rules for Accounts. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { accounts } from './kinds.ts'

export const line: PageLine = {
  en: "Logins, renewals and personal AI plans",
  vi: "Tài khoản, ngày gia hạn và gói AI cá nhân",
}

export const said: SaidFor<typeof accounts> = {
  accounts: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Added {name}|Add {name}|Added {n} items|Add {n} items',
        changed: 'Updated {name}|Update {name}|Updated {n} items|Update {n} items',
        gone: 'Removed {name}|Remove {name}|Removed {n} items|Remove {n} items',
      },
      vi: {
        new: 'Thêm {name}|Thêm {n} mục',
        changed: 'Cập nhật {name}|Cập nhật {n} mục',
        gone: 'Xoá {name}|Xoá {n} mục',
      },
      about: (one, item, here) => ({ name: one.client, where: '', at: '', href: here ? to('accounts', item) : undefined }),
    },
  },
}
