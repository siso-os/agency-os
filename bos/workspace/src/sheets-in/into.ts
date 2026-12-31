// origin: siso build. Any sheet into a table that is there. Each column goes to the field of its name, a line that is there already is changed and never made a
// second time, and a line with something in it that cannot be read stays out as a whole, with why; the others go. Said before it is done, kept as one run
// (`Haul`) that can be taken back later. No page in here.
import { minorDigits, parseDecimal, roundHalfUpDiv } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { TONES } from '../base/glyph-names.ts'
import { rowName } from '../base/links.ts'
import { newId, type Choice, type Field, type Haul, type Row, type Table } from '../base/model.ts'
import { readNumber } from '../base/number.ts'
import { fold } from '../base/words.ts'
import { asCsv, keepHaul } from '../goods/file.ts'
import { agrees, numbersOf, originOf, printOf, sourceName, untouched, wordOf } from './again.ts'
import { JUST, ODD, WHY, makeFrom, pictures, readCell, settle, type Plan, type Column, type Studied } from './study.ts'
import { empty, fixed, list, makeRows } from '../fields/values.ts'

export type WhyOut = /** cannot be read as what its field holds */ 'kind' | /** not one of the choices */ 'choice' | /** nothing of that name in the other table */ 'link' | /** two lines that say they are the same row */ 'twice' | /** two rows there answer to it */ 'shared' | /** it does not say what it is called */ 'nameless' | /** it may not be written by whoever brings it */ 'may'
export interface Out { why: WhyOut; column?: string; field?: Field; said?: string }
export interface MoneyProofLine { n: number; name: string; field: string; column: string; currency: string; raw: string; sourceCents: number; landedCents: number; diffCents: number }
/** One column of money: what all lines of the file say, what will stand here for them, and where the difference is. */
export interface MoneyProofColumn { field: string; name: string; currency: string; sourceCents: number; landedCents: number; diffCents: number; lines: MoneyProofLine[]; /** In lines that stay out, or stand there twice. */ outCents: number; /** The lines it stands on here. */ on: number[]; /** What was kept as it is here is worth so much more or less. */ keptCents: number; /** Cells no sum can be made of. */ unread: number; /** What the last line of the file says it all adds up to. */ toldCents?: number; /** Nothing of the difference is left without a reason. */ ok: boolean }
export interface MoneyProof { columns: MoneyProofColumn[]; sourceCents: number; landedCents: number; diffCents: number; ok: boolean }
export interface GoneRow { row: string; name: string; key?: string }
export interface UnitWarning { column: string; field: string; kind: 'fraction_percent' }
/** One field that says something else here than there. `both`: it was changed on both sides since the last time. */
export interface Differ { field: string; ours: unknown; theirs: unknown; both: boolean; /** Somebody decided for theirs. */ taken: boolean }
export interface IntoLine { /** Its place among the lines of the sheet. */ n: number; name: string; does: 'make' | 'change' | 'same' | 'kept' | 'out'; row?: string; values: Record<string, unknown>; out: Out[]; /** Its number in the old system, or what it all says where it has none. */ key?: string; differs: Differ[]; /** What stands there and not here, to be known the next time. */ saw?: Record<string, unknown>; /** It was thrown away here. */ away?: true }
export interface IntoPlan { table: Table; lines: IntoLine[]; /** Choices the sheet has and the field has not. */ fresh: Map<string, Choice[]>; /** The columns as they are read now, with what is doubtful about them. */ columns: Column[]; to: (string | undefined)[]; own?: number; source?: string; /** Columns of the sheet that stayed behind (unmapped). */ leftColumns: string[]; /** Money conversion audit: raw text vs landed cents and both sums. */ moneyProof: MoneyProof; /** Untouched rows from earlier imports absent from this sheet (proposals only, never auto-deleted). */ gone: GoneRow[]; /** So many of those that came from there are missing that this is most likely only a part of it: nothing is proposed. */ part?: number; /** Columns whose numeric scale looks ambiguous (e.g. fraction vs percent). */ unitWarnings: UnitWarning[]; /** Nothing is brought in before somebody answered these. */ asks: Column[] }
export interface Into { /** For each column of the sheet its field, or none: it stays behind. */ to: (string | undefined)[]; /** The column that tells one row from another. */ key?: number; /** The column with the numbers of the old system, also when it stays behind. Else `key`. */ own?: number; /** Which old system: only what came from there is laid beside this sheet. */ source?: string; /** Choices that are not there yet are added. */ grow?: boolean; /** What somebody said of a doubtful column. */ said?: ReadonlyMap<number, Partial<Column>>; may?: (table: Table, row: Row | undefined, field?: string) => boolean; /** Cutover re-import: fields edited locally stay ours; untouched rows absent from the sheet are returned as proposals. */ keepLocal?: boolean; /** Differences somebody decided for the old system: `row field`, or `row *` for one that was thrown away here. */ take?: ReadonlySet<string> }

