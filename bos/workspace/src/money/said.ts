// origin: siso build. Words, history, worth, walls and role rules for Money. Never imported by the first page.
import type { Box } from '../base/box.ts'
import { to } from '../base/kind.ts'
import { rowName } from '../base/links.ts'
import type { Order, Person, Row } from '../base/model.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { Bill, money, Payment } from './kinds.ts'

export const line: PageLine = {
  en: 'Invoices and bills',
  vi: 'Hoá đơn và chi phí',
}

const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)

export const said: SaidFor<typeof money> = {
  bill: {
    worth: 'sum',
    reach: 'money',
    says: (was, now) => (!!was && !!now && was.state !== now.state) || !same(was?.yes, now?.yes) || !same(was?.no, now?.no),
    wall: (one, { row, thing }) => row(one.row) || thing('order', one.order) || thing('offset', one.offset),
    roleOwn: (one, { own, above }) => own(one.by) || above(one.by),
    where: (id) => ({ path: `money/${id}`, of: 'bill', item: id }),
    told: {
      en: {
        new: 'Wrote an invoice for {name}|Write an invoice for {name}|Wrote {n} invoices|Write {n} invoices',
        in: 'Put in the bill from {name}|Put in the bill from {name}|Put in {n} bills|Put in {n} bills',
        sent: 'Sent {name} its invoice|Send {name} its invoice|Sent {n} invoices|Send {n} invoices',
        paid: 'Marked {name} as paid|Mark {name} as paid|Marked {n} bills as paid|Mark {n} bills as paid',
        changed: 'Changed the bill of {name}|Change the bill of {name}|Changed {n} bills|Change {n} bills',
        gone: 'Took away the bill of {name}|Take away the bill of {name}|Took away {n} bills|Take away {n} bills',
        void: 'Cancelled the invoice to {name}|Cancel the invoice to {name}|Cancelled {n} invoices|Cancel {n} invoices',
      },
      vi: {
        new: 'Viết hoá đơn cho {name}|Viết {n} hoá đơn',
        in: 'Nhập hoá đơn của {name}|Nhập {n} hoá đơn',
        sent: 'Gửi hoá đơn cho {name}|Gửi {n} hoá đơn',
        paid: 'Ghi {name} là đã trả|Ghi {n} hoá đơn là đã trả',
        changed: 'Sửa hoá đơn của {name}|Sửa {n} hoá đơn',
        gone: 'Bỏ hoá đơn của {name}|Bỏ {n} hoá đơn',
        void: 'Huỷ hoá đơn cho {name}|Huỷ {n} hoá đơn',
      },
      about: (one, id, here) => ({ name: one.who, where: one.number, at: '', href: here ? to('money', id) : undefined }),
      says: (how, was, now) => {
        if (how === 'new' && now) return now.way === 'out' ? 'in' : 'new'
        if (how === 'changed' && now && was && now.state !== was.state && now.state !== 'draft') return now.state
        return undefined
      },
    },
  },
  payment: {
    worth: 'any',
    reach: 'money',
    // Money that leaves the house is gone.
    opensUp: (_was, now) => now.dir === 'back',
    says: 'no',
    wall: (one, look) => look.ofThem(one) || look.thing('offset', one.offset),
    // What was paid stands on the order or the invoice it is for.
    roleSees: (one, { partOf, one: get, sees }) => {
      const order = get('order', one.order), bill = get('bill', one.bill)
      return order || bill ? (!!order && sees('order', order)) || (!!bill && sees('bill', bill)) : partOf('bills') === 'all'
    },
    where: (id, box) => {
      const one = box.one('payment', id) as Payment | undefined
      return one?.order ? { path: `orders/${one.order}`, of: 'order', item: one.order } : one?.bill ? { path: `money/${one.bill}`, of: 'bill', item: one.bill } : null
    },
    told: {
      en: {
        new: 'Took money from {name}|Take money from {name}|Took {n} payments|Take {n} payments',
        back: 'Gave money back to {name}|Give money back to {name}|Gave money back {n} times|Give money back {n} times',
      },
      vi: {
        new: 'Nhận tiền của {name}|Nhận {n} khoản tiền',
        back: 'Trả lại tiền cho {name}|Trả lại tiền {n} lần',
      },
      about: (one, _id, _here, box) => {
        const order = one.order ? (box.one('order', one.order) as Order | undefined) : undefined
        const bill = one.bill ? (box.one('bill', one.bill) as Bill | undefined) : undefined
        return { name: order?.who || bill?.who || order?.number || '…', where: '', at: '', href: order ? to('orders', order.id) : bill ? to('money', bill.id) : undefined }
      },
      says: (_how, _was, now) => (now?.dir === 'back' ? 'back' : undefined),
    },
  },
  payee: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: (one, { row }) => row(one.id),
    told: {
      en: {
        new: 'Wrote down where {name} is paid|Write down where {name} is paid|Wrote down {n} accounts|Write down {n} accounts',
        changed: 'Changed where {name} is paid|Change where {name} is paid|Changed {n} accounts|Change {n} accounts',
      },
      vi: {
        new: 'Ghi tài khoản nhận tiền của {name}|Ghi {n} tài khoản nhận tiền',
        changed: 'Đổi tài khoản nhận tiền của {name}|Đổi {n} tài khoản nhận tiền',
      },
      about: (one, id, here, box) => {
        const row = one.of === 'person' ? undefined : (box.one('row', one.id) as Row | undefined)
        const name = one.of === 'person' ? ((box.one('person', one.id) as Person | undefined)?.name ?? '…') : row ? rowName(box as unknown as Box, row.id) : '…'
        return { name, where: '', at: '', href: here ? to('money', 'payee', id) : undefined }
      },
    },
  },
}
