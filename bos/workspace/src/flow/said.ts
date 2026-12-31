// origin: siso build. Words, history, worth, walls and role rules for Cases. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { Flow, flow } from './kinds.ts'

export const line: PageLine = {
  en: 'Work that goes from hand to hand',
  vi: 'Việc đi qua nhiều người',
}

export const said: SaidFor<typeof flow> = {
  flow: {
    worth: 'any',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: `flow/way/${id}`, of: 'flow', item: id }),
    told: {
      en: {
        new: 'Wrote down how “{name}” goes|Write down how “{name}” goes|Wrote down {n} ways of working|Write down {n} ways of working',
        changed: 'Changed how “{name}” goes|Change how “{name}” goes|Changed {n} ways of working|Change {n} ways of working',
        gone: 'Took “{name}” out|Take “{name}” out|Took {n} ways of working out|Take {n} ways of working out',
      },
      vi: {
        new: 'Ghi quy trình “{name}”|Ghi {n} quy trình',
        changed: 'Sửa quy trình “{name}”|Sửa {n} quy trình',
        gone: 'Bỏ quy trình “{name}”|Bỏ {n} quy trình',
      },
      about: (one, id, here) => ({ name: one.name, where: '', at: '', href: here ? to('flow', 'way', id) : undefined }),
    },
  },
  case: {
    worth: 'any',
    reach: 'rows',
    says: 'always',
    wall: (one, { on }) => on(one.on),
    where: (id) => ({ path: `flow/${id}`, of: 'case', item: id }),
    told: {
      en: {
        new: 'Began the case {name}|Begin the case {name}|Began {n} cases|Begin {n} cases',
        changed: 'Moved the case {name} on|Move the case {name} on|Moved {n} cases on|Move {n} cases on',
      },
      vi: {
        new: 'Mở hồ sơ {name}|Mở {n} hồ sơ',
        changed: 'Làm tiếp hồ sơ {name}|Làm tiếp {n} hồ sơ',
      },
      about: (one, id, here, box) => ({ name: one.name, where: (box.one('flow', one.flow) as Flow | undefined)?.name ?? '', at: '', href: here ? to('flow', id) : undefined }),
    },
  },
}
