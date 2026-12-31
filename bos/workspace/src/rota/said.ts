// origin: siso build. Words, history, worth, walls and role rules for Rota. Never imported by the first page.
import { to } from '../base/kind.ts'
import { same } from '../base/merge.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { rota } from './kinds.ts'

export const line: PageLine = {
  en: 'Who works which shift',
  vi: 'Ai làm ca nào',
}

export const said: SaidFor<typeof rota> = {
  post: {
    worth: 'any',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: (one) => ({ name: one.name ?? '…', where: '', at: '' }),
    },
  },
  duty: {
    worth: 'free',
    reach: 'days',
    opensUp: (was, now) => JSON.stringify(now.told) !== JSON.stringify(was?.told),
    opensUpNull: (was) => !!was.told,
    says: (was, now, who) => !same(was?.give, now?.give) || (was?.who === who) !== (now?.who === who),
    wall: 'open',
    where: (id) => ({ path: `rota/at/${id}` }),
    told: {
      en: {
        new: 'Planned a shift for {name}|Plan a shift for {name}|Planned {n} shifts|Plan {n} shifts',
        changed: 'Changed a shift of {name}|Change a shift of {name}|Changed {n} shifts|Change {n} shifts',
        gone: 'Took out a shift of {name}|Take out a shift of {name}|Took out {n} shifts|Take out {n} shifts',
        told: 'Told {name} about a shift|Tell {name} about a shift|Told everybody about {n} shifts|Tell everybody about {n} shifts',
      },
      vi: {
        new: 'Xếp ca cho {name}|Xếp {n} ca',
        changed: 'Đổi ca của {name}|Đổi {n} ca',
        gone: 'Bỏ ca của {name}|Bỏ {n} ca',
        told: 'Báo ca cho {name}|Báo {n} ca cho mọi người',
      },
      about: (one, id, here, box) => ({
        name: (box.one('person', one.who) as { name?: string } | undefined)?.name ?? (box.one('post', one.post) as { name?: string } | undefined)?.name ?? '…',
        where: '',
        at: '',
        href: here ? to('rota', 'at', id) : undefined,
      }),
      says: (how, was, now) => (how !== 'gone' && JSON.stringify(now?.told) !== JSON.stringify(was?.told) ? 'told' : undefined),
    },
  },
}
