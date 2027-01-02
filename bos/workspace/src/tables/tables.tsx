// origin: siso build. The tables module: every table as a card that shows its own shape, one table with its views, one row.
import { Suspense, use, useEffect, useMemo, useRef, useState } from 'react'
import { CalendarCheck, Download, Ellipsis, Image as Picture, ListTodo, PencilLine, Plus, Printer, QrCode, Search, Star, Trash2, Upload, X } from 'lucide-react'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@siso-blocks/bos/ui'
import { late } from '../base/late.ts'
import { BoxContext, useAll, useBox, useMe, useHouse, useOne } from '../base/box.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import { type Row, type Table, type View } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { EditName, Head, PickGround, PickIcon } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { dueOf, tasksTable, whoOf } from '../mine/work.ts'
import { Do, DoLink } from '../base/do.tsx'
import { readHashQuery, writeHashQuery } from '../base/url-state.ts'
import { count, go, to, words } from '../base/words.ts'
import { wouldMake } from '../hands/foresee.ts'
import { readyOf } from '../ready/at.ts'
import { TRY, openTrial } from '../templates/make.ts'
import { TrialBar } from '../templates/trial.tsx'
import { makeTable, takeOut } from '../sheets-in/bring.ts'
import { bringFile } from './bring-file.ts'
import { NewView, Tools, setView } from './menus.tsx'
import { RecordPage } from './record.tsx'
import { Show } from './show.tsx'
import { useTableWords } from './table-words.ts'
import { TableCard } from './card.tsx'
import { useNarrow } from './use-hand.ts'
import { ViewAt, ViewTab } from './view-at.tsx'
import { TaskLine } from './task-line.tsx'
import { useEmpties, type TasksOn } from './tasks-on.ts'
import { doneOf, empty, makeRow, read, rename, rowsOf, startOf, viewsOf } from '../fields/api.ts'
import { labels, staff, weeklyHref } from './weekly.ts'
import './tables.css'

const Weekly = late(() => import('./weekly.tsx'))
function WeekLink() {
  const me = useMe(), { lang } = useHouse()
  return staff(me) ? <a className="pw-link" href={weeklyHref()}><CalendarCheck aria-hidden="true" />{labels[lang].title}</a> : null
}

