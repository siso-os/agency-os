// origin: siso build. Words, history, worth, walls and role rules for Docs. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import { sharedWith } from '../base/seen.ts'
import type { docs } from './kinds.ts'

export const line: PageLine = {
  en: 'Pages you write together',
  vi: 'Trang viết cùng nhau',
}

const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)

export const said: SaidFor<typeof docs> = {
  doc: {
    worth: 'free',
    reach: 'pages',
    // "I have read it."
    says: (was, now, who) => !!was && !!now && !same(was?.seen?.[who], now.seen?.[who]),
    wall: 'open',
    roleMe: ['seen', 'opened', 'star', 'at', 'by'],
    roleOwn: (one, { who, one: get }) => sharedWith((of, id) => get(of, id ?? undefined) as never, who, one),
    where: (id) => ({ path: `docs/${id}`, of: 'doc', item: id }),
    told: {
      en: {
        new: 'Wrote {name}|Write {name}|Wrote {n} pages|Write {n} pages',
        changed: 'Worked on {name}|Change {name}|Worked on {n} pages|Change {n} pages',
        gone: 'Took away the page {name}|Take away the page {name}|Took away {n} pages|Take away {n} pages',
      },
      vi: {
        new: 'Viết {name}|Viết {n} trang',
        changed: 'Sửa trang {name}|Sửa {n} trang',
        gone: 'Bỏ trang {name}|Bỏ {n} trang',
      },
      about: (doc, id, here) => ({ name: doc.title || '…', where: '', at: '', href: here ? to('docs', id) : undefined }),
    },
  },
  past: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: (one) => ({ name: one.title || '…', where: '', at: '' }),
    },
  },
}
