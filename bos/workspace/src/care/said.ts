// origin: siso build. Words, history, worth, walls and role rules for Safety. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { care } from './kinds.ts'

export const line: PageLine = {
  en: 'Nothing private gets out',
  vi: 'Chuyện riêng không lọt ra ngoài',
}

export const said: SaidFor<typeof care> = {
  guard: {
    worth: 'free',
    reach: 'people',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Wrote something private down for {name}|Write something private down for {name}|Wrote private things down {n} times|Write private things down {n} times',
        changed: 'Changed what is private about {name}|Change what is private about {name}|Changed {n} private lists|Change {n} private lists',
        gone: 'Took away the private list of {name}|Take away the private list of {name}|Took away {n} private lists|Take away {n} private lists',
      },
      vi: {
        new: 'Ghi một điều riêng của {name}|Ghi điều riêng {n} lần',
        changed: 'Sửa danh sách riêng của {name}|Sửa {n} danh sách riêng',
        gone: 'Bỏ danh sách riêng của {name}|Bỏ {n} danh sách riêng',
      },
      about: (_one, id, _here, box) => ({
        name: id === 'house'
          ? ((box.one('house', 'house') as { name?: string } | undefined)?.name ?? '…')
          : ((box.one('person', id) as { name?: string } | undefined)?.name ?? '…'),
        where: '',
        at: '',
        href: to('care', 'private'),
      }),
    },
  },
  incident: {
    worth: 'free',
    reach: 'people',
    says: 'no',
    wall: (one, { thing }) => thing('thread', one.thread),
    told: {
      en: {
        new: 'Called for help for {name}|Call for help for {name}|Called for help {n} times|Call for help {n} times',
        changed: 'Wrote in the case of {name}|Write in the case of {name}|Wrote in {n} cases|Write in {n} cases',
        gone: 'Took away the case of {name}|Take away the case of {name}|Took away {n} cases|Take away {n} cases',
      },
      vi: {
        new: 'Gọi giúp cho {name}|Gọi giúp {n} lần',
        changed: 'Ghi thêm vào vụ việc của {name}|Ghi thêm vào {n} vụ việc',
        gone: 'Bỏ vụ việc của {name}|Bỏ {n} vụ việc',
      },
      about: (one, id, here, box) => ({
        name: (box.one('person', one.who) as { name?: string } | undefined)?.name ?? '…',
        where: '',
        at: '',
        href: here ? to('care', 'case', id) : undefined,
      }),
    },
  },
}
