// The person finishing a count must see each movement and check the physical quantity again.
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import { words } from '../base/words.ts'
import type { StoreLine } from '../base/model.ts'

const useT = words({
  changed: 'Stock moved during this count', check: 'Recount these products before finishing. The difference will use the current balance.',
  checked: 'I checked these quantities again', reviewed: 'Quantities checked', history: 'Opening and final balances',
}, {
  changed: 'Tồn kho đã thay đổi khi kiểm', check: 'Đếm lại các mặt hàng này trước khi hoàn tất. Chênh lệch sẽ tính theo tồn kho hiện tại.',
  checked: 'Tôi đã kiểm tra lại số lượng', reviewed: 'Đã kiểm tra lại', history: 'Tồn kho lúc bắt đầu và kết thúc',
})
export function CountReview({ lines, checked, accept }: { lines: StoreLine[]; checked?: boolean; accept?: () => void }) {
  const t = useT()
  if (!lines.length) return null
  return <section className="so-sheet stock-drift" role="status">
    <b className="text-warn">{accept ? t.changed : t.history}</b>
    {accept ? <p>{t.check}</p> : null}
    <ul>{lines.map(line => <li key={line.row}><b>{line.words}</b><span>{formatNumber(line.draftWas!)} → {formatNumber(line.was!)}</span></li>)}</ul>
    {accept ? <Button size="sm" variant="outline" disabled={checked} onClick={accept}>{checked ? t.reviewed : t.checked}</Button> : null}
  </section>
}
