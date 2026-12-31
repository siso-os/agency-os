// origin: siso build. The grid. Arrows walk, typing writes over, Enter opens a cell, Shift with the arrows or the mouse marks a
// block, the clipboard carries it to and from any spreadsheet, and its corner pulls it further. Only the rows in view are drawn.
import { memo, useId, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { useNextFrame, useSized } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import type { Field, Row, Table, View } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { Faces, Tag } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { count, to, words } from '../base/words.ts'
import { usePaste } from './paste.tsx'
import { pull, type Spread } from './carry.ts'
import { Chosen } from './chosen.tsx'
import { useGoWith, useOn, useWithOn } from '../live/live.ts'
import { useMarks } from '../live/marks.tsx'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { FieldForm } from './field-form.tsx'
import { usePreview } from './preview.tsx'
import { useFolds } from './folds.ts'
import { setView } from './menus.tsx'
import { GridRow, type Columns } from './row.tsx'
import { OURS, pasted, toTable, toWords, type Cells } from './sheet.ts'
import { useDrag, useSteady } from './use-grid.ts'
import type { TasksOn } from './tasks-on.ts'
import { empty, fieldsIn, figureWords, fixed, groupsOf, isNumber, kindOf, makeRow, num, read, readAs, say, setMany, setValue, startOf, tintOf, type Group } from '../fields/values.ts'

const useT = words(
  { open: 'Open', add: 'New', addField: 'Add a field', none: 'Nothing chosen', all: 'Choose every row', one: 'Choose', sum: 'Sum', average: 'Average', width: 'Drag to change the width', column: 'Choose the column', change: 'Change the field', cells: 'cells', earned: 'of', blank: 'empty' },
  { open: 'Mở', add: 'Thêm', addField: 'Thêm trường', none: 'Chưa chọn', all: 'Chọn tất cả', one: 'Chọn', sum: 'Tổng', average: 'Trung bình', width: 'Kéo để đổi độ rộng', column: 'Chọn cả cột', change: 'Sửa trường', cells: 'ô', earned: 'của', blank: 'ô trống' },
)
type T = ReturnType<typeof useT>
const WIDE: Partial<Record<Field['type'], number>> = { text: 210, long: 260, number: 110, money: 130, percent: 150, date: 124, choice: 148, choices: 190, person: 168, check: 80, link: 200, rating: 124, file: 180, sum: 130, live: 168 }, TALL = { low: 32, normal: 40, high: 64, tall: 104 }, HEAD = 46, AHEAD = 8
type Line = { top: number; tall: number } & ({ kind: 'group'; id: string; deep: number; group: Group; field: Field } | { kind: 'row'; row: Row; key: string; at: number } | { kind: 'add'; id: string; deep: number; start: Record<string, unknown> })
interface At { row: number; field: number }
interface Choice { at: At; from: At }
const spread = ({ at, from }: Choice): Spread => ({ top: Math.min(at.row, from.row), end: Math.max(at.row, from.row), left: Math.min(at.field, from.field), right: Math.max(at.field, from.field) })
/** The first line that ends below a height. */
const lineAt = (lines: Line[], top: number) => { let a = 0, z = lines.length; while (a < z) { const mid = (a + z) >> 1; if (lines[mid]!.top + lines[mid]!.tall > top) z = mid; else a = mid + 1 } return a }

/** Groups, and groups inside them, laid out one under the other. What is folded keeps its line and its sums. */
function linesOf(box: ReturnType<typeof useBox>, table: Table, view: View, rows: Row[], shut: ReadonlySet<string>, none: string, tall: number) {
  const lines: Line[] = [], order: Row[] = [], fields = [view.group, ...(view.within ?? [])].flatMap((id) => table.fields.find((one) => one.id === id) ?? [])
  let top = 0
  const under = (some: Row[], deep: number, path: string, start: Record<string, unknown>) => {
    const field = fields[deep]
    if (field) for (const group of groupsOf(box, table, field, some, none, false)) {
      const id = `${path}/${group.id}`
      lines.push({ kind: 'group', id, deep, group, field, top, tall: HEAD }); top += HEAD
      if (!shut.has(id)) under(group.rows, deep + 1, id, group.id ? { ...start, [field.id]: ['choices', 'link', 'person'].includes(field.type) ? [group.id] : group.start ?? group.id } : start)
    }
    else {
      for (const row of some) { lines.push({ kind: 'row', row, key: JSON.stringify([path, row.id]), at: order.length, top, tall }); order.push(row); top += tall }
      lines.push({ kind: 'add', id: path, deep, start, top, tall: 40 }); top += 40
    }
  }
  under(rows, 0, '', {})
  return { lines, order, high: top }
}

export function Grid({ table, view, rows, small, tasks }: { table: Table; view: View; rows: Row[]; /** On the page of tasks. */ tasks?: TasksOn; /** Inside a page: no row past the last one, no totals. */ small?: boolean }) {
  const box = useBox(), t = useT(), id = useId(), next = useNextFrame(), scroll = useRef<HTMLDivElement>(null), touch = useRef(false), press = useRef<{ row: number; field: number; same: boolean } | null>(null)
  const every = useAll('row'), people = useAll('person'), shifts = useAll('shift'), bills = useAll('bill'), gone = tasks?.gone, fields = useMemo(() => fieldsIn(table, view).filter((one) => !gone?.has(one.id)), [table, view, gone])
  const [shut, fold] = useFolds(view.id), [seen, setSeen] = useState({ part: 0, tall: 800, wide: 1200, slid: false }), [choice, choose] = useState<Choice | null>(null), [edit, setEdit] = useState<{ at: At; with?: string } | null>(null), [chosen, setChosen] = useState<ReadonlySet<string>>(new Set()), [far, setFar] = useState<string | null>(null)
  const [drag, setDrag] = useState<'mark' | 'fill' | null>(null), [fill, setFill] = useState<Spread | null>(null), [lit, setLit] = useState<{ rows: ReadonlySet<string>; left: number; right: number; turn: 'a' | 'b' } | null>(null), [size, setSize] = useState<{ id: string; x: number; wide: number; now: number } | null>(null), [menu, setMenu] = useState<string | null>(null), [fresh, setFresh] = useState<string | null>(null), [laid, setLaid] = useState<{ rows: string[]; left: number; right: number } | null>(null)
  useSized(scroll, (one) => setSeen((was) => (was.tall === one.clientHeight && was.wide === one.clientWidth ? was : { ...was, tall: one.clientHeight, wide: one.clientWidth })))
  const quick = tasks?.keys, [asked, setAsked] = useState<{ row: string; field: string; key: string } | null>(null), [came, setCame] = useState(tasks?.came), [stood, setStood] = useState(fields)
  // A column that comes back moves what stands after it: the hand stays on the field it was on.
  if (stood !== fields) { setStood(fields); if (tasks && choice) { const now = (at: At): At => { const n = fields.findIndex((one) => one.id === stood[at.field]?.id); return n < 0 ? at : { row: at.row, field: n } }; choose({ at: now(choice.at), from: now(choice.from) }); if (edit) setEdit({ ...edit, at: now(edit.at) }) } }
  const phone = seen.wide < 520, normal = TALL[view.tall ?? 'normal'], tall = phone ? Math.max(44, normal) : normal
  // Names of linked rows, faces and clocks stand in the cells: those are drawn again when what they show has changed.
  const leans = table.stock || fields.some((one) => fixed(one)) ? every : null, stamp = useMemo(() => ({}), [leans, people, t, fields.some((one) => one.type === 'live') ? shifts : null, fields.some((one) => one.type === 'live') ? bills : null])
  const { lines, order, high } = useMemo(() => linesOf(box, table, view, rows, shut, t.none, tall), [box, table, view, rows, shut, t, tall, people])
  const places = useMemo(() => lines.flatMap((line, n) => (line.kind === 'row' ? [n] : [])), [lines])
  const keysOfRows = useMemo(() => lines.flatMap(line => line.kind === 'row' ? [line.key] : []), [lines])
  const preview = usePreview(table, view, order, keysOfRows, small, at => {
    if (at >= 0) pick({ row: at, field: now?.at.field ?? 0 })
    scroll.current?.focus({ preventScroll: true })
  })
  const usual = (field: Field) => (size?.id === field.id ? size.now : view.widths?.[field.id] ?? WIDE[field.type] ?? 170)
  // What a task is called takes the room the other columns leave.
  const lead = phone ? 168 : tasks ? Math.max(280, Math.min(640, Math.max(seen.wide * .42 < 420 ? seen.wide * .42 : 420, seen.wide - 164 - fields.slice(1).reduce((n, one) => n + usual(one), 0)))) : 280
  const wide = (field: Field, index: number) => (index || size?.id === field.id || view.widths?.[field.id] ? usual(field) : lead)
  const still = phone ? 1 : Math.max(1, Math.min(fields.length, view.frozen ?? 1)), widths = fields.map(wide), key = `${still} ${widths.join(' ')}`
  const { starts, columns, cols, stands } = useMemo(() => {
    const starts: number[] = []
    let left = 44
    for (const one of widths) { starts.push(left); left += one }
    // Columns that stand still never fill more than two thirds of the page.
    let many = 1, held = widths[0] ?? 0
    while (many < still && held + widths[many]! < seen.wide * .66) held += widths[many++]!
    const columns: Columns = { fields, right: fields.map((field) => (field.type === 'sum' ? kindOf(box, table, field) === 'figure' : isNumber(field.type)) && field.type !== 'percent' && field.type !== 'rating' && field.type !== 'live'), stands: fields.map((_, n) => (n < many ? starts[n]! - starts[0]! : undefined)), state: quick?.s }
    return { starts, columns, stands: held, cols: `${starts[0]}px ${widths.map((one) => `${one}px`).join(' ')} minmax(120px, 1fr)` }
  }, [fields, key, seen.wide, table, box, quick])
  const first = Math.max(0, lineAt(lines, seen.part * tall * AHEAD) - AHEAD), last = lineAt(lines, seen.part * tall * AHEAD + seen.tall + tall * AHEAD) + AHEAD, near = lines.slice(first, last)
  const bottom = order.length - 1, now = choice && order.length && fields.length ? { at: { row: Math.min(choice.at.row, bottom), field: Math.min(choice.at.field, fields.length - 1) }, from: { row: Math.min(choice.from.row, bottom), field: Math.min(choice.from.field, fields.length - 1) } } : null, block = now && spread(now), many = !!block && (block.top !== block.end || block.left !== block.right)

  const top = () => (scroll.current?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 38
  const show = (spot: At) => {
    const view = scroll.current, line = lines[places[spot.row] ?? -1], left = starts[spot.field]
    if (!view || !line || left === undefined) return
    const room = view.clientHeight - top() - (small ? 0 : 40)
    if (line.top < view.scrollTop) view.scrollTop = line.top
    else if (line.top + line.tall > view.scrollTop + room) view.scrollTop = line.top + line.tall - room
    if (columns.stands[spot.field] !== undefined) return
    const edge = starts[0]! + stands
    if (left - edge < view.scrollLeft) view.scrollLeft = left - edge
    else if (left + widths[spot.field]! > view.scrollLeft + view.clientWidth) view.scrollLeft = left + widths[spot.field]! - view.clientWidth
  }
  const pick = (at: At, from = at) => { choose({ at, from }); show(at) }
  if (fresh) { const spot = order.findIndex((one) => one.id === fresh); if (spot >= 0) { const at = { row: spot, field: 0 }; setFresh(null); choose({ at, from: at }); setEdit({ at }); next(() => show(at)) } }
  const light = (one: Spread, rows = order.slice(one.top, one.end + 1).map((row) => row.id)) => setLit((was) => ({ rows: new Set(rows), left: one.left, right: one.right, turn: was?.turn === 'a' ? 'b' : 'a' }))
  // Pasted rows go where the view sorts and groups them: the block follows when they stand together still, else its first cell.
  if (laid) { const wanted = new Set(laid.rows), at = order.flatMap((one, n) => (wanted.has(one.id) ? [n] : [])), top = at[0], end = at.at(-1); setLaid(null); if (top !== undefined && end !== undefined) { const whole = end - top + 1 === at.length, from = { row: top, field: laid.left }; choose({ from, at: whole ? { row: end, field: laid.right } : from }) } }
  // One that was just written down: brought into sight, lit, and the row the letters mean from now on.
  if (tasks?.came !== came) { setCame(tasks?.came); const spot = order.findIndex((one) => one.id === tasks?.came?.id); if (spot >= 0) { const at = { row: spot, field: 0 }; choose({ at, from: at }); setLit((was) => ({ rows: new Set([order[spot]!.id]), left: 0, right: fields.length - 1, turn: was?.turn === 'a' ? 'b' : 'a' })); next(() => show(at)) } }
  if (asked) { const at = { row: order.findIndex((one) => one.id === asked.row), field: fields.findIndex((one) => one.id === asked.field) }; if (at.row < 0 || at.field >= 0) { setAsked(null); if (at.row >= 0) { choose({ at, from: at }); setEdit({ at, with: asked.key }); next(() => show(at)) } } }
  const back = () => { setEdit(null); scroll.current?.focus({ preventScroll: true }) }
  const begin = (spot: At, start?: string) => {
    const field = fields[spot.field], row = order[spot.row]
    if (!field || !row || fixed(field)) return
    if (field.type === 'check') return setValue(box, row, field.id, !row.values[field.id])
    if (field.type === 'rating') { if (start && /[0-5]/.test(start)) setValue(box, row, field.id, Number(start) || undefined); return }
    setEdit({ at: spot, with: start })
  }
  /** As a spreadsheet jumps: to the end of what is filled, or over the gap to where it begins again. */
  const leap = (at: At, down: number, over: number): At => {
    const has = (row: number, field: number) => { const value = order[row] && fields[field] ? read(box, table, order[row], fields[field]) : undefined; return !empty(value) || value === 0 }, most = down ? bottom : fields.length - 1, by = down || over, is = (n: number) => (down ? has(n, at.field) : has(at.row, n))
    let n = down ? at.row : at.field
    if (n + by < 0 || n + by > most) return at
    const run = is(n) && is(n + by)
    n += by
    while (n + by >= 0 && n + by <= most && (run ? is(n + by) : !is(n))) n += by
    return down ? { row: n, field: at.field } : { row: at.row, field: n }
  }
  const wipe = () => { if (!block) return; const changed = new Map<string, Row['values']>(); for (const row of order.slice(block.top, block.end + 1)) { const values = { ...row.values }; for (const field of fields.slice(block.left, block.right + 1)) if (!fixed(field)) values[field.id] = undefined; changed.set(row.id, values) } setMany(box, changed) }
  const keys = (event: KeyboardEvent) => {
    if (edit || event.nativeEvent.isComposing || event.target !== event.currentTarget || !now || !block) return
    const ctrl = event.metaKey || event.ctrlKey, said = event.key.toLowerCase(), page = Math.max(1, Math.floor((seen.tall - 80) / tall) - 1), { at, from } = now, end = { row: bottom, field: fields.length - 1 }
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Tab: [0, event.shiftKey ? -1 : 1], PageDown: [page, 0], PageUp: [-page, 0], Home: [0, -999], End: [0, 999] }, move = moves[event.key]
    if (move) {
      event.preventDefault()
      const to = ctrl && event.key.startsWith('Arrow') ? leap(at, move[0], move[1]) : ctrl && event.key === 'Home' ? { row: 0, field: 0 } : ctrl && event.key === 'End' ? end : { row: Math.max(0, Math.min(bottom, at.row + move[0])), field: Math.max(0, Math.min(end.field, at.field + move[1])) }
      pick(to, event.shiftKey && event.key !== 'Tab' ? from : to)
    }
    else if (event.key === ' ') {
      event.preventDefault()
      if (event.shiftKey) choose({ at: { row: at.row, field: end.field }, from: { row: from.row, field: 0 } })
      else if (ctrl) choose({ at: { row: bottom, field: at.field }, from: { row: 0, field: from.field } })
      else { const row = order[at.row]; if (row) { if (small) location.hash = to('tables', table.id, 'row', row.id); else preview.pick(at.row) } }
    }
    else if (event.key === 'Enter' || event.key === 'F2') { event.preventDefault(); begin(at) }
    else if (event.key === 'Escape') { if (preview.index >= 0) preview.close(); else if (many) choose({ at, from: at }); else choose(null) }
    else if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); wipe() }
    else if (ctrl && said === 'a') { event.preventDefault(); choose({ at: end, from: { row: 0, field: 0 } }) }
    else if (ctrl && !event.shiftKey && (said === 'd' || said === 'r')) {
      event.preventDefault()
      const down = said === 'd', one = down ? block.top === block.end : block.left === block.right, source = down ? { ...block, top: block.top - (one ? 1 : 0), end: block.top - (one ? 1 : 0) } : { ...block, left: block.left - (one ? 1 : 0), right: block.left - (one ? 1 : 0) }
      if (source.top < 0 || source.left < 0) return
      pull(box, table, fields, order, source, down ? { ...source, end: block.end } : { ...source, right: block.right }, true); light(block)
    }
    else if (quick && !ctrl && !event.altKey && !event.shiftKey && said in quick) {
      event.preventDefault()
      const field = quick[said], row = order[at.row]
      if (field && row && !view.hidden.includes(field)) { tasks?.keep(field); setAsked({ row: row.id, field, key: said }) }
    }
    else if (event.key.length === 1 && !ctrl && !event.altKey) { event.preventDefault(); begin(at, event.key) }
  }
  const copy = (event: ClipboardEvent, cut = false) => {
    if (!block || edit) return
    event.preventDefault()
    const some = fields.slice(block.left, block.right + 1), list = order.slice(block.top, block.end + 1), figure = some.map((field) => isNumber(field.type)), shown = list.map((row) => some.map((field) => { const value = read(box, table, row, field); return typeof value === 'number' ? String(Math.round(value * 1e6) / 1e6) : field.type === 'date' ? String(value ?? '') : say(box, table, row, field) }))
    event.clipboardData.setData('text/plain', toWords(shown)); if (many) event.clipboardData.setData('text/html', toTable(shown, figure))
    event.clipboardData.setData(OURS, JSON.stringify({ table: table.id, fields: some, words: shown, rows: list.map((row) => some.map((field) => read(box, table, row, field) ?? null)) } satisfies Cells))
    if (cut) wipe(); else light(block)
  }
  const clipboard = usePaste(table, fields, order, laid => { setLaid(laid); light(laid, laid.rows) }, () => next(back))
  const paste = (event: ClipboardEvent) => {
    if (!block || edit) return
    event.preventDefault()
    const { cells, ours } = pasted(type => event.clipboardData.getData(type))
    if (cells.length) clipboard.paste(block, cells, ours, startOf(view))
  }
  /** The cell under a point, by the sums and not by asking the page: there may be thousands. */
  const under = (x: number, y: number): At | null => {
    const view = scroll.current
    if (!view || !places.length) return null
    const at = view.getBoundingClientRect(), high = Math.max(0, Math.min(view.clientHeight - top() - 1, y - at.top - top())) + view.scrollTop, over = Math.max(0, x - at.left), left = over < starts[0]! + stands ? over : Math.min(over, view.clientWidth - 1) + view.scrollLeft
    let n = Math.min(lines.length - 1, lineAt(lines, high)), field = starts.findLastIndex((one) => one <= left)
    while (n > 0 && lines[n]!.kind !== 'row') n -= 1
    const line = lines[n]!, row = line.kind === 'row' ? line.at : 0
    if (field < 0) field = 0
    return { row, field }
  }
  useDrag(drag !== null, scroll, () => ({ top: top(), left: starts[0]! + stands }), (x, y) => {
    const spot = under(x, y)
    if (!spot || !now || !block) return
    if (drag === 'mark') { if (spot.row !== now.at.row || spot.field !== now.at.field) { press.current = null; choose({ at: spot, from: now.from }) } return }
    const down = spot.row > block.end ? spot.row - block.end : spot.row < block.top ? spot.row - block.top : 0, over = spot.field > block.right ? spot.field - block.right : spot.field < block.left ? spot.field - block.left : 0
    const to = !down && !over ? null : Math.abs(down) * 1.2 >= Math.abs(over) ? { ...block, top: Math.min(block.top, block.top + down), end: Math.max(block.end, block.end + down) } : { ...block, left: Math.min(block.left, block.left + over), right: Math.max(block.right, block.right + over) }
    setFill((was) => (to && was && was.top === to.top && was.end === to.end && was.left === to.left && was.right === to.right ? was : to))
  }, (event) => { if (drag === 'fill' && fill && block) further(fill, event.ctrlKey || event.metaKey); setDrag(null); setFill(null) })
  const further = (to: Spread, same = false) => { if (!block) return; pull(box, table, fields, order, block, to, same); choose({ at: { row: to.end, field: to.right }, from: { row: to.top, field: to.left } }); light(to) }
  /** Twice on the corner: as far down as the column beside it is filled. */
  const all = () => { if (!block) return; const beside = [block.left - 1, block.right + 1].find((n) => fields[n] && order[block.end + 1] && !empty(read(box, table, order[block.end + 1]!, fields[n]))), side = beside === undefined ? undefined : fields[beside]; let end = block.end; if (side) while (order[end + 1] && !empty(read(box, table, order[end + 1]!, side))) end++; if (end > block.end) further({ ...block, end }) }
  const down = (event: PointerEvent) => {
    if (event.button) return
    const target = event.target as HTMLElement
    touch.current = event.pointerType === 'touch'
    if (target.dataset.grip !== undefined) { event.preventDefault(); setDrag('fill'); return }
    const cell = target.closest<HTMLElement>('[data-col]'), row = cell?.closest<HTMLElement>('[data-at]')
    if (!cell || !row || target.closest('a, button, input, textarea, .ws-cell-pop')) return
    const spot = { row: Number(row.dataset.at), field: Number(cell.dataset.col) }, same = !many && now?.at.row === spot.row && now.at.field === spot.field
    if (edit) setEdit(null)
    choose({ at: spot, from: event.shiftKey && now ? now.from : spot }); press.current = { ...spot, same }
    if (!touch.current) setDrag('mark')
    scroll.current?.focus({ preventScroll: true })
  }
  const click = (event: React.MouseEvent) => {
    const was = press.current
    press.current = null
    if (!was || (event.target as HTMLElement).closest('a, button, input, textarea, [data-grip]')) return
    if (!small && !was.field && !was.same && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !window.getSelection()?.toString()) preview.pick(was.row)
    else if (was.same || fields[was.field]?.type === 'check' || (quick?.s && fields[was.field]?.id === quick.s && !event.shiftKey)) begin(was)
  }
  const wholeColumn = (n: number, more: boolean) => { if (!order.length) return; choose({ at: { row: bottom, field: n }, from: { row: 0, field: more && now ? now.from.field : n } }); scroll.current?.focus({ preventScroll: true }) }
  const keep = useSteady((row: Row, at: number, col: number, said: string, next?: [number, number]) => { const field = fields[col]!; setValue(box, row, field.id, readAs(box, field, said)); back(); if (next) pick({ row: Math.max(0, Math.min(bottom, at + next[0])), field: Math.max(0, Math.min(fields.length - 1, col + next[1])) }) }), drop = useSteady(back)
  const chooseRow = useSteady((one: string, further: boolean) => { const a = further && far ? order.findIndex((row) => row.id === far) : -1, z = order.findIndex((row) => row.id === one), on = !chosen.has(one), next = new Set(chosen); for (const row of a < 0 ? [order[z]!] : order.slice(Math.min(a, z), Math.max(a, z) + 1)) if (on) next.add(row.id); else next.delete(row.id); setChosen(next); setFar(one) })
  const acts = useMemo(() => ({ keep, drop, choose: chooseRow }), [keep, drop, chooseRow]), said = useMemo(() => ({ open: t.open, one: t.one }), [t]), turnFold = useSteady((one: string) => fold(shut.has(one) ? [...shut].filter((id) => id !== one) : [...shut, one]))
  const figures = useMemo(() => { if (!many || !block || (block.end - block.top + 1) * (block.right - block.left + 1) > 200_000) return null; const found: number[] = [], some = fields.slice(block.left, block.right + 1).filter((field) => isNumber(field.type)); for (let n = block.top; n <= block.end; n++) for (const field of some) { const value = read(box, table, order[n]!, field); if (typeof value === 'number') found.push(value) } return { field: some.every((one) => one.type === some[0]?.type && one.currency === some[0].currency) ? some[0] : undefined, found } }, [many, block?.top, block?.end, block?.left, block?.right, order, fields, table, box])
  const marks = useMarks(table.id, rows, fields), withOn = useWithOn(table.id)
  useOn(now && order[now.at.row] ? `${order[now.at.row]!.id}/${fields[now.at.field]?.id ?? ''}` : undefined, edit ? 'writes' : undefined, small)
  useGoWith(withOn, (on) => { const [row, field] = on.split('/'), at = order.findIndex((one) => one.id === row); if (at >= 0) show({ row: at, field: Math.max(0, fields.findIndex((one) => one.id === field)) }) })
  const keyOf = (id: string) => (quick ? Object.keys(quick).find((one) => quick[one] === id)?.toUpperCase() : undefined)
  const whole = chosen.size > 0 && order.every((one) => chosen.has(one.id))
  return preview.wrap(
    <div onClick={event => {
      if (small || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
      const target = event.target as Element
      const link = target.closest('.ws-open')
      if (!link && (target.closest('a, button, input, textarea, [contenteditable], [data-grip]') || window.getSelection()?.toString())) return
      const item = (link ?? target.closest('.ws-grid-row > span:first-child'))?.closest<HTMLElement>('[data-at]')
      if (item) { event.preventDefault(); preview.pick(Number(item.dataset.at)) }
    }} className="ws-grid" data-small={small || undefined} data-tall={view.tall} data-drag={drag ?? undefined}>
      <div className="ws-grid-scroll" ref={scroll} role="grid" aria-label={`${table.name}, ${view.name}`} aria-rowcount={order.length + 1} aria-multiselectable="true" aria-activedescendant={now ? `${id}-now` : undefined} tabIndex={0} style={{ '--cols': cols } as object} onKeyDown={keys} onCopy={copy} onCut={(event) => copy(event, true)} onPaste={paste} onFocus={(event) => { if (event.target === event.currentTarget && !choice && !press.current && order.length) { const at = { row: 0, field: 0 }; choose({ at, from: at }) } }} onScroll={(event) => { const { scrollTop, scrollLeft } = event.currentTarget, part = Math.floor(scrollTop / (tall * AHEAD)), slid = scrollLeft > 4; setSeen((was) => (was.part === part && was.slid === slid ? was : { ...was, part, slid })) }} data-slid={seen.slid || undefined}>
        <div className="ws-grid-head" role="row" aria-rowindex={1}>
          <span role="columnheader">{small ? null : <button type="button" className="ws-tick" role="checkbox" aria-checked={whole} aria-label={t.all} data-on={whole || undefined} onClick={() => setChosen(whole ? new Set() : new Set(order.map((one) => one.id)))} />}</span>
          {fields.map((field, index) => {
            const Icon = FIELD_ICON[field.type], sort = view.sort.find((one) => one.field === field.id), taken = !!block && block.top === 0 && block.end === bottom && index >= block.left && index <= block.right && bottom > 0
            return (
              <span key={field.id} role="columnheader" data-first={index === 0 || undefined} data-still={columns.stands[index] === undefined ? undefined : ''} data-taken={taken || undefined} style={columns.stands[index] ? { insetInlineStart: columns.stands[index] } : undefined} aria-sort={sort ? (sort.down ? 'descending' : 'ascending') : undefined}>
                <button type="button" className="ws-col" title={field.help ?? keyOf(field.id)} aria-keyshortcuts={keyOf(field.id)} onPointerDown={(event) => { touch.current = event.pointerType === 'touch' }} onClick={(event) => (touch.current || event.detail === 0 ? setMenu(field.id) : wholeColumn(index, event.shiftKey))} onDoubleClick={() => setMenu(field.id)} onContextMenu={(event) => { event.preventDefault(); setMenu(field.id) }}><Icon aria-hidden="true" /><span>{field.name}</span>{sort ? sort.down ? <ArrowDown aria-hidden="true" /> : <ArrowUp aria-hidden="true" /> : null}</button>
                <Pop label={field.name} align="end" className="ws-pop-wide" open={menu === field.id} onOpen={(on) => setMenu(on ? field.id : null)} trigger={<button type="button" className="ws-col-more" aria-label={`${t.change}: ${field.name}`}><ChevronDown aria-hidden="true" /></button>}>{(close) => <FieldForm table={table} field={field} view={view} onDone={close} />}</Pop>
                <i title={t.width} onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); const now = widths[index]!; setSize({ id: field.id, x: event.clientX, wide: now, now }) }} onPointerMove={(event) => { if (size?.id === field.id) setSize({ ...size, now: Math.max(72, Math.min(640, size.wide + event.clientX - size.x)) }) }} onPointerUp={() => { if (size && size.now !== size.wide) setView(box, table, view, { widths: { ...view.widths, [field.id]: Math.round(size.now) } }); setSize(null) }} />
              </span>
            )
          })}
          <span role="columnheader"><Pop label={t.addField} className="ws-pop-wide" trigger={<button type="button" aria-label={t.addField}><Plus aria-hidden="true" /></button>}>{(close) => <FieldForm table={table} onDone={close} />}</Pop></span>
        </div>
        <div className="ws-grid-body" style={{ blockSize: high }} onPointerDown={down} onClick={click} onDoubleClick={(event) => { if ((event.target as HTMLElement).dataset.grip !== undefined) all() }} onAnimationEnd={(event) => { if (event.animationName.startsWith('ws-lit')) setLit(null) }}>
          {near.map((line) => {
            if (line.kind === 'group') return <GroupLine key={`g${line.id}`} line={line} box={box} fields={fields} open={!shut.has(line.id)} t={t} onTurn={turnFold} stamp={stamp} />
            if (line.kind === 'add') return <button key={`a${line.id}`} type="button" className="ws-grid-add" style={{ translate: `0 ${line.top}px`, blockSize: line.tall }} onClick={() => setFresh(makeRow(box, table, { ...startOf(view), ...line.start }).id)}><span><Plus aria-hidden="true" />{t.add} {table.one.toLowerCase()}</span></button>
            const { at } = line, marked = many && at >= block.top && at <= block.end, filled = !!fill && at >= fill.top && at <= fill.end, bright = !!lit && lit.rows.has(line.row.id), editing = edit?.at.row === at
            return <GridRow key={line.key} table={table} row={line.row} columns={columns} id={id} at={at} top={line.top} tall={line.tall} on={now?.at.row === at ? now.at.field : -1} from={marked ? block.left : -1} until={marked ? block.right : -1} grip={block?.end === at && !drag && !small ? block.right : -1} fillFrom={filled ? fill.left : -1} fillUntil={filled ? fill.right : -1} lit={bright ? lit.turn : undefined} litFrom={bright ? lit.left : -1} litUntil={bright ? lit.right : -1} edit={editing ? edit.at.field : -1} begun={editing ? edit.with : undefined} chosen={chosen.has(line.row.id)} preview={preview.index === at} small={small} tone={view.tints?.length ? tintOf(box, table, view, line.row) : undefined} words={said} acts={acts} stamp={stamp} held={marks.on.get(line.row.id)} glow={marks.lit.get(line.row.id)} />
          })}
        </div>
        {small ? null : <Foot table={table} fields={fields} order={rows} stands={columns.stands} t={t} stamp={stamp} marked={many ? `${formatNumber((block.end - block.top + 1) * (block.right - block.left + 1))} ${t.cells}` : undefined} figures={figures} />}
      </div>
      {clipboard.review}
      {chosen.size ? <Chosen table={table} ids={chosen} onDone={() => setChosen(new Set())} /> : null}
    </div>,
    at => show({ row: at, field: 0 })
  )
}
function total(box: ReturnType<typeof useBox>, table: Table, field: Field, list: Row[], t: T) {
  let sum = 0, many = 0
  const mean = field.type === 'percent' || field.type === 'rating'
  if (!mean && field.type !== 'check' && !['number', 'money', 'sum', 'live'].includes(field.type)) return null
  for (const row of list) { const value = read(box, table, row, field); if (field.type === 'check' ? value : typeof value === 'number' || (field.type !== 'sum' && !empty(value))) { sum += num(value); many += 1 } }
  if (!many) return null
  if (field.type === 'check') return <><small>✓</small>{many}</>
  // Rows without an amount are said in place of the word Sum: beside it, the amount itself was cut.
  const bare = field.type === 'money' && many < list.length ? `${formatNumber(list.length - many)} ${t.blank}` : ''
  return mean ? <><small>{t.average}</small>{formatNumber(Math.round((sum / many) * 10) / 10)}{field.type === 'percent' ? '%' : ''}</> : <><small title={bare ? `${t.sum}, ${bare}` : undefined}>{bare || t.sum}</small>{figureWords(box, field, sum)}</>
}
const GroupLine = memo(function GroupLine({ line, box, fields, open, t, onTurn }: { line: Extract<Line, { kind: 'group' }>; box: ReturnType<typeof useBox>; fields: Field[]; open: boolean; t: T; onTurn: (id: string) => void; stamp: unknown }) {
  const { group, deep } = line, table = box.one('table', group.rows[0]?.table)
  return (
    <div className="ws-grid-group" role="row" data-deep={deep || undefined} style={{ translate: `0 ${line.top}px`, blockSize: line.tall, ...(group.choice ? TONE[group.choice.tone] : {}) }}>
      <button type="button" role="gridcell" aria-expanded={open} style={{ marginInlineStart: deep * 22 }} onClick={() => onTurn(line.id)}><ChevronRight aria-hidden="true" />{group.choice ? <Tag choice={group.choice} dot /> : group.person ? <Faces ids={[group.person]} names /> : <b>{group.label}</b>}<small>{formatNumber(group.rows.length)}</small></button>
      {fields.slice(1).map((field, n) => <span key={field.id} role="gridcell" style={{ gridColumn: n + 3 }}>{table ? total(box, table, field, group.rows, t) : null}</span>)}
    </div>
  )
})
const Foot = memo(function Foot({ table, fields, order, stands, t, stamp, marked, figures }: { table: Table; fields: Field[]; order: Row[]; stands: (number | undefined)[]; t: T; stamp: unknown; marked?: string; figures: { field?: Field; found: number[] } | null }) {
  const box = useBox(), totals = useMemo(() => fields.map((field, n) => (n ? total(box, table, field, order, t) : null)), [box, table, fields, order, t, stamp]), sum = figures && figures.found.length > 1 ? figures.found.reduce((n, one) => n + one, 0) : null, told = (n: number) => (figures?.field ? figureWords(box, figures.field, n) : formatNumber(Math.round(n * 100) / 100))
  return (
    <div className="ws-grid-foot" role="row"><span role="gridcell" />
      <span role="gridcell" data-first="" data-still="" aria-live="polite">{marked ? sum === null ? marked : <><small>{t.sum}</small>{told(sum)}<small>{t.average}</small>{told(sum / figures!.found.length)}</> : count(order.length, `${table.one.toLowerCase()}|${table.name.toLowerCase()}`)}</span>
      {fields.slice(1).map((field, n) => <span key={field.id} role="gridcell" data-still={stands[n + 1] === undefined ? undefined : ''} style={stands[n + 1] ? { insetInlineStart: stands[n + 1] } : undefined}>{totals[n + 1]}</span>)}
    </div>
  )
})
