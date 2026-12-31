// origin: siso build. Words, history, worth, walls and role rules for Inbox. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { Person } from '../base/model.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { inbox, Thread } from './kinds.ts'

export const line: PageLine = {
  en: 'All customers write to you',
  vi: 'Mọi tin nhắn của khách',
}

export const said: SaidFor<typeof inbox> = {
  thread: {
    worth: 'free',
    reach: 'talk',
    // Whose rows and bills an open page shows, and what there is to agree to on it, is as good as sent.
    opensUp: (was, now) =>
      !!now.page?.on && (['page', 'row', 'papers'] as const).some((key) => JSON.stringify(now[key]) !== JSON.stringify(was?.[key])),
    says: 'no',
    wall: (one, { row }) => row(one.row),
    roleMe: ['read', 'typing'],
    where: (id) => ({ path: `inbox/${id}`, of: 'thread', item: id }),
    told: {
      en: {
        given: 'Gave {name} to {where}|Give {name} to {where}|Gave {n} customers to {where}|Give {n} customers to {where}',
        changed: 'Put {name} in another heap|Put {name} in another heap|Put {n} customers in another heap|Put {n} customers in another heap',
        open: 'Opened a page for {name}|Open a page for {name}|Opened pages for {n} customers|Open pages for {n} customers',
      },
      vi: {
        given: 'Giao {name} cho {where}|Giao {n} khách cho {where}',
        changed: 'Chuyển {name} sang nhóm khác|Chuyển {n} khách sang nhóm khác',
        open: 'Mở trang riêng cho {name}|Mở trang riêng cho {n} khách',
      },
      about: (thread, _id, here, box) => ({
        name: thread.who.name ?? '…',
        where: (box.one('person', thread.whose) as Person | undefined)?.name ?? '…',
        at: thread.id,
        href: here ? to('inbox', thread.id) : undefined,
      }),
      says: (how, was, now) => {
        if (how !== 'gone' && now?.page?.on && !was?.page?.on) return 'open'
        if (how === 'changed' && now && was && now.whose !== was.whose && now.whose) return 'given'
        return undefined
      },
    },
  },
  turn: {
    worth: 'free',
    reach: 'customers',
    says: 'no',
    wall: (one, { thing }) => thing('thread', one.thread),
    told: {
      en: {
        new: 'Answered {name}|Answer {name}|Wrote {n} answers to customers|Write {n} answers to customers',
        changed: 'Sent {name} an answer again|Send {name} an answer again|Sent {n} answers again|Send {n} answers again',
      },
      vi: {
        new: 'Trả lời {name}|Trả lời khách {n} lần',
        changed: 'Gửi lại câu trả lời cho {name}|Gửi lại {n} câu trả lời',
      },
      about: (turn, _id, here, box) => {
        const thread = box.one('thread', turn.thread) as Thread | undefined
        return { name: thread?.who.name ?? '…', where: '', at: thread?.id ?? '', href: thread && here ? to('inbox', thread.id) : undefined }
      },
      says: (how, _was, now) => (how === 'new' && now?.way === 'note' ? 'note.new' : undefined),
    },
  },
  saying: {
    worth: 'any',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Kept the answer {name}|Keep the answer {name}|Kept {n} answers|Keep {n} answers',
        changed: 'Changed the answer {name}|Change the answer {name}|Changed {n} answers|Change {n} answers',
      },
      vi: {
        new: 'Lưu câu trả lời {name}|Lưu {n} câu trả lời',
        changed: 'Sửa câu trả lời {name}|Sửa {n} câu trả lời',
      },
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
}
