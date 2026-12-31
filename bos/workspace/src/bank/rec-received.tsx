import { useState } from 'react'
import { Button, Textarea, useToast } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import { isKept } from '../order-rules/acts.ts'
import { fill, useMoney, useT } from './rec-say.ts'
import type { Paper } from './check.ts'
import { approveReceived, previewReceived } from './received.ts'

export const useColumnWords = words({
  paste: 'Paste Received column', excel: 'Export Excel', label: 'Received', preview: 'Fill preview', approve: 'Approve filled rows',
  hint: 'Paste one amount per open invoice or order, in the order shown. Leave a blank line to skip a row.',
  summary: '{n} filled · {total} received · {fee} shortfall · {extra} extra ignored',
  bad: 'Check rows {rows}. Use one positive amount up to the balance, in the same currency.',
  stale: 'A row changed or could not be saved. Check the table and paste again.',
  warning: 'This records full payments today and posts the shortfall as carrier fees. You cannot undo this batch.',
}, {
  paste: 'Dán cột Thực nhận', excel: 'Xuất Excel', label: 'Thực nhận', preview: 'Xem trước', approve: 'Duyệt các dòng đã điền',
  hint: 'Dán một số tiền cho mỗi hoá đơn hoặc đơn hàng còn nợ theo thứ tự hiển thị. Để trống dòng muốn bỏ qua.',
  summary: 'Đã điền {n} dòng · Thực nhận {total} · Thiếu {fee} · Bỏ qua {extra} số dư',
  bad: 'Kiểm tra dòng {rows}. Mỗi dòng cần một số dương không vượt quá số còn nợ, cùng loại tiền.',
  stale: 'Có dòng đã thay đổi hoặc không lưu được. Kiểm tra bảng rồi dán lại.',
  warning: 'Ghi nhận đủ tiền hôm nay và hạch toán phần thiếu vào phí vận chuyển. Không thể hoàn tác cả đợt.',
})

export function Received({ rows, today, close }: { rows: Paper[]; today: string; close: () => void }) {
  const t = useT(), w = useColumnWords(), money = useMoney(), box = useBox(), { toast } = useToast()
  const [text, setText] = useState(''), [preview, setPreview] = useState<ReturnType<typeof previewReceived>>(), [busy, setBusy] = useState(false)
  const approve = async () => {
    if (!preview || busy) return
    setBusy(true)
    const saved = approveReceived(box, preview, today) && await isKept(box)
    setBusy(false)
    toast({ type: saved ? 'success' : 'error', title: saved ? t.approved : w.stale })
    close()
  }
  return <Drawer open onClose={close} title={w.paste} closeLabel={t.close}>
    <div className="ws-rec-column">
      <p>{w.hint}</p>
      <Textarea aria-label={w.label} rows={5} value={text} onChange={e => { setText(e.target.value); setPreview(undefined) }} />
      <Button variant="outline" disabled={!text.trim() || busy} onClick={() => setPreview(previewReceived(rows, text))}>{w.preview}</Button>
      {preview ? <>
        <strong role="status">{fill(w.summary, { n: preview.lines.length, total: money(preview.received, preview.currency), fee: money(preview.shortfall, preview.currency), extra: preview.extra })}</strong>
        {preview.invalid.length ? <p role="alert" className="text-crit">{fill(w.bad, { rows: preview.invalid.join(', ') })}</p> : null}
        <table><thead><tr><th>{t.no}</th><th>{t.left}</th><th>{w.label}</th></tr></thead>
          <tbody>{preview.lines.map(({ paper, cents }) => <tr key={paper.key}><td>{paper.number || paper.who}</td><td>{money(paper.owes, paper.currency)}</td><td>{money(cents, paper.currency)}</td></tr>)}</tbody></table>
        <footer><p>{w.warning}</p><Button disabled={!preview.lines.length || !!preview.invalid.length || busy} onClick={approve}>{w.approve}</Button></footer>
      </> : null}
    </div>
  </Drawer>
}
