// origin: siso build. Words, history, worth, walls and role rules for Staff training. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { training } from './kinds.ts'

export const line: PageLine = {
  en: 'Lessons for the team, and who has finished them',
  vi: 'Bài học cho đội ngũ và ai đã học xong',
}

export const said: SaidFor<typeof training> = {
  traintrack: {
    worth: 'free', reach: 'people', says: 'no', wall: 'open',
    told: {
      en: { new: 'Added the course {name}|Add the course {name}|Added {n} courses|Add {n} courses', changed: 'Changed the course {name}|Change the course {name}|Changed {n} courses|Change {n} courses' },
      vi: { new: 'Thêm khoá học {name}|Thêm {n} khoá học', changed: 'Sửa khoá học {name}|Sửa {n} khoá học' },
      about: (one) => ({ name: one.title || '…', where: '', at: '', href: to('training') }),
    },
  },
  trainlesson: {
    worth: 'free', reach: 'people', says: 'no', wall: 'open',
    told: {
      en: { new: 'Published the lesson {name}|Publish the lesson {name}|Published {n} lessons|Publish {n} lessons', changed: 'Changed the lesson {name}|Change the lesson {name}|Changed {n} lessons|Change {n} lessons' },
      vi: { new: 'Đăng bài học {name}|Đăng {n} bài học', changed: 'Sửa bài học {name}|Sửa {n} bài học' },
      about: (one) => ({ name: one.title || '…', where: '', at: '', href: to('training') }),
    },
  },
  trainattempt: {
    worth: 'free', reach: 'people', says: 'no', wall: 'open',
    told: {
      en: { new: 'Started the lesson {name}|Start the lesson {name}|Started {n} lessons|Start {n} lessons', changed: 'Worked on the lesson {name}|Work on the lesson {name}|Worked on {n} lessons|Work on {n} lessons' },
      vi: { new: 'Bắt đầu bài học {name}|Bắt đầu {n} bài học', changed: 'Học bài {name}|Học {n} bài' },
      about: (one) => ({ name: one.lesson || '…', where: '', at: '', href: to('training') }),
    },
  },
}
