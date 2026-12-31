// origin: siso build. One row as a whole page: its name, its fields, room to write, the rows elsewhere that point at it, and what
// people said. The arrows go to the row before and after in the list it was opened from (shown.ts), and so do J and K.
import { Suspense, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Clock, ChevronDown, ChevronUp, Copy, Ellipsis, Hourglass, Image as Picture, Layers, Plus, QrCode, Repeat as Again, Trash2, Undo2, UserX } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, SkeletonText } from '@siso-blocks/bos/ui'
import { Stage } from '@siso-blocks/bos/stage'
import { modelAt } from '../till/goods.ts'
import { useHas } from '../modules.tsx'
import { TaskSource } from '../talk/api.ts'
import { late } from '../base/late.ts'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import { WhoDid } from '../agents/who-did.tsx'
import { newId, type Field, type Row, type Table } from '../base/model.ts'
import { Glyph, TONE } from '../base/glyph.tsx'
import { hrefOf, rowName } from '../base/links.ts'
import { CopyLink } from '../base/copy-link.tsx'
import { NotHere } from '../base/nothing.tsx'
import { EditName, Ground, PickGround } from '../base/parts.tsx'
import type { SafeSaveStatus } from '../base/safe-save.ts'
import { SaveState } from '../base/save-state.tsx'
import { Pop } from '../base/pop.tsx'
import { count, go, to, when, words } from '../base/words.ts'
import { ComesBack, NotBefore, sayAgain, useComes } from './comes.tsx'
import { Remarks } from '../docs/remarks.tsx'
import { Change, Value } from './fields.tsx'
import { ProjectUpdate } from './project-update.tsx'
import { RowDependencies } from './timeline.tsx'
import { Past } from './past.tsx'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { byBatch as keepByBatch } from '../stock/goods.ts'
import { stockOf } from '../stock/stock.ts'
import { EraseDialog, holdsPeople, useEraseWords, useMayErase } from '../people/erase.tsx'
import { Held } from '../yes/parts.tsx'
import { useKeys } from '../base/keys.ts'
import { swap } from '../base/turn.ts'
import { useStood } from './shown.ts'
import { dayKey, doneOf, empty, list, makeRow, optionOf, setValue } from '../fields/api.ts'