const tight = (name: string) => fold(name).replace(/[^\p{L}\p{N}]+/gu, '')
/** One thing, said in the words of many shops. */
const ALIKE = [['name', 'fullname', 'customer', 'title', 'ten', 'hoten', 'tenkhachhang', 'tenhang', 'tensanpham'], ['email', 'emailaddress', 'mail', 'thu'], ['phone', 'phonenumber', 'mobile', 'tel', 'telephone', 'sdt', 'dienthoai', 'sodienthoai'], ['code', 'sku', 'itemcode', 'productcode', 'ma', 'mahang', 'masp', 'masanpham'], ['price', 'unitprice', 'gia', 'giaban'], ['address', 'street', 'diachi'], ['note', 'notes', 'comment', 'ghichu'], ['picture', 'image', 'photo', 'imageurl', 'anh', 'hinhanh'], ['date', 'day', 'ngay'], ['status', 'state', 'trangthai', 'tinhtrang']]
/** A field a sheet may fill: worked out by itself or a file from this device it cannot be. */
export const fillable = (table: Table): Field[] => table.fields.filter((one) => !fixed(one) && one.type !== 'file')
/** The field of each column: by its name as it stands, without its marks, then by another word for the same thing. Each once. */
export function matched(table: Table, columns: readonly Column[]): (string | undefined)[] {
  const fields = fillable(table), used = new Set<string>(), out: (string | undefined)[] = columns.map(() => undefined), kin = (name: string) => ALIKE.findIndex((all) => all.includes(tight(name)))
  const by = (is: (column: Column, field: Field) => boolean) => columns.forEach((column, n) => { if (out[n]) return; const field = fields.find((one) => !used.has(one.id) && is(column, one)); if (field) { out[n] = field.id; used.add(field.id) } })
  by((column, field) => fold(column.name.trim()) === fold(field.name.trim())); by((column, field) => tight(column.name) === tight(field.name) && !!tight(field.name)); by((column, field) => kin(column.name) >= 0 && kin(column.name) === kin(field.name))
  return out
}
const KEYS = /code|sku|\bid\b|number|e-?mail|\bref|barcode|mã|số/i, NUMBERS = /\b(code|sku|id|no|nr|number|ref|barcode|key)\b|#|^(mã|số)(?!\p{L})/iu, NEARLY = .98
/** What tells the rows apart: filled and different on every line, a code before a name. */
export function keyOf(table: Table, { lines }: Pick<Studied, 'lines'>, to: readonly (string | undefined)[], /** They have numbers of their own: a few without a mail address, or with a shared one, do no harm. */ numbered = false): number | undefined {
  const could = to.flatMap((id, n) => { const field = table.fields.find((one) => one.id === id); if (!field || !['text', 'number', 'email', 'phone', 'url'].includes(field.type)) return []; const all = lines.map((line) => fold(line[n] ?? '')), said = all.filter(Boolean), least = numbered && field.type === 'email' ? all.length * .5 : all.length; return said.length >= Math.max(1, least) && new Set(said).size >= (numbered && field.type === 'email' ? said.length * NEARLY : said.length) ? [{ n, rank: field.id === table.sell?.code ? 0 : field.type === 'email' ? 1 : KEYS.test(field.name) ? 2 : field.id === table.fields[0]!.id ? 3 : 9 }] : [] })
  return could.filter((one) => one.rank < 9).sort((a, z) => a.rank - z.rank)[0]?.n
}
/** The column with the numbers the old system gave, also one that has no place here. A few that stand there twice are said later, line by line; a phone or a mail address can be shared. */
export function ownOf(table: Table, { lines, columns }: Pick<Studied, 'lines' | 'columns'>, to: readonly (string | undefined)[]): number | undefined {
  const could = columns.flatMap((column, n) => { const field = table.fields.find((one) => one.id === to[n]), code = !!field && field.id === table.sell?.code; if (!lines.length || (!code && !NUMBERS.test(column.name)) || ['phone', 'email', 'money', 'date', 'link'].includes(field?.type ?? column.type)) return []; const all = lines.map((line) => fold(line[n] ?? '')).filter(Boolean); return all.length >= lines.length * NEARLY && new Set(all).size >= all.length * NEARLY ? [{ n, rank: code ? 0 : 1 }] : [] })
  return could.sort((a, z) => a.rank - z.rank)[0]?.n
}
/** The table a sheet most likely is for: every one of its columns has a place there. */
export function tableFor(tables: readonly Table[], { columns }: Pick<Studied, 'columns'>): Table | undefined {
  return tables.map((table) => ({ table, n: matched(table, columns).filter(Boolean).length })).filter((one) => one.n === columns.length && (one.n > 1 || one.table.fields.length === 1)).sort((a, z) => a.table.fields.length - z.table.fields.length)[0]?.table
}
const words = (value: unknown) => fold(String(value ?? '').trim())
/** Parse a decimal money string into exact minor units using BigInt (never floor before scaling). It goes by the letters alone and not by how a cell is read
 *  (`readNumber`): two readers that agree are worth something, one asked twice is not. */
