// origin: siso build. Words, history, worth, walls and role rules for Targets. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { targets } from './kinds.ts'

export const line: PageLine = {
  en: 'How many posts each client gets a month, and how many are out',
  vi: 'Mỗi tháng đăng bao nhiêu bài cho khách, đã lên được mấy bài',
}

export const said: SaidFor<typeof targets> = {
  posttarget: {
    worth: 'free', reach: 'customers', says: 'no', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Set a target for {name}|Set a target for {name}|Set {n} targets|Set {n} targets', changed: 'Changed the target for {name}|Change the target for {name}|Changed {n} targets|Change {n} targets', gone: 'Took out the target for {name}|Take out the target for {name}|Took out {n} targets|Take out {n} targets' },
      vi: { new: 'Đặt chỉ tiêu {name}|Đặt {n} chỉ tiêu', changed: 'Sửa chỉ tiêu {name}|Sửa {n} chỉ tiêu', gone: 'Bỏ chỉ tiêu {name}|Bỏ {n} chỉ tiêu' },
      about: (one, id, here) => ({ name: one.month, where: '', at: '', ...(here ? { href: to('targets', id) } : {}) }),
    },
  },
  clientpost: {
    worth: 'free', reach: 'customers', says: 'no', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Added the post {name}|Add the post {name}|Added {n} posts|Add {n} posts', changed: 'Changed the post {name}|Change the post {name}|Changed {n} posts|Change {n} posts', gone: 'Took out the post {name}|Take out the post {name}|Took out {n} posts|Take out {n} posts' },
      vi: { new: 'Thêm bài {name}|Thêm {n} bài', changed: 'Sửa bài {name}|Sửa {n} bài', gone: 'Bỏ bài {name}|Bỏ {n} bài' },
      about: (one) => ({ name: one.words || '…', where: '', at: '', href: to('targets', 'posts') }),
    },
  },
}
