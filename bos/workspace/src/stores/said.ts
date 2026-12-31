// origin: own build. Words, history, worth, walls and role rules for Stores. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { stores } from './kinds.ts'

export const line: PageLine = {
  en: "Client sites, sales and staged updates",
  vi: "Trang khách hàng, doanh số và các đợt cập nhật",
}

export const said: SaidFor<typeof stores> = {
  storeRun: {
    worth: 'free',
    reach: 'customers', roleSees: (_one, {partOf}) => partOf('customers') === 'all',
    says: 'always',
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
      about: (one, item, here) => ({ name: one.title, where: '', at: '', href: here ? to('stores', 'updates', item) : undefined }),
    },
  },
  stores: {
    worth: 'free',
    reach: 'customers', roleSees: (_one, {partOf}) => partOf('customers') === 'all',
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
      about: (one, item, here) => ({ name: one.title, where: '', at: '', href: here ? to('stores', item) : undefined }),
    },
  },
}
