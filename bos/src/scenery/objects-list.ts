// origin: siso build
// The machined objects by name, without their drawings.
import type { BizObjectName } from './objects-biz.ts'
import type { S1ObjectName } from './objects-s1.ts'

export type MachinedObjectName = S1ObjectName | BizObjectName

export interface MachinedObjectMeta {
  readonly name: MachinedObjectName
  readonly label: { readonly en: string; readonly vi: string }
  readonly group: 'system' | 'business'
}

export const OBJECT_LIST: readonly MachinedObjectMeta[] = [
  { name: 'cartridge', label: { en: 'Agent cartridge', vi: 'Hộp trợ lý' }, group: 'system' },
  { name: 'base-block', label: { en: 'Foundation block', vi: 'Khối nền tảng' }, group: 'system' },
  { name: 'servers', label: { en: 'Server stack', vi: 'Chồng máy chủ' }, group: 'system' },
  { name: 'terminal', label: { en: 'Terminal desk', vi: 'Máy trạm mã lệnh' }, group: 'system' },
  { name: 'drive', label: { en: 'Storage drive', vi: 'Ổ lưu trữ' }, group: 'system' },
  { name: 'network', label: { en: 'Connected network', vi: 'Mạng liên kết' }, group: 'system' },
  { name: 'book', label: { en: 'Reference volume', vi: 'Sách tham chiếu' }, group: 'system' },
  { name: 'lens', label: { en: 'Optical lens', vi: 'Kính lúp' }, group: 'system' },
  { name: 'toolcase', label: { en: 'Tool case', vi: 'Hộp dụng cụ' }, group: 'system' },
  { name: 'camera', label: { en: 'Camera rig', vi: 'Máy quay' }, group: 'system' },
  { name: 'cards', label: { en: 'Interface cards', vi: 'Thẻ giao diện' }, group: 'system' },
  { name: 'microphone', label: { en: 'Broadcast microphone', vi: 'Micrô thu âm' }, group: 'system' },
  { name: 'shop', label: { en: 'Shop front', vi: 'Cửa hàng' }, group: 'business' },
  { name: 'kitchen', label: { en: 'Kitchen station', vi: 'Bếp' }, group: 'business' },
  { name: 'van', label: { en: 'Delivery van', vi: 'Xe giao hàng' }, group: 'business' },
  { name: 'bank', label: { en: 'Bank vault', vi: 'Ngân hàng' }, group: 'business' },
  { name: 'calendar', label: { en: 'Desk calendar', vi: 'Lịch để bàn' }, group: 'business' },
  { name: 'phone', label: { en: 'Phone dock', vi: 'Điện thoại' }, group: 'business' },
] as const
