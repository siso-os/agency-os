// origin: siso build. Words, history, worth, walls and role rules for Whiteboards. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { boards } from './kinds.ts'

export const line: PageLine = {
  en: 'Draw and plan together',
  vi: 'Vẽ và lên kế hoạch',
}

export const said: SaidFor<typeof boards> = {
  board: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: `boards/${id}`, of: 'board', item: id }),
    told: {
      en: {},
      vi: {},
      about: (one, id, here) => ({ name: one.title ?? '…', where: '', at: '', href: here ? to('boards', id) : undefined }),
    },
  },
}
