// origin: siso build. Words, history, worth, walls and role rules for the help centre. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { help } from './kinds.ts'

export const line: PageLine = { en: 'Answers customers find by themselves, and what they looked for in vain', vi: 'Câu trả lời để khách tự tìm, và những gì họ tìm mà chưa có' }

export const said: SaidFor<typeof help> = {
  helpshelf: {
    worth: 'any',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Put up the shelf {name} in the help centre|Put up the shelf {name} in the help centre|Put up {n} shelves in the help centre|Put up {n} shelves in the help centre',
        changed: 'Changed the shelf {name}|Change the shelf {name}|Changed {n} shelves of the help centre|Change {n} shelves of the help centre',
        gone: 'Took away the shelf {name}|Take away the shelf {name}|Took away {n} shelves of the help centre|Take away {n} shelves of the help centre',
      },
      vi: { new: 'Thêm nhóm {name} vào trung tâm trợ giúp|Thêm {n} nhóm vào trung tâm trợ giúp', changed: 'Sửa nhóm {name}|Sửa {n} nhóm của trung tâm trợ giúp', gone: 'Bỏ nhóm {name}|Bỏ {n} nhóm của trung tâm trợ giúp' },
      about: (one) => ({ name: one.name, where: '', at: '', href: to('help') }),
    },
  },
  helppage: {
    worth: 'any',
    reach: 'pages',
    // From here on anybody can read it, and it speaks for the house.
    opensUp: (was, now) => now.on && (!was?.on || JSON.stringify(was.docs) !== JSON.stringify(now.docs)),
    says: (was, now) => !!now && !!was && was.on !== now.on,
    wall: 'open',
    where: (id) => ({ path: `help/${id}`, of: 'helppage', item: id }),
    told: {
      en: {
        new: 'Began the answer {name}|Begin the answer {name}|Began {n} answers for the help centre|Begin {n} answers for the help centre',
        changed: 'Changed the answer {name}|Change the answer {name}|Changed {n} answers in the help centre|Change {n} answers in the help centre',
        opened: 'Opened the answer {name} to everybody|Open the answer {name} to everybody|Opened {n} answers to everybody|Open {n} answers to everybody',
        shut: 'Shut the answer {name}|Shut the answer {name}|Shut {n} answers|Shut {n} answers',
        gone: 'Took the answer {name} out of the help centre|Take the answer {name} out of the help centre|Took {n} answers out of the help centre|Take {n} answers out of the help centre',
      },
      vi: {
        new: 'Bắt đầu câu trả lời {name}|Bắt đầu {n} câu trả lời',
        changed: 'Sửa câu trả lời {name}|Sửa {n} câu trả lời',
        opened: 'Mở câu trả lời {name} cho mọi người|Mở {n} câu trả lời cho mọi người',
        shut: 'Đóng câu trả lời {name}|Đóng {n} câu trả lời',
        gone: 'Bỏ câu trả lời {name} khỏi trung tâm trợ giúp|Bỏ {n} câu trả lời khỏi trung tâm trợ giúp',
      },
      about: (one, id, here) => ({ name: one.slug, where: '', at: '', href: here ? to('help', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && was && now && was.on !== now.on ? (now.on ? 'opened' : 'shut') : undefined),
    },
  },
  helpmiss: {
    worth: 'free',
    reach: 'pages',
    says: 'no',
    wall: 'open',
    told: {
      en: { new: '{name} was looked for in the help centre|Note that {name} was looked for|{n} things were looked for in the help centre|Note {n} things that were looked for', changed: 'Put {name} aside|Put {name} aside|Put {n} searches aside|Put {n} searches aside', gone: 'Forgot the search {name}|Forget the search {name}|Forgot {n} searches|Forget {n} searches' },
      vi: { new: 'Có người tìm {name} trong trung tâm trợ giúp|Có người tìm {n} điều trong trung tâm trợ giúp', changed: 'Bỏ qua {name}|Bỏ qua {n} lượt tìm', gone: 'Xoá lượt tìm {name}|Xoá {n} lượt tìm' },
      about: (one) => ({ name: one.words, where: '', at: '', href: to('help') }),
    },
  },
}
