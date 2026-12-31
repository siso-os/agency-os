// origin: siso build. Words, history, worth, walls and role rules for Quests. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { quests } from './kinds.ts'

export const line: PageLine = {
  en: 'What to aim for today, together',
  vi: 'Mục tiêu hôm nay của cả nhóm',
}

export const said: SaidFor<typeof quests> = {
  quest: {
    worth: 'free',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: 'quests/all', of: 'quest', item: id }),
    told: {
      en: {
        new: 'Made the quest {name}|Make the quest {name}|Made {n} quests|Make {n} quests',
        changed: 'Changed the quest {name}|Change the quest {name}|Changed {n} quests|Change {n} quests',
        gone: 'Took out the quest {name}|Take out the quest {name}|Took out {n} quests|Take out {n} quests',
      },
      vi: {
        new: 'Tạo nhiệm vụ {name}|Tạo {n} nhiệm vụ',
        changed: 'Sửa nhiệm vụ {name}|Sửa {n} nhiệm vụ',
        gone: 'Bỏ nhiệm vụ {name}|Bỏ {n} nhiệm vụ',
      },
      about: (one, _id, here) => ({ name: one.name, where: '', at: '', href: here ? to('quests', 'all') : undefined }),
    },
  },
  questdone: {
    worth: 'free',
    reach: 'people',
    says: 'always',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
  questswap: {
    worth: 'free',
    reach: 'people',
    says: 'always',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: () => ({ name: '…', where: '', at: '' }),
    },
  },
  treat: {
    worth: 'free',
    reach: 'people',
    says: 'always',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
}