const Pick = late(() => import('../templates/pick.tsx')), BringIn = late(() => import('./bring-in.tsx')), Foreseen = late(() => import('./foreseen.tsx')), ReadyLook = late(() => import('../ready/table.tsx')), Remind = late(() => import('../remind/remind.tsx')), Tally = late(() => import('../stock/tally.tsx')), Supply = late(() => import('../stock/supply.tsx'))
const useT = words(
  { tables: 'Tables', line: 'table|tables', add: 'New table', bring: 'Bring in a sheet', gone: 'This table is not here', all: 'All tables', new: 'New', find: 'Find in this view', name: 'Name', icon: 'Icon and colour', more: 'More', out: 'Take it out as CSV', paper: 'Print or save as PDF', labels: 'Print labels', bin: 'Delete the table', sure: 'Delete the table and its rows? Undo brings them back.', star: 'Star', unstar: 'Take the star off', tasks: 'New tasks go here', book: 'Can be booked', unbook: 'Can no longer be booked', nothing: 'Nothing here matches this view', clear: 'Show everything', untitled: 'Untitled table', one: 'Row', state: 'State', who: 'Who', due: 'Due', s1: 'To do', s2: 'Doing', s3: 'Done', every: 'Everything', board: 'Board', rename: 'Rename', drop: 'Delete the view', keep: 'Keep it', cover: 'Cover' },
  { tables: 'Bảng', line: 'bảng', add: 'Bảng mới', bring: 'Nhập từ tệp', gone: 'Không có bảng này', all: 'Tất cả bảng', new: 'Thêm', find: 'Tìm trong chế độ xem', name: 'Tên', icon: 'Biểu tượng và màu', more: 'Thêm', out: 'Xuất ra CSV', paper: 'In hoặc lưu PDF', labels: 'In nhãn', bin: 'Xoá bảng', sure: 'Xoá bảng và các dòng? Có thể hoàn tác.', star: 'Đánh dấu sao', unstar: 'Bỏ sao', tasks: 'Việc mới vào bảng này', book: 'Cho đặt lịch', unbook: 'Thôi cho đặt lịch', nothing: 'Không có gì khớp', clear: 'Hiện tất cả', untitled: 'Bảng chưa đặt tên', one: 'Dòng', state: 'Trạng thái', who: 'Người', due: 'Hạn', s1: 'Cần làm', s2: 'Đang làm', s3: 'Xong', every: 'Tất cả', board: 'Bảng thẻ', rename: 'Đổi tên', drop: 'Xoá chế độ xem', keep: 'Giữ lại', cover: 'Ảnh bìa' },
)
export default function Tables({ path }: { path: string[] }) {
  const [id] = path, box = useBox(), ready = readyOf(id)
  return !id ? <Every /> : id === 'new' ? <New /> : id === 'bring' ? <BringIn key={path[1]} into={path[1]} /> : id.startsWith(TRY) ? <TryOut path={path} /> : ready && !box.one('table', id) ? <Suspense fallback={null}><ReadyLook id={ready}><One path={path} /></ReadyLook></Suspense> : <One path={path} />
}
/** A template, in the pages it will have. */
function TryOut({ path }: { path: string[] }) {
  const { box, kept } = use(openTrial(useBox(), path[0]!.slice(TRY.length).replace(/\.\d+$/, '')))
  return <div className="ws-try"><BoxContext value={box}><One path={path} /></BoxContext><TrialBar kept={kept} /></div>
}
function One({ path: [id, at, row, more] }: { path: string[] }) {
  const box = useBox(), table = useOne('table', id), t = useT(), views = table ? viewsOf(table, box.me) : []
  const deed = table ? undefined : wouldMake(box, 'table', id)
  if (deed) return <Foreseen deed={deed}><One path={[id!, at!, row!]} /></Foreseen>
  if (!table) return <NotHere title={t.gone} back={['tables']} backLabel={t.all} />
  if (id === 'projects' && at === 'weekly') return <Suspense fallback={null}><Weekly id={row} state={more} /></Suspense>
  if (at === 'remind') return <Suspense fallback={null}><Remind key={row} table={table} path={[row ?? '', more ?? '']} /></Suspense>
  if (at === 'count') return <Suspense fallback={null}><Tally table={table} /></Suspense>
  if (at === 'order') return <Suspense fallback={null}><Supply table={table} /></Suspense>
  return at === 'row' && row ? <RecordPage table={table} id={row} day={dueOf(table)} /> : <TablePage key={id} table={table} view={views.find((one) => one.id === at) ?? views[0] ?? table.views[0]!} />
}
function New() {
  const box = useBox(), t = useT()
  return <Pick onSheet={bringFile} onEmpty={() => go('tables', makeTable(box, t.untitled, t.one, { name: t.name, state: t.state, who: t.who, due: t.due, states: [t.s1, t.s2, t.s3], all: t.every, board: t.board }).id)} />
}

