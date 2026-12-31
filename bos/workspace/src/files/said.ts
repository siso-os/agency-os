// origin: siso build. Words, history, worth, walls and role rules for Files. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { files } from './kinds.ts'

export const line: PageLine = {
  en: 'Photos and papers',
  vi: 'Ảnh và giấy tờ',
}

export const said: SaidFor<typeof files> = {
  kitchenpin: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    // Keep the note and photo reference on the board, out of history labels.
    told: { en: {}, vi: {}, about: () => ({ name: '…', where: '', at: '' }) },
  },
  file: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    // The paper of some money goes with it; anything else with the row or the talk it hangs on, also once it was taken off there, unless somebody they know has it as well.
    wall: (one, { thing, fileHushed }) => {
      const [kind, at] = (one.of ?? '').split('/')
      return thing(kind, at) || fileHushed(one.id, one.cell)
    },
    told: {
      en: {},
      vi: {},
      about: (one, id, here) => ({ name: one.name || '…', where: '', at: '', href: here ? to('files', id) : undefined }),
    },
  },
  folder: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
  consent: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: (one, id, here) => ({ name: one.who || '…', where: '', at: '', href: here ? to('files', 'consent', id) : undefined }),
    },
  },
}