export function rawToCents(raw: string, currency: string, point?: '.' | ','): number | undefined {
  const digits = minorDigits(currency), said = raw.trim(), body = said.replace(/[^\d.,]/g, '').replace(/[.,]+$/, ''), marks = body.replace(/\d/g, '')
  if (!/\d/.test(body)) return undefined
  if (/\de[-+]?\d/i.test(said)) { const all = Math.round(Number(said) * 10 ** digits); return Number.isSafeInteger(all) ? all : undefined }
  const at = Math.max(body.lastIndexOf('.'), body.lastIndexOf(',')), behind = at < 0 ? 0 : body.length - at - 1, mark = body[at]
  // One kind of mark, more than once: thousands. Two kinds: the last one is before the cents. One mark with three figures behind it: whatever the column says.
  const cents = at < 0 ? false : new Set(marks).size > 1 ? true : marks.length > 1 ? false : behind !== 3 || at > 3 || !/^[1-9]/.test(body) ? true : point ? point === mark : !Number.isInteger(readNumber(said)) || Math.abs(readNumber(said)) < 1000
  const sign = /^[^\d]*[-−]/.test(said) || /^\(.*\)$/.test(said) ? -1n : 1n
  let n = BigInt(body.replace(/[.,]/g, ''))
  const scale = cents ? behind : 0
  if (scale <= digits) { n *= 10n ** BigInt(digits - scale) }
  else { n = roundHalfUpDiv(n, 10n ** BigInt(scale - digits)) }
  const out = Number(sign * n)
  return Number.isSafeInteger(out) ? out : undefined
}
/** Minor units actually landed from a JS table money value (stored in major units). */
function landedToCents(value: unknown, currency: string): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  const digits = minorDigits(currency), factor = 10 ** digits
  const out = Math.round(value * factor)
  return Number.isSafeInteger(out) ? out : undefined
}
const ALL = ' *'
export function planInto(box: Pick<Box, 'all' | 'one'>, table: Table, { columns: heads, lines, twins, sums }: Studied, { to, key, own = key, source, grow, said, may = () => true, keepLocal = false, take }: Into): IntoPlan {
  const fields = to.map((id) => table.fields.find((one) => one.id === id)), first = table.fields[0]!, rows = box.all('row').filter((one) => one.table === table.id && !one.bin), out = new Set([...twins, ...sums]), fresh = new Map<string, Choice[]>(), names = new Map<string, Map<string, string[]>>()
  const columns = heads.map((head, n): Column => { const field = fields[n]; if (!field) return head; const { doubt, ...now } = settle(head.name, field.type, lines.filter((_, k) => !sums.includes(k)).map((line) => line[n] ?? ''), head.exact), told = said?.get(n); return { ...now, ...(field.hour ? { hour: true } : { hour: undefined }), ...(field.type === 'money' && field.currency ? { currency: field.currency } : {}), ...(doubt && !told ? { doubt } : {}), ...told } })
  const leftColumns = heads.flatMap((head, n) => (fields[n] || n === own ? [] : [head.name])), asks = columns.filter((one, n) => !!fields[n] && !!one.doubt && one.doubt.of !== 'kind')
  const unitWarnings: UnitWarning[] = []
  fields.forEach((field, n) => {
    if (!field || field.type !== 'percent') return
    const vals = lines.filter((_, i) => !out.has(i)).map((line) => (line[n] ?? '').trim()).filter(Boolean)
    if (vals.length >= 2 && vals.every((v) => !v.includes('%') && /^0?\.\d+$/.test(v) && Number(v) > 0 && Number(v) < 1)) unitWarnings.push({ column: heads[n]!.name, field: field.id, kind: 'fraction_percent' })
  })
  // The choices of a field and those the sheet brings, one word for one word.
  const shown = fields.map((field, n) => { if (!field || !['choice', 'choices'].includes(field.type) || !grow) return field; const had = new Set((field.options ?? []).map((one) => fold(one.label))), more = [...new Map(lines.flatMap((line) => (field.type === 'choices' ? (line[n] ?? '').split(/[,;\n]/) : [line[n] ?? '']).map((one) => one.trim()).filter((one) => one && !had.has(fold(one))).map((one) => [fold(one), one] as const))).values()].slice(0, 50); if (!more.length) return field; const made = more.map((label, k): Choice => ({ id: newId(), label, tone: TONES[((k + had.size) % 5) + 1]! })); fresh.set(field.id, made); return { ...field, options: [...(field.options ?? []), ...made] } })
  // Another row is meant by its name here, or by the number the old system gave it.
  const named = (of: string): Map<string, string[]> => { let had = names.get(of); if (!had) { names.set(of, had = new Map()); for (const row of box.all('row')) if (row.table === of && !row.bin) { const name = words(rowName(box as Box, row.id)); if (name) had.set(name, [...(had.get(name) ?? []), row.id]) } for (const [number, some] of numbersOf(box, of)) { const there = some.filter((id) => { const row = box.one('row', id); return row && !row.bin }); if (there.length) had.set(number, there) } } return had }
  const keyField = key === undefined ? undefined : fields[key], keyWord = (value: unknown) => wordOf(keyField?.type, value), by = new Map<string, Row[]>(); if (keyField) for (const row of rows) { const word = keyWord(row.values[keyField.id]); if (word) by.set(word, [...(by.get(word) ?? []), row]) }
  const origin = originOf(box, table.id, source), alive = new Map(rows.map((row) => [row.id, row])), prints = new Map<string, number>(), order = fields.flatMap((field, n) => (field ? [{ id: field.id, n }] : [])).sort((a, z) => (a.id < z.id ? -1 : 1))
  const numbers = lines.map((line, n) => { if (out.has(n)) return ''; const word = own === undefined ? '' : wordOf(fields[own]?.type, line[own]); if (word) return word; const print = printOf(order.map((one) => line[one.n] ?? '')), nth = (prints.get(print) ?? 0) + 1; prints.set(print, nth); return nth > 1 ? `${print}.${nth}` : print })
  const seen = new Map<string, number>(); for (const word of numbers) if (word) seen.set(word, (seen.get(word) ?? 0) + 1)
  const filled = heads.map((_, n) => lines.some((line, k) => !out.has(k) && !!line[n]?.trim()))
  const taken = new Set<string>(), used = fields.filter((one): one is Field => !!one), filed = new Map<string, Row[]>(); for (const row of rows) { const word = words(row.values[first.id]); filed.set(word, [...(filed.get(word) ?? []), row]) }
  const plan = lines.flatMap((line, n): IntoLine[] => {
    if (out.has(n)) return []
    const number = numbers[n]!, nameless = number.startsWith('~'), one: IntoLine = { n, name: '', does: 'same', values: {}, out: [], key: number, differs: [] }, wrong = (why: WhyOut, k?: number): void => { one.out.push({ why, ...(k === undefined ? {} : { column: heads[k]!.name, ...(fields[k] ? { field: fields[k] } : {}), said: line[k]! }) }) }, blank = new Set<string>()
    shown.forEach((field, k) => {
      const cell = (line[k] ?? '').trim(); if (!field) return
      if (!cell) { if (filled[k] && k !== own && k !== key && field.id !== first.id) blank.add(field.id); return }
      if (field.type === 'link') { const ids = cell.split(/[;\n]/).flatMap((part) => (part.trim() ? [named(field.to ?? '').get(words(part)) ?? []] : [])); if (ids.some((each) => each.length !== 1)) wrong('link', k); else one.values[field.id] = ids.flat(); return }
      if (field.type === 'picture' && field.id === table.sell?.picture) { const all = pictures(cell); if (all.length) one.values[field.id] = all; else wrong('kind', k); return }
      const value = readCell(box, columns[k]!, field, cell)
      if (value === ODD) wrong(field.type === 'choice' || field.type === 'choices' ? 'choice' : 'kind', k)
      else if (value !== undefined || field.type === 'check') one.values[field.id] = value
    })
    const cameAs = origin.rows.get(number), known = cameAs === undefined ? undefined : alive.get(cameAs), found = known ? [known] : keyField ? by.get(keyWord(line[key!])) ?? [] : [], text = (id: string) => (one.values[id] === undefined ? '' : String(one.values[id]))
    if (!nameless && (seen.get(number) ?? 0) > 1) wrong('twice', own)
    if (found.length > 1) wrong('shared', key)
    // Without anything that tells them apart, a line is there already when a row says all of it; each row answers for one line.
    const twin = known || (keyField && !nameless) ? undefined : (filed.get(words(one.values[first.id])) ?? []).find((row) => !taken.has(row.id) && used.every((field) => !(field.id in one.values) || agrees(field, one.values[field.id], row.values[field.id])))
    const row = twin ?? (found.length === 1 ? found[0] : undefined), stock = table.stock?.field; one.name = text(first.id) || String(row?.values[first.id] ?? '')
    if (row) { if (taken.has(row.id) && !one.out.length) wrong('twice', key ?? own); taken.add(row.id); one.row = row.id }
    if (!row && !one.values[first.id]) wrong('nameless')
    // How many there are of something is counted on its shelf: a sheet says it only of what is new.
    if (row && stock && stock in one.values) delete one.values[stock]
    // Thrown away here, and still there: that stands until somebody says otherwise.
    if (!row && keepLocal && cameAs !== undefined && !one.out.length) {
      const bin = box.one('row', cameAs); one.row = cameAs; one.away = true; one.name ||= String(bin?.values[first.id] ?? '')
      if (!take?.has(`${cameAs}${ALL}`)) return [{ ...one, values: {}, does: 'kept' }]
      if (!bin) { delete one.row; delete one.away; return [{ ...one, does: 'make' }] }
      return [{ ...one, does: 'change' }]
    }
    const told = row && origin.told.get(row.id), saw: Record<string, unknown> = {}
    // Emptied there, and never touched here: it is emptied here as well.
    if (row && keepLocal && told) for (const field of used) if (blank.has(field.id) && field.id !== stock && !(field.id in one.values) && !empty(told[field.id])) one.values[field.id] = undefined
    if (row) for (const [id, value] of Object.entries(one.values)) {
      const field = table.fields.find((each) => each.id === id)!, ours = row.values[id], had = !!told && id in told
      if (agrees(field, value, ours)) { delete one.values[id]; if (!had || !agrees(field, value, told[id])) saw[id] = value ?? null; continue }
      if (!keepLocal || (had ? agrees(field, ours, told[id]) : empty(ours))) continue
      const mine = take?.has(`${row.id} ${id}`) !== true; one.differs.push({ field: id, ours, theirs: value, both: !had || !agrees(field, value, told[id]), taken: !mine })
      if (mine) { delete one.values[id]; if (!had || !agrees(field, value, told[id])) saw[id] = value ?? null }
    }
    if (Object.keys(saw).length) one.saw = saw
    const moved = Object.keys(one.values), shut = row && moved.length && may(table, row) ? moved.find((id) => !may(table, row, id)) : undefined; if (row ? moved.length > 0 && (!may(table, row) || !!shut) : !may(table, undefined)) wrong('may', shut && to.indexOf(shut) >= 0 ? to.indexOf(shut) : undefined)
    return [{ ...one, does: one.out.length ? 'out' : !row ? 'make' : moved.length ? 'change' : one.differs.length ? 'kept' : 'same' }]
  })
  // A choice is added only for a line that comes in.
  const uses = new Set(plan.filter((one) => one.does === 'make' || one.does === 'change').flatMap((one) => Object.values(one.values).flatMap(list))); for (const [id, some] of fresh) { const left = some.filter((one) => uses.has(one.id)); if (left.length) fresh.set(id, left); else fresh.delete(id) }
  const came = [...new Set(origin.rows.values())].flatMap((id) => alive.get(id) ?? []), away = keepLocal ? came.filter((row) => !taken.has(row.id)) : [], part = away.length > Math.max(5, came.length / 2)
  const numberOf = new Map([...origin.rows].map(([number, row]) => [row, number])), gone = part ? [] : away.filter((row) => untouched(table, row, origin.told.get(row.id))).map((row): GoneRow => { const number = numberOf.get(row.id) ?? ''; return { row: row.id, name: String(row.values[first.id] ?? ''), ...(number.startsWith('~') ? {} : { key: String((keyField && row.values[keyField.id]) || number) }) } })
  return { table, lines: plan, fresh, columns, to, ...(own === undefined ? {} : { own }), ...(source === undefined ? {} : { source }), leftColumns, moneyProof: proofOf(box, { columns: heads, lines, twins, sums }, columns, fields, plan, alive), gone, ...(part ? { part: away.length } : {}), unitWarnings, asks }
}
/** Each column of money, all lines of the file against what will stand here for them. */
export function proofOf(box: Pick<Box, 'all' | 'one'>, { columns: heads, lines, twins, sums }: Pick<Studied, 'columns' | 'lines' | 'twins' | 'sums'>, columns: readonly Column[], fields: readonly (Field | undefined)[], plan: readonly IntoLine[], alive: ReadonlyMap<string, Row>): MoneyProof {
  const home = box.one('house', 'house')?.currency ?? 'USD', byLine = new Map(plan.map((one) => [one.n, one]))
  const all = fields.flatMap((field, k): MoneyProofColumn[] => {
    if (field?.type !== 'money') return []
    const currency = field.currency ?? columns[k]!.currency ?? home, said = (cell: string) => { const value = cell ? readCell(box, columns[k]!, field, cell) : ODD; return value === ODD ? undefined : rawToCents(cell, currency, columns[k]!.exact && JUST.test(cell) ? '.' : columns[k]!.point) }
    const col: MoneyProofColumn = { field: field.id, name: field.name, currency, sourceCents: 0, landedCents: 0, diffCents: 0, lines: [], on: [], outCents: 0, keptCents: 0, unread: 0, ok: true }; let rest = 0
    lines.forEach((line, n) => {
      const raw = (line[k] ?? '').trim(); if (!raw || sums.includes(n)) return
      const cents = said(raw), one = byLine.get(n); if (cents === undefined) { col.unread += 1; return } col.sourceCents += cents
      if (!one || twins.includes(n) || one.does === 'out') { col.outCents += cents; return }
      const row = one.row === undefined ? undefined : alive.get(one.row), value = field.id in one.values ? one.values[field.id] : row?.values[field.id], landed = landedToCents(value ?? 0, currency) ?? 0; if (one.away && one.does === 'kept') { col.keptCents -= cents; return } col.landedCents += landed; col.on.push(n)
      if (one.differs.some((each) => each.field === field.id && !each.taken)) col.keptCents += landed - cents
      else { col.lines.push({ n, name: one.name, field: field.id, column: heads[k]!.name, currency, raw, sourceCents: cents, landedCents: landed, diffCents: landed - cents }); rest += Math.abs(landed - cents) }
    })
    const total = sums.map((n) => said((lines[n]![k] ?? '').trim())).filter((one) => one !== undefined).at(-1); if (total !== undefined) col.toldCents = total
    col.diffCents = col.landedCents - col.sourceCents; col.ok = !rest && !col.outCents && !col.unread && (total === undefined || total === col.sourceCents)
    return col.sourceCents || col.lines.length || col.unread || total !== undefined ? [col] : []
  }), add = (pick: (one: MoneyProofColumn) => number) => all.reduce((sum, one) => sum + pick(one), 0)
  return { columns: all, sourceCents: add((one) => one.sourceCents), landedCents: add((one) => one.landedCents), diffCents: add((one) => one.diffCents), ok: all.every((one) => one.ok) }
}
export const doing = (plan: IntoPlan) => plan.lines.filter((one) => one.does === 'make' || one.does === 'change')
/** What it would write down although no row changes: numbers of the old system, and what it says now of a field that is kept as it is here. */
const learns = (box: Pick<Box, 'all'>, plan: IntoPlan): IntoLine[] => { const { rows } = originOf(box, plan.table.id, plan.source); return plan.lines.filter((one) => (one.does === 'same' || one.does === 'kept') && !!one.row && !one.away && (!!one.saw || (!!one.key && rows.get(one.key) !== one.row))) }
/** Why nothing may be brought in yet. A sum that does not agree needs a reason, in somebody's words. */
export const stops = (plan: IntoPlan, why = ''): 'asks' | 'sums' | undefined => (plan.asks.length ? 'asks' : !plan.moneyProof.ok && !why.trim() ? 'sums' : undefined)
/** Would anything be written down at all? */
export const brings = (box: Pick<Box, 'all'>, plan: IntoPlan, drop: readonly string[] = []): boolean => doing(plan).length > 0 || plan.gone.some((one) => drop.includes(one.row)) || learns(box, plan).length > 0
export interface How { /** Why the sums need not agree. */ why?: string; /** Rows that are gone from the old system and leave here as well. */ drop?: readonly string[]; /** The table was made for this sheet. */ fresh?: true }
/** Does what was shown: one step of undo, and one run that can be taken back whole. Nothing where nothing would change, and nothing while something is not settled. */
export function runInto(box: Box, plan: IntoPlan, file: string, { why, drop = [], fresh: madeFor }: How = {}): Haul | undefined {
  const { table, lines, fresh, leftColumns, moneyProof, columns } = plan, todo = doing(plan), quiet = learns(box, plan), leaves = plan.gone.filter((one) => drop.includes(one.row)); if (!brings(box, plan, drop) || stops(plan, why)) return undefined
  const nulls = (values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).map(([id, value]) => [id, value ?? null])), before = (row: Row) => ({ had: { at: row.at, by: row.by, ...(row.done ? { done: row.done } : {}), ...(row.bin ? { bin: row.bin } : {}) } }), keyed = (one: IntoLine) => ({ ...(one.key ? { key: one.key } : {}), ...(one.saw ? { saw: one.saw } : {}) })
  return box.together(() => {
    if (fresh.size) { const now = box.one('table', table.id) ?? table; box.patch('table', table.id, { fields: now.fields.map((field) => { const more = fresh.get(field.id); return more ? { ...field, options: [...(field.options ?? []), ...more] } : field }) }) }
    const newer = todo.filter((one) => one.does === 'make'), made = makeRows(box, table, newer.map((one) => one.values)), news = made.map((row, n): Haul['lines'][number] => ({ row: row.id, made: true, was: {}, now: nulls(row.values), ...keyed(newer[n]!) })), at = Date.now()
    const old = todo.filter((one) => one.does === 'change').flatMap((one): Haul['lines'] => { const row = box.one('row', one.row); if (!row) return []; const values = { ...row.values, ...one.values }; for (const id of Object.keys(one.values)) if (one.values[id] === undefined) delete values[id]; box.patch('row', row.id, { values, at, by: box.me, ...(one.away ? { bin: undefined } : {}) }); return [{ row: row.id, was: Object.fromEntries(Object.keys(one.values).map((id) => [id, row.values[id] ?? null])), now: nulls(one.values), ...before(row), ...keyed(one) }] })
    const less = leaves.flatMap(({ row: id }): Haul['lines'] => { const row = box.one('row', id); if (!row || row.bin) return []; box.patch('row', id, { bin: at }); return [{ row: id, was: {}, now: {}, binned: true, ...before(row) }] })
    // The sum here is read off the rows once they stand, not off what was meant to be written.
    const lands = new Map([...newer.map((one, n) => [one.n, made[n]!.id] as const), ...lines.flatMap((one) => (one.does !== 'out' && one.does !== 'make' && one.row && !(one.away && one.does === 'kept') ? [[one.n, one.row] as const] : []))]), standing = (col: MoneyProofColumn) => col.on.flatMap((n) => lands.get(n) ?? []).reduce((sum, id) => sum + (landedToCents(box.one('row', id)?.values[col.field] ?? 0, col.currency) ?? 0), 0)
    const money = moneyProof.columns.map((col) => { const landedCents = standing(col); return { field: col.field, name: col.name, currency: col.currency, sourceCents: col.sourceCents, landedCents, diffCents: landedCents - col.sourceCents, ...(col.outCents ? { outCents: col.outCents } : {}), ...(col.keptCents ? { keptCents: col.keptCents } : {}), ...(col.toldCents === undefined ? {} : { toldCents: col.toldCents }) } }), stayed = lines.filter((one) => one.does === 'out').length
    const proof = { ...(leftColumns.length ? { leftColumns } : {}), ...(money.length ? { money } : {}), ...(why?.trim() ? { why: why.trim() } : {}), ...(stayed ? { out: stayed } : {}) }
    return keepHaul(box, { file, table: table.id, lines: [...news, ...old, ...less, ...quiet.map((one) => ({ row: one.row!, was: {}, now: {}, ...keyed(one) }))], at, source: plan.source ?? sourceName(file), to: Object.fromEntries(columns.flatMap((one, n) => (plan.to[n] ? [[one.name, plan.to[n]]] : []))), ...(plan.own === undefined ? {} : { own: columns[plan.own]!.name }), ...(madeFor ? { fresh: madeFor } : {}), ...(fresh.size ? { grew: Object.fromEntries([...fresh].map(([id, some]) => [id, some.map((one) => one.id)])) } : {}), ...(Object.keys(proof).length ? { proof } : {}) })!
  })
}
/** The money of a sheet that becomes a table of its own: what cannot be read in it is kept as words and is in no sum. */
export const newProof = (box: Pick<Box, 'all' | 'one'>, found: Pick<Studied, 'lines' | 'columns' | 'twins' | 'sums'>, columns: readonly Column[], fields: readonly (Field | undefined)[], values: readonly (readonly unknown[])[], stays: ReadonlySet<number>): MoneyProof =>
  proofOf(box, found, columns, fields, found.lines.map((_, n): IntoLine => ({ n, name: '', does: stays.has(n) ? 'out' : 'make', out: [], differs: [], values: Object.fromEntries(fields.flatMap((field, k) => (field && values[n]![k] !== ODD ? [[field.id, values[n]![k]]] : []))) })), new Map())
