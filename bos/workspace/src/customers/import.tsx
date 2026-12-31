import { useRef, useState } from 'react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, PickOne } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { peopleTables } from './who.ts'
import { words } from '../base/words.ts'
import { applyBook, previewBook, type PreviewRow } from './import.ts'

export const useImportWords = words(
  { title: 'Import customers', book: 'Customer table', pick: 'Choose or drop a CSV or Excel file', fresh: 'New', match: 'Matched', duplicate: 'Duplicate', error: 'Error', row: 'Row', apply: 'Apply valid rows', invalid: 'Choose a readable sheet with a phone column in the first 30 rows.', keptName: 'Kept stored name', keptPhone: 'Kept stored phone', keptSource: 'Kept first source', derived: 'Stage comes from sales', badSeller: 'Check seller', badCode: 'Unknown code', conflict: 'Conflicting records', badEmail: 'Invalid email', badPhone: 'Invalid phone', badSource: 'Unknown source', badGroup: 'Unknown group', badStage: 'Check stage or callback date', needName: 'Missing name', changed: 'The list changed. Review again.', done: 'Customers updated', final: 'Check the preview. There is no bulk undo after applying.' },
  { title: 'Nhập khách hàng', book: 'Bảng khách hàng', pick: 'Chọn hoặc thả tệp CSV hoặc Excel', fresh: 'Mới', match: 'Đã có', duplicate: 'Trùng', error: 'Lỗi', row: 'Dòng', apply: 'Nhập dòng hợp lệ', invalid: 'Chọn bảng có cột điện thoại trong 30 dòng đầu.', keptName: 'Giữ tên cũ', keptPhone: 'Giữ số cũ', keptSource: 'Giữ nguồn ban đầu', derived: 'Tự tính từ đơn hàng', badSeller: 'Kiểm tra người bán', badCode: 'Mã không tồn tại', conflict: 'Thông tin không khớp', badEmail: 'Email không hợp lệ', badPhone: 'Sai số điện thoại', badSource: 'Không rõ nguồn', badGroup: 'Không rõ nhóm', badStage: 'Kiểm tra giai đoạn hoặc ngày hẹn', needName: 'Thiếu tên', changed: 'Danh sách đã đổi. Hãy xem lại.', done: 'Đã cập nhật khách', final: 'Kiểm tra trước khi nhập. Không thể hoàn tác hàng loạt.' },
)
export default function ImportBook({ done }: { done: () => void }) {
  const box = useBox(), t = useImportWords(), { toast } = useToast(), version = useRef(0)
  const tables = peopleTables(box), [target, setTarget] = useState(tables[0]?.id)
  const [sheet, setSheet] = useState<{ name: string; cells: string[][]; rows: PreviewRow[] }>(), [error, setError] = useState('')
  const open = async (file?: File) => {
    if (!file) return
    const request = ++version.current
    setSheet(undefined)
    setError('')
    try {
      const [{ openSheets }, { cellsOf }] = await Promise.all([import('../sheets-in/xlsx.ts'), import('../sheets-in/bring.ts')])
      const [first] = await openSheets(file, cellsOf)
      if (request !== version.current) return
      const rows = first && previewBook(box, first.cells, target)
      if (!first || !rows?.length) setError(t.invalid)
      else setSheet({ name: file.name, cells: first.cells, rows })
    } catch { if (request === version.current) setError(t.invalid) }
  }
  const apply = () => {
    if (!sheet) return
    const n = applyBook(box, sheet.cells, sheet.rows, target)
    if (n === undefined) {
      const rows = previewBook(box, sheet.cells, target)
      setSheet(rows && { ...sheet, rows })
      return setError(t.changed)
    }
    toast({ type: 'success', title: t.done + ' · ' + n })
    done()
  }
  return <div className="ws-cust-form">
    {tables.length > 1 ? <PickOne
      className="ws-customer-source"
      label={t.book}
      showLabel
      value={target ?? ''}
      onChange={(id) => {
        version.current++
        setTarget(id)
        setError('')
        if (sheet) {
          const rows = previewBook(box, sheet.cells, id)
          setSheet(rows && { ...sheet, rows })
          if (!rows) setError(t.invalid)
        }
      }}
      options={tables.map((table) => ({ value: table.id, label: table.name }))}
    /> : null}
    <label className="ws-book-drop" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void open(event.dataTransfer.files[0]) }}>
      {sheet?.name ?? t.pick}<input aria-label={t.pick} type="file" accept=".csv,.xlsx" onChange={event => { void open(event.target.files?.[0]); event.target.value = '' }} />
    </label>
    {error ? <p role="alert">{error}</p> : null}
    {sheet ? <>
      <div className="ws-book-counts">{(['duplicate', 'error', 'match', 'fresh'] as const).map(state => <span key={state}>{t[state]} · {sheet.rows.filter(row => row.state === state).length}</span>)}</div>
      <p className="ws-cust-line">{t.final}</p>
      <ol className="ws-book-preview">{sheet.rows.map(row => <li key={row.line}>
        <b>{t.row} {row.line} · {row.name} {row.phone}</b>
        <span>{[t[row.state], row.issue && t[row.issue], row.duplicate?.join(', '), ...row.warnings.map(key => t[key])].filter(Boolean).join(' · ')}</span>
      </li>)}</ol>
      <ActionFoot stick><Button onClick={apply} disabled={!sheet.rows.some(row => row.values)}>{t.apply}</Button></ActionFoot>
    </> : null}
  </div>
}
