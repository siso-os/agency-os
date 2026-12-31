// origin: siso build. What a table's head and toolbar open: a field and its choices, filters, sorting, grouping, which fields show,
// a new view. Each writes the table itself, so everyone sees the same view.
import { Suspense, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, CalendarClock, CalendarDays, ChartColumn, ChevronLeft, ChevronRight, Eye, EyeOff, GalleryHorizontalEnd, GripVertical, Hourglass, KanbanSquare, ListFilter, Package, Palette, Plus, Rows3, SquarePen, Table2, Type, ArrowUpDown, X, ChartGantt, SlidersHorizontal } from 'lucide-react'
import { Select, Switch } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { newId, type Field, type FieldType, type Table, type Test, type View, type ViewKind } from '../base/model.ts'
import { TONE, TONES } from '../base/glyph.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { Change } from './fields.tsx'
import { FieldForm } from './field-form.tsx'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { useFolds } from './folds.ts'
import { late } from '../base/late.ts'
import { useTableWords } from './table-words.ts'
import { longs, whenOf, withHours } from './diary.ts'
import { stockOf } from '../stock/stock.ts'
import type { Empties } from './tasks-on.ts'
import { useNarrow, useSheet } from './use-hand.ts'
import { fieldsIn, groupsOf, isNumber, kindOf } from '../fields/api.ts'

const WhatMoves = late(() => import('../stock/set-up.tsx'))
export const VIEW_ICON: Record<ViewKind, typeof Type> = { grid: Table2, board: KanbanSquare, calendar: CalendarDays, diary: CalendarClock, gallery: GalleryHorizontalEnd, timeline: ChartGantt, form: SquarePen, chart: ChartColumn, shelf: Package }
export const VIEWS: ViewKind[] = ['grid', 'board', 'calendar', 'diary', 'gallery', 'timeline', 'chart', 'form', 'shelf']

export const setView = (box: ReturnType<typeof useBox>, table: Table, view: View, part: Partial<View>) => box.patch('table', table.id, { views: (box.one('table', table.id) ?? table).views.map((one) => (one.id === view.id ? { ...one, ...part } : one)) })

