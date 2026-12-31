// origin: siso build (x50-bank). Made-up data for the bank's demos and tests: never a real customer. The edge cases
// every component is shown with: very long Vietnamese names, huge and negative đồng, zero, 10.000 items.
export const LONG_NAME = 'Công ty TNHH Thương mại Dịch vụ Xuất Nhập Khẩu Nguyễn Hoàng Phương Thảo Chi nhánh Thành phố Hồ Chí Minh'
export const LONG_PERSON = 'Nguyễn Thị Phương Thảo Hoàng Bảo Ngọc Trâm'
export const LONG_PRODUCT = 'Bộ nồi chảo inox 304 cao cấp ba lớp đáy từ dùng cho mọi loại bếp kèm nắp kính cường lực (phiên bản 2026)'
export const RTL_NAME = 'شركة المستقبل للتجارة والخدمات اللوجستية المحدودة'
/** Huge but still a real Postgres bigint of đồng (a partner's /moi ceiling for one amount is 999.999.999.999 ₫). */
export const HUGE = 987_654_321_987
export const HUGER = 12_345_678_901_234
export const NEGATIVE = -45_600_000
export const DAY = '2026-11-09'
export const NOW = '2026-11-09T10:30:00+07:00'
export const PEOPLE = ['Trần Quốc Tuấn', 'Lê Thị Hồng', 'Phạm Minh Khoa', 'Nguyễn Văn An', 'Võ Thanh Hà', 'Đặng Gia Bảo']
export const PRODUCTS = ['Nồi cơm điện 1,8L', 'Chảo chống dính 28cm', 'Bình giữ nhiệt 500ml', 'Máy xay sinh tố', 'Bộ dao 5 món', 'Ấm siêu tốc 1,7L']

/** n made-up items from a maker, for the 10.000-item case. */
export function many<T>(n: number, make: (i: number) => T): T[] {
  return Array.from({ length: n }, (_, i) => make(i))
}
