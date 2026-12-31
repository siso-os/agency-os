// origin: siso build. Bringing in a file: drop it, paste it or choose it, and see what each column was taken for, which cells do not
// fit and which lines are there twice. Everything can be put right here, before there is a table.
import { useMemo, useState, type ClipboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown, FileSpreadsheet, TriangleAlert, Undo2, Upload } from 'lucide-react'
import { formatNumber, getRegion, Select, StateNotice, Switch } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { FieldType, Haul, Row, Table } from '../base/model.ts'
import { dayIn } from '../calendar/times.ts'
import { EditName, Head } from '../base/parts.tsx'
import { Marked } from '../base/marked.tsx'
import { PaperScene } from '../base/art.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { go, words } from '../base/words.ts'
import { cellsOf } from '../sheets-in/bring.ts'
import { takeFile } from './bring-file.ts'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { Value } from './fields.tsx'
import { useMayChange } from '../goods/use.ts'
import { Doubts } from './doubts.tsx'
import { After, Hauls, IntoLook, Sums, Why, whySays, type Stayed } from './into.tsx'
import { newProof, runNew, tableFor } from '../sheets-in/into.ts'
import { wentTo } from '../sheets-in/again.ts'
import { useIntoT } from './into-words.ts'
import { ODD, fieldOf, linesOf, readCell, settle, study, type Column, type Sheet, type Studied } from '../sheets-in/study.ts'
import { fromTable, fromWords } from './sheet.ts'
import { useTableWords } from './table-words.ts'
import { MovePage } from './move.tsx'
import { useMoveT } from './move-words.ts'
import { readShop, type ShopFile } from '../sheets-in/shopfile.ts'
import { openSheets, TooBig } from '../sheets-in/xlsx.ts'

const useT = words(
  { title: 'Bring in a sheet', drop: 'Drop a file here', kinds: 'Excel, CSV, or cells you copied', choose: 'Choose a file', bad: 'There are no rows in that file', broken: 'That file cannot be opened. Save it as .xlsx or .csv and try again.', big: 'That file is too big to open here. Cut it into smaller ones and bring them in one after the other.', rows: 'rows', fields: 'fields', odd: 'odd', all: 'Every row', look: 'To look at', twins: 'Leave out the ones that are there twice', sums: 'Leave out the line that adds up', aside: 'Keep what does not fit in a field beside it', bring: 'Bring in', written: 'as written', skip: 'Leave this out', take: 'Bring this too', other: 'Another file', name: 'Name', everything: 'Everything', one: 'Row', fits: 'All of it fits', pasted: 'Pasted cells', more: 'more rows', head: 'Heading', noHead: 'There are none', above1: '1 line above stays out', above: '{n} lines above stay out' },
  { title: 'Nhập từ tệp', drop: 'Thả tệp vào đây', kinds: 'Excel, CSV, hoặc các ô bạn vừa sao chép', choose: 'Chọn tệp', bad: 'Tệp này không có dòng nào', broken: 'Không mở được tệp này. Hãy lưu thành .xlsx hoặc .csv rồi thử lại.', big: 'Tệp này quá lớn để mở ở đây. Hãy chia thành nhiều tệp nhỏ rồi nhập lần lượt.', rows: 'dòng', fields: 'trường', odd: 'ô lạ', all: 'Tất cả dòng', look: 'Cần xem lại', twins: 'Bỏ các dòng bị trùng', sums: 'Bỏ dòng tổng cộng', aside: 'Giữ phần không khớp ở một trường bên cạnh', bring: 'Nhập', written: 'bản gốc', skip: 'Bỏ cột này', take: 'Nhập cả cột này', other: 'Tệp khác', name: 'Tên', everything: 'Tất cả', one: 'Dòng', fits: 'Mọi ô đều khớp', pasted: 'Các ô đã dán', more: 'dòng nữa', head: 'Tên cột', noHead: 'Không có', above1: 'Bỏ 1 dòng phía trên', above: 'Bỏ {n} dòng phía trên' },
)
const TYPES: FieldType[] = ['text', 'long', 'number', 'money', 'percent', 'date', 'choice', 'choices', 'person', 'check', 'rating', 'url', 'email', 'phone', 'picture'], MOST = 120

