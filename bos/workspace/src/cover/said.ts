// origin: siso build. Words, history, worth, walls and role rules for Shift desk. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { cover } from './kinds.ts'

export const line: PageLine = {
  en: 'Who answers for whom, hour by hour',
  vi: 'Ai trả lời cho ai, từng giờ',
}

export const said: SaidFor<typeof cover> = {
  desk: {
    worth: 'free',
    reach: 'setup',
    says: 'no',
    wall: (one, { row }) => !!one.of && one.of.of === 'row' && row(one.of.id),
    roleOwn: (one, { own }) => own(one.lead) || one.knows.some(own),
    told: {
      en: {
        new: 'Wrote down the account {name}|Write down the account {name}|Wrote down {n} accounts|Write down {n} accounts',
        changed: 'Changed the account {name}|Change the account {name}|Changed {n} accounts|Change {n} accounts',
        gone: 'Took away the account {name}|Take away the account {name}|Took away {n} accounts|Take away {n} accounts',
      },
      vi: {
        new: 'Ghi tài khoản {name}|Ghi {n} tài khoản',
        changed: 'Sửa tài khoản {name}|Sửa {n} tài khoản',
        gone: 'Bỏ tài khoản {name}|Bỏ {n} tài khoản',
      },
      about: (one, id, here) => ({ name: one.name || '…', where: '', at: '', href: here ? to('cover', 'account', id) : undefined }),
    },
  },
  cover: {
    worth: 'free',
    reach: 'days',
    says: (was, now, who) => (was?.who === who) !== (now?.who === who),
    wall: 'open',
    told: {
      en: {
        new: 'Put {name} on {where}|Put {name} on {where}|Filled {n} fields on the shift desk|Fill {n} fields on the shift desk',
        changed: 'Put {name} on {where} instead|Put {name} on {where} instead|Changed {n} fields on the shift desk|Change {n} fields on the shift desk',
        gone: 'Took {name} off {where}|Take {name} off {where}|Emptied {n} fields on the shift desk|Empty {n} fields on the shift desk',
      },
      vi: {
        new: 'Xếp {name} trực {where}|Xếp {n} ô bàn trực',
        changed: 'Đổi {name} sang trực {where}|Đổi {n} ô bàn trực',
        gone: 'Cho {name} thôi trực {where}|Bỏ {n} ô bàn trực',
      },
      about: (one, _id, _here, box) => ({
        name: (box.one('person', one.who) as { name?: string } | undefined)?.name ?? '…',
        where: (box.one('desk', one.desk) as { name?: string } | undefined)?.name ?? '…',
        at: one.desk,
        href: to('cover', one.day),
      }),
    },
  },
  handover: {
    worth: 'free',
    reach: 'customers',
    says: 'always',
    wall: (one, { thing }) => one.open.some((item) => thing('thread', item.thread)),
    roleOwn: (one, { own }) => own(one.from) || one.to.some(own),
    told: {
      en: {
        new: 'Wrote the handover of {name}|Write the handover of {name}|Wrote {n} handovers|Write {n} handovers',
        changed: 'Worked on the handover of {name}|Work on the handover of {name}|Worked on {n} handovers|Work on {n} handovers',
        gone: 'Took away the handover of {name}|Take away the handover of {name}|Took away {n} handovers|Take away {n} handovers',
      },
      vi: {
        new: 'Viết bàn giao của {name}|Viết {n} bản bàn giao',
        changed: 'Cập nhật bàn giao của {name}|Cập nhật {n} bản bàn giao',
        gone: 'Bỏ bàn giao của {name}|Bỏ {n} bản bàn giao',
      },
      about: (one, _id, here, box) => ({
        name: (box.one('person', one.from) as { name?: string } | undefined)?.name ?? '…',
        where: '',
        at: '',
        href: here ? to('cover', 'me') : undefined,
      }),
    },
  },
}
