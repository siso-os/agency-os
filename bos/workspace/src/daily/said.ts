// origin: siso build. Words, history, worth, walls and role rules for Day report. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { Daily, daily } from './kinds.ts'

export const line: PageLine = {
  en: 'How the day went, from everybody',
  vi: 'Ngày hôm nay thế nào, từ mọi người',
}

export const said: SaidFor<typeof daily> = {
  daily: {
    worth: 'any',
    reach: 'people',
    says: 'always',
    wall: 'open',
    where: (id, box) => {
      const one = box.one('daily', id) as Daily | undefined
      return { path: one ? `daily/${one.day}/${one.who}` : 'daily' }
    },
    told: {
      en: {
        new: 'Sent the report of {name}|Send the report of {name}|Sent the reports of {n} days|Send the reports of {n} days',
        changed: 'Sent the report of {name} again|Send the report of {name} again|Sent the reports of {n} days again|Send the reports of {n} days again',
      },
      vi: {
        new: 'Gửi báo cáo ngày {name}|Gửi báo cáo của {n} ngày',
        changed: 'Gửi lại báo cáo ngày {name}|Gửi lại báo cáo của {n} ngày',
      },
      about: (one, _id, here) => ({
        name: one.day.split('-').reverse().slice(0, 2).join('/'),
        where: '',
        at: '',
        href: here ? to('daily', one.day, one.who) : undefined,
      }),
    },
  },
}
