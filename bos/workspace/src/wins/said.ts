// origin: siso build. Words, history, worth, walls and role rules for Wins. Never imported by the first page.
import { called } from '../base/called.ts'
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { wins } from './kinds.ts'

export const line: PageLine = {
  en: 'What went well',
  vi: 'Những việc làm tốt',
}

export const said: SaidFor<typeof wins> = {
  thanks: {
    worth: 'free',
    reach: 'talk',
    says: 'always',
    wall: 'open',
    where: (id) => ({ path: `wins/at/${id}`, of: 'thanks', item: id }),
    told: {
      en: {
        new: 'Thanked {name}|Thank {name}|Said {n} thank-yous|Say {n} thank-yous',
        gone: 'Took a thank-you to {name} off the wall|Take a thank-you to {name} off the wall|Took {n} thank-yous off the wall|Take {n} thank-yous off the wall',
      },
      vi: {
        new: 'Cảm ơn {name}|Nói {n} lời cảm ơn',
        gone: 'Gỡ lời cảm ơn {name}|Gỡ {n} lời cảm ơn',
      },
      about: (one, id, here, box) => ({
        name: one.to.map((each) => called(box.one('person', each) as { name: string } | undefined)).filter(Boolean).join(', ') || '…',
        where: '',
        at: '',
        href: here ? to('wins', 'at', id) : undefined,
      }),
    },
  },
}
