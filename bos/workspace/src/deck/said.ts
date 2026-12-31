// origin: own build. Words, history, worth, walls and role rules for Friday cards. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { deck } from './kinds.ts'

export const line: PageLine = {
  en: "Friday cards in this workspace",
  vi: "Thẻ thứ Sáu trong không gian làm việc",
}

export const said: SaidFor<typeof deck> = {
  deck: {
    worth: 'any',
    reach: 'setup',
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
      about: (one, item, here) => ({ name: one.title, where: '', at: '', href: here ? to('deck', item) : undefined }),
    },
  },
}
