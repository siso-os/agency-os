// origin: siso build. Words, history, worth, walls and role rules for Outside. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { House, Table } from '../base/model.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { outside, Site } from './kinds.ts'

export const line: PageLine = {
  en: 'Your website and bookings',
  vi: 'Trang web và đặt chỗ',
}

const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)
/** Only the draft of the shop's front: nobody outside sees it, and one press throws it away. */
const bare = ({ next: _next, by: _by, at: _at, ...rest }: Site) => JSON.stringify(rest)
const drafted = (was: Site | null, now: Site) => !!was && bare(was) === bare(now)

export const said: SaidFor<typeof outside> = {
  site: {
    worth: 'any',
    reach: 'setup',
    opensUp: (was, now) => !drafted(was, now) && !!now.on,
    says: 'no',
    wall: 'open',
    where: (id, box) => { const site = box.one('site', id) as Site | undefined; return site ? { path: site.kind === 'form' ? `outside/form/${id}` : `outside/${site.kind}` } : null },
    told: {
      en: {
        new: 'Made the page for customers {name}|Make the page for customers {name}|Made {n} pages for customers|Make {n} pages for customers',
        changed: 'Changed the page for customers {name}|Change the page for customers {name}|Changed {n} pages for customers|Change {n} pages for customers',
        gone: 'Took away the page for customers {name}|Take away the page for customers {name}|Took away {n} pages for customers|Take away {n} pages for customers',
        open: 'Opened {name} to the world|Open {name} to the world|Opened {n} pages to the world|Open {n} pages to the world',
      },
      vi: {
        new: 'Tạo trang khách {name}|Tạo {n} trang khách',
        changed: 'Sửa trang khách {name}|Sửa {n} trang khách',
        gone: 'Bỏ trang khách {name}|Bỏ {n} trang khách',
        open: 'Mở {name} cho mọi người|Mở {n} trang cho mọi người',
      },
      about: (site, _id, here, box) => {
        const house = box.one('house', 'house') as House | undefined, vi = house?.lang === 'vi'
        const table = site.table ? (box.one('table', site.table) as Table | undefined) : undefined
        const name = site.title || table?.views.find((one) => one.id === site.view)?.name || { front: house?.name ?? '…', book: vi ? 'Đặt lịch' : 'Booking', mine: vi ? 'Trang riêng của khách' : 'Customers’ own page', form: '…', shop: vi ? 'Cửa hàng trên web' : 'Shop on the web' }[site.kind]
        return { name, where: '', at: '', href: here ? to('outside') : undefined }
      },
      says: (how, was, now) => (how !== 'gone' && now?.on && !was?.on ? 'open' : undefined),
    },
  },
  offer: {
    worth: 'any',
    reach: 'setup',
    opensUp: (_was, now) => !!now.on,
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: `outside/book/${id}` }),
    told: {
      en: {
        new: 'Made {name} something to book|Make {name} something to book|Made {n} things to book|Make {n} things to book',
        changed: 'Changed how {name} is booked|Change how {name} is booked|Changed {n} things to book|Change {n} things to book',
        gone: 'Took away {name}, which could be booked|Take away {name}, which can be booked|Took away {n} things to book|Take away {n} things to book',
        open: 'Let the world book {name}|Let the world book {name}|Let the world book {n} things|Let the world book {n} things',
      },
      vi: {
        new: 'Tạo dịch vụ {name}|Tạo {n} dịch vụ',
        changed: 'Sửa dịch vụ {name}|Sửa {n} dịch vụ',
        gone: 'Bỏ dịch vụ {name}|Bỏ {n} dịch vụ',
        open: 'Cho khách đặt {name}|Cho khách đặt {n} dịch vụ',
      },
      about: (one, id, here) => ({ name: one.name, where: '', at: '', href: here ? to('outside', 'book', id) : undefined }),
      says: (how, was, now) => (how !== 'gone' && now?.on && !was?.on ? 'open' : undefined),
    },
  },
  visit: {
    worth: 'free',
    reach: 'days',
    says: (was, now) => (!!was && !!now && was.state !== now.state) || (!was && !!now && now.state !== 'asked') || !same(was?.late, now?.late),
    wall: (one, { thing }) => thing('thread', one.thread),
    where: (id, box) => { const visit = box.one('visit', id) as { thread?: string } | undefined; return visit?.thread ? { path: `inbox/${visit.thread}`, of: 'thread', item: visit.thread } : null },
    told: {
      en: {
        changed: 'Answered the booking of {name}|Answer the booking of {name}|Answered {n} bookings|Answer {n} bookings',
      },
      vi: {
        changed: 'Trả lời lịch đặt của {name}|Trả lời {n} lịch đặt',
      },
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
}
