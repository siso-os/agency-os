// origin: siso build. Words, history, worth, walls and role rules for hiring. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { hiring } from './kinds.ts'

export const line: PageLine = { en: 'Open jobs on the web, and everybody who applied, step by step', vi: 'Việc đang tuyển trên web, và mọi người ứng tuyển, từng bước' }

export const said: SaidFor<typeof hiring> = {
  opening: {
    worth: 'any',
    reach: 'pages',
    // It speaks for the house to everybody, and people give us their papers there.
    opensUp: (was, now) => now.on && (!was?.on || JSON.stringify([was.docs, was.pay, was.asks]) !== JSON.stringify([now.docs, now.pay, now.asks])),
    says: (was, now) => !!now && now.on !== !!was?.on,
    wall: 'open',
    where: (id) => ({ path: `hiring/${id}`, of: 'opening', item: id }),
    told: {
      en: {
        new: 'Began the job {name}|Begin the job {name}|Began {n} jobs|Begin {n} jobs',
        changed: 'Changed the job {name}|Change the job {name}|Changed {n} jobs|Change {n} jobs',
        opened: 'Put the job {name} on the web|Put the job {name} on the web|Put {n} jobs on the web|Put {n} jobs on the web',
        shut: 'Took the job {name} off the web|Take the job {name} off the web|Took {n} jobs off the web|Take {n} jobs off the web',
        gone: 'Deleted the job {name}|Delete the job {name}|Deleted {n} jobs|Delete {n} jobs',
      },
      vi: { new: 'Thêm vị trí {name}|Thêm {n} vị trí', changed: 'Sửa vị trí {name}|Sửa {n} vị trí', opened: 'Đăng tuyển {name}|Đăng tuyển {n} vị trí', shut: 'Ngừng tuyển {name}|Ngừng tuyển {n} vị trí', gone: 'Xoá vị trí {name}|Xoá {n} vị trí' },
      about: (one, id, here) => ({ name: one.title, where: '', at: '', href: here ? to('hiring', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && was && now && was.on !== now.on ? (now.on ? 'opened' : 'shut') : undefined),
    },
  },
  hopeful: {
    worth: 'any',
    reach: 'customers',
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: `hiring/who/${id}`, of: 'hopeful', item: id }),
    told: {
      en: {
        new: 'Wrote down that {name} would like to work here|Write down that {name} would like to work here|Wrote down {n} people who would like to work here|Write down {n} people who would like to work here',
        changed: 'Took {name} a step on|Take {name} a step on|Changed {n} applications|Change {n} applications',
        ended: 'Answered {name} for good|Answer {name} for good|Answered {n} people for good|Answer {n} people for good',
        gone: 'Deleted what {name} sent us|Delete what {name} sent us|Deleted what {n} people sent us|Delete what {n} people sent us',
      },
      vi: { new: 'Ghi lại {name} muốn vào làm|Ghi lại {n} người muốn vào làm', changed: 'Cập nhật hồ sơ của {name}|Cập nhật {n} hồ sơ', ended: 'Trả lời dứt khoát cho {name}|Trả lời dứt khoát cho {n} người', gone: 'Xoá hồ sơ của {name}|Xoá {n} hồ sơ' },
      about: (one, id, here) => ({ name: one.name, where: '', at: '', href: here ? to('hiring', 'who', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && !was?.end && now?.end ? 'ended' : undefined),
    },
  },
}