const Editor = late(() => import('../docs/editor.tsx')), Trail = late(() => import('../stock/trail.tsx'))
const useT = words(
  { card: 'Time card', gone: 'This row is not here', back: 'Back to', before: 'The one before', after: 'The one after', more: 'More', copy: 'Make a copy', label: 'Print a label', byBatch: 'Keep it by batch', copyOf: 'Copy of', bin: 'Throw away', thrown: 'This is thrown away.', put: 'Put it back', name: 'Name', cover: 'Picture', untitled: 'Untitled', changed: 'changed', of: 'of', open: 'Every field', add: 'New', again: 'Comes back', once: 'No', parts: 'Parts' },
  { card: 'Thẻ giờ', gone: 'Không có dòng này', back: 'Về', before: 'Dòng trước', after: 'Dòng sau', more: 'Thêm', copy: 'Tạo bản sao', label: 'In nhãn', byBatch: 'Theo dõi theo lô', copyOf: 'Bản sao của', bin: 'Bỏ vào thùng rác', thrown: 'Dòng này đang ở thùng rác.', put: 'Khôi phục', name: 'Tên', cover: 'Ảnh', untitled: 'Chưa đặt tên', changed: 'sửa', of: 'trên', open: 'Tất cả trường', add: 'Thêm', again: 'Lặp lại', once: 'Không', parts: 'Việc nhỏ' },
)
export function RecordPage({ table, id, day }: { table: Table; id: string; /** The field that says when a row is due. */ day?: Field }) {
  const row = useOne('row', id), t = useT()
  if (!row) return <NotHere title={t.gone} back={['tables', table.id]} backLabel={`${t.back} ${table.name}`} />
  return <Record day={day} key={id} table={table} row={row} />
}
/** Which arrow brought us to this row. */
let pressed: 'prev' | 'next' | undefined
function Record({ day, table, row }: { day?: Field; table: Table; row: Row }) {
  const box = useBox(), t = useT(), all = useAll('row'), people = usePeople(), [quote, setQuote] = useState(''), [erasing, setErasing] = useState(false), mayErase = useMayErase() && holdsPeople(table), e = useEraseWords()
  const [saveState, setSaveState] = useState<SafeSaveStatus>({ state: 'saved' }), retrySave = useRef<(() => void) | null>(null)
  const canWriteRow = useCallback(() => !box.still && !!box.one('row', row.id), [box, row.id])
  const has = useHas()
  const model = modelAt(table, row.values)
  const first = table.fields[0]!, stood = useStood(box, table, row, all), by = people.get(row.by), mark = table.fields.find((one) => one.type === 'choice'), choice = optionOf(mark, mark && row.values[mark.id]), picture = table.fields.find((one) => one.type === 'picture'), cover = picture ? String(row.values[picture.id] ?? '') : ''
  const pointing = useAll('table').flatMap((other) => other.fields.filter((field) => field.type === 'link' && field.to === table.id).map((field) => ({ other, field, rows: all.filter((one) => one.table === other.id && !one.bin && list(one.values[field.id]).includes(row.id)) })))
  const arrows = useRef<HTMLSpanElement>(null), step = (id: string | undefined, by?: 'prev' | 'next') => { if (!id) return; pressed = by; swap(to('tables', table.id, 'row', id)) }
  const arrow = (id: string | undefined, by: 'prev' | 'next', name: string, key: string, icon: ReactNode) => <button type="button" data-step={by} aria-label={id ? `${name}: ${rowName(box, id) || t.untitled}` : name} title={id ? rowName(box, id) || t.untitled : undefined} aria-keyshortcuts={key} disabled={!id} onClick={() => step(id, by)}>{icon}</button>
  useKeys({ j: () => step(stood.next), k: () => step(stood.prev) })
  // The arrow that was pressed is another button on the next row's page: the hand stays on it, or on the other one at the end of the list.
  useLayoutEffect(() => { const by = pressed; pressed = undefined; if (by) (arrows.current?.querySelector<HTMLElement>(`[data-step=${by}]:enabled`) ?? arrows.current?.querySelector<HTMLElement>('[data-step]:enabled'))?.focus({ preventScroll: true }) }, [])
  const { lang } = useHouse(), c = useComes(), due = doneOf(table) && day, from = row.again?.start ?? ((due && String(row.values[due.id] ?? '').slice(0, 10)) || dayKey(Date.now()))
  return (
    <div className="ws-record" style={choice ? TONE[choice.tone] : undefined}>
      <div className="ws-rise ws-doc-scroll">
        <div className="ws-record-bar"><a data-up="" href={stood.href}><ArrowLeft aria-hidden="true" /><Glyph icon={table.icon} size={16} />{table.name}</a><span ref={arrows}>
          {doneOf(table) && !row.bin && has('time') ? <button type="button" aria-label={t.card} title={t.card} onClick={() => go('time', 'task', row.id)}><Clock aria-hidden="true" /></button> : null}
          {stood.at >= 0 ? <small><b>{stood.view.name}</b> {stood.at + 1} {t.of} {stood.many}</small> : null}
          {arrow(stood.prev, 'prev', t.before, 'K', <ChevronUp aria-hidden="true" />)}{arrow(stood.next, 'next', t.after, 'J', <ChevronDown aria-hidden="true" />)}
          <DropdownMenu><DropdownMenuTrigger aria-label={t.more}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="ws-menu"><CopyLink href={hrefOf(box, { of: 'row', id: row.id })} /><DropdownMenuItem onClick={() => { const copy = box.put('row', { ...row, id: newId(), order: row.order + .5, made: Date.now(), at: Date.now(), by: box.me, slips: undefined, coming: undefined, lots: undefined, done: undefined, values: { ...row.values, ...(table.stock ? { [table.stock.field]: undefined } : {}), [first.id]: `${t.copyOf} ${rowName(box, row.id)}` } }); go('tables', table.id, 'row', copy.id) }}><Copy />{t.copy}</DropdownMenuItem><DropdownMenuItem onClick={() => go('print', 'labels', table.id, row.id)}><QrCode />{t.label}</DropdownMenuItem>{stockOf(table) && !row.lots ? <DropdownMenuItem onClick={() => keepByBatch(box, row.id)}><Layers />{t.byBatch}</DropdownMenuItem> : null}<DropdownMenuItem variant="destructive" onClick={() => { box.patch('row', row.id, { bin: Date.now() }); go('tables', table.id) }}><Trash2 />{t.bin}</DropdownMenuItem>{mayErase ? <DropdownMenuItem variant="destructive" onClick={() => setErasing(true)}><UserX />{e.erase}</DropdownMenuItem> : null}</DropdownMenuContent></DropdownMenu></span></div>
        {mayErase ? <EraseDialog of="row" id={row.id} name={rowName(box, row.id) || t.untitled} open={erasing} onOpen={setErasing} onDone={() => go('tables', table.id)} /> : null}
        <div className="ws-cover" data-low={cover && !model ? '' : undefined} data-bare={cover || model ? undefined : ''} data-solid={model ? '' : undefined}>{model ? <Stage key={model} src={model} alt={rowName(box, row.id)} width={260} still={cover ? <Ground cover={cover} /> : <Glyph icon={table.icon} size={64} />} /> : cover ? <Ground cover={cover} deep /> : null}{picture ? <div className="ws-cover-do"><Pop label={t.cover} align="end" className="ws-pop-grounds" trigger={<button type="button"><Picture aria-hidden="true" />{t.cover}</button>}>{(close) => <PickGround value={cover} onPick={(next) => { setValue(box, row, picture.id, next); close() }} />}</Pop></div> : null}</div>
        <div className="ws-record-in">
          <Suspense fallback={<article><SkeletonText lines={5} /></article>}>
            <article>
              {row.bin ? <p className="ws-band"><Trash2 aria-hidden="true" />{t.thrown}<button type="button" onClick={() => box.patch('row', row.id, { bin: undefined })}><Undo2 aria-hidden="true" />{t.put}</button></p> : null}
              <h1>{first.type === 'sum' ? rowName(box, row.id) || t.untitled : <EditName value={String(row.values[first.id] ?? '')} placeholder={t.untitled} label={t.name} first={!row.values[first.id] && row.by === box.me && Date.now() - row.made < 4_000} onChange={(name) => setValue(box, row, first.id, name)} />}</h1>
              <p className="ws-doc-by">{by ? <span><Who person={by} size={20} />{by.name} {t.changed} {when(row.at)}</span> : null}<SaveState status={saveState} onRetry={() => retrySave.current?.()} /></p>
              {table.id === 'projects' ? <Suspense fallback={<SkeletonText lines={2} />}><ProjectUpdate row={row} /></Suspense> : null}
              {row.fromMessage ? <TaskSource link={row.fromMessage} /> : null}
              <Held of="row" id={row.id} />
              {stockOf(table) ? <Trail table={table} row={row} /> : null}
              <dl className="ws-facts">{table.fields.slice(1).filter((field) => field !== picture).map((field) => { const Icon = FIELD_ICON[field.type]; return <div key={field.id} data-type={field.type}><dt><Icon aria-hidden="true" />{field.name}</dt><dd><Change table={table} row={row} field={field} /></dd></div> })}{due ? <div><dt><Again aria-hidden="true" />{t.again}</dt><dd><ComesBack row={row} first={from} trigger={<button type="button" className="ws-field" data-quiet={!row.again || undefined}>{row.again ? sayAgain(row.again, lang ?? 'en') : t.once}</button>} /></dd></div> : null}{due ? <div><dt><Hourglass aria-hidden="true" />{c.notBefore}</dt><dd><NotBefore row={row} bare /></dd></div> : null}</dl>
              <RowDependencies table={table} row={row} />
              <Editor of="row" id={row.id} body={row.body ?? []} canWrite={canWriteRow} onSaveState={setSaveState} onRetry={(fn) => { retrySave.current = fn }} onRemark={setQuote} />
              {pointing.map(({ other, field, rows }) => <section key={`${other.id}${field.id}`} className="ws-pointing"><h2><Glyph icon={other.icon} size={16} />{other.id === table.id ? (field.name && doneOf(table) ? t.parts : field.name) : other.name}<small>{count(rows.length, '|')}</small><button type="button" className="ws-quiet" onClick={() => makeRow(box, other, { [field.id]: [row.id] })}><Plus aria-hidden="true" />{t.add}</button></h2>
                {rows.length ? <ul>{rows.slice(0, 30).map((one) => <li key={one.id}><a href={to('tables', other.id, 'row', one.id)}>{rowName(box, one.id) || t.untitled}</a>{other.fields.slice(1).filter((facts) => facts.id !== field.id && facts.type !== 'long' && !empty(one.values[facts.id])).slice(0, 3).map((facts) => <Value key={facts.id} table={other} row={one} field={facts} />)}</li>)}</ul> : null}</section>)}
              <WhoDid of="row" id={row.id} />
              <Past table={table} row={row} />
            </article>
            <Suspense fallback={<SkeletonText lines={2} />}><RowRemarks id={row.id} quote={quote} onQuote={setQuote} /></Suspense>
          </Suspense>
        </div>
      </div>
    </div>
  )
}

function RowRemarks({ id, quote, onQuote }: { id: string; quote: string; onQuote: (next: string) => void }) {
  const remarks = useAll('remark').filter(one => one.on.of === 'row' && one.on.id === id && one.health === undefined)
  return <Remarks on={{ of: 'row', id }} remarks={remarks} quote={quote} onQuote={onQuote} />
}