function Every() {
  const box = useBox(), t = useT(), tables = [...useAll('table')].sort((a, z) => Number(!!z.star) - Number(!!a.star) || a.order - z.order), rows = useAll('row'), sets = [...new Set(tables.map((one) => one.set ?? ''))].sort((a, z) => Number(!!a) - Number(!!z))
  return (
    <div className="ws-sheet" onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }} onDrop={(event) => { const file = event.dataTransfer.files[0]; if (file) { event.preventDefault(); bringFile(file) } }}>
      <Head title={t.tables} line={count(tables.length, t.line)}><a className="ws-quiet" href={to('tables', 'bring')}><Upload aria-hidden="true" />{t.bring}</a><DoLink icon={<Plus aria-hidden="true" />} label={t.add} href={to('tables', 'new')} /></Head>
      {(sets.length ? sets : ['']).map((set) => <section key={set} className="ws-set-of">{set ? <h2>{set}</h2> : null}<div className="ws-table-cards">{tables.filter((one) => (one.set ?? '') === set).map((table) => <div key={table.id} className="ws-table-own"><TableCard table={table} rows={rows.filter((row) => row.table === table.id && !row.bin)} />{box.still ? null : <Pop label={`${t.cover}: ${table.name}`} align="end" className="ws-pop-grounds" trigger={<button type="button" className="ws-tool" aria-label={`${t.cover}: ${table.name}`} title={t.cover}><Picture aria-hidden="true" /></button>}>{(close) => <PickGround value={table.cover} onPick={(cover) => { box.patch('table', table.id, { cover }); close() }} />}</Pop>}</div>)}</div></section>)}
    </div>
  )
}

