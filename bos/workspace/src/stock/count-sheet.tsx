// Reading and previewing never change a line. Apply only the matched rows to a draft.
import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import { save, sheetOf } from '../bank/rec-use.ts'
import { words } from '../base/words.ts'
import { countSheets, readCount, type Coded, type CountRead } from './count-sheet.ts'

const useT = words({
  get: 'Export template', bring: 'Import Excel or CSV', product: 'Product', counted: 'Counted', file: 'Count', write: 'Write {n} matched counts', matched: 'Matched',
  blank: 'Blank, unchanged', missing: 'Still uncounted', off: 'Outside this count', twice: 'Duplicates skipped', line: 'Row', errors: 'Errors skipped',
  none: 'Include SKU and Counted columns within the first 30 rows.', cannot: 'Check the file. Choose Excel or CSV up to 5 MB.',
  half: 'Not a whole number', minus: 'Less than zero', number: 'Invalid quantity', nobody: 'Unknown code', many: 'Code shared by several products', nocode: 'No code',
}, {
  get: 'Tải mẫu', bring: 'Nhập Excel hoặc CSV', product: 'Sản phẩm', counted: 'Số đếm', file: 'Kiểm kho', write: 'Ghi {n} dòng khớp', matched: 'Đã khớp',
  blank: 'Để trống, giữ nguyên', missing: 'Chưa đếm', off: 'Ngoài phiếu kiểm', twice: 'Bỏ qua mã trùng', line: 'Dòng', errors: 'Bỏ qua dòng lỗi',
  none: 'Thêm cột SKU và Số đếm trong 30 dòng đầu.', cannot: 'Kiểm tra tệp. Chọn Excel hoặc CSV tối đa 5 MB.',
  half: 'Không phải số nguyên', minus: 'Nhỏ hơn 0', number: 'Số lượng không hợp lệ', nobody: 'Không có mã này', many: 'Nhiều sản phẩm cùng mã này', nocode: 'Không có mã',
})
interface Typed { row: string; n: string }
export function CountSheet({ all, lines, onLines }: { all: Coded[]; lines: Typed[]; onLines: (hits: CountRead['hits']) => void }) {
  const t = useT(), pick = useRef<HTMLInputElement>(null), seq = useRef(0)
  const [preview, setPreview] = useState<{ read: CountRead; lines: Typed[]; name: string }>(), [wrong, setWrong] = useState('')
  const on = new Set(lines.length ? lines.map(one => one.row) : all.map(one => one.id)), own = all.filter(one => on.has(one.id) && one.codes[0])
  const take = async (file?: File) => {
    if (!file) return
    const at = ++seq.current
    setPreview(undefined); setWrong('')
    try {
      const read = readCount(await countSheets(file), all, on)
      if (seq.current !== at) return
      if (!read) setWrong(t.none)
      else setPreview({ read, lines, name: file.name })
    } catch { if (seq.current === at) setWrong(t.cannot) }
  }
  const read = preview?.lines === lines ? preview.read : undefined
  const matched = new Set(read?.hits.map(one => one.id))
  const missing = lines.length ? lines.filter(one => !one.n.trim() && !matched.has(one.row)).length : own.length - matched.size
  return <div className="so-sheet">
    <div>
      <Button size="sm" variant="ghost" onClick={() => save(t.file, sheetOf(['SKU', t.product, t.counted], own.map(one => [one.codes[0]!, one.name, ''])))}><Download aria-hidden="true" />{t.get}</Button>
      <Button size="sm" variant="ghost" onClick={() => pick.current?.click()}><Upload aria-hidden="true" />{t.bring}</Button>
      <input ref={pick} type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" aria-label={t.bring} onChange={event => { void take(event.target.files?.[0]); event.target.value = '' }} />
    </div>
    {wrong ? <p role="alert" className="text-crit">{wrong}</p> : null}
    {read ? <>
      <p role="status">{preview?.name} · {t.blank} {read.blank} · {t.missing} {missing}</p>
      <details open={read.hits.length <= 4}><summary>{t.matched} · {read.hits.length}</summary>
        <ul>{read.hits.map(one => <li key={one.id}><b>{one.name}</b><span>{formatNumber(one.n)}</span></li>)}</ul>
      </details>
      {read.twice.length ? <details open><summary>{t.twice} · {read.twice.length}</summary>
        <ul>{read.twice.map(one => <li key={one.code}><b>{one.code}</b><span>{t.line} {one.lines.join(', ')}</span></li>)}</ul>
      </details> : null}
      {read.off.length || read.wrong.length ? <details open><summary>{t.errors} · {read.off.length + read.wrong.length}</summary>
        <ul>{[...read.wrong.map(one => ({ line: one.line, name: one.code, why: t[one.why] })), ...read.off.map(one => ({ ...one, why: t.off }))].map(one =>
          <li key={one.line}><b>{t.line} {one.line} · {one.name}</b><span>{one.why}</span></li>)}</ul>
      </details> : null}
      <Button variant="outline" disabled={!read.hits.length} onClick={() => { onLines(read.hits); setPreview(undefined) }}>{t.write.replace('{n}', formatNumber(read.hits.length))}</Button>
    </> : null}
  </div>
}
