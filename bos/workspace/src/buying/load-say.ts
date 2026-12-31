// origin: siso build. The words of a container or a pallet that is filled.
import { words } from '../base/words.ts'

export const useL = words({
  title: 'By container or pallet', c20: '20 ft container', c40: '40 ft container', hc40: '40 ft high container', pallet: 'Pallet', none: 'On its own', how: 'How it comes', every: 'Days to the next one', far: 'It takes {n} days. Does it come by container or pallet?',
  full: '{n}% full', over: '{n}% too much', room: 'Room', weight: 'Weight', m3: '{a} of {b} m³', kg: '{a} of {b} kg', noM3: '{n} without a size', noKg: '{n} without a weight', lasts: 'What is ordered lasts until the next one, in {n} days.', short: '{n} run out before the next one, in {d} days.',
  add: 'There is room for more', less: 'Leave out, so that it fits', do_add: 'Add them', do_less: 'Leave them out', fits: 'It is as full as it gets.', enough: 'Nothing here sells fast enough to fill the rest.', more: 'and {n} more', piece: 'm³ a piece', kilo: 'kg a piece', all: 'All suppliers',
}, {
  title: 'Theo container hoặc pallet', c20: 'Container 20 feet', c40: 'Container 40 feet', hc40: 'Container 40 feet cao', pallet: 'Kệ kê hàng (pallet)', none: 'Đi lẻ', how: 'Hàng về bằng', every: 'Số ngày đến chuyến sau', far: 'Hàng đi {n} ngày. Có về bằng container hay pallet không?',
  full: 'Đầy {n}%', over: 'Dư {n}%', room: 'Thể tích', weight: 'Trọng lượng', m3: '{a} trên {b} m³', kg: '{a} trên {b} kg', noM3: '{n} món chưa có kích thước', noKg: '{n} món chưa có cân nặng', lasts: 'Số đặt đủ bán đến chuyến sau, sau {n} ngày.', short: '{n} món hết hàng trước chuyến sau, sau {d} ngày.',
  add: 'Còn chỗ cho', less: 'Bỏ bớt cho vừa', do_add: 'Thêm vào', do_less: 'Bỏ bớt', fits: 'Đã đầy hết mức.', enough: 'Không có món nào bán đủ nhanh để lấp phần còn lại.', more: 'và {n} món nữa', piece: 'm³ mỗi cái', kilo: 'kg mỗi cái', all: 'Mọi nhà cung cấp',
})
export type L = ReturnType<typeof useL>
