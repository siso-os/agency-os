// origin: siso build. Words, history, worth, walls and role rules for Pay. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { House, Person } from '../base/model.ts'
import type { pay } from './kinds.ts'

export const line: PageLine = {
  en: 'What everybody is paid',
  vi: 'Lương của mọi người',
}

export const said: SaidFor<typeof pay> = {
  wage: {
    worth: 'any',
    reach: 'people',
    says: 'always',
    wall: 'open',
    roleOwn: (one, { above }) => above(one.id),
    told: {
      en: {},
      vi: {},
      about: () => ({ name: '…', where: '', at: '' }),
    },
  },
  terms: {
    worth: 'any',
    reach: 'people',
    says: 'always',
    wall: 'open',
    roleSees: (one, { own }) => (own(one.who) ? true : undefined),
    roleOwn: (one, { above }) => above(one.who),
    where: () => ({ path: 'pay/people' }),
    told: {
      en: {
        new: 'Wrote down what {name} is paid|Write down what {name} is paid|Wrote down what {n} people are paid|Write down what {n} people are paid',
        gone: 'Took back what {name} was to be paid|Take back what {name} was to be paid|Took back what {n} people were to be paid|Take back what {n} people were to be paid',
      },
      vi: {
        new: 'Ghi mức lương của {name}|Ghi mức lương của {n} người',
        gone: 'Bỏ mức lương vừa ghi của {name}|Bỏ mức lương của {n} người',
      },
      about: (one, _id, here, box) => ({
        name: (box.one('person', one.who) as Person | undefined)?.name ?? ((box.one('house', 'house') as House | undefined)?.lang === 'vi' ? 'mọi người bán hàng' : 'everybody who sells'),
        where: '',
        at: '',
        href: here ? to('pay', 'people') : undefined,
      }),
    },
  },
  share: {
    worth: 'any',
    reach: 'people',
    says: 'always',
    wall: 'open',
    roleSees: (one, { own }) => (!one.who || own(one.who) ? true : undefined),
    roleOwn: (one, { above }) => above(one.who),
    where: () => ({ path: 'pay/shares' }),
    told: {
      en: {
        new: 'Set a share for {name}|Set a share for {name}|Set {n} shares|Set {n} shares',
        gone: 'Took back a share for {name}|Take back a share for {name}|Took back {n} shares|Take back {n} shares',
      },
      vi: {
        new: 'Đặt hoa hồng cho {name}|Đặt {n} mức hoa hồng',
        gone: 'Bỏ hoa hồng của {name}|Bỏ {n} mức hoa hồng',
      },
      about: (one, _id, here, box) => ({
        name: (box.one('person', one.who) as Person | undefined)?.name ?? ((box.one('house', 'house') as House | undefined)?.lang === 'vi' ? 'mọi người bán hàng' : 'everybody who sells'),
        where: '',
        at: '',
        href: here ? to('pay', 'shares') : undefined,
      }),
    },
  },
  payrun: {
    worth: 'any',
    reach: 'people',
    says: 'always',
    wall: 'open',
    roleSees: (one, { own, partOf }) => (one.lines.some((each) => own(each.who)) && partOf('wages') !== 'all' ? true : undefined),
    roleOwn: () => false,
    where: (id) => ({ path: `pay/${id}` }),
    told: {
      en: {
        new: 'Began the pay for {name}|Begin the pay for {name}|Began the pay for {n} months|Begin the pay for {n} months',
        changed: 'Worked on the pay for {name}|Work on the pay for {name}|Worked on the pay for {n} months|Work on the pay for {n} months',
        gone: 'Took back the pay for {name}|Take back the pay for {name}|Took back the pay for {n} months|Take back the pay for {n} months',
      },
      vi: {
        new: 'Bắt đầu tính lương {name}|Bắt đầu tính lương {n} tháng',
        changed: 'Làm tiếp bảng lương {name}|Làm tiếp bảng lương {n} tháng',
        gone: 'Bỏ bảng lương {name}|Bỏ bảng lương {n} tháng',
      },
      about: (one, id, here) => ({
        name: `${one.month.slice(5)}/${one.month.slice(0, 4)}`,
        where: '',
        at: '',
        href: here ? to('pay', id) : undefined,
      }),
    },
  },
}
