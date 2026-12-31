// origin: siso build. Words, history, worth, walls and role rules for Talent. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { Talent, talent } from './kinds.ts'

const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)

export const line: PageLine = {
  en: 'Who you look after, and their dates',
  vi: 'Người bạn quản lý, và lịch của họ',
}

export const said: SaidFor<typeof talent> = {
  talent: {
    worth: 'free',
    reach: 'rows',
    // What somebody signs, and which split holds, is theirs to say.
    says: (was, now) => !!was && !!now && (!same(was.papers.map((one) => one.signed), now.papers.map((one) => one.signed)) || !same(was.splits, now.splits)),
    wall: 'open',
    roleOwn: (one, { own }) => own(one.keeper) || own(one.by),
    told: {
      en: {
        new: 'Added {name} to the roster|Add {name} to the roster|Added {n} talent|Add {n} talent',
        changed: 'Updated {name}|Update {name}|Updated {n} talent|Update {n} talent',
        gone: 'Removed {name} from the roster|Remove {name} from the roster|Removed {n} talent|Remove {n} talent',
      },
      vi: {
        new: 'Thêm nghệ sĩ {name}|Thêm {n} nghệ sĩ',
        changed: 'Cập nhật nghệ sĩ {name}|Cập nhật {n} nghệ sĩ',
        gone: 'Bỏ nghệ sĩ {name}|Bỏ {n} nghệ sĩ',
      },
      about: (one, id, here) => ({ name: one.stage, where: '', at: '', href: here ? to('talent', id) : undefined }),
    },
  },
  booking: {
    worth: 'any',
    reach: 'days',
    says: (was, now) => !!was && !!now && was.state !== now.state,
    wall: (one, look) => look.ofThem({ row: one.row }) || look.thing('bill', one.toClient) || look.name(one.client),
    roleOwn: (one, { ours, own, one: get }) => ours(one.by) || own((get('talent', one.talent) as Talent | undefined)?.keeper),
    told: {
      en: {
        new: 'Held dates for {name}|Hold dates for {name}|Held dates for {n} bookings|Hold dates for {n} bookings',
        changed: 'Updated the booking for {name}|Update the booking for {name}|Updated {n} bookings|Update {n} bookings',
        gone: 'Removed the booking for {name}|Remove the booking for {name}|Removed {n} bookings|Remove {n} bookings',
      },
      vi: {
        new: 'Giữ lịch cho {name}|Giữ lịch {n} buổi',
        changed: 'Cập nhật lịch của {name}|Cập nhật {n} lịch đặt',
        gone: 'Bỏ lịch đặt của {name}|Bỏ {n} lịch đặt',
      },
      about: (one, id, here, box) => ({
        name: (box.one('talent', one.talent) as Talent | undefined)?.stage ?? '…',
        where: one.title || one.client,
        at: '',
        href: here ? to('talent', 'dates', id) : undefined,
      }),
    },
  },
  shortlist: {
    worth: 'free',
    reach: 'customers',
    opensUp: (_was, now) => !now.off,
    says: 'always',
    wall: (one, look) => look.row(one.row) || look.name(one.client),
    roleOwn: (one, { ours }) => ours(one.by),
    told: {
      en: {
        new: 'Made the shortlist {name}|Make the shortlist {name}|Made {n} shortlists|Make {n} shortlists',
        changed: 'Updated the shortlist {name}|Update the shortlist {name}|Updated {n} shortlists|Update {n} shortlists',
        gone: 'Closed the shortlist {name}|Close the shortlist {name}|Closed {n} shortlists|Close {n} shortlists',
      },
      vi: {
        new: 'Tạo danh sách gửi khách {name}|Tạo {n} danh sách gửi khách',
        changed: 'Cập nhật danh sách {name}|Cập nhật {n} danh sách gửi khách',
        gone: 'Đóng danh sách {name}|Đóng {n} danh sách gửi khách',
      },
      about: (one, id, here) => ({ name: one.title, where: '', at: '', href: here ? to('talent', 'lists', id) : undefined }),
    },
  },
  tstatement: {
    worth: 'any',
    reach: 'money',
    says: (was, now) => (now?.steps.length ?? 0) > (was?.steps.length ?? 0),
    wall: 'open',
    roleOwn: (one, { own, one: get }) => own((get('talent', one.talent) as Talent | undefined)?.keeper),
    told: {
      en: {
        new: 'Made the statement for {name}|Make the statement for {name}|Made {n} statements|Make {n} statements',
        changed: 'Updated the statement for {name}|Update the statement for {name}|Updated {n} statements|Update {n} statements',
        gone: 'Removed the statement for {name}|Remove the statement for {name}|Removed {n} statements|Remove {n} statements',
      },
      vi: {
        new: 'Lập bảng kê cho {name}|Lập {n} bảng kê',
        changed: 'Cập nhật bảng kê của {name}|Cập nhật {n} bảng kê',
        gone: 'Bỏ bảng kê của {name}|Bỏ {n} bảng kê',
      },
      about: (one, id, here, box) => ({
        name: (box.one('talent', one.talent) as Talent | undefined)?.stage ?? one.month,
        where: one.month,
        at: '',
        href: here ? to('talent', 'statements', id) : undefined,
      }),
    },
  },
}
