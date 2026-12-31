// origin: siso build. Words, history, worth, walls and role rules for Making. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { making } from './kinds.ts'

export const line: PageLine = {
  en: 'What products are made of, production runs, and what they earn',
  vi: 'Thành phần sản phẩm, đợt sản xuất và phần lãi',
}

export const said: SaidFor<typeof making> = {
  make: {
    worth: 'any',
    reach: 'rows',
    says: (was, now) => !!was && !!now && was.state !== now.state,
    wall: 'open',
    where: (id) => ({ path: `making/${id}`, of: 'make', item: id }),
    told: {
      en: {
        new: 'Planned making {name}|Plan making {name}|Planned {n} runs|Plan {n} runs',
        changed: 'Updated run {name}|Update run {name}|Updated {n} runs|Update {n} runs',
        on: 'Started making {name}|Start making {name}|Started {n} runs|Start {n} runs',
        done: 'Finished making {name}|Finish making {name}|Finished {n} runs|Finish {n} runs',
        off: 'Called off run {name}|Call off run {name}|Called off {n} runs|Call off {n} runs',
        gone: 'Removed run {name}|Remove run {name}|Removed {n} runs|Remove {n} runs',
      },
      vi: {
        new: 'Lên đợt làm {name}|Lên {n} đợt làm',
        changed: 'Sửa đợt làm {name}|Sửa {n} đợt làm',
        on: 'Bắt đầu làm {name}|Bắt đầu {n} đợt làm',
        done: 'Làm xong {name}|Làm xong {n} đợt làm',
        off: 'Huỷ đợt làm {name}|Huỷ {n} đợt làm',
        gone: 'Bỏ đợt làm {name}|Bỏ {n} đợt làm',
      },
      about: (one, id, here) => ({ name: one.number, where: '', at: one.due ?? '', href: here ? to('making', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && now && was && now.state !== was.state && now.state !== 'wait' ? now.state : undefined),
    },
  },
}
