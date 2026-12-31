// origin: siso build. Words, history, worth, walls and role rules for Shows. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { shows } from './kinds.ts'

export const line: PageLine = {
  en: 'What is on, and what is next',
  vi: 'Đang diễn gì, sắp tới là gì',
}

export const said: SaidFor<typeof shows> = {
  show: {
    worth: 'any',
    reach: 'days',
    opensUp: (was, now) => JSON.stringify(now.goal) !== JSON.stringify(was?.goal) || (!!was && now.state !== was.state && (now.state === 'on' || now.state === 'over' || now.state === 'off')),
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Planned the show {name}|Plan the show {name}|Planned {n} shows|Plan {n} shows',
        changed: 'Updated the show {name}|Update the show {name}|Updated {n} shows|Update {n} shows',
        on: 'Put {name} on air|Put {name} on air|Put {n} shows on air|Put {n} shows on air',
        over: 'Ended the show {name}|End the show {name}|Ended {n} shows|End {n} shows',
        off: 'Called off the show {name}|Call off the show {name}|Called off {n} shows|Call off {n} shows',
        gone: 'Removed the show {name}|Remove the show {name}|Removed {n} shows|Remove {n} shows',
      },
      vi: {
        new: 'Lên lịch buổi diễn {name}|Lên lịch {n} buổi diễn',
        changed: 'Cập nhật buổi diễn {name}|Cập nhật {n} buổi diễn',
        on: 'Lên sóng {name}|Lên sóng {n} buổi diễn',
        over: 'Kết thúc buổi diễn {name}|Kết thúc {n} buổi diễn',
        off: 'Huỷ buổi diễn {name}|Huỷ {n} buổi diễn',
        gone: 'Bỏ buổi diễn {name}|Bỏ {n} buổi diễn',
      },
      about: (one, id, here) => ({ name: one.title, where: '', at: '', href: here ? to('shows', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && now && was && now.state !== was.state && (now.state === 'on' || now.state === 'over' || now.state === 'off') ? now.state : undefined),
    },
  },
}
