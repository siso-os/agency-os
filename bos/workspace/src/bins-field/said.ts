// origin: siso build. Bilingual words, history, worth and walls for Warehouse bins and pre-delivery site-readiness gate. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { binsField } from './kinds.ts'

export const line: PageLine = {
  en: 'Warehouse bin locations, pick paths, and pre-delivery site-readiness checks',
  vi: 'Vị trí kệ kho, lộ trình soạn hàng và kiểm tra mặt bằng trước giao lắp',
}

export const said: SaidFor<typeof binsField> = {
  warehouseBin: {
    worth: 'free',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Added bin {name}|Add bin {name}|Added {n} bins|Add {n} bins',
        changed: 'Updated bin {name}|Update bin {name}|Updated {n} bins|Update {n} bins',
        gone: 'Removed bin {name}|Remove bin {name}|Removed {n} bins|Remove {n} bins',
      },
      vi: {
        new: 'Thêm vị trí kho {name}|Thêm {n} vị trí kho',
        changed: 'Cập nhật vị trí kho {name}|Cập nhật {n} vị trí kho',
        gone: 'Xoá vị trí kho {name}|Xoá {n} vị trí kho',
      },
      about: (one) => ({ name: one.code, where: one.warehouse, at: '', href: to('stock') }),
    },
  },
  binPlacement: {
    worth: 'free',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Placed {name}|Place {name}|Placed {n} bin stocks|Place {n} bin stocks',
        changed: 'Adjusted bin stock {name}|Adjust bin stock {name}|Adjusted {n} bin stocks|Adjust {n} bin stocks',
        gone: 'Cleared bin stock {name}|Clear bin stock {name}|Cleared {n} bin stocks|Clear {n} bin stocks',
      },
      vi: {
        new: 'Xếp hàng {name}|Xếp {n} mã vào vị trí kho',
        changed: 'Điều chỉnh tồn vị trí {name}|Điều chỉnh {n} tồn vị trí kho',
        gone: 'Gỡ tồn vị trí {name}|Gỡ {n} tồn vị trí kho',
      },
      about: (one) => ({ name: `${one.sku} (${one.binCode})`, where: one.warehouse, at: '', href: to('stock') }),
    },
  },
  siteReadiness: {
    worth: 'free',
    reach: 'customers',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Recorded site check for {name}|Record site check for {name}|Recorded {n} site checks|Record {n} site checks',
        changed: 'Updated site check for {name}|Update site check for {name}|Updated {n} site checks|Update {n} site checks',
        gone: 'Removed site check for {name}|Remove site check for {name}|Removed {n} site checks|Remove {n} site checks',
      },
      vi: {
        new: 'Ghi nhận kiểm tra mặt bằng đơn {name}|Ghi nhận {n} phiếu kiểm tra mặt bằng',
        changed: 'Cập nhật kiểm tra mặt bằng đơn {name}|Cập nhật {n} phiếu kiểm tra mặt bằng',
        gone: 'Xoá kiểm tra mặt bằng đơn {name}|Xoá {n} phiếu kiểm tra mặt bằng',
      },
      about: (one) => ({ name: one.orderId, where: '', at: '', href: to('orders', one.orderId) }),
    },
  },
}
