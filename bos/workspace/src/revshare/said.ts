// origin: siso build. Words, history, worth, walls and role rules for Revenue share. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { revshare } from './kinds.ts'

export const line: PageLine = {
  en: 'Your share of what clients sell, billed by the month',
  vi: 'Phần chia doanh thu của khách, xuất hoá đơn theo tháng',
}

export const said: SaidFor<typeof revshare> = {
  sharesale: {
    worth: 'any', reach: 'money', says: 'no', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Wrote down the sale {name}|Write down the sale {name}|Wrote down {n} sales|Write down {n} sales', changed: 'Changed the sale {name}|Change the sale {name}|Changed {n} sales|Change {n} sales', gone: 'Took out the sale {name}|Take out the sale {name}|Took out {n} sales|Take out {n} sales' },
      vi: { new: 'Ghi khoản bán {name}|Ghi {n} khoản bán', changed: 'Sửa khoản bán {name}|Sửa {n} khoản bán', gone: 'Bỏ khoản bán {name}|Bỏ {n} khoản bán' },
      about: (one) => ({ name: one.words || '…', where: '', at: '', href: to('revshare', 'sales') }),
    },
  },
  fxrate: {
    worth: 'free', reach: 'money', says: 'no', wall: 'open',
    told: {
      en: { new: 'Wrote down the rate {name}|Write down the rate {name}|Wrote down {n} rates|Write down {n} rates' },
      vi: { new: 'Ghi tỷ giá {name}|Ghi {n} tỷ giá' },
      about: (one) => ({ name: `${one.from}/${one.into}`, where: '', at: '', href: to('revshare', 'rates') }),
    },
  },
  shareinvoice: {
    worth: 'any', reach: 'money', says: 'always', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Made a revenue share invoice|Make a revenue share invoice|Made {n} revenue share invoices|Make {n} revenue share invoices', changed: 'Closed a revenue share invoice|Close a revenue share invoice|Closed {n} revenue share invoices|Close {n} revenue share invoices' },
      vi: { new: 'Lập hoá đơn chia doanh thu|Lập {n} hoá đơn chia doanh thu', changed: 'Đóng hoá đơn chia doanh thu|Đóng {n} hoá đơn chia doanh thu' },
      about: (_one, id, here) => ({ name: '…', where: '', at: '', ...(here ? { href: to('revshare', id) } : {}) }),
    },
  },
}
