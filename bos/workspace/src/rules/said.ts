// origin: siso build. Words, history, worth, walls and role rules for Automations. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { rules } from './kinds.ts'

export const line: PageLine = {
  en: 'When this, then that',
  vi: 'Khi có việc này thì làm việc kia',
}

export const said: SaidFor<typeof rules> = {
  rule: {
    worth: 'any',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Set up an automation|Set up an automation|Set up {n} automations|Set up {n} automations',
        changed: 'Changed an automation|Change an automation|Changed {n} automations|Change {n} automations',
        gone: 'Took away an automation|Take away an automation|Took away {n} automations|Take away {n} automations',
      },
      vi: {
        new: 'Đặt một tự động hoá|Đặt {n} tự động hoá',
        changed: 'Sửa một tự động hoá|Sửa {n} tự động hoá',
        gone: 'Bỏ một tự động hoá|Bỏ {n} tự động hoá',
      },
      about: (one, id, here) => ({ name: one.name ?? '', where: '', at: '', href: here ? to('rules', id) : undefined }),
    },
  },
  ran: {
    worth: 'free',
    reach: 'setup',
    says: 'always',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: () => ({ name: '…', where: '', at: '' }),
    },
  },
}
