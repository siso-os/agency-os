// origin: siso build. Words, history, worth, walls and role rules for Calendar. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { calendar } from './kinds.ts'

export const line: PageLine = {
  en: 'Who is where, and when',
  vi: 'Ai ở đâu, lúc nào',
}

const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)

export const said: SaidFor<typeof calendar> = {
  day: {
    worth: 'free',
    reach: 'days',
    // An invitation from somebody else. What they plan themselves is theirs, and says nothing yet.
    says: (was, now, who) => !!now && !same(was?.says?.[who], now.says?.[who]) && !(now.by === who && !was),
    wall: (one, { row, on }) => row(one.row) || on(one.about as { of?: string; id?: string } | undefined),
    roleMe: ['says'],
    roleOwn: (one, { own }) => own(one.by) || one.people.some(own),
    where: (id) => ({ path: `calendar/${id}`, of: 'day', item: id }),
    told: {
      en: {
        new: 'Planned {name}|Plan {name}|Planned {n} things|Plan {n} things',
        changed: 'Changed {name}|Change {name}|Changed {n} things in the calendar|Change {n} things in the calendar',
        moved: 'Moved {name}|Move {name}|Moved {n} things|Move {n} things',
        gone: 'Took {name} off the calendar|Take {name} off the calendar|Took {n} things off the calendar|Take {n} things off the calendar',
      },
      vi: {
        new: 'Lên lịch {name}|Lên lịch {n} việc',
        changed: 'Sửa {name}|Sửa {n} việc trong lịch',
        moved: 'Dời {name}|Dời {n} việc',
        gone: 'Bỏ {name} khỏi lịch|Bỏ {n} việc khỏi lịch',
      },
      about: (day, id, here) => ({ name: day.title, where: '', at: '', href: here ? to('calendar', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && now && was && now.start !== was.start ? 'moved' : undefined),
    },
  },
  agenda: {
    worth: 'free', reach: 'days', says: 'no', wall: 'open',
    told: { en: {}, vi: {}, about: () => ({ name: '…', where: '', at: '', href: to('calendar') }) },
  },
  resource: {
    worth: 'free', reach: 'days', says: 'no', wall: 'open',
    told: { en: {}, vi: {}, about: one => ({ name: one.name, where: one.location ?? '', at: '', href: to('calendar','resources') }) },
  },
  feed: {
    worth: 'any',
    reach: 'people',
    says: 'always',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: () => ({ name: '…', where: '', at: '' }),
    },
  },
}
