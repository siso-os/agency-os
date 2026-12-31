// origin: siso build. Words, history, worth, walls and role rules for Repeating bills. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { repeats } from './kinds.ts'

export const line: PageLine = { en: 'Invoices that go out by themselves every month, and what they bring in', vi: 'Hoá đơn tự gửi đi hằng tháng và số tiền mang về' }

export const said: SaidFor<typeof repeats> = {
  repeat: {
    worth: 'any',
    reach: 'money',
    says: (was, now) => !!was && !!now && was.state !== now.state,
    // Bills leave the house by themselves from here on: a person says so once.
    opensUp: (was, now) => now.state === 'on' && now.send && (!was || was.state !== 'on' || !was.send || was.email !== now.email),
    wall: (one, { row }) => row(one.row),
    roleOwn: (one, { own, above }) => own(one.by) || above(one.by),
    where: (id) => ({ path: `repeats/${id}`, of: 'repeat', item: id }),
    told: {
      en: {
        new: 'Set up a repeating bill for {name}|Set up a repeating bill for {name}|Set up {n} repeating bills|Set up {n} repeating bills',
        changed: 'Changed the repeating bill of {name}|Change the repeating bill of {name}|Changed {n} repeating bills|Change {n} repeating bills',
        rest: 'Let the bills of {name} rest|Let the bills of {name} rest|Let {n} repeating bills rest|Let {n} repeating bills rest',
        on: 'Started the bills of {name} again|Start the bills of {name} again|Started {n} repeating bills again|Start {n} repeating bills again',
        end: 'Ended the repeating bill of {name}|End the repeating bill of {name}|Ended {n} repeating bills|End {n} repeating bills',
        gone: 'Took away the repeating bill of {name}|Take away the repeating bill of {name}|Took away {n} repeating bills|Take away {n} repeating bills',
      },
      vi: {
        new: 'Lập hoá đơn định kỳ cho {name}|Lập {n} hoá đơn định kỳ',
        changed: 'Sửa hoá đơn định kỳ của {name}|Sửa {n} hoá đơn định kỳ',
        rest: 'Tạm dừng hoá đơn của {name}|Tạm dừng {n} hoá đơn định kỳ',
        on: 'Gửi lại hoá đơn định kỳ của {name}|Gửi lại {n} hoá đơn định kỳ',
        end: 'Kết thúc hoá đơn định kỳ của {name}|Kết thúc {n} hoá đơn định kỳ',
        gone: 'Bỏ hoá đơn định kỳ của {name}|Bỏ {n} hoá đơn định kỳ',
      },
      about: (one, id, here) => ({ name: one.who, where: '', at: one.next, href: here ? to('repeats', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && now && was && now.state !== was.state ? now.state : undefined),
    },
  },
}
