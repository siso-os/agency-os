// origin: siso build. Words, history, worth, walls and role rules for Stock. Never imported by the first page.
import type { Box } from '../base/box.ts'
import { to } from '../base/kind.ts'
import { hrefOf, rowName } from '../base/links.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { stock } from './kinds.ts'

export const line: PageLine = {
  en: 'How much is left, and where',
  vi: 'Còn bao nhiêu, ở đâu',
}

const rowAbout = (row: string, box: unknown) => ({ name: rowName(box as Box, row) || '…', where: '', at: row, href: hrefOf(box as Box, { of: 'row', id: row }) })

const TRIP_VERBS = new Set(['in', 'out', 'new', 'stop', 'go', 'cost'])

export const said: SaidFor<typeof stock> = {
  shelfBin: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Added shelf bin {name}|Add shelf bin {name}|Added {n} shelf bins|Add {n} shelf bins',
        changed: 'Updated shelf bin {name}|Update shelf bin {name}|Updated {n} shelf bins|Update {n} shelf bins',
      },
      vi: {
        new: 'Thêm vị trí kệ {name}|Thêm {n} vị trí kệ',
        changed: 'Sửa vị trí kệ {name}|Sửa {n} vị trí kệ',
      },
      about: (one, _id, here) => ({ name: one.code, where: one.name ?? '', at: '', href: here ? to('stock', 'bins') : undefined }),
    },
  },
  batch: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Put in a batch of {name}|Put in a batch of {name}|Put in {n} batches|Put in {n} batches',
        changed: 'Changed a batch of {name}|Change a batch of {name}|Changed {n} batches|Change {n} batches',
      },
      vi: {
        new: 'Nhập một lô {name}|Nhập {n} lô',
        changed: 'Sửa một lô {name}|Sửa {n} lô',
      },
      about: (one, _id, _here, box) => rowAbout(one.row, box),
    },
  },
  piece: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    told: {
      en: {},
      vi: {},
      about: (one, _id, _here, box) => rowAbout(one.row, box),
    },
  },
  trip: {
    worth: 'any',
    reach: 'rows',
    // Goods that were held back are for sale again.
    opensUp: (_was, now) => now.do === 'go',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        in: 'Took in some {name}|Take in some {name}|Took in goods {n} times|Take in goods {n} times',
        out: 'Took out some {name}|Take out some {name}|Took out goods {n} times|Take out goods {n} times',
        new: 'Wrote down where {name} went|Write down where {name} went|Wrote down {n} moves of goods|Write down {n} moves of goods',
        stop: 'Held back a batch of {name}|Hold back a batch of {name}|Held back {n} batches|Hold back {n} batches',
        go: 'Let a batch of {name} be sold again|Let a batch of {name} be sold again|Let {n} batches be sold again|Let {n} batches be sold again',
        cost: 'Corrected what {name} cost|Correct what {name} cost|Corrected {n} costs|Correct {n} costs',
      },
      vi: {
        in: 'Nhập thêm {name}|Nhập hàng {n} lần',
        out: 'Xuất {name}|Xuất hàng {n} lần',
        new: 'Ghi lại {name} đi đâu|Ghi lại {n} lần chuyển hàng',
        stop: 'Giữ lại một lô {name}|Giữ lại {n} lô',
        go: 'Cho bán lại một lô {name}|Cho bán lại {n} lô',
        cost: 'Sửa giá vốn của {name}|Sửa {n} giá vốn',
      },
      about: (one, _id, _here, box) => rowAbout(one.row, box),
      says: (how, _was, now) => (how === 'new' && now && TRIP_VERBS.has(now.do) ? now.do : undefined),
    },
  },
  slip: {
    worth: 'any',
    reach: 'rows',
    // Goods that leave a store, are carried or counted right: what lies on the shelf is said by a person. Writing it down is not.
    opensUp: (was, now) => {
      const had = was?.state ?? 'draft'
      return now.state !== had && !(had === 'draft' && now.state === 'off')
    },
    says: (was, now) => !!was && !!now && was.state !== now.state,
    // A supplier may be a customer as well.
    wall: (one, { name }) => name(one.who),
    where: (id) => ({ path: `stock/slip/${id}`, of: 'slip', item: id }),
    told: {
      en: {
        new: 'Wrote down {name}|Write down {name}|Wrote {n} slips of the store|Write {n} slips of the store',
        changed: 'Changed {name}|Change {name}|Changed {n} slips of the store|Change {n} slips of the store',
        sent: 'Sent off {name}|Send off {name}|Sent off {n} slips of the store|Send off {n} slips of the store',
        done: 'Finished {name}|Finish {name}|Finished {n} slips of the store|Finish {n} slips of the store',
        off: 'Called off {name}|Call off {name}|Called off {n} slips of the store|Call off {n} slips of the store',
      },
      vi: {
        new: 'Ghi phiếu kho {name}|Ghi {n} phiếu kho',
        changed: 'Sửa phiếu kho {name}|Sửa {n} phiếu kho',
        sent: 'Gửi đi phiếu kho {name}|Gửi đi {n} phiếu kho',
        done: 'Hoàn thành phiếu kho {name}|Hoàn thành {n} phiếu kho',
        off: 'Huỷ phiếu kho {name}|Huỷ {n} phiếu kho',
      },
      about: (one, id, here) => ({ name: one.number, where: '', at: '', href: here ? to('stock', 'slip', id) : undefined }),
      says: (how, was, now) => (how !== 'gone' && now && now.state !== 'draft' && now.state !== was?.state ? now.state : undefined),
    },
  },
}