function TablePage({ table, view }: { table: Table; view: View }) {
  const box = useBox(), t = useT(), w = useTableWords(), all = useAll('row'), narrow = useNarrow(), [asked, setAsked] = useState(() => readHashQuery().get('q') ?? ''), [looking, setLooking] = useState(!!asked), people = useAll('person'), rows = useMemo(() => rowsOf(box, table, view, all, asked), [box, table, view, all, asked, people]), edges = ['grid', 'timeline', 'board'].includes(view.kind), tables = useAll('table'), near = table.set ? tables.filter((one) => one.set === table.set).sort((a, z) => a.order - z.order) : []
  // The one table new tasks go to is the page of tasks: a line to write them in, no empty columns, a state in one tap.
  const isTasks = tasksTable(tables)?.id === table.id, empties = useEmpties(table, view, all, isTasks && view.kind === 'grid', (row, field) => !empty(read(box, table, row, field))), line = useRef<HTMLDivElement>(null), [came, setCame] = useState<TasksOn['came']>(), write = () => line.current?.querySelector('input')?.focus()
  const keys = useMemo(() => ({ s: doneOf(table)?.field.id, a: whoOf(table)?.id, d: dueOf(table)?.id }), [table]), tasks = isTasks ? { keys, gone: empties.gone, keep: empties.keep, came, write } : undefined, lined = isTasks && view.kind !== 'form'
  const [naming, setNaming] = useState(false)
  // Kept in the address, so the way back from one of its rows finds the search as it was.
  useEffect(() => { writeHashQuery({ q: asked }) }, [asked, view.id])
  // How to reach everybody in one file is for an owner and a deputy. It takes the button away and keeps nothing back: the page has each of them.
  const me = useMe(), mayOut = !table.fields.some((field) => field.type === 'phone' || field.type === 'email') || isDeputyOrOwner(box, me)
  const out = () => { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff', takeOut(box, table, rows)], { type: 'text/csv' })); link.download = `${table.name}.csv`; link.click(); URL.revokeObjectURL(link.href) }
  const actions = <div className="ws-table-do">
          {narrow && !looking ? <button type="button" className="ws-tool" aria-label={t.find} onClick={() => setLooking(true)}><Search aria-hidden="true" /></button> : <label className="ws-search"><Search aria-hidden="true" /><input autoFocus={narrow && !asked} value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => setAsked(event.target.value)} />{asked || narrow ? <button type="button" aria-label={t.clear} onClick={() => { setAsked(''); setLooking(false) }}><X aria-hidden="true" /></button> : null}</label>}
          <DropdownMenu><DropdownMenuTrigger className="ws-tool" aria-label={t.more}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="ws-menu">
            {narrow ? <DropdownMenuItem onClick={() => setNaming(true)}><PencilLine />{t.rename}</DropdownMenuItem> : null}
            <DropdownMenuItem onClick={() => box.patch('table', table.id, { star: !table.star })}><Star />{table.star ? t.unstar : t.star}</DropdownMenuItem>{whoOf(table) && doneOf(table) ? <DropdownMenuItem onClick={() => box.together(() => { for (const one of box.all('table')) if (one.use === 'tasks') box.patch('table', one.id, { use: undefined }); if (tasksTable(box.all('table'))?.id !== table.id) box.patch('table', table.id, { use: 'tasks' }) })} disabled={tasksTable(box.all('table'))?.id === table.id}><ListTodo />{t.tasks}</DropdownMenuItem> : <DropdownMenuItem onClick={() => box.patch('table', table.id, { use: table.use === 'book' ? undefined : 'book' })}><CalendarCheck />{table.use === 'book' ? t.unbook : t.book}</DropdownMenuItem>}<DropdownMenuItem onClick={() => go('tables', 'bring', table.id)}><Upload />{t.bring}</DropdownMenuItem>{mayOut ? <DropdownMenuItem onClick={out}><Download />{t.out}</DropdownMenuItem> : null}<DropdownMenuItem onClick={() => go('print', 'table', table.id, view.id)}><Printer />{t.paper}</DropdownMenuItem><DropdownMenuItem onClick={() => go('print', 'labels', table.id)}><QrCode />{t.labels}</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => { box.together(() => { for (const row of box.all('row')) if (row.table === table.id) box.drop('row', row.id); box.drop('table', table.id) }); go('tables') }}><Trash2 />{t.bin}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          <Do data-square="" icon={<Plus aria-hidden="true" />} label={`${t.new} ${table.one.toLowerCase()}`} onClick={() => lined ? write() : go('tables', table.id, 'row', makeRow(box, table, startOf(view)).id)} />
        </div>
  return (
    <div className="ws-table" data-kind={view.kind} data-line={lined || undefined}>
      {narrow && !naming ? <div><h1 className="sr-only">{table.name}</h1></div> : <header className="ws-table-head">
        <PickIcon icon={table.icon} label={t.icon} size={20} onPick={(icon) => box.patch('table', table.id, { icon })} />
        <h1><EditName value={table.name} placeholder={t.untitled} label={t.name} onChange={(name) => rename(box, table, name || t.untitled)} /></h1>
        {narrow ? <button type="button" className="ws-tool" aria-label={t.clear} onClick={() => setNaming(false)}><X /></button> : actions}
      </header>}
      {near.length > 1 && !narrow ? <nav className="ws-near" aria-label={table.set}>{near.map((one) => <a key={one.id} href={to('tables', one.id)} aria-current={one.id === table.id ? 'page' : undefined}><Glyph icon={one.icon} size={16} />{one.name}</a>)}</nav> : null}
      <div className={narrow ? "ws-views ws-table-head" : "ws-views"} data-looking={(narrow && looking) || undefined}>
        {narrow ? <ViewAt table={table} view={view} near={near} week={table.id === 'projects'} /> : <nav aria-label={w.view}>{viewsOf(table, box.me).map((one) => <ViewTab key={one.id} table={table} view={one} on={one.id === view.id} />)}{table.id === 'projects' ? <WeekLink /> : null}<NewView table={table} onMade={(made) => go('tables', table.id, made)} /></nav>}
        <Tools table={table} view={view} empties={isTasks && view.kind === 'grid' ? empties : undefined} />
        {narrow ? actions : null}
      </div>
      {lined ? <TaskLine ref={line} start={startOf(view)} rows={rows} came={came} onCame={setCame} /> : null}
      <div className="ws-table-body" data-edges={edges || undefined}>
        {rows.length || view.kind === 'form' || view.kind === 'grid' || (!asked && !view.tests.length) ? <Show table={table} view={view} rows={rows} tasks={tasks} /> : <Nothing scene="finding-nothing" title={t.nothing} under><Button size="sm" variant="outline" onClick={() => { setAsked(''); setView(box, table, view, { tests: [] }) }}>{t.clear}</Button></Nothing>}
      </div>
    </div>
  )
}
