// origin: a partner's screen, taken over as code and drawn in our own hand.
// Many products out of one file: drop it, see what it would change, line by line, and do it in one press. The files before stand underneath, and each of
// them can be taken back as a whole.
import { firstSheet, pastedCells } from './sheets.ts'
import { useMemo, useState, type ClipboardEvent } from 'react'
import { FileSpreadsheet, Upload } from 'lucide-react'
import { Button, formatNumber, SegmentedControl, Select, StateNotice, Switch, useToast } from '@siso-blocks/bos/ui'
import { ConfirmDialog } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Top, type Part } from '../base/list.tsx'
import { newId, type Haul, type Table } from '../base/model.ts'
import { when } from '../base/words.ts'
import { many } from '../store/bits.tsx'
import { Piece } from '../store/life.tsx'
import { fill } from '../store/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { asCsv, asFile, backOf, exportColumns, linesIn, readFile, mayGoBack, runFile, stepOf, steps, takeBack, type Bad, type Line, type Read } from './file.ts'
import { useFileT, type FileSaid } from './file-words.ts'
import { inOrder, shopTables, sift, type Thing } from './list.ts'
import { Picture } from '../base/picture.tsx'
import { free, useGoodsUrlFilters, useLeft, useMayChange, useMayShape, useThings } from './use.ts'
import { useT } from './words.ts'
import { canSetFacts } from './specs.ts'
import { type Approved, fullBook, gapFilterFieldIds, mayExportSupplierCols, newLabels, supplierExportPack, withLabels, gapBook, gapSheet, gapTable, nearChoice, openGzip } from './gaps.ts'
import './file.css'

