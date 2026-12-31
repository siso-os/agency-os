// origin: siso build. Words, history, worth, walls and role rules for Outreach. Never imported by the first page.
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { reach } from './kinds.ts'

export const line: PageLine = {
  en: 'Whom to write to first today',
  vi: 'Hôm nay nên nhắn ai trước',
}

export const said: SaidFor<typeof reach> = {
  chase: {
    worth: 'free',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
  reach: {
    worth: 'free',
    reach: 'customers',
    says: 'always',
    wall: (one, { row }) => row(one.id),
    told: {
      en: {},
      vi: {},
      about: () => ({ name: '…', where: '', at: '' }),
    },
  },
  optout: {
    worth: 'free',
    reach: 'customers',
    says: 'always',
    wall: (one, { row }) => row(one.row),
    told: {
      en: {},
      vi: {},
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
}
