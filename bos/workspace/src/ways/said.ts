// origin: siso build. Words, history, worth, walls and role rules for How we do it. Never imported by the first page.
import { to } from '../base/kind.ts'
import { same } from '../base/merge.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { ways } from './kinds.ts'

export const line: PageLine = {
  en: 'Short guides, and who has read them',
  vi: 'Hướng dẫn ngắn, và ai đã đọc',
}

export const said: SaidFor<typeof ways> = {
  amend: {
    worth: 'free',
    reach: 'pages',
    says: (was, now) => (!!was && !!now && was.state !== now.state) || !same(was?.said, now?.said),
    wall: 'open',
    roleSees: (one, { own, one: get, sees }) => {
      const doc = get('doc', one.doc)
      return own(one.by) || (!!doc && sees('doc', doc))
    },
    where: (id) => ({ path: `ways/see/${id}` }),
    told: {
      en: {
        new: 'Proposed a change to {name}|Propose a change to {name}|Proposed {n} changes to pages|Propose {n} changes to pages',
        changed: 'Worked on a change to {name}|Work on a change to {name}|Worked on {n} changes to pages|Work on {n} changes to pages',
        gone: 'Took back a change to {name}|Take back a change to {name}|Took back {n} changes to pages|Take back {n} changes to pages',
      },
      vi: {
        new: 'Đề xuất sửa {name}|Đề xuất sửa {n} trang',
        changed: 'Xử lý đề xuất sửa {name}|Xử lý đề xuất sửa {n} trang',
        gone: 'Rút đề xuất sửa {name}|Rút đề xuất sửa {n} trang',
      },
      about: (one, id, here, box) => ({
        name: (box.one('doc', one.doc) as { title?: string } | undefined)?.title || one.title,
        where: '',
        at: one.doc,
        href: here ? to('ways', 'see', id) : undefined,
      }),
    },
  },
}
