// origin: siso build. Words, history, worth, walls and role rules for Coach. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { coach } from './kinds.ts'

export const line: PageLine = {
  en: 'Getting better, one thing at a time',
  vi: 'Giỏi lên từng việc một',
}

const personName = (box: { one(of: string, id: string | null | undefined): unknown }, id: string) =>
  (box.one('person', id) as { name?: string } | undefined)?.name ?? '…'

export const said: SaidFor<typeof coach> = {
  rubric: {
    worth: 'free',
    reach: 'setup',
    says: 'no',
    wall: 'open',
    roleOwn: () => true,
    where: (id) => ({ path: `coach/good/${id}`, of: 'rubric', item: id }),
    told: {
      en: {
        new: 'Wrote down what good looks like: {name}|Write down what good looks like: {name}|Wrote down {n} times what good looks like|Write down {n} times what good looks like',
        changed: 'Changed what good looks like: {name}|Change what good looks like: {name}|Changed {n} times what good looks like|Change {n} times what good looks like',
        gone: 'Took away {name}|Take away {name}|Took away {n} lists of what good looks like|Take away {n} lists of what good looks like',
      },
      vi: {
        new: 'Ghi thế nào là làm tốt: {name}|Ghi {n} bản thế nào là làm tốt',
        changed: 'Sửa thế nào là làm tốt: {name}|Sửa {n} bản thế nào là làm tốt',
        gone: 'Bỏ {name}|Bỏ {n} bản thế nào là làm tốt',
      },
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
  score: {
    worth: 'free',
    reach: 'rows',
    says: (was, now) => !was?.done && !!now?.done,
    wall: (one, { thing }) => (one.on.of === 'thread' || one.on.of === 'call') && thing(one.on.of, one.on.id),
    roleOwn: (one, { own }) => own(one.who) || own(one.judge),
    where: (id) => ({ path: `coach/${id.slice(0, id.lastIndexOf('.'))}`, of: 'score', item: id }),
    told: {
      en: {
        new: 'Looked at how {name} did|Look at how {name} did|Looked at {n} pieces of work|Look at {n} pieces of work',
        changed: 'Went on with how {name} did|Go on with how {name} did|Went on with {n} pieces of work|Go on with {n} pieces of work',
        gone: 'Took back a look at {name}|Take back a look at {name}|Took back {n} looks|Take back {n} looks',
      },
      vi: {
        new: 'Xem lại việc của {name}|Xem lại {n} việc',
        changed: 'Xem tiếp việc của {name}|Xem tiếp {n} việc',
        gone: 'Rút lại nhận xét về {name}|Rút lại {n} nhận xét',
      },
      about: (one, id, here, box) => ({ name: personName(box, one.who), where: '', at: '', href: here ? to('coach', id.slice(0, id.lastIndexOf('.'))) : undefined }),
    },
  },
  focus: {
    worth: 'free',
    reach: 'people',
    opensUp: () => true,
    says: (was, now) => !was || !!now?.over,
    wall: 'open',
    roleOwn: (one, { own }) => own(one.who),
    where: (id) => ({ path: 'coach/me', of: 'focus', item: id }),
    told: {
      en: {
        new: 'Gave {name} one thing to work on|Give {name} one thing to work on|Gave {n} people one thing to work on|Give {n} people one thing to work on',
        changed: 'Looked again at what {name} works on|Look again at what {name} works on|Looked again at what {n} people work on|Look again at what {n} people work on',
        gone: 'Took back what {name} works on|Take back what {name} works on|Took back what {n} people work on|Take back what {n} people work on',
      },
      vi: {
        new: 'Gợi ý một điều để {name} tập|Gợi ý điều cần tập cho {n} người',
        changed: 'Xem lại điều {name} đang tập|Xem lại điều {n} người đang tập',
        gone: 'Rút lại điều {name} đang tập|Rút lại điều {n} người đang tập',
      },
      about: (one, _id, here, box) => ({ name: personName(box, one.who), where: '', at: '', href: here ? to('coach') : undefined }),
    },
  },
  practice: {
    worth: 'free',
    reach: 'talk',
    says: 'no',
    wall: 'open',
    roleOwn: (one, { own }) => own(one.who),
    where: (id) => ({ path: `coach/practice/${id}`, of: 'practice', item: id }),
    told: {
      en: {
        new: '{name} sent in a practice|Send in a practice of {name}|Sent in {n} practices|Send in {n} practices',
        changed: 'Changed a practice of {name}|Change a practice of {name}|Changed {n} practices|Change {n} practices',
        gone: 'Took back a practice of {name}|Take back a practice of {name}|Took back {n} practices|Take back {n} practices',
      },
      vi: {
        new: '{name} gửi một bài tập|Gửi {n} bài tập',
        changed: 'Sửa bài tập của {name}|Sửa {n} bài tập',
        gone: 'Rút lại bài tập của {name}|Rút lại {n} bài tập',
      },
      about: (one, id, here, box) => ({ name: personName(box, one.who), where: '', at: '', href: here ? to('coach', 'practice', id) : undefined }),
    },
  },
}
