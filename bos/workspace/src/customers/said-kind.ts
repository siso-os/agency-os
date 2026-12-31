// origin: siso build. Words, history, worth, walls and role rules for Customers. Never imported by the first page.
import type { Box } from '../base/box.ts'
import { hrefOf, rowName } from '../base/links.ts'
import type { Row } from '../base/model.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { customers } from './kinds.ts'

export const line: PageLine = {
  en: 'Who buys, and what they are like',
  vi: 'Ai mua, và họ thế nào',
}

const rowPlace = (id: string, box: { one(of: string, id: string): unknown }) => {
  const row = box.one('row', id) as Row | undefined
  return row ? { path: `tables/${row.table}`, of: 'table', item: row.table, on: `${id}/` } : null
}

export const said: SaidFor<typeof customers> = {
  tierPlan: {
    worth: 'free', reach: 'setup', says: 'always', wall: 'open',
    told: { en: { new: 'Set customer tiers', changed: 'Changed customer tiers', gone: 'Turned off customer tiers' }, vi: { new: 'Tạo hạng khách', changed: 'Sửa hạng khách', gone: 'Tắt hạng khách' }, about: () => ({ name: '', where: '', at: '' }) },
  },
  memberTier: {
    worth: 'free', reach: 'customers', says: 'no', wall: (one, { row }) => row(one.id),
    told: { en: {}, vi: {}, about: one => ({ name: one.history.at(-1)?.name ?? '', where: '', at: '' }) },
  },
  contactKey: {
    worth: 'free', reach: 'customers', says: 'always',
    wall: (one, { row }) => row(one.row),
    told: {
      en: { new: 'Linked an account to {name}|Link an account to {name}', gone: 'Unlinked an account from {name}|Unlink an account from {name}' },
      vi: { new: 'Liên kết tài khoản cho {name}', gone: 'Bỏ liên kết tài khoản của {name}' },
      about: (one, _id, _here, box) => ({ name: rowName(box as unknown as Box, one.row), where: '', at: '' }),
    },
  },
  buyer: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: (one, { row }) => row(one.id),
    where: (id, box) => rowPlace(id, box),
    told: {
      en: {
        new: 'Set up {name} as a trade customer|Set up {name} as a trade customer|Set up {n} trade customers|Set up {n} trade customers',
        changed: 'Changed the terms of {name}|Change the terms of {name}|Changed the terms of {n} trade customers|Change the terms of {n} trade customers',
        gone: 'Took away the terms of {name}|Take away the terms of {name}|Took away the terms of {n} trade customers|Take away the terms of {n} trade customers',
      },
      vi: {
        new: 'Tạo khách sỉ {name}|Tạo {n} khách sỉ',
        changed: 'Sửa điều kiện của {name}|Sửa điều kiện của {n} khách sỉ',
        gone: 'Bỏ điều kiện của {name}|Bỏ điều kiện của {n} khách sỉ',
      },
      about: (_one, id, here, box) => ({ name: rowName(box as unknown as Box, id), where: '', at: '', href: here ? hrefOf(box as unknown as Box, { of: 'row', id }) : undefined }),
    },
  },
  accord: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: (one, { row }) => row(one.row),
    where: (id, box) => { const one = box.one('accord', id) as { row: string } | undefined; return one ? rowPlace(one.row, box) : null },
    told: {
      en: {
        new: 'Wrote an agreement with {name}|Write an agreement with {name}|Wrote {n} agreements|Write {n} agreements',
        changed: 'Changed the agreement with {name}|Change the agreement with {name}|Changed {n} agreements|Change {n} agreements',
        gone: 'Took out the agreement with {name}|Take out the agreement with {name}|Took out {n} agreements|Take out {n} agreements',
      },
      vi: {
        new: 'Viết thoả thuận với {name}|Viết {n} thoả thuận',
        changed: 'Sửa thoả thuận với {name}|Sửa {n} thoả thuận',
        gone: 'Bỏ thoả thuận với {name}|Bỏ {n} thoả thuận',
      },
      about: (one, _id, here, box) => ({ name: one.who, where: one.number, at: one.row, href: here ? hrefOf(box as unknown as Box, { of: 'row', id: one.row }) : undefined }),
    },
  },
  offset: {
    worth: 'sum',
    reach: 'money',
    says: 'always',
    wall: (one, { row }) => row(one.row) || row(one.seller),
    where: (id, box) => { const one = box.one('offset', id) as { row: string } | undefined; return one ? rowPlace(one.row, box) : null },
    told: {
      en: {
        new: 'Proposed to set off debts with {name}|Propose to set off debts with {name}|Proposed to set off debts {n} times|Propose to set off debts {n} times',
        changed: 'Answered on setting off debts with {name}|Answer on setting off debts with {name}|Answered on {n} set-offs|Answer on {n} set-offs',
      },
      vi: {
        new: 'Đề nghị cấn trừ công nợ với {name}|Đề nghị cấn trừ công nợ {n} lần',
        changed: 'Trả lời cấn trừ công nợ với {name}|Trả lời {n} lần cấn trừ công nợ',
      },
      about: (one, _id, here, box) => ({ name: one.who, where: one.number, at: one.row, href: here ? hrefOf(box as unknown as Box, { of: 'row', id: one.row }) : undefined }),
    },
  },
  triOffset: {
    worth: 'sum',
    reach: 'money',
    says: 'always',
    wall: (one, { row }) => row(one.customerRow) || row(one.supplierRow),
    where: (id, box) => { const one = box.one('triOffset', id) as { customerRow: string } | undefined; return one ? rowPlace(one.customerRow, box) : null },
    told: {
      en: {
        new: 'Proposed three-party debt offset {name}|Propose three-party debt offset {name}|Proposed {n} three-party offsets|Propose {n} three-party offsets',
        changed: 'Updated three-party debt offset {name}|Update three-party debt offset {name}|Updated {n} three-party offsets|Update {n} three-party offsets',
        undone: 'Undid the set-off {name}|Undo the set-off {name}|Undid {n} set-offs between three|Undo {n} set-offs between three',
      },
      vi: {
        new: 'Đề nghị cấn trừ ba bên {name}|Đề nghị {n} cấn trừ ba bên',
        changed: 'Cập nhật cấn trừ ba bên {name}|Cập nhật {n} cấn trừ ba bên',
        undone: 'Huỷ cấn trừ {name}|Huỷ {n} lần cấn trừ ba bên',
      },
      about: (one, _id, here, box) => ({ name: `${one.customerName} ↔ ${one.supplierName}`, where: one.number, at: one.customerRow, href: here ? hrefOf(box as unknown as Box, { of: 'row', id: one.customerRow }) : undefined }),
      says: (how, was, now) => (how === 'changed' && was?.state !== 'undone' && now?.state === 'undone' ? 'undone' : undefined),
    },
  },
  call: {
    worth: 'free',
    reach: 'customers',
    says: 'always',
    wall: (one, { row, thing }) => row(one.to) || thing('thread', one.to),
    told: {
      en: {},
      vi: {},
      about: (one) => ({ name: one.name || '…', where: '', at: '' }),
    },
  },
  coupon: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: (one, { row }) => row(one.row),
    where: (id, box) => { const one = box.one('coupon', id) as { row?: string } | undefined; return one?.row ? rowPlace(one.row, box) : null },
    told: {
      en: {
        new: 'Minted coupon {name}|Mint coupon {name}|Minted {n} coupons|Mint {n} coupons',
        changed: 'Updated coupon {name}|Update coupon {name}|Updated {n} coupons|Update {n} coupons',
      },
      vi: {
        new: 'Tạo mã giảm giá {name}|Tạo {n} mã giảm giá',
        changed: 'Cập nhật mã giảm giá {name}|Cập nhật {n} mã giảm giá',
      },
      about: (one, _id, here, box) => ({ name: one.code, where: one.name, at: one.row ?? '', href: here && one.row ? hrefOf(box as unknown as Box, { of: 'row', id: one.row }) : undefined }),
    },
  },
}
