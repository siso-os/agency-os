// origin: siso build. Words, history, worth, walls and role rules for Deliveries. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { deliver } from './kinds.ts'

export const line: PageLine = {
  en: 'Pack, hand over, and see where it is',
  vi: 'Đóng gói, giao đi, xem đang ở đâu',
}

export const said: SaidFor<typeof deliver> = {
  parcel: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: (one, look) => look.ofThem(one),
    roleSees: (one, { one: get, sees, partOf }) => {
      const order = get('order', one.order)
      return order ? sees('order', order) : partOf('orders') === 'all'
    },
    where: (id) => ({ path: `deliver/at/${id}`, of: 'parcel', item: id }),
    told: {
      en: {
        new: 'Made the parcel for {name}|Make the parcel for {name}|Made {n} parcels|Make {n} parcels',
        changed: 'Changed the parcel for {name}|Change the parcel for {name}|Changed {n} parcels|Change {n} parcels',
        taken: 'Handed the parcel for {name} to the carrier|Hand the parcel for {name} to the carrier|Handed {n} parcels to the carrier|Hand {n} parcels to the carrier',
        out: 'Sent the parcel for {name} out for the door|Send the parcel for {name} out for the door|Sent {n} parcels out for the door|Send {n} parcels out for the door',
        over: 'Marked the parcel for {name} as delivered|Mark the parcel for {name} as delivered|Marked {n} parcels as delivered|Mark {n} parcels as delivered',
        back: 'Marked the parcel for {name} as coming back|Mark the parcel for {name} as coming back|Marked {n} parcels as coming back|Mark {n} parcels as coming back',
        off: 'Called off the parcel for {name}|Call off the parcel for {name}|Called off {n} parcels|Call off {n} parcels',
      },
      vi: {
        new: 'Tạo kiện hàng của {name}|Tạo {n} kiện hàng',
        changed: 'Sửa kiện hàng của {name}|Sửa {n} kiện hàng',
        taken: 'Bàn giao kiện hàng của {name} cho đơn vị vận chuyển|Bàn giao {n} kiện hàng cho đơn vị vận chuyển',
        out: 'Đưa đi giao kiện hàng của {name}|Đưa đi giao {n} kiện hàng',
        over: 'Ghi đã giao kiện hàng của {name}|Ghi đã giao {n} kiện hàng',
        back: 'Ghi hoàn kiện hàng của {name}|Ghi hoàn {n} kiện hàng',
        off: 'Huỷ kiện hàng của {name}|Huỷ {n} kiện hàng',
      },
      about: (one, id, here) => ({ name: one.to?.name || one.number, where: one.number, at: '', href: here ? to('deliver', 'at', id) : undefined }),
      says: (how, was, now) => (how === 'changed' && now && was && now.state !== was.state && now.state !== 'made' ? now.state : undefined),
    },
  },
  report: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    roleOwn: () => false,
    where: (id) => ({ path: `deliver/files/${id}`, of: 'report', item: id }),
    told: {
      en: {
        new: 'Read in {name}|Read in {name}|Read in {n} files|Read in {n} files',
        changed: 'Reviewed a line of {name}|Review a line of {name}|Reviewed lines of {n} files|Review lines of {n} files',
      },
      vi: {
        new: 'Nhập tệp {name}|Nhập {n} tệp',
        changed: 'Xem xét một dòng của {name}|Xem xét các dòng của {n} tệp',
      },
      about: (one, id, here) => ({ name: one.file, where: '', at: '', href: here ? to('deliver', 'files', id) : undefined }),
    },
  },
  codBatch: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    roleOwn: () => false,
    where: (id) => ({ path: `deliver/reconcile/${id}`, of: 'codBatch', item: id }),
    told: {
      en: {
        new: 'Imported COD payout batch {name}|Import COD payout batch {name}|Imported {n} COD payout batches|Import {n} COD payout batches',
        changed: 'Updated COD payout batch {name}|Update COD payout batch {name}|Updated {n} COD payout batches|Update {n} COD payout batches',
      },
      vi: {
        new: 'Nhập đợt đối soát thu hộ {name}|Nhập {n} đợt đối soát thu hộ',
        changed: 'Cập nhật đợt đối soát thu hộ {name}|Cập nhật {n} đợt đối soát thu hộ',
      },
      about: (one, id, here) => ({ name: one.batchRef, where: one.settledAt, at: '', href: here ? to('deliver', 'reconcile', id) : undefined }),
    },
  },
  codDispute: {
    worth: 'any',
    reach: 'money',
    says: 'no',
    wall: 'open',
    roleOwn: () => false,
    where: (id) => ({ path: `deliver/reconcile/${id}`, of: 'codDispute', item: id }),
    told: {
      en: {
        new: 'Recorded COD discrepancy {name}|Record COD discrepancy {name}|Recorded {n} COD discrepancies|Record {n} COD discrepancies',
        changed: 'Updated COD discrepancy {name}|Update COD discrepancy {name}|Updated {n} COD discrepancies|Update {n} COD discrepancies',
      },
      vi: {
        new: 'Ghi nhận lệch đối soát {name}|Ghi nhận {n} lệch đối soát',
        changed: 'Cập nhật lệch đối soát {name}|Cập nhật {n} lệch đối soát',
      },
      about: (one, id, here) => ({ name: one.trackingCode, where: one.status, at: '', href: here ? to('deliver', 'reconcile', id) : undefined }),
    },
  },
  vehicle: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    roleSees: (_one, { partOf }) => partOf('orders') !== 'none',
    told: {
      en: {
        new: 'Added vehicle {name}|Add vehicle {name}|Added {n} vehicles|Add {n} vehicles',
        changed: 'Updated vehicle {name}|Update vehicle {name}|Updated {n} vehicles|Update {n} vehicles',
      },
      vi: {
        new: 'Thêm xe {name}|Thêm {n} xe',
        changed: 'Cập nhật xe {name}|Cập nhật {n} xe',
      },
      about: (one, id, here) => ({ name: one.plate, where: one.name, at: '', href: here ? to('deliver', 'fleet', 'vehicle', id) : undefined }),
    },
  },
  fleetTrip: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    roleSees: (one, { ours, partOf }) => ours(one.driver) || ours(one.by) || partOf('orders') !== 'none',
    told: {
      en: {
        new: 'Planned trip {name}|Plan trip {name}|Planned {n} trips|Plan {n} trips',
        changed: 'Updated trip {name}|Update trip {name}|Updated {n} trips|Update {n} trips',
      },
      vi: {
        new: 'Lên lịch chuyến {name}|Lên lịch {n} chuyến',
        changed: 'Cập nhật chuyến {name}|Cập nhật {n} chuyến',
      },
      about: (one, id, here) => ({ name: one.number, where: one.on, at: '', href: here ? to('deliver', 'fleet', 'trip', id) : undefined }),
    },
  },
  fleetCost: {
    worth: 'any',
    reach: 'money',
    says: 'always',
    wall: 'open',
    roleSees: (one, { ours, partOf }) => ours(one.by) || partOf('bills') !== 'none',
    told: {
      en: {
        new: 'Logged vehicle cost ({name})|Log vehicle cost ({name})|Logged {n} vehicle costs|Log {n} vehicle costs',
        changed: 'Decided vehicle cost ({name})|Decide vehicle cost ({name})|Decided {n} vehicle costs|Decide {n} vehicle costs',
      },
      vi: {
        new: 'Ghi chi phí xe ({name})|Ghi {n} chi phí xe',
        changed: 'Duyệt chi phí xe ({name})|Duyệt {n} chi phí xe',
      },
      about: (one, id, here) => ({ name: one.kind, where: one.on, at: '', href: here ? to('deliver', 'fleet', 'cost', id) : undefined }),
    },
  },
}