/** A sheet as a table of its own, kept as a run like any other: it can be taken back whole, and the next sheet from there finds its lines again. */
export function runNew(box: Box, plan: Plan, words: { view: string; one: string }, file: string, proof: MoneyProof, { why, out = 0 }: { why?: string; out?: number } = {}): { table: Table; haul: Haul } | undefined {
  if (!proof.ok && !why?.trim()) return undefined
  return box.together(() => {
    const table = makeFrom(box, plan, words), rows = box.all('row').filter((one) => one.table === table.id).sort((a, z) => a.order - z.order), left = [...table.fields], to = plan.columns.map((column, n) => { if (plan.off?.has(n)) return undefined; const at = left.findIndex((field) => field.name === column.name); return at < 0 ? undefined : left.splice(0, at + 1).at(-1)!.id })
    const own = ownOf(table, plan, to) ?? keyOf(table, plan, to), prints = new Map<string, number>(), order = to.flatMap((id, n) => (id ? [{ id, n }] : [])).sort((a, z) => (a.id < z.id ? -1 : 1))
    const keys = plan.lines.map((line) => { const word = own === undefined ? '' : wordOf(table.fields.find((one) => one.id === to[own])?.type, line[own]); if (word) return word; const print = printOf(order.map((one) => line[one.n] ?? '')), nth = (prints.get(print) ?? 0) + 1; prints.set(print, nth); return nth > 1 ? `${print}.${nth}` : print })
    const leftColumns = plan.columns.flatMap((one, n) => (to[n] ? [] : [one.name])), money = proof.columns.map((col) => { const landedCents = rows.reduce((sum, row) => sum + (landedToCents(row.values[to[plan.columns.findIndex((one) => one.name === col.name)] ?? ''] ?? 0, col.currency) ?? 0), 0); return { field: col.field, name: col.name, currency: col.currency, sourceCents: col.sourceCents, landedCents, diffCents: landedCents - col.sourceCents, ...(col.outCents ? { outCents: col.outCents } : {}), ...(col.toldCents === undefined ? {} : { toldCents: col.toldCents }) } })
    const haul = keepHaul(box, { file, table: table.id, at: Date.now(), source: sourceName(file), fresh: true, to: Object.fromEntries(plan.columns.flatMap((one, n) => (to[n] ? [[one.name, to[n]]] : []))), ...(own === undefined ? {} : { own: plan.columns[own]!.name }), lines: rows.map((row, n) => ({ row: row.id, made: true as const, was: {}, now: Object.fromEntries(Object.entries(row.values).map(([id, value]) => [id, value ?? null])), key: keys[n]! })), proof: { ...(leftColumns.length ? { leftColumns } : {}), ...(money.length ? { money } : {}), ...(why?.trim() ? { why: why.trim() } : {}), ...(out ? { out } : {}) } })!
    return { table, haul }
  })
}
/** The lines that stayed out as a file of their own, as they were written, with why behind each: mended, it is brought again. */
export const leftFile = (heads: readonly string[], lines: readonly string[][], some: readonly { n: number; why: string }[], vi: boolean): string => `\ufeff${asCsv([[...heads, WHY[vi ? 1 : 0]], ...some.map(({ n, why }) => [...heads.map((_, k) => lines[n]![k] ?? ''), why])])}`
