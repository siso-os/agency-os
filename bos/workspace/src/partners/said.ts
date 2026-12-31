// origin: siso build. Words, history, worth, walls and role rules for Partners. Never imported by the first page.
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { partners } from './kinds.ts'

export const line: PageLine = {
  en: 'People who bring customers, and what they are owed',
  vi: 'Đối tác đưa khách về và khoản trả đúng ngày',
}

export const said: SaidFor<typeof partners> = {
  known: {
    worth: 'free',
    reach: 'customers',
    says: 'always',
    wall: (one, { row }) => row(one.partner) || row(one.lead),
    told: {
      en: {
        new: 'Registered {name}|Register {name}|Registered {n} leads|Register {n} leads',
        changed: 'Updated {name}|Update {name}|Updated {n} leads|Update {n} leads',
        gone: 'Removed {name}|Remove {name}|Removed {n} leads|Remove {n} leads',
      },
      vi: {
        new: 'Giới thiệu {name}|Giới thiệu {n} khách',
        changed: 'Cập nhật khách giới thiệu {name}|Cập nhật {n} khách giới thiệu',
        gone: 'Bỏ khách giới thiệu {name}|Bỏ {n} khách giới thiệu',
      },
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
  kit: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Added share material {name}|Add share material {name}|Added {n} share pieces|Add {n} share pieces',
        changed: 'Updated share material {name}|Update share material {name}|Updated {n} share pieces|Update {n} share pieces',
        gone: 'Removed share material {name}|Remove share material {name}|Removed {n} share pieces|Remove {n} share pieces',
      },
      vi: {
        new: 'Thêm tài liệu chia sẻ {name}|Thêm {n} tài liệu chia sẻ',
        changed: 'Sửa tài liệu chia sẻ {name}|Sửa {n} tài liệu chia sẻ',
        gone: 'Bỏ tài liệu chia sẻ {name}|Bỏ {n} tài liệu chia sẻ',
      },
      about: (one) => ({ name: one.title || '…', where: '', at: '' }),
    },
  },
  query: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: (one, { row, thing }) => row(one.partner) || thing('order', one.order),
    told: {
      en: {
        new: 'Questioned a share for {name}|Question a share for {name}|Questioned {n} shares|Question {n} shares',
        changed: 'Answered a share question for {name}|Answer a share question for {name}|Answered {n} share questions|Answer {n} share questions',
      },
      vi: {
        new: 'Hỏi lại phần chia của {name}|Hỏi lại {n} phần chia',
        changed: 'Trả lời câu hỏi phần chia của {name}|Trả lời {n} câu hỏi phần chia',
      },
      about: () => ({ name: '…', where: '', at: '' }),
    },
  },
}