const SHOWN = 100, FEW = 5
export default function FromFile() {
  const box = useBox(), t = useT(), f = useFileT(), all = useThings(), tables = shopTables(box).filter((one) => one.sell!.code), may = useMayChange(), [cells, setCells] = useState<{ name: string; cells: string[][] }>(), [wrong, setWrong] = useState(''), [over, setOver] = useState(false)
  const {lang} = useHouse(), [picked, setPicked] = useState(''), [withSupplier, setWithSupplier] = useState(false), rights = useGoodsUrlFilters(), leftState = useLeft()
  const canSupplier = mayExportSupplierCols(box)
  const filtered = useMemo(() => inOrder(sift(all, leftState.view, leftState.words, leftState.picks, rights), leftState.sort), [all, leftState.view, leftState.words, leftState.picks, leftState.sort, rights])
  const marker = cells && gapTable(cells.cells)
  // A missing-only file identifies the original table even when names change.
  const table = marker ? tables.find(t=>t.id===marker) ?? tables[0] : cells ? [...tables].sort((a, z) => score(z, cells.cells) - score(a, cells.cells))[0] : tables.find(t=>t.id===picked) ?? tables[0]
  const seesField = (field: { id: string }) => !!table && (field.id === table.stock?.cost ? !rights.hideCost : field.id === table.stock?.from ? !rights.hideSuppliers : true) && may(table, undefined, field.id)
  const onlyGapIds = useMemo(() => table ? gapFilterFieldIds(table, leftState.picks) : undefined, [table, leftState.picks])
  const plan = useMemo(()=>table && !cells ? gapSheet(filtered,table,lang,(_t,_r,id)=>seesField({id}),onlyGapIds) : undefined,[filtered,table,lang,may,cells,rights.hideCost,onlyGapIds])
  const attachSupplier = (baseCells: string[][], rowThings: readonly Thing[]) => {
    if (!withSupplier || !canSupplier) return baseCells
    const pack = supplierExportPack(box, rowThings, lang)
    if (!pack.heads.length) return baseCells
    return [
      [...(baseCells[0] ?? []), ...pack.heads],
      ...baseCells.slice(1).map((row, idx) => [...row, ...(rowThings[idx] ? pack.cellsFor(rowThings[idx]!) : pack.heads.map(() => ''))]),
    ]
  }
  const download = (kind:'xlsx'|'csv') => {
    if (!table || !plan) return
    const outCells = attachSupplier(plan.cells, plan.rows)
    const link = document.createElement('a')
    const file = kind === 'xlsx' ? new Blob([gapBook(filtered,table,lang,{ ...plan, cells: outCells })], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
      : new Blob(['\ufeff',asCsv(outCells.map(row=>row.map(value=>/^\s*[=+@-]/.test(value) ? "'"+value : value)))],{type:'text/csv'})
    link.href = URL.createObjectURL(file)
    link.download = table.name+' - '+f.gaps+'.'+kind
    link.click()
    free(link.href)
  }
  const open = async (file?: File) => { if (!file) return; try { const first = await firstSheet(await openGzip(file)); if (first?.length) { setWrong(''); setCells({ name: file.name, cells: first }) } else setWrong(f.empty) } catch { setWrong(f.broken) } }
  const paste = (event: ClipboardEvent) => { if (cells || (event.target as HTMLElement).closest('input, textarea')) return; const file = event.clipboardData.files[0], got = pastedCells(event.clipboardData); event.preventDefault(); if (got?.length) setCells({ name: f.title, cells: got }); else void open(file) }
  const save = (kind: 'xlsx' | 'csv') => {
    if (!table) return
    const fullRows = filtered.filter((one) => one.table.id === table.id && one.code)
    const cols = exportColumns(table, seesField), outCells = attachSupplier(asFile(filtered, table, seesField), fullRows), link = document.createElement('a')
    const file = kind === 'xlsx'
      ? new Blob([fullBook(filtered, table, lang, cols, outCells)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      : new Blob(['\ufeff', asCsv(outCells)], { type: 'text/csv' })
    link.href = URL.createObjectURL(file)
    link.download = `${table.name}.${kind}`
    link.click()
    free(link.href)
  }
  const filteredNote = filtered.length < all.length ? ` (${formatNumber(filtered.length)} / ${formatNumber(all.length)})` : ''
  return (
    <div className="ws-sheet gd-page gf-page" onPaste={paste} tabIndex={-1}>
      <Bar title={f.title} say={t.more} back={{ at: ['goods'], label: t.title }} />
      {cells && table ? <Look key={cells.name} cells={cells.cells} name={cells.name} table={table} all={all} f={f} onOther={() => setCells(undefined)} />
        : table ? <>
          {tables.length > 1 && <Select aria-label={f.table} value={table.id} onChange={e=>setPicked(e.target.value)}>{tables.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</Select>}
          <div className="gf-tools">
            <div><b>{f.gaps}{filteredNote}</b><p className="gf-rule">{plan?.fields.length ? f.blanks : f.complete}</p></div>
            <div className="gf-tools">{(['xlsx','csv'] as const).map(kind=><Button key={kind} variant="outline" disabled={!plan?.fields.length} onClick={()=>download(kind)}>{kind.toUpperCase()}</Button>)}</div>
          </div>
          <div className="gf-tools">
            <div><b>{f.fullCols}{filteredNote}</b><p className="gf-rule">{f.fullHelp}</p></div>
            <div className="gf-tools">{(['xlsx','csv'] as const).map(kind=><Button key={kind} variant="outline" disabled={!filtered.length} onClick={()=>save(kind)}>{kind.toUpperCase()}</Button>)}</div>
          </div>
          {canSupplier ? <div className="gf-tools"><div><Switch label={f.withSupplier} checked={withSupplier} onCheckedChange={setWithSupplier} /><p className="gf-rule">{f.withSupplierHelp}</p></div></div> : null}
          <label className="gf-drop" data-over={over || undefined} onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); void open(event.dataTransfer.files[0]) }}>
            <FileSpreadsheet aria-hidden="true" /><b>{f.drop}</b><span>{f.kinds}</span><i><Upload aria-hidden="true" />{f.choose}</i><input type="file" accept=".gz,.xlsx,.csv,.tsv,.txt,text/csv" className="sr-only" onChange={(event) => { void open(event.target.files?.[0]); event.target.value = '' }} />
          </label>
          {wrong ? <StateNotice kind="error" title={wrong} /> : null}
          <p className="gf-rule">{fill(f.rule, { w: f.word })}</p>
          <Before f={f} />
        </> : <StateNotice kind="empty" title={f.noTable} />}
    </div>
  )
}
const score = (table: Table, cells: string[][]) => readFile([], table, cells.slice(0, 1), { currency: '' }).heads.filter((one) => one.field).length

function Look({ cells:original, name, table, all, f, onOther }: { cells: string[][]; name: string; table: Table; all: Thing[]; f: FileSaid; onOther: () => void }) {
  const box = useBox(), house = useHouse(), rows = useAll('row'), may = useMayChange(), { toast } = useToast(), [fresh, setFresh] = useState(false), [tab, setTab] = useState<'do' | 'wrong'>(), [moved, setMoved] = useState(false)
  const [cells,setPreview] = useState(original)
  const code = table.sell!.code!, binned = useMemo(() => new Set(rows.filter((one) => one.bin && one.table === table.id && one.values[code]).map((one) => String(one.values[code]).trim().toLowerCase())), [rows, table, code])
  const me=useMe(), shape=useMayShape(), [approved,approve]=useState<Approved[]>([])
  const preview=(on:boolean,t=table)=>readFile(all,t,cells,{currency:house.currency,fresh:on,may,binned})
  const initial=preview(false), labels=initial.gaps && canSetFacts(box,me) && shape(table) ? newLabels(table,initial) : []
  const confirmed=approved.filter(a=>labels.some(l=>l.field===a.field && l.label===a.label && l.group===a.group))
  const read=()=>confirmed.length ? preview(false,withLabels(table,confirmed)) : fresh ? preview(true) : initial
  const now = read(), by = (does: Line['does']) => now.lines.filter((one) => one.does === does), todo = [...by('make'), ...by('change')].sort((a, z) => a.at - z.at), wrong = by('wrong'), ready = initial.lines.filter((one) => one.bad[0]?.why === 'unknown').length
  const view = tab ?? (todo.length || !wrong.length ? 'do' : 'wrong'), shown = view === 'do' ? todo : wrong, unread = now.gaps ? [] : now.heads.filter((one) => !one.field && one.name).map((one) => one.name), part = (id: Line['does'], tone: Part['tone'], says: string): Part => ({ id, tone, sum: by(id).length, shown: formatNumber(by(id).length), says })
  const pick = (bad:Bad,label:string) => {
    const at = now.heads.findIndex(h=>h.field?.id===bad.field?.id)
    if (at < 0) return
    approve([])
    setPreview(cells.map((row,i)=>i && row[at]?.trim()===bad.said ? row.map((v,n)=>n===at ? label : v) : row))
    setTab(undefined)
  }
  const run = () => { const did = runFile(box, table, name, now, read(), confirmed); if (did === 'moved') { setMoved(true); return } if (did === 'nothing') return; toast({ type: 'success', title: many(linesIn(box, did), f.done), action: { label: f.undo, onClick: () => { if (did.addedLabels) takeBack(box,did.id); else box.undo() } } }); onOther() }
  if (now.stop) return <StateNotice kind="error" title={now.stop === 'empty' ? f.empty : fill(f.nocode, { n: table.fields.find((one) => one.id === code)?.name ?? '' })} action={<Button variant="outline" onClick={onOther}>{f.other}</Button>} />
  return (
    <>
      <Top figure={formatNumber(todo.length)} says={todo.length ? <>{todo.length === 1 ? f.figure.split('|')[0] : f.figure.split('|').at(-1)} <span className="gf-name">{name}</span></> : now.lines.some((one) => one.does === 'wrong') ? f.noneRight : f.nothing} parts={[part('make', 'info', f.make), part('change', 'action', f.change), part('same', 'neutral', f.same), part('wrong', 'crit', f.wrong)].filter((one) => one.sum)} />
      <div className="gf-tools">
        {todo.length && wrong.length ? <SegmentedControl label={f.title} value={view} onValueChange={(next) => setTab(next as 'do')} options={[{ value: 'do', label: `${f.showDo} ${formatNumber(todo.length)}` }, { value: 'wrong', label: `${f.showWrong} ${formatNumber(wrong.length)}` }]} /> : null}
        {labels.length>0 && <Switch label={f.addLabels+' '+labels.map(l=>l.label).join(', ')} checked={!!confirmed.length} onCheckedChange={(yes:boolean)=>{approve(yes ? labels.map(l=>({...l,id:newId()})) : []);setTab(undefined)}} />}
        {ready && !now.gaps ? <Switch label={many(ready, f.fresh)} checked={fresh} onCheckedChange={(next: boolean) => { setFresh(next); setTab(undefined) }} /> : null}
      </div>
      {unread.length || now.codeless ? <p className="gf-rule">{[unread.length ? fill(f.unread, { n: unread.join(', ') }) : '', now.codeless ? many(now.codeless, f.codeless) : ''].filter(Boolean).join(' · ')}</p> : null}
      <ul className="gf-lines">{shown.slice(0, SHOWN).map((one) => <Told key={one.at} line={one} f={f} pick={now.gaps ? pick : undefined} />)}</ul>
      {shown.length > SHOWN ? <p className="gd-total">{fill(f.more, { n: formatNumber(shown.length - SHOWN) })}</p> : null}
      <footer className="gf-foot">{moved ? <em role="alert">{f.moved}</em> : null}<Button variant="outline" onClick={onOther}>{f.other}</Button><Button disabled={!todo.length} onClick={run}>{fill(f.go, { n: formatNumber(todo.length) })}</Button></footer>
    </>
  )
}
const badSays = (f: FileSaid, { why, field, said }: Bad) => fill(f[why], { f: field?.name ?? '', s: said ?? '' })
function Told({ line, f, pick }: { line: Line; f: FileSaid; pick?: (bad:Bad,label:string)=>void }) {
  const [all, setAll] = useState(false), few = all ? line.changes : line.changes.slice(0, FEW)
  return (
    <li data-does={line.does}>
      <Picture src={line.one?.pictures[0]} />
      <div className="gf-who"><b>{line.name || <span translate="no" className="notranslate">{line.code}</span>}</b><small>{line.name ? <><span translate="no" className="notranslate">{line.code}</span> · </> : ''}{fill(f.line, { n: line.at })}{line.does === 'make' ? <em>{f.make}</em> : null}</small></div>
      <div className="gf-what">{line.does === 'wrong' ? line.bad.map((bad, n) => <span key={n} data-bad="">{badSays(f, bad)}{pick && bad.why==='choice' && bad.field && nearChoice(bad.field,bad.said ?? '').map(o=><button key={o.id} type="button" onClick={()=>pick(bad,o.label)}>{fill(f.existing,{n:o.label})}</button>)}</span>) : few.map((one) => <span key={one.field.id}><small>{one.field.name}</small>{one.was && line.does !== 'make' ? <s>{one.was}</s> : null}<b>{one.now || f.none}</b></span>)}{line.does !== 'wrong' && line.changes.length > FEW && !all ? <button type="button" onClick={() => setAll(true)}>{fill(f.more, { n: line.changes.length - FEW })}</button> : null}</div>
    </li>
  )
}
/** The files before, the newest first. */
function Before({ f }: { f: FileSaid }) {
  const box = useBox(), hauls = useAll('haul'), { toast } = useToast(), [asked, setAsked] = useState<Haul>(), some = steps(hauls).slice(0, 20), plan = asked ? stepOf(box, asked).flatMap((one) => backOf(box, one)) : [], stays = plan.filter((one) => one.stays).length; if (!some.length) return null
  return (
    <Piece title={f.past}>
      <ul className="gf-past">{some.map((one) => <li key={one.id}><div><b>{one.file}</b><small>{[when(one.at), box.one('person', one.by)?.name, one.back ? many(stepOf(box, one).reduce((n, each) => n + (each.back?.n ?? 0), 0), f.wasBack) : many(linesIn(box, one), f.touched)].filter(Boolean).join(' · ')}</small></div>{!mayGoBack(one) ? null : <Button size="sm" variant="outline" onClick={() => setAsked(one)}>{f.back}</Button>}</li>)}</ul>
      <ConfirmDialog open={!!asked} onOpenChange={(next) => { if (!next) setAsked(undefined) }} title={fill(f.backTitle, { n: asked?.file ?? '' })} description={[many(plan.length - stays, f.backLine), stays ? many(stays, f.stays) : ''].filter(Boolean).join(' ')} confirmLabel={f.backGo} cancelLabel={f.cancel} onConfirm={() => { const n = takeBack(box, asked!.id); setAsked(undefined); toast({ type: 'success', title: many(n, f.backDone) }) }} />
    </Piece>
  )
}
