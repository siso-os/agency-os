// origin: siso build. Words, history, worth, walls and role rules for agreed work by the month. Never imported by the first page.
import { to } from '../base/kind.ts'
import { same } from '../base/merge.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { retainer } from './kinds.ts'

export const line: PageLine = {
  en: 'What is agreed a month, and what is left',
  vi: 'Đã hẹn gì mỗi tháng, còn lại gì',
}

export const said: SaidFor<typeof retainer> = {
  deal: {
    worth: 'any',
    reach: 'money',
    // What is agreed for every month, a month that is sent, an end, and a yes to something new: a person says so.
    opensUp: (was, now) =>
      now.terms.length !== (was?.terms.length ?? 0)
      || now.months.length !== (was?.months.length ?? 0)
      || !!now.open !== !!was?.open
      || JSON.stringify(now.ends) !== JSON.stringify(was?.ends)
      || now.asks.some((one, n) => one.said?.yes && !was?.asks[n]?.said),
    says: (was, now) =>
      (was?.months.length ?? 0) !== (now?.months.length ?? 0)
      || (was?.terms.length ?? 0) !== (now?.terms.length ?? 0)
      || !same(was?.asks.map((one) => one.said) ?? null, now?.asks.map((one) => one.said) ?? null),
    wall: (one, look) => look.ofThem(one),
    // Work agreed by the month is for whoever leads it.
    roleSees: (one, { partOf, ours }) =>
      partOf('customers') !== 'none' && (ours(one.by) || ours(one.whose) || partOf('customers') === 'all'),
    where: (id) => ({ path: `retainer/${id}`, of: 'deal', item: id }),
    told: {
      en: {
        new: 'Wrote down what is agreed every month with {name}|Write down what is agreed every month with {name}|Wrote down {n} agreements|Write down {n} agreements',
        changed: 'Changed the monthly work for {name}|Change the monthly work for {name}|Changed the monthly work for {n} customers|Change the monthly work for {n} customers',
        gone: 'Threw away the agreement with {name}|Throw away the agreement with {name}|Threw away {n} agreements|Throw away {n} agreements',
        terms: 'Agreed new terms with {name}|Agree new terms with {name}|Agreed new terms with {n} customers|Agree new terms with {n} customers',
        sent: 'Sent {name} their month|Send {name} their month|Sent {n} customers their month|Send {n} customers their month',
        ends: 'Set the last day of the work for {name}|Set the last day of the work for {name}|Set {n} last days|Set {n} last days',
      },
      vi: {
        new: 'Ghi thỏa thuận hằng tháng với {name}|Ghi {n} thỏa thuận hằng tháng',
        changed: 'Sửa việc hằng tháng cho {name}|Sửa việc hằng tháng cho {n} khách',
        gone: 'Bỏ thỏa thuận với {name}|Bỏ {n} thỏa thuận',
        terms: 'Chốt điều khoản mới với {name}|Chốt điều khoản mới với {n} khách',
        sent: 'Gửi báo cáo tháng cho {name}|Gửi báo cáo tháng cho {n} khách',
        ends: 'Đặt ngày kết thúc cho {name}|Đặt ngày kết thúc cho {n} khách',
      },
      about: (one, id, here) => ({ name: one.who, where: '', at: '', href: here ? to('retainer', id) : undefined }),
      says: (how, was, now) => {
        if (how !== 'changed' || !was || !now) return undefined
        if ((now.months?.length ?? 0) > (was.months?.length ?? 0)) return 'sent'
        if ((now.terms?.length ?? 0) > (was.terms?.length ?? 0)) return 'terms'
        if (now.ends && JSON.stringify(now.ends) !== JSON.stringify(was.ends)) return 'ends'
        return undefined
      },
    },
  },
}