export default function BringIn({ into }: { /** The table it was asked from. */ into?: string }) {
  const { icons } = useHouse(), t = useT(), i = useIntoT(), box = useBox(), may = useMayChange(), tables = useAll('table').filter((one) => may(one)), [table, setTable] = useState<string>(), [file, setFile] = useState(''), [sheets, setSheets] = useState<Sheet[]>([]), [at, setAt] = useState(0), [found, setFound] = useState<Studied | null>(null), [wrong, setWrong] = useState(''), [over, setOver] = useState(false), [first] = useState(takeFile), [begun, setBegun] = useState(false)
  const show = (all: Sheet[], n = 0, head?: number) => { const next = all[n] && study(box, all[n], head); setSheets(all); setAt(n); setFound(next ?? null); setWrong(next ? '' : t.bad); if (next && head === undefined) setTable(tables.some((one) => one.id === (again ?? into)) ? again ?? into : (wentTo(box, tables, next.columns.map((one) => one.name)) ?? tableFor(tables, next))?.id) }
  const [shops, setShops] = useState<ShopFile[]>([]), m = useMoveT(), today = dayIn(Date.now(), getRegion().timeZone ?? '')
  // Files of another shop system are a whole shop coming over, however many they are; any other sheet is one table.
  const openAll = async (files: ArrayLike<File>) => {
    const some = Array.from(files); if (!some.length) return; const got: ShopFile[] = []; let rest: { file: File; sheets: Sheet[] } | undefined, broken = ''
    for (const file of some) try { const sheets = await openSheets(file, cellsOf), shop = sheets[0] && readShop(file.name, sheets[0].cells, today); if (shop) got.push(shop); else rest ??= { file, sheets } } catch (error) { broken = error instanceof TooBig ? t.big : t.broken }
    if (got.length) { setShops((had) => [...had.filter((one) => !got.some((each) => each.name === one.name)), ...got]); setWrong(''); return }
    if (rest && !shops.length) { setFile(rest.file.name); show(rest.sheets) } else { setFound(null); setWrong(rest ? m.other : broken) }
  }
  const open = (file?: File) => openAll(file ? [file] : [])
  // The next file from the same place goes into the same table.
  const [again, setAgain] = useState<string>(), openAgain = (id: string, file: File) => { setAgain(id); void open(file) }
  if (first && !begun) { setBegun(true); queueMicrotask(() => void open(first)) }
  const paste = (event: ClipboardEvent) => { if (found || (event.target as HTMLElement).closest('input, textarea')) return; const file = event.clipboardData.files[0], cells = fromTable(event.clipboardData.getData('text/html')) ?? fromWords(event.clipboardData.getData('text/plain')); event.preventDefault(); if (file && !cells.some((line) => line.some(Boolean))) void open(file); else { setFile(t.pasted); show([{ name: t.pasted, cells }]) } }
  const goal = tables.find((one) => one.id === table), other = () => { setFound(null); setSheets([]) }
  // Where the names stand is found by itself and shown before anything is made: another line is said here.
  const tops = found && sheets[at] ? linesOf(sheets[at]).slice(0, 30) : [], heading = found && tops.length > 1 ? <label className="ws-into-goal"><span>{t.head}</span><Select className="ws-box" value={found.head} onChange={(event) => show(sheets, at, Number(event.target.value))}><option value={-1}>{t.noHead}</option>{tops.map((line, n) => <option key={n} value={n}>{n + 1}. {line.map((one) => one.trim()).filter(Boolean).join(' · ').slice(0, 70)}</option>)}</Select>{found.above ? <small>{found.above === 1 ? t.above1 : t.above.replace('{n}', formatNumber(found.above))}</small> : null}</label> : null
  const target = <>{heading}<label className="ws-into-goal"><span>{i.into}</span><Select className="ws-box" value={goal?.id ?? ''} onChange={(event) => setTable(event.target.value || undefined)}><option value="">{i.fresh}</option>{[...tables].sort((a, z) => a.name.localeCompare(z.name)).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label></>
  if (shops.length) return <><MovePage files={shops} onAdd={(files) => void openAll(files)} onDrop={(n) => setShops(shops.filter((_, k) => k !== n))} onOther={() => setShops([])} />{wrong ? <StateNotice kind="error" title={wrong} /> : null}</>
  if (found && goal) return <div className="ws-sheet"><Head title={file || found.name} /><IntoLook key={`${at} ${goal.id} ${found.head}`} found={found} table={goal} file={file || found.name} target={target} onOther={other} /></div>
  if (found) return <Look key={`${at} ${found.name} ${found.head}`} found={found} sheets={sheets} at={at} file={file || found.name} target={target} onSheet={(n) => show(sheets, n)} onOther={other} />
  return (
    <div className="ws-sheet" onPaste={paste} tabIndex={-1} ref={(one) => { one?.focus({ preventScroll: true }) }}>
      <Head title={t.title} />
      <label className="ws-bring-drop" data-over={over || undefined} onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); void openAll(event.dataTransfer.files) }}>
        {icons === 'line' ? <Marked id="importSheet" icon={<FileSpreadsheet aria-hidden="true" />} size={56} /> : <PaperScene className="ws-bring-scene" name="squirrel-files-tab" />}<b>{t.drop}</b><span>{t.kinds}</span><i><Upload aria-hidden="true" />{t.choose}</i>
        <input type="file" multiple accept=".xlsx,.csv,.tsv,.txt,text/csv" className="sr-only" onChange={(event) => { void openAll(event.target.files ?? []); event.target.value = '' }} />
      </label>
      <p className="ws-into-note">{m.hint}</p>
      {wrong ? <StateNotice kind="error" title={wrong} /> : null}
      <Hauls onAgain={openAgain} />
    </div>
  )
}
function Look({ found, sheets, at, file, target, onSheet, onOther }: { file: string; target: ReactNode; found: Studied; sheets: Sheet[]; at: number; onSheet: (n: number) => void; onOther: () => void }) {
  const t = useT(), i = useIntoT(), w = useTableWords(), box = useBox(), [done, setDone] = useState<{ table: Table; haul: Haul; stayed: Stayed[] }>(), [reason, setReason] = useState(''), exact = sheets[at]?.exact, [name, setName] = useState(found.name), [columns, setColumns] = useState(found.columns), [lines, setLines] = useState(found.lines), [off, setOff] = useState<ReadonlySet<number>>(new Set()), [twins, setTwins] = useState(found.twins.length > 0), [sums, setSums] = useState(found.sums.length > 0), [aside, setAside] = useState(true), [only, setOnly] = useState<boolean | null>(null)
  const out = useMemo(() => new Set([...(twins ? found.twins : []), ...(sums ? found.sums : [])]), [twins, sums, found])
  const read = useMemo(() => { const fields = columns.map((column, n) => fieldOf(column, lines.map((line) => line[n] ?? ''))), odd = columns.map(() => 0), marked: number[] = [], values = lines.map((line, n) => { let any = false; const row = columns.map((column, k) => { const value = readCell(box, column, fields[k]!, line[k] ?? ''); if (value === ODD && !off.has(k) && !out.has(n)) { odd[k]! += 1; any = true } return value }); if (any) marked.push(n); return row }); return { fields, odd, marked, values } }, [box, columns, lines, off, out])
  // Those that were odd stay in sight while they are put right, so nothing jumps away under the hand.
  const [first] = useState(() => read.marked), all = read.odd.reduce((n, one) => n + one, 0), odd = only ?? first.length > 0, looked = odd ? [...new Set([...first, ...read.marked, ...(twins ? [] : found.twins)])].sort((a, z) => a - z) : lines.map((_, n) => n), shown = looked.slice(0, MOST), many = lines.length - out.size
  const table: Table = { id: 'new', name, icon: '', one: '', order: 0, fields: read.fields, views: [], by: '', at: 0 }
  const change = (n: number, type: FieldType) => setColumns(columns.map((one, k) => (k === n ? settle(one.name, type, lines.map((line) => line[n] ?? ''), exact) : one)))
  // What does not fit is kept beside its column; or the whole line stays out, and is got back as a file.
  const stayed = aside ? [] : read.marked.map((n): Stayed => ({ n, name: lines[n]![0] ?? '', why: columns.flatMap((column, k) => (read.values[n]![k] === ODD && !off.has(k) ? [whySays(i, { why: 'kind', column: column.name, field: read.fields[k]!, said: lines[n]![k]! })] : [])).join('. ') })), unfit = new Set(stayed.map((one) => one.n)), comes = many - unfit.size
  const proof = newProof(box, { lines, columns, twins: twins ? found.twins : [], sums: found.sums }, columns, read.fields.map((one, n) => (off.has(n) ? undefined : one)), read.values, unfit), asks = columns.some((one, n) => one.doubt && one.doubt.of !== 'kind' && !off.has(n))
  const finish = () => { const made = runNew(box, { name: name.trim() || found.name, columns, lines: lines.filter((_, n) => !out.has(n) && !unfit.has(n)), off, aside: aside ? `(${t.written})` : undefined }, { view: t.everything, one: t.one }, file, proof, { why: reason, out: stayed.length }); if (made) setDone({ ...made, stayed }) }
  const settled = (n: number, to: Partial<Column>) => setColumns(columns.map((one, k) => { if (k !== n) return one; const { doubt: _doubt, ...rest } = to.type && to.type !== one.type ? settle(one.name, to.type, lines.map((line) => line[n] ?? ''), exact) : one; return { ...rest, ...to } }))
  if (done) return <div className="ws-sheet"><Head title={done.table.name} /><After table={done.table} haul={done.haul} stayed={done.stayed} heads={columns.map((one) => one.name)} lines={lines} file={file} onOther={onOther} /></div>
  return (
    <div className="ws-bring">
      <header>
        <h1><EditName value={name} placeholder={found.name} label={t.name} onChange={setName} /></h1>
        <p>{formatNumber(comes)} {t.rows} · {formatNumber(columns.length - off.size)} {t.fields}</p>
        {target}
        <button type="button" className="ws-quiet" onClick={onOther}><Undo2 aria-hidden="true" />{t.other}</button>
        {sheets.length > 1 ? <nav className="ws-two" aria-label={t.title}>{sheets.map((one, n) => <button key={n} type="button" aria-pressed={n === at} onClick={() => onSheet(n)}>{one.name}</button>)}</nav> : null}
        <div className="ws-bring-do">
          {first.length || all ? <div className="ws-two"><button type="button" aria-pressed={odd} onClick={() => setOnly(true)}>{t.look} <b>{formatNumber(all)}</b></button><button type="button" aria-pressed={!odd} onClick={() => setOnly(false)}>{t.all}</button></div>  : columns.some((one, n) => one.doubt && !off.has(n)) ? null: <span className="ws-bring-fits"><Check aria-hidden="true" />{t.fits}</span>}
          {all ? <Switch label={t.aside} checked={aside} onCheckedChange={(on: boolean) => setAside(on)} /> : null}
          {found.twins.length ? <Switch label={`${t.twins} (${formatNumber(found.twins.length)})`} checked={twins} onCheckedChange={(on: boolean) => setTwins(on)} /> : null}
          {found.sums.length ? <Switch label={t.sums} checked={sums} onCheckedChange={(on: boolean) => setSums(on)} /> : null}
        </div>
        <Do icon={<Check aria-hidden="true" />} disabled={asks || (!proof.ok && !reason.trim())} label={`${t.bring} ${formatNumber(comes)} ${t.rows}`} onClick={finish} />
      </header>
      <div className="ws-into-beside"><Doubts columns={columns} off={(n) => off.has(n)} t={i} onSay={settled} /><Sums t={i} cols={proof.columns} />{proof.ok ? null : <Why t={i} value={reason} onSay={setReason} />}</div>
      <div className="ws-bring-scroll">
        <table>
          <thead><tr><th aria-label="#" />{columns.map((column, n) => { const Icon = FIELD_ICON[column.type], bad = read.odd[n]!, filled = lines.reduce((sum, line) => sum + Number(!!line[n]), 0); return (
            <th key={n} data-off={off.has(n) || undefined}>
              <input className="ws-in" value={column.name} aria-label={t.name} onChange={(event) => setColumns(columns.map((one, k) => (k === n ? { ...one, name: event.target.value } : one)))} />
              <Pop label={column.name} trigger={<button type="button" className="ws-bring-kind"><Icon aria-hidden="true" />{w[column.type]}{column.currency ? <small>{column.currency}</small> : null}<ChevronDown aria-hidden="true" /></button>}>{(close) => <><PickList label={w.kind} find={false} chosen={[column.type]} items={TYPES.map((type) => { const Mark = FIELD_ICON[type]; return { id: type, label: w[type], mark: <Mark aria-hidden="true" /> } })} onPick={(type) => { change(n, type as FieldType); close() }} />{n ? <button type="button" className="ws-quiet" onClick={() => { const next = new Set(off); if (off.has(n)) next.delete(n); else next.add(n); setOff(next); close() }}>{off.has(n) ? t.take : t.skip}</button> : null}</>}</Pop>
              <span className="ws-bring-fit" title={bad ? `${bad} ${t.odd}` : undefined}><i style={{ inlineSize: `${filled ? ((filled - bad) / filled) * 100 : 0}%` }} />{bad ? <b>{bad} {t.odd}</b> : null}</span>
            </th>) })}</tr></thead>
          <tbody>{shown.map((n) => <tr key={n} data-out={out.has(n) || undefined}><td>{n + 1}</td>{columns.map((column, k) => { const value = read.values[n]![k], said = lines[n]![k] ?? '', field = read.fields[k]!, bad = value === ODD, was = found.lines[n]?.[k] ?? '', row: Row = { id: '', table: 'new', order: 0, by: '', at: 0, made: 0, values: { [field.id]: bad ? undefined : value } }; return (
            <td key={k} data-off={off.has(k) || undefined} data-odd={bad || undefined} data-right={['number', 'money'].includes(column.type) || undefined}>{bad || was !== said ? <label>{bad ? <TriangleAlert aria-hidden="true" /> : <Check aria-hidden="true" />}<input value={said} aria-label={column.name} onChange={(event) => { const next = [...lines]; next[n] = next[n]!.map((one, j) => (j === k ? event.target.value : one)); setLines(next) }} /></label> : value === undefined && column.type !== 'check' ? null : column.type === 'check' ? <span className="ws-tick" data-on={value ? '' : undefined} /> : <Value table={table} row={row} field={field} plain />}</td>) })}</tr>)}</tbody>
        </table>
        {looked.length > MOST ? <p>{formatNumber(looked.length - MOST)} {t.more}</p> : null}
      </div>
    </div>
  )
}
