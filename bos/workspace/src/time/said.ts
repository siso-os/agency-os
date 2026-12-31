// origin: siso build. Words, history, worth, walls and role rules for Time. Never imported by the first page.
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { time } from './kinds.ts'

export const line: PageLine = {
  en: 'Hours and days off',
  vi: 'Giờ làm và ngày nghỉ',
}

export const said: SaidFor<typeof time> = {
  shift: {
    worth: 'free',
    reach: 'people',
    says: 'always',
    wall: 'open',
    told: { en: {}, vi: {}, about: () => ({ name: '…', where: '', at: '' }) },
  },
  leave: {
    worth: 'free',
    reach: 'people',
    says: 'always',
    wall: 'open',
    told: { en: {}, vi: {}, about: () => ({ name: '…', where: '', at: '' }) },
  },
  week: {
    worth: 'any',
    reach: 'people',
    says: 'always',
    wall: 'open',
    told: { en: {}, vi: {}, about: () => ({ name: '…', where: '', at: '' }) },
  },
}
