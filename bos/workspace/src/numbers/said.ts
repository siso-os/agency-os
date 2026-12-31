// origin: siso build. Words, history, worth, walls and role rules for Numbers. Never imported by the first page.
import type { Box } from '../base/box.ts'
import { to } from '../base/kind.ts'
import type { House } from '../base/model.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { Card, numbers } from './kinds.ts'
import { titleOf } from './names.ts'

export const line: PageLine = {
  en: 'Charts and goals',
  vi: 'Biểu đồ và mục tiêu',
}

export const said: SaidFor<typeof numbers> = {
  panel: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: `numbers/board/${id}`, of: 'panel', item: id }),
    told: {
      en: {
        new: 'Made the board {name}|Make the board {name}|Made {n} boards|Make {n} boards',
      },
      vi: {
        new: 'Tạo bảng số liệu {name}|Tạo {n} bảng số liệu',
      },
      about: (one, id, here) => ({ name: one.name || '…', where: '', at: '', href: here ? to('numbers', 'board', id) : undefined }),
    },
  },
  card: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    where: (id, box) => { const card = box.one('card', id) as Card | undefined; return card ? { path: `numbers/board/${card.panel}`, of: 'panel', item: card.panel, on: `${id}/` } : null },
    told: {
      en: {
        new: 'Put {name} on the reports|Put {name} on the reports|Put {n} cards on the reports|Put {n} cards on the reports',
        changed: 'Changed the card {name}|Change the card {name}|Changed {n} cards|Change {n} cards',
        gone: 'Took the card {name} off the numbers|Take the card {name} off the numbers|Took {n} cards off the numbers|Take {n} cards off the numbers',
      },
      vi: {
        new: 'Đưa {name} lên Báo cáo|Đưa {n} thẻ lên Báo cáo',
        changed: 'Sửa thẻ {name}|Sửa {n} thẻ',
        gone: 'Bỏ thẻ {name} khỏi Báo cáo|Bỏ {n} thẻ khỏi Báo cáo',
      },
      about: (one, id, here, box) => {
        const live = box.one('card', id) as Card | undefined
        const lang = (box.one('house', 'house') as House | undefined)?.lang ?? 'en'
        return { name: one.name || (live ? titleOf(box as unknown as Box, live, lang) : '') || '…', where: '', at: '', href: here ? to('numbers', 'card', id) : undefined }
      },
    },
  },
  goal: {
    worth: 'free',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    roleMe: ['won'],
    where: (id) => ({ path: `numbers/goal/${id}`, of: 'goal', item: id }),
    told: {
      en: {
        new: 'Set the goal {name}|Set the goal {name}|Set {n} goals|Set {n} goals',
        changed: 'Changed the goal {name}|Change the goal {name}|Changed {n} goals|Change {n} goals',
        gone: 'Took away the goal {name}|Take away the goal {name}|Took away {n} goals|Take away {n} goals',
      },
      vi: {
        new: 'Đặt mục tiêu {name}|Đặt {n} mục tiêu',
        changed: 'Sửa mục tiêu {name}|Sửa {n} mục tiêu',
        gone: 'Bỏ mục tiêu {name}|Bỏ {n} mục tiêu',
      },
      about: (one, id, here) => ({ name: one.name || '…', where: '', at: '', href: here ? to('numbers', 'goal', id) : undefined }),
    },
  },
  digest: {
    worth: 'free',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: `numbers/send/${id}`, of: 'digest', item: id }),
    told: {
      en: {
        new: 'Scheduled the report {name}|Schedule the report {name}|Scheduled {n} reports|Schedule {n} reports',
        changed: 'Changed the report schedule {name}|Change the report schedule {name}|Changed {n} report schedules|Change {n} report schedules',
        gone: 'Stopped the report schedule {name}|Stop the report schedule {name}|Stopped {n} report schedules|Stop {n} report schedules',
      },
      vi: {
        new: 'Đặt lịch gửi báo cáo {name}|Đặt {n} lịch gửi báo cáo',
        changed: 'Sửa lịch gửi báo cáo {name}|Sửa {n} lịch gửi báo cáo',
        gone: 'Bỏ lịch gửi báo cáo {name}|Bỏ {n} lịch gửi báo cáo',
      },
      about: (one, id, here) => ({ name: one.name || '…', where: '', at: '', href: here ? to('numbers', 'send', id) : undefined }),
    },
  },
  alarm: {
    worth: 'free',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: `numbers/alerts/${id}`, of: 'alarm', item: id }),
    told: {
      en: {
        new: 'Set the alert {name}|Set the alert {name}|Set {n} alerts|Set {n} alerts',
        changed: 'Changed the alert {name}|Change the alert {name}|Changed {n} alerts|Change {n} alerts',
        gone: 'Took away the alert {name}|Take away the alert {name}|Took away {n} alerts|Take away {n} alerts',
      },
      vi: {
        new: 'Đặt cảnh báo {name}|Đặt {n} cảnh báo',
        changed: 'Sửa cảnh báo {name}|Sửa {n} cảnh báo',
        gone: 'Bỏ cảnh báo {name}|Bỏ {n} cảnh báo',
      },
      about: (one, id, here) => ({ name: one.name || '…', where: '', at: '', href: here ? to('numbers', 'send', id) : undefined }),
    },
  },
}