const TESTS: Partial<Record<FieldType, Test['is'][]>> = { date: ['soon', 'late', 'over', 'under', 'empty', 'filled'], person: ['mine', 'team', 'is', 'not', 'empty', 'filled'], choice: ['is', 'not', 'empty', 'filled'], choices: ['is', 'not', 'empty', 'filled'], check: ['filled', 'empty'], link: ['is', 'has', 'empty', 'filled'] }
/** What can be asked about a field, the likeliest first. */
export const testsOf = (box: ReturnType<typeof useBox>, table: Table, field: Field): Test['is'][] => field.id === table.stock?.field ? ['short', 'over', 'under', 'empty', 'filled'] : TESTS[field.type === 'sum' && kindOf(box, table, field) === 'day' ? 'date' : field.type] ?? ((field.type === 'sum' ? kindOf(box, table, field) === 'figure' : isNumber(field.type)) ? ['over', 'under', 'is', 'empty', 'filled'] : ['has', 'is', 'not', 'empty', 'filled'])
/** Tests that need no value beside them. */
export const BARE: Test['is'][] = ['empty', 'filled', 'mine', 'team', 'soon', 'late', 'short']
export const testSaid = (t: ReturnType<typeof useTableWords>, field: Field | undefined, is: Test['is']) => (field?.type === 'date' && is === 'over' ? t.after : field?.type === 'date' && is === 'under' ? t.before : t[is])
const Filters = ({ table, view }: { table: Table; view: View }) => { const box = useBox(); return <Tests table={table} tests={view.tests} any={view.any} onChange={(part) => setView(box, table, view, part)} /> }
/** What a row must be, test by test. `left` are tests that make no sense where this stands. */
export function Tests({ table, tests, any, left = [], onChange }: { table: Table; tests: Test[]; any?: boolean; left?: Test['is'][]; onChange: (part: { tests?: Test[]; any?: boolean }) => void }) {
  const box = useBox(), t = useTableWords(), set = (next: Test[]) => onChange({ tests: next }), swap = (at: number, part: Partial<Test>) => set(tests.map((one, n) => (n === at ? { ...one, ...part } : one)))
  return (
    <div className="ws-tests">
      {tests.length > 1 ? <div className="ws-two"><button type="button" aria-pressed={!any} onClick={() => onChange({ any: false })}>{t.every}</button><button type="button" aria-pressed={!!any} onClick={() => onChange({ any: true })}>{t.any}</button></div> : null}
      {tests.map((test, at) => { const field = table.fields.find((one) => one.id === test.field) ?? table.fields[0]!, many = field.type === 'choice' || field.type === 'choices' || field.type === 'person'; return (
        <div key={at} className="ws-test">
          <Select className="ws-box" aria-label={t.fields} value={field.id} onChange={(event) => { const next = table.fields.find((one) => one.id === event.target.value)!; swap(at, { field: next.id, is: testsOf(box, table, next)[0]!, value: undefined }) }}>{table.fields.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select>
          <Select className="ws-box" aria-label={t.filter} value={test.is} onChange={(event) => swap(at, { is: event.target.value as Test['is'], value: undefined })}>{testsOf(box, table, field).filter((one) => !left.includes(one)).map((one) => <option key={one} value={one}>{testSaid(t, field, one)}</option>)}</Select>
          {BARE.includes(test.is) ? null : <span className="ws-box ws-test-value"><Change table={table} row={{ id: 'test', table: table.id, order: 0, by: '', at: 0, made: 0, values: { [field.id]: many && Array.isArray(test.value) && field.type !== 'choices' ? test.value[0] : test.value } }} field={field.type === 'sum' || field.type === 'live' ? { ...field, type: 'number' } : field} onChange={(value) => swap(at, { value })} /></span>}
          <button type="button" aria-label={t.drop} onClick={() => set(tests.filter((_, n) => n !== at))}><X aria-hidden="true" /></button>
        </div>) })}
      <button type="button" className="ws-quiet" onClick={() => { const field = table.fields.find((one) => one.type === 'choice') ?? table.fields[0]!; set([...tests, { field: field.id, is: testsOf(box, table, field)[0]! }]) }}><Plus aria-hidden="true" />{t.addFilter}</button>
    </div>
  )
}
function Sorts({ table, view }: { table: Table; view: View }) {
  const box = useBox(), t = useTableWords(), set = (sort: View['sort']) => setView(box, table, view, { sort })
  return (
    <div className="ws-tests">
      {view.sort.map((one, at) => <div key={one.field} className="ws-test"><Select className="ws-box" aria-label={t.sort} value={one.field} onChange={(event) => set(view.sort.map((other, n) => (n === at ? { ...other, field: event.target.value } : other)))}>{table.fields.map((field) => <option key={field.id} value={field.id}>{field.name}</option>)}</Select><button type="button" className="ws-quiet" onClick={() => set(view.sort.map((other, n) => (n === at ? { ...other, down: !other.down } : other)))}>{one.down ? <ArrowDown aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}{one.down ? t.down : t.up}</button><button type="button" aria-label={t.drop} onClick={() => set(view.sort.filter((_, n) => n !== at))}><X aria-hidden="true" /></button></div>)}
      {view.sort.length ? <Switch label={t.emptyFirst} checked={view.sort.every((one) => one.empty === 'first')} onCheckedChange={(on: boolean) => set(view.sort.map((one) => ({ ...one, empty: on ? 'first' : undefined })))} /> : null}
      <button type="button" className="ws-quiet" onClick={() => { const next = table.fields.find((field) => !view.sort.some((one) => one.field === field.id)); if (next) set([...view.sort, { field: next.id }]) }}><Plus aria-hidden="true" />{t.addSort}</button>
    </div>
  )
}
export const groupable = (table: Table) => table.fields.filter((one) => ['choice', 'choices', 'person', 'link', 'check'].includes(one.type))
/** A grid can stand in groups by nearly anything: by month, by a word that comes back, by a figure. */
const nestable = (table: Table) => table.fields.filter((one) => !['long', 'picture', 'file', 'url', 'email', 'phone', 'live'].includes(one.type))
/** Groups, up to three deep: customers, their projects, the state of each. */
function Levels({ table, view }: { table: Table; view: View }) {
  const box = useBox(), t = useTableWords(), rows = useAll('row'), [, fold] = useFolds(view.id), deep = [view.group, ...(view.within ?? [])].filter((one) => one !== undefined && table.fields.some((field) => field.id === one)) as string[], some = nestable(table), free = some.filter((one) => !deep.includes(one.id))
  const set = (next: string[]) => { fold([]); setView(box, table, view, { group: next[0], within: next.length > 1 ? next.slice(1) : undefined }) }
  return (
    <div className="ws-tests">
      {deep.map((id, at) => <div key={id} className="ws-test ws-level" style={{ paddingInlineStart: at * 18 }}><Select className="ws-box" aria-label={at ? t.then : t.group} value={id} onChange={(event) => set(deep.map((one, n) => (n === at ? event.target.value : one)))}>{some.filter((one) => one.id === id || !deep.includes(one.id)).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select><button type="button" aria-label={t.drop} onClick={() => set(deep.filter((_, n) => n !== at))}><X aria-hidden="true" /></button></div>)}
      {deep.length ? <div className="ws-level-do">{deep.length < 3 && free.length ? <button type="button" className="ws-quiet" onClick={() => set([...deep, (free.find((one) => groupable(table).includes(one)) ?? free[0]!).id])}><Plus aria-hidden="true" />{t.then}</button> : null}<button type="button" className="ws-quiet" onClick={() => fold(groupsOf(box, table, table.fields.find((one) => one.id === deep[0]), rows.filter((one) => one.table === table.id && !one.bin), '', false).map((one) => `/${one.id}`))}>{t.foldAll}</button><button type="button" className="ws-quiet" onClick={() => fold([])}>{t.openAll}</button></div>
        : <PickList label={t.group} find={false} items={some.map((one) => { const Icon = FIELD_ICON[one.type]; return { id: one.id, label: one.name, mark: <Icon aria-hidden="true" /> } })} onPick={(id) => set([id])} />}
    </div>
  )
}
const HEIGHTS = ['low', 'normal', 'high', 'tall'] as const
/** How the grid looks: how tall, what stays in sight, and which rows take a colour. */
function Looks({ table, view }: { table: Table; view: View }) {
  const box = useBox(), t = useTableWords(), set = (part: Partial<View>) => setView(box, table, view, part), tints = view.tints ?? [], most = Math.min(5, table.fields.length)
  return (
    <div className="ws-show-as">
      <div className="ws-line">{t.rows}<div className="ws-two">{HEIGHTS.map((one, n) => <button key={one} type="button" aria-pressed={(view.tall ?? 'normal') === one} aria-label={t[one]} title={t[one]} onClick={() => set({ tall: one === 'normal' ? undefined : one })}><i className="ws-rows-high" data-n={n} /></button>)}</div></div>
      <div className="ws-line">{t.stay}<div className="ws-two">{Array.from({ length: most }, (_, n) => <button key={n} type="button" aria-pressed={(view.frozen ?? 1) === n + 1} onClick={() => set({ frozen: n ? n + 1 : undefined })}>{n + 1}</button>)}</div></div>
      <h3>{t.colours}</h3>
      {tints.map((tint) => <section key={tint.id}><header><span className="ws-dyes" role="radiogroup" aria-label={t.colours}>{TONES.filter((one) => one !== 'neutral').map((tone) => <button key={tone} type="button" role="radio" aria-checked={tint.tone === tone} aria-label={tone} style={TONE[tone]} onClick={() => set({ tints: tints.map((one) => (one.id === tint.id ? { ...one, tone } : one)) })} />)}</span><button type="button" className="ws-quiet" aria-label={t.drop} onClick={() => set({ tints: tints.filter((one) => one.id !== tint.id) })}><X aria-hidden="true" /></button></header><Tests table={table} tests={tint.tests} any={tint.any} onChange={(part) => set({ tints: tints.map((one) => (one.id === tint.id ? { ...one, ...part } : one)) })} /></section>)}
      <button type="button" className="ws-quiet" onClick={() => { const field = table.fields.find((one) => one.type === 'date' && one.due) ?? table.fields.find((one) => one.type === 'choice') ?? table.fields[0]!, is = testsOf(box, table, field)[field.type === 'date' ? 1 : 0]!; set({ tints: [...tints, { id: newId(), tone: (['crit', 'warn', 'ok', 'info', 'action'] as const)[tints.length % 5]!, tests: [{ field: field.id, is }] }] }) }}><Plus aria-hidden="true" />{t.addColour}</button>
    </div>
  )
}
/** Every field with a switch: on it shows in this view. Drag one to stand it elsewhere. */
function Shown({ table, view, empties }: { table: Table; view: View; empties?: Empties }) {
  const box = useBox(), t = useTableWords(), [held, setHeld] = useState<string | null>(null), [edit, setEdit] = useState<string | null>(null), order = fieldsIn(table, { ...view, hidden: [] })
  if (edit) return <FieldForm table={table} field={table.fields.find((one) => one.id === edit)} onDone={() => setEdit(null)} />
  const drop = (at: string) => { if (held && held !== at) { const ids = order.map((one) => one.id).filter((id) => id !== held); ids.splice(ids.indexOf(at), 0, held); setView(box, table, view, { order: [table.fields[0]!.id, ...ids.filter((id) => id !== table.fields[0]!.id)] }) } setHeld(null) }
  return <div className="ws-cols-shown">{order.map((field, index) => { const Icon = FIELD_ICON[field.type]; return <div key={field.id} draggable={index > 0} onDragStart={(event) => { event.dataTransfer.setData('text/plain', field.id); event.dataTransfer.effectAllowed = 'move'; setHeld(field.id) }} onDragOver={(event) => event.preventDefault()} onDrop={() => drop(field.id)} data-held={held === field.id || undefined}>{index ? <GripVertical aria-hidden="true" /> : <i />}<button type="button" onClick={() => setEdit(field.id)}><Icon aria-hidden="true" />{field.name}{empties?.bare.has(field.id) ? <small className="ws-col-bare">{t.empties}</small> : null}</button>{index ? <Switch checked={!view.hidden.includes(field.id)} hideLabel label={field.name} onCheckedChange={(on: boolean) => setView(box, table, view, { hidden: on ? view.hidden.filter((id) => id !== field.id) : [...view.hidden, field.id] })} /> : null}</div> })}<button type="button" className="ws-quiet" onClick={() => setEdit('new')}><Plus aria-hidden="true" />{t.add}</button></div>
}

/** One of the things that can be set about a view, and the panel it is set in. */
interface Tool { id: string; label: string; Icon: typeof Type; on?: number | string; wide?: boolean; panel: (close: () => void) => ReactNode }
function toolsOf(box: ReturnType<typeof useBox>, t: ReturnType<typeof useTableWords>, table: Table, view: View, empties?: Empties): Tool[] {
  const { kind } = view, named = (id: string | undefined) => table.fields.find((one) => one.id === id)?.name, marked = (one: Field) => { const Icon = FIELD_ICON[one.type]; return { id: one.id, label: one.name, mark: <Icon aria-hidden="true" /> } }
  return [
    { id: 'filter', label: t.filter, Icon: ListFilter, on: view.tests.length || undefined, wide: true, panel: () => <Filters table={table} view={view} /> },
    ...(['form', 'chart', 'diary', 'calendar', 'shelf'].includes(kind) ? [] : [{ id: 'sort', label: t.sort, Icon: ArrowUpDown, on: view.sort.length || undefined, wide: true, panel: () => <Sorts table={table} view={view} /> }]),
    ...(kind === 'grid' ? [{ id: 'group', label: t.group, Icon: Rows3, on: view.group ? [view.group, ...(view.within ?? [])].filter((id) => table.fields.some((one) => one.id === id)).length || undefined : undefined, wide: !!view.group, panel: () => <Levels table={table} view={view} /> }]
      : ['board', 'timeline', 'chart', 'diary'].includes(kind) ? [{ id: 'group', label: t.group, Icon: Rows3, on: named(view.group), panel: (close: () => void) => <PickList label={t.group} find={false} chosen={[view.group ?? '']} items={[...(kind === 'board' ? [] : [{ id: '', label: t.none }]), ...groupable(table).map(marked)]} onPick={(id) => { setView(box, table, view, { group: id || undefined }); close() }} /> }] : []),
    ...(kind === 'diary' ? [{ id: 'lasts', label: t.lasts, Icon: Hourglass, on: named(view.until), panel: (close: () => void) => <PickList label={t.lasts} find={false} chosen={[view.until ?? '']} items={[{ id: '', label: t.usual }, ...longs(table, view).map(marked)]} onPick={(id) => { setView(box, table, view, { until: id || undefined }); close() }} /> }] : []),
    ...(kind === 'shelf' ? stockOf(table) ? [{ id: 'moves', label: t.moves, Icon: ArrowUpDown, on: table.stock!.moves.length || undefined, wide: true, panel: (close: () => void) => <Suspense fallback={null}><WhatMoves table={table} onStop={close} /></Suspense> }] : [] : [{ id: 'fields', label: t.fields, Icon: SlidersHorizontal, wide: true, panel: () => <Shown table={table} view={view} empties={empties} /> }]),
    ...(kind === 'grid' ? [{ id: 'look', label: t.look, Icon: Palette, on: view.tints?.length || undefined, wide: true, panel: () => <Looks table={table} view={view} /> }] : []),
  ]
}
export function Tools({ table, view, empties }: { table: Table; view: View; /** Columns that step aside while nothing is in them. */ empties?: Empties }) {
  const box = useBox(), t = useTableWords(), narrow = useNarrow(), tools = toolsOf(box, t, table, view, empties)
  if (narrow) return <InOne table={table} view={view} tools={tools} empties={empties} />
  return <div className="ws-tools">{empties?.bare.size ? <button type="button" className="ws-tool" aria-pressed={empties.open} title={empties.open ? undefined : t.showEmpty} onClick={() => empties.turn(!empties.open)}>{empties.open ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}<span>{empties.open ? t.hideEmpty : `${empties.bare.size} ${t.empties}`}</span></button> : null}{tools.map(({ id, label, Icon, on, wide, panel }) => <Pop key={id} label={label} align="end" className={wide ? 'ws-pop-wide' : undefined} trigger={<button type="button" className="ws-tool" data-on={on ? '' : undefined}><Icon aria-hidden="true" /><span>{label}</span>{on ? <b>{on}</b> : null}</button>}>{panel}</Pop>)}</div>
}
/** On a phone they are one button at the end of the views, and a sheet that turns to the one that was pressed. */
function InOne({ table, view, tools, empties }: { table: Table; view: View; tools: Tool[]; empties?: Empties }) {
  const t = useTableWords(), [at, setAt] = useState<string>(), [sheet, setSheet] = useSheet(table.id), now = tools.find((one) => one.id === at), many = tools.filter((one) => one.on && one.id !== 'moves').length
  if (!tools.length) return null
  return (
    <Pop label={t.set} align="end" className="ws-set" onOpen={(on) => { if (!on) setAt(undefined) }} trigger={<button type="button" className="ws-set-at" aria-label={t.set} title={t.set} data-on={many || undefined}><SlidersHorizontal aria-hidden="true" />{many ? <b>{many}</b> : null}</button>}>
      {(close) => (now ? <><button type="button" className="ws-set-back" onClick={() => setAt(undefined)}><ChevronLeft aria-hidden="true" />{now.label}</button>{now.panel(close)}</> : <>
        <ul>{tools.map(({ id, label, Icon, on }) => <li key={id}><button type="button" onClick={() => setAt(id)}><Icon aria-hidden="true" /><span>{label}</span>{on ? <b>{on}</b> : null}<ChevronRight aria-hidden="true" /></button></li>)}</ul>
        {view.kind === 'grid' ? <Switch label={t.sheet} checked={sheet} onCheckedChange={(on: boolean) => { setSheet(on); close() }} /> : null}
        {view.kind === 'grid' && sheet && empties?.bare.size ? <Switch label={t.showEmpty} checked={empties.open} onCheckedChange={(on: boolean) => { empties.turn(on); close() }} /> : null}
      </>)}
    </Pop>
  )
}
/** The kinds a new view can have, each with its picture. */
export function ViewKinds({ table, onMade }: { table: Table; onMade: (id: string) => void }) {
  const box = useBox(), t = useTableWords(), [own, setOwn] = useState(false), has = (types: FieldType[]) => table.fields.find((one) => types.includes(one.type))
  const make = (kind: ViewKind) => { const dates = table.fields.filter((one) => one.type === 'date'), view: View = { id: newId(), name: t[kind], kind, tests: [], sort: [], hidden: [], ...(own ? { own: box.me } : {}), ...(kind === 'board' || kind === 'chart' ? { group: has(['choice'])?.id ?? has(['person', 'choices'])?.id } : {}), ...(kind === 'calendar' ? { date: dates.at(-1)?.id } : {}), ...(kind === 'diary' ? { date: whenOf(table, {} as View)?.id, group: has(['person'])?.id, until: table.fields.find((one) => ['number', 'sum'].includes(one.type) && /min|long|length|duration|phút|thời lượng/i.test(one.name))?.id } : {}), ...(kind === 'timeline' ? { date: dates[0]?.id, until: dates[1]?.id } : {}), ...(kind === 'chart' ? { figure: has(['money', 'number'])?.id } : {}) }; if (kind === 'shelf') { void import('../stock/shelf.ts').then(({ becomeShelf }) => { box.together(() => { if (!table.stock) becomeShelf(box, table, t.inStock, t.orderAt); box.patch('table', table.id, { views: [...(box.one('table', table.id) ?? table).views, view] }) }); setOwn(false); onMade(view.id) }); return } box.patch('table', table.id, { ...(kind === 'diary' ? { fields: withHours(table, view.date) } : {}), views: [...(box.one('table', table.id) ?? table).views, view] }); setOwn(false); onMade(view.id) }
  return <div className="ws-kinds" data-views="">{VIEWS.map((kind) => { const Icon = VIEW_ICON[kind], lacks = (kind === 'board' && !groupable(table).length) || (['calendar', 'timeline', 'diary'].includes(kind) && !has(['date'])); return <button key={kind} type="button" disabled={lacks} onClick={() => { make(kind) }}><Icon aria-hidden="true" />{t[kind]}</button> })}<div className="ws-just-me"><Switch label={t.own} checked={own} onCheckedChange={(on: boolean) => setOwn(on)} /></div></div>
}
export function NewView({ table, onMade }: { table: Table; onMade: (id: string) => void }) {
  const t = useTableWords()
  return <Pop label={t.view} trigger={<button type="button" className="ws-view-add" aria-label={t.view} title={t.view}><Plus aria-hidden="true" /></button>}>{(close) => <ViewKinds table={table} onMade={(id) => { close(); onMade(id) }} />}</Pop>
}
