// origin: siso build. Words, history, worth, walls and role rules for Buying. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { buying } from './kinds.ts'

export const line: PageLine = {
  en: 'What you order, and what it cost',
  vi: 'Đặt hàng, nhận hàng, trả nhà cung cấp',
}

export const said: SaidFor<typeof buying> = {
  supplierBank: {
    worth: 'any', reach: 'money', says: 'no', wall: 'open',
    told: {
      en: { new: 'Added supplier bank account {name}|Add supplier bank account {name}|Added {n} accounts|Add {n} accounts', changed: 'Updated supplier bank account {name}|Update supplier bank account {name}|Updated {n} accounts|Update {n} accounts' },
      vi: { new: 'Thêm tài khoản nhà cung cấp {name}|Thêm {n} tài khoản', changed: 'Sửa tài khoản nhà cung cấp {name}|Sửa {n} tài khoản' },
      about: one => ({ name: '•••• ' + (one.last ?? ''), where: '', at: '' }),
    },
  },
  supplierCredit: {
    worth: 'any', reach: 'money', says: 'no', wall: (one, { row, name }) => row(one.from) || name(one.who),
    told: {
      en: {
        new: 'Recorded supplier credit {name}|Record supplier credit {name}|Recorded {n} supplier credits|Record {n} supplier credits',
        changed: 'Updated supplier credit {name}|Update supplier credit {name}|Updated {n} supplier credits|Update {n} supplier credits',
      },
      vi: {
        new: 'Ghi khoản chiết khấu / ghi có NCC {name}|Ghi {n} khoản ghi có NCC',
        changed: 'Cập nhật khoản ghi có NCC {name}|Cập nhật {n} khoản ghi có NCC',
      },
      about: (one, _id, here) => ({ name: one.who || one.number, where: one.number, at: '', href: here ? to('buying', 'credits') : undefined }),
    },
  },
  shipment: {
    worth: 'any', reach: 'money', says: 'no', wall: 'open',
    told: {
      en: {
        new: 'Opened import shipment {name}|Open import shipment {name}|Opened {n} import shipments|Open {n} import shipments',
        changed: 'Updated import shipment {name}|Update import shipment {name}|Updated {n} import shipments|Update {n} import shipments',
      },
      vi: {
        new: 'Mở lô nhập khẩu {name}|Mở {n} lô nhập khẩu',
        changed: 'Cập nhật lô nhập khẩu {name}|Cập nhật {n} lô nhập khẩu',
      },
      about: (one, _id, here) => ({ name: one.name || one.number, where: one.number, at: '', href: here ? to('buying', 'shipments') : undefined }),
    },
  },
  buy: {
    worth: 'any',
    reach: 'rows',
    opensUp: (was, now) => !!now.placed && !was?.placed,
    says: (was, now) => !!was && !!now && was.state !== now.state,
    wall: (one, { row, name }) => row(one.from) || name(one.who),
    where: (id) => ({ path: `buying/${id}`, of: 'buy', item: id }),
    told: {
      en: {
        new: 'Wrote down a purchase from {name}|Write down a purchase from {name}|Wrote down {n} purchases|Write down {n} purchases',
        changed: 'Changed the purchase from {name}|Change the purchase from {name}|Changed {n} purchases|Change {n} purchases',
        in: 'Took in the goods from {name}|Take in the goods from {name}|Took in {n} purchases|Take in {n} purchases',
        off: 'Cancelled the purchase from {name}|Cancel the purchase from {name}|Cancelled {n} purchases|Cancel {n} purchases',
        gone: 'Threw away the purchase from {name}|Throw away the purchase from {name}|Threw away {n} purchases|Throw away {n} purchases',
      },
      vi: {
        new: 'Ghi phiếu mua của {name}|Ghi {n} phiếu mua',
        changed: 'Sửa phiếu mua của {name}|Sửa {n} phiếu mua',
        in: 'Nhập kho hàng của {name}|Nhập kho {n} phiếu mua',
        off: 'Huỷ phiếu mua của {name}|Huỷ {n} phiếu mua',
        gone: 'Bỏ phiếu mua của {name}|Bỏ {n} phiếu mua',
      },
      about: (one, id, here) => ({ name: one.who || one.number, where: one.number, at: '', href: here ? to('buying', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && now && was && now.state !== was.state && now.state !== 'draft' ? now.state : undefined),
    },
  },
  invoice: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: (one, { row, name }) => row(one.from) || name(one.read?.who),
    told: {
      en: {
        new: 'Put in the paper {name}|Put in the paper {name}|Put in {n} papers of suppliers|Put in {n} papers of suppliers',
        changed: 'Went over the paper {name}|Go over the paper {name}|Went over {n} papers of suppliers|Go over {n} papers of suppliers',
        gone: 'Took out the paper {name}|Take out the paper {name}|Took out {n} papers of suppliers|Take out {n} papers of suppliers',
      },
      vi: {
        new: 'Nhập chứng từ {name}|Nhập {n} chứng từ',
        changed: 'Xem chứng từ {name}|Xem {n} chứng từ',
        gone: 'Bỏ chứng từ {name}|Bỏ {n} chứng từ',
      },
      about: (one, id, here) => ({ name: [one.read?.who, one.read?.number].filter(Boolean).join(' ') || one.name, where: '', at: one.from ?? '', href: here ? to('buying', 'papers', id) : undefined }),
    },
  },
  rate: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Wrote down what {name} is worth|Write down what {name} is worth|Wrote down {n} rates|Write down {n} rates',
        changed: 'Changed what {name} is worth|Change what {name} is worth|Changed {n} rates|Change {n} rates',
        gone: 'Took away a rate of {name}|Take away a rate of {name}|Took away {n} rates|Take away {n} rates',
      },
      vi: {
        new: 'Ghi tỷ giá {name}|Ghi {n} tỷ giá',
        changed: 'Sửa tỷ giá {name}|Sửa {n} tỷ giá',
        gone: 'Bỏ một tỷ giá {name}|Bỏ {n} tỷ giá',
      },
      about: (one, _id, here) => ({ name: one.currency, where: '', at: '', href: here ? to('buying', 'rates') : undefined }),
    },
  },
}
