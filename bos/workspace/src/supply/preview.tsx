import { minorDigits } from '@siso-blocks/bos'
import { formatNumber, Select, StateNotice } from '@siso-blocks/bos/ui'
import { words } from '../base/words.ts'
import type { List } from './read.ts'
import type { Scale, Scales } from './units.ts'

export const useReadWords = words({
  large: 'File over 20 MiB. Use a live sheet link.', failed: 'The file was not confirmed. Check your connection or reopen the latest list.', kept: 'The original file will be kept permanently. You can correct its columns and read it again.', unit_conflict: 'Conflicting units. Check the currency and choose a multiplier.', suspect_small_prices: 'Most prices are small. Choose the unit before importing.', unit_thousand: 'Prices ×1,000', unit_million: 'Prices ×1,000,000', merge_filled: 'Merged cells filled', two_row_header: 'Two heading rows combined', invalid_bars: 'Invalid barcodes skipped', unit: 'Price multiplier', choose: 'Choose a unit', tab: 'Worksheet', video: 'Video', link: 'Product link', origin: 'Origin', warranty: 'Warranty',
}, {
  large: 'File trên 20 MiB. Hãy dùng liên kết bảng tính.', failed: 'Chưa xác nhận được file. Kiểm tra kết nối hoặc mở lại danh sách mới nhất.', kept: 'File gốc được giữ vĩnh viễn. Bạn có thể sửa cột và đọc lại.', unit_conflict: 'Đơn vị không khớp. Kiểm tra tiền tệ và chọn hệ số.', suspect_small_prices: 'Đa số giá thấp. Chọn đơn vị trước khi nhập.', unit_thousand: 'Giá ×1.000', unit_million: 'Giá ×1.000.000', merge_filled: 'Số ô gộp đã điền', two_row_header: 'Đã ghép hai dòng tiêu đề', invalid_bars: 'Mã vạch sai đã bỏ qua', unit: 'Hệ số giá', choose: 'Chọn đơn vị', tab: 'Trang tính', video: 'Video', link: 'Liên kết sản phẩm', origin: 'Xuất xứ', warranty: 'Bảo hành',
})

export function Reading({ list, onScale }: { list: List; onScale: (choice: Scales) => void }) {
  const t = useReadWords()
  return <>
    {list.warnings?.length ? <StateNotice kind="stale" title={list.warnings.map(w => [w.column, t[w.code], w.count].filter(Boolean).join(' · ')).join(' · ')} /> : null}
    {!minorDigits(list.currency) && (['price', 'sell'] as const).map(part => list.map[part] ? <label key={part} className="grid gap-1 text-sm">{list.map[part]} · {t.unit}
      <Select className="ws-box min-h-11" value={list.needsUnit?.includes(part) ? '' : list.scales?.[part]} onChange={event => onScale({ [part]: Number(event.target.value) as Scale })}>
        <option value="" disabled>{t.choose}</option>
        {[1, 1000, 1000000].map(n => <option key={n} value={n}>×{formatNumber(n)}</option>)}
      </Select>
    </label> : null)}
  </>
}
