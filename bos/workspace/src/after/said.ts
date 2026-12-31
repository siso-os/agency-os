// origin: siso build. Words, history, worth, walls and role rules for After the sale. Never imported by the first page.
import { to } from '../base/kind.ts'
import { same } from '../base/merge.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { after } from './kinds.ts'

export const line: PageLine = {
  en: 'What came back broken, visits, and care that is due',
  vi: 'Bảo hành, đến chỗ khách, chăm sóc đến hạn',
}

export const said: SaidFor<typeof after> = {
  claim: {
    worth: 'any',
    reach: 'rows',
    says: (was, now) => (!!was && !!now && was.state !== now.state) || !same(was?.fault, now?.fault) || !same(was?.end, now?.end),
    wall: (one, look) => look.ofThem(one),
    roleSees: (one, { ours, one: get, sees, partOf }) => {
      if (ours(one.by) || ours(one.whose)) return partOf('orders') !== 'none'
      const order = get('order', one.order)
      if (order) return sees('order', order)
      return partOf('orders') === 'all'
    },
    told: {
      en: {
        new: 'Wrote down what is wrong with {name}|Write down what is wrong with {name}|Wrote down {n} complaints|Write down {n} complaints',
        changed: 'Went on with the claim for {name}|Go on with the claim for {name}|Went on with {n} claims|Go on with {n} claims',
        back: 'Gave {name} back|Give {name} back|Gave {n} things back|Give {n} things back',
      },
      vi: {
        new: 'Ghi lỗi của {name}|Ghi {n} phiếu báo lỗi',
        changed: 'Xử lý tiếp phiếu của {name}|Xử lý tiếp {n} phiếu bảo hành',
        back: 'Trả lại {name} cho khách|Trả lại {n} món cho khách',
      },
      about: (one, id, here) => ({ name: one.what, where: one.number, at: '', href: here ? to('after', 'claim', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && now?.state === 'back' && was?.state !== 'back' ? 'back' : undefined),
    },
  },
  care: {
    worth: 'any',
    reach: 'customers',
    says: 'always',
    wall: (one, look) => look.ofThem(one),
    roleSees: (one, { ours, one: get, sees, partOf }) => {
      const order = get('order', one.order)
      return ours(one.by) || (partOf('customers') !== 'none' && (order ? sees('order', order) : partOf('customers') === 'all'))
    },
    told: {
      en: {
        new: 'Wrote down what {name} said about the care that is due|Write down what {name} said about the care that is due|Wrote down {n} answers about care|Write down {n} answers about care',
        changed: 'Wrote down what {name} said about the care that is due|Write down what {name} said about the care that is due|Wrote down {n} answers about care|Write down {n} answers about care',
      },
      vi: {
        new: 'Ghi câu trả lời của {name} về lần chăm sóc đến hạn|Ghi {n} câu trả lời về chăm sóc',
        changed: 'Ghi câu trả lời của {name} về lần chăm sóc đến hạn|Ghi {n} câu trả lời về chăm sóc',
      },
      about: (one, _id, here, box) => ({ name: (box.one('order', one.order) as { who?: string } | undefined)?.who || '…', where: '', at: '', href: here ? to('after', 'care') : undefined }),
    },
  },
  errand: {
    worth: 'free',
    reach: 'days',
    says: (was, now) => (!!was && !!now && was.state !== now.state) || !same(was?.answers, now?.answers) || !same(was?.sign, now?.sign),
    wall: (one, look) => look.ofThem(one) || look.thing('claim', one.claim),
    roleSees: (one, { own, ours, one: get, sees, partOf }) => {
      const day = get('day', one.day) as { people: string[] } | undefined
      if (ours(one.by) || !!day?.people.some(own)) return partOf('orders') !== 'none'
      const order = get('order', one.order)
      if (order) return sees('order', order)
      return partOf('orders') === 'all'
    },
    told: {
      en: {
        new: 'Planned the visit to {name}|Plan the visit to {name}|Planned {n} visits|Plan {n} visits',
        changed: 'Worked on the visit to {name}|Work on the visit to {name}|Worked on {n} visits|Work on {n} visits',
        done: 'Finished the visit to {name}|Finish the visit to {name}|Finished {n} visits|Finish {n} visits',
      },
      vi: {
        new: 'Hẹn đến chỗ {name}|Hẹn {n} chuyến đến khách',
        changed: 'Cập nhật chuyến đến chỗ {name}|Cập nhật {n} chuyến đến khách',
        done: 'Xong việc ở chỗ {name}|Xong {n} chuyến đến khách',
      },
      about: (one, id, here) => ({ name: one.who || one.about, where: one.about, at: '', href: here ? to('after', 'visit', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && now?.state === 'done' && was?.state !== 'done' ? 'done' : undefined),
    },
  },
  siteCheck: {
    worth: 'any',
    reach: 'rows',
    says: (was, now) => !same(was?.approved, now?.approved) || !same(was?.rejected, now?.rejected) || (was?.gen !== now?.gen),
    wall: (one, look) => look.thing('order', one.order),
    roleSees: (one, { ours, one: get, sees, partOf }) => {
      if (ours(one.by)) return partOf('orders') !== 'none'
      const order = get('order', one.order)
      return order ? sees('order', order) : partOf('orders') === 'all'
    },
    told: {
      en: {
        new: 'Opened site readiness check for {name}|Open site readiness check for {name}|Opened {n} site checks|Open {n} site checks',
        changed: 'Updated site readiness check for {name}|Update site readiness check for {name}|Updated {n} site checks|Update {n} site checks',
        approved: 'Approved site readiness for {name}|Approve site readiness for {name}|Approved {n} site checks|Approve {n} site checks',
      },
      vi: {
        new: 'Mở kiểm tra mặt bằng cho {name}|Mở {n} phiếu kiểm tra mặt bằng',
        changed: 'Cập nhật kiểm tra mặt bằng cho {name}|Cập nhật {n} phiếu kiểm tra mặt bằng',
        approved: 'Duyệt mặt bằng lắp đặt cho {name}|Duyệt {n} phiếu kiểm tra mặt bằng',
      },
      about: (one, _id, here, box) => {
        const order = box.one('order', one.order) as { number?: string } | undefined
        return { name: order?.number || one.order, where: '', at: '', href: here ? to('orders', one.order) : undefined }
      },
      says: (how, was, now) => (how === 'changed' && !!now?.approved && !was?.approved ? 'approved' : undefined),
    },
  },
  returnRequest: {
    worth: 'any',
    reach: 'rows',
    says: (was, now) => !!was && !!now && was.state !== now.state,
    wall: (one, look) => look.thing('order', one.order),
    roleSees: (one, { one: get, sees, partOf }) => {
      const order = get('order', one.order)
      return order ? sees('order', order) : partOf('orders') === 'all'
    },
    told: {
      en: {
        new: 'Customer requested a return/exchange ({name})|Request return/exchange ({name})|Received {n} return/exchange requests|Receive {n} return/exchange requests',
        changed: 'Updated return/exchange {name}|Update return/exchange {name}|Updated {n} return/exchange requests|Update {n} return/exchange requests',
      },
      vi: {
        new: 'Khách yêu cầu đổi/trả ({name})|Nhận {n} yêu cầu đổi/trả',
        changed: 'Cập nhật yêu cầu đổi/trả {name}|Cập nhật {n} yêu cầu đổi/trả',
      },
      about: (one, id, here) => ({ name: one.number, where: one.who, at: '', href: here ? to('after', 'returns', id) : undefined }),
    },
  },
}
