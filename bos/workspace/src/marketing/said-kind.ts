// origin: siso build. Words, history, worth, walls and role rules for Marketing. Never imported by the first page.
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { marketing } from './kinds.ts'

export const line: PageLine = {
  en: 'What to push next, and the team’s week',
  vi: 'Nên đẩy món nào, tuần của nhóm',
}

export const said: SaidFor<typeof marketing> = {
  adNames: { worth: 'free', reach: 'rows', says: 'always', wall: 'open', told: { en: {}, vi: {}, about: () => ({ name: '…', where: '', at: '' }) } },
  adBatch: { worth: 'free', reach: 'rows', says: 'no', wall: 'open', told: { en: {}, vi: {}, about: one => ({ name: one.file, where: '', at: '' }) } },
  stint: {
    worth: 'free',
    reach: 'rows',
    says: 'always',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: () => ({ name: '…', where: '', at: '' }),
    },
  },
}
