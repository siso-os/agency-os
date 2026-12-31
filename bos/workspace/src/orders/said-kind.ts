// origin: siso build. Words, history, worth, walls and role rules for Orders. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { orders, PriceException } from './kinds.ts'

export const line: PageLine = {
  en: 'From order to paid',
  vi: 'Từ đơn hàng đến tiền',
}

export const said: SaidFor<typeof orders> = {
  order: {
    worth: 'sum',
    reach: 'rows',
    // A receipt whoever has the link can read.
    opensUp: (was, now) => !!now.web && JSON.stringify(now.web) !== JSON.stringify(was?.web),
    says: (was, now) => !!was && !!now && was.state !== now.state,
    wall: (one, { row }) => row(one.row),
    where: (id) => ({ path: `orders/${id}`, of: 'order', item: id }),
    told: {
      en: {
        new: 'Wrote down an order for {name}|Write down an order for {name}|Wrote down {n} orders|Write down {n} orders',
        changed: 'Changed the order of {name}|Change the order of {name}|Changed {n} orders|Change {n} orders',
        confirmed: 'Confirmed the order of {name}|Confirm the order of {name}|Confirmed {n} orders|Confirm {n} orders',
        ready: 'Made the order of {name} ready|Make the order of {name} ready|Made {n} orders ready|Make {n} orders ready',
        over: 'Handed over the order of {name}|Hand over the order of {name}|Handed over {n} orders|Hand over {n} orders',
        cancelled: 'Cancelled the order of {name}|Cancel the order of {name}|Cancelled {n} orders|Cancel {n} orders',
        back: 'Took back goods from {name}|Take back goods from {name}|Took back goods of {n} orders|Take back goods of {n} orders',
        gone: 'Took away the order of {name}|Take away the order of {name}|Took away {n} orders|Take away {n} orders',
      },
      vi: {
        new: 'Ghi đơn cho {name}|Ghi {n} đơn',
        changed: 'Sửa đơn của {name}|Sửa {n} đơn',
        confirmed: 'Xác nhận đơn của {name}|Xác nhận {n} đơn',
        ready: 'Làm xong đơn của {name}|Làm xong {n} đơn',
        over: 'Giao đơn cho {name}|Giao {n} đơn',
        cancelled: 'Huỷ đơn của {name}|Huỷ {n} đơn',
        back: 'Nhận lại hàng của {name}|Nhận lại hàng của {n} đơn',
        gone: 'Bỏ đơn của {name}|Bỏ {n} đơn',
      },
      about: (one, id, here) => ({ name: one.who || one.number, where: one.number, at: '', href: here ? to('orders', id) : undefined }),
      says: (how, was, now) => {
        if (how !== 'changed' || !was || !now) return undefined
        if (now.state !== was.state && now.state !== 'draft') return now.state
        if ((now.back?.length ?? 0) > (was.back?.length ?? 0)) return 'back'
        return undefined
      },
    },
  },
  evening: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    // Lines of these are cut one by one (`cutHushed`).
    wall: 'open',
    where: (id) => ({ path: `orders/live/${id}`, of: 'evening', item: id }),
    told: {
      en: {
        new: 'Set up the live {name}|Set up the live {name}|Set up {n} lives|Set up {n} lives',
        changed: 'Wrote in the live {name}|Write in the live {name}|Wrote in {n} lives|Write in {n} lives',
        gone: 'Threw away the live {name}|Throw away the live {name}|Threw away {n} lives|Throw away {n} lives',
      },
      vi: {
        new: 'Tạo buổi phát trực tiếp {name}|Tạo {n} buổi phát trực tiếp',
        changed: 'Cập nhật buổi phát trực tiếp {name}|Cập nhật {n} buổi phát trực tiếp',
        gone: 'Xoá buổi phát trực tiếp {name}|Xoá {n} buổi phát trực tiếp',
      },
      about: (one, id, here) => ({ name: one.name, where: '', at: '', href: here ? to('orders', 'live', id) : undefined }),
    },
  },
  priceException: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    roleOwn: (one, { own }) => own(one.seller) || own(one.by) || own(one.decidedBy),
    where: (id, box) => { const one = box.one('priceException', id) as PriceException | undefined, order = one?.forOrder ?? one?.order; return order ? { path: `orders/${order}`, of: 'order', item: order } : { path: 'orders', of: 'priceException', item: id } },
    told: {
      en: {
        new: 'Asked for a lower price on {name}|Ask for a lower price on {name}|Asked for a lower price {n} times|Ask for a lower price {n} times',
        approved: 'Said yes to a lower price on {name}|Say yes to a lower price on {name}|Said yes to {n} lower prices|Say yes to {n} lower prices',
        refused: 'Said no to a lower price on {name}|Say no to a lower price on {name}|Said no to {n} lower prices|Say no to {n} lower prices',
        used: 'Sold {name} at the lower price|Sell {name} at the lower price|Sold at a lower price {n} times|Sell at a lower price {n} times',
      },
      vi: {
        new: 'Xin bán giá thấp hơn cho {name}|Xin bán giá thấp hơn {n} lần',
        approved: 'Đồng ý giá thấp hơn cho {name}|Đồng ý {n} giá thấp hơn',
        refused: 'Từ chối giá thấp hơn cho {name}|Từ chối {n} giá thấp hơn',
        used: 'Bán {name} với giá thấp hơn đã duyệt|Bán {n} lần với giá thấp hơn đã duyệt',
      },
      about: (one, id, here) => ({ name: one.tier, where: '', at: '', href: here ? to('orders', one.forOrder ?? one.order) : undefined }),
      says: (how, was, now) => (how === 'changed' && was?.state !== now?.state ? now?.state : undefined),
    },
  },
  productProposal: {
    worth: 'any',
    reach: 'rows',
    says: 'always',
    wall: 'open',
    roleOwn: (one, { own }) => own(one.by) || own(one.decidedBy),
    where: (id) => ({ path: `orders/proposal/${id}`, of: 'productProposal', item: id }),
    told: {
      en: {
        new: 'Proposed new product {name}|Propose new product {name}|Proposed {n} new products|Propose {n} new products',
        approved: 'Approved new product {name}|Approve new product {name}|Approved {n} new products|Approve {n} new products',
        refused: 'Refused new product {name}|Refuse new product {name}|Refused {n} new products|Refuse {n} new products',
      },
      vi: {
        new: 'Đề xuất sản phẩm mới {name}|Đề xuất {n} sản phẩm mới',
        approved: 'Duyệt sản phẩm mới {name}|Duyệt {n} sản phẩm mới',
        refused: 'Từ chối sản phẩm mới {name}|Từ chối {n} sản phẩm mới',
      },
      about: (one, id, here) => ({ name: one.name, where: one.supplierName, at: '', href: here ? to('orders', 'proposal', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && was?.state !== now?.state ? now?.state : undefined),
    },
  },
  eodReport: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    roleOwn: (one, { own }) => own(one.seller) || own(one.by),
    where: (id) => ({ path: `orders/eod/${id}`, of: 'eodReport', item: id }),
    told: {
      en: {
        new: 'Submitted EOD report {name}|Submit EOD report {name}|Submitted {n} EOD reports|Submit {n} EOD reports',
        changed: 'Updated EOD report {name}|Update EOD report {name}|Updated {n} EOD reports|Update {n} EOD reports',
      },
      vi: {
        new: 'Nộp báo cáo cuối ngày {name}|Nộp {n} báo cáo cuối ngày',
        changed: 'Cập nhật báo cáo cuối ngày {name}|Cập nhật {n} báo cáo cuối ngày',
      },
      about: (one, id, here) => ({ name: one.day, where: '', at: '', href: here ? to('orders', 'eod', id) : undefined }),
    },
  },
}
