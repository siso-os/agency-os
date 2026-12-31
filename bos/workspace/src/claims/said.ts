// origin: siso build. Words, history, worth, walls and role rules for Sale claims. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { claims } from './kinds.ts'

export const line: PageLine = {
  en: 'Sales made elsewhere: shown, agreed and paid out',
  vi: 'Đơn bán ở nơi khác: gửi ảnh, duyệt và chi trả',
}

export const said: SaidFor<typeof claims> = {
  saleclaim: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    told: {
      en: {
        new: 'Claimed the sale {name}|Claim the sale {name}|Claimed {n} sales|Claim {n} sales',
        changed: 'Changed the claim {name}|Change the claim {name}|Changed {n} claims|Change {n} claims',
        approved: 'Agreed the claim {name}|Agree the claim {name}|Agreed {n} claims|Agree {n} claims',
        rejected: 'Turned down the claim {name}|Turn down the claim {name}|Turned down {n} claims|Turn down {n} claims',
        paid: 'Paid out the claim {name}|Pay out the claim {name}|Paid out {n} claims|Pay out {n} claims',
      },
      vi: {
        new: 'Gửi đơn bán ngoài {name}|Gửi {n} đơn bán ngoài',
        changed: 'Sửa đơn bán ngoài {name}|Sửa {n} đơn bán ngoài',
        approved: 'Duyệt đơn bán ngoài {name}|Duyệt {n} đơn bán ngoài',
        rejected: 'Từ chối đơn bán ngoài {name}|Từ chối {n} đơn bán ngoài',
        paid: 'Chi trả đơn bán ngoài {name}|Chi trả {n} đơn bán ngoài',
      },
      about: (one, id, here) => ({ name: one.ref || '…', where: '', at: '', ...(here ? { href: to('claims', id) } : {}) }),
      says: (_how, was, now) => (was && now && was.state !== now.state && now.state !== 'submitted' ? now.state : undefined),
    },
  },
}
