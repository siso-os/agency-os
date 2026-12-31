// origin: siso build. What is in a sheet somebody brings: where its names are, what each column holds, which cells do not fit it, and
// which lines are there twice or only add the others up. Nothing is made yet; the page and an agent both read this first.
import type { Box } from '../base/box.ts'
import { iconFor } from '../base/icon-for.ts'
import { newId, type Choice, type Field, type FieldType, type Table } from '../base/model.ts'
import { TONES } from '../base/glyph-names.ts'
import { currencyOf, isAmount, isWrittenNumber, pointOf, readNumber } from '../base/number.ts'
import { fold } from '../base/words.ts'
import { filled, headIn, LOOKED } from './heading.ts'
import { orderOf, readDay, readHour, timeIn, type DayOrder } from '../fields/values.ts'

const YES = /^(yes|y|true|x|✓|☑|có|rồi)$/i, NO = /^(no|n|false|☐|không|chưa)$/i, MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, WEB = /^(https?:\/\/|www\.)\S+$/i, PHONE = /^\+?[\d ()./-]{8,}$/, PICTURE = /^https?:\/\/\S+\.(?:png|jpe?g|webp|gif|avif|svg)(?:[?#]\S*)?$/i, DAYLIKE = /^(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}(?!\d)|\d{1,2}(st|nd|rd|th)?[\s.-]+\p{L}{3,9}|\p{L}{3,9}\.?\s+\d{1,2}(st|nd|rd|th)?,?\s+\d{4}|\d{1,2}\s+(thg|tháng)\s*\d)/iu
/** Nearly all: one cell in ten may be odd, and none in a short column. */
const nearly = (all: string[], one: (words: string) => boolean) => all.length > 0 && all.filter(one).length >= all.length * .9
const isDay = (words: string) => DAYLIKE.test(words) && (readDay(words, 'dmy') ?? readDay(words, 'mdy')) !== undefined
/** Written like a day, also one that is in no calendar (30/02): it is never somebody's phone. */
const isPhone = (words: string) => PHONE.test(words) && !DAYLIKE.test(words)
const isFigure = (words: string) => isAmount(words) && !/^-?0\d/.test(words)

/** The addresses of pictures in a cell; nothing where something else stands there too. */
export const pictures = (words: string): string[] => { const all = words.split(/[\s,;|]+/).filter(Boolean); return all.every((one) => PICTURE.test(one)) ? all : [] }
const PLAIN = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/, MARKED = /^\D*[1-9]\d{0,2}[.,]\d{3}\D*$/
/** What nothing in the column settles, so that somebody is asked: whether 03/04 is in April or in March, whether 1.234 is more than a thousand, and
 *  whether a column that is nearly of one kind is that kind. */
export type Doubt = { of: 'order'; said: string } | { of: 'point'; said: string } | /** 0.2 is a fifth, or a fifth of one per cent */ { of: 'unit'; said: string } | { of: 'kind'; or: FieldType; n: number; all: number }
function kindDoubt(values: string[], type: FieldType): Doubt | undefined {
  const said = values.map((one) => one.trim()).filter(Boolean), all = said.length, many = (one: (words: string) => boolean) => said.filter(one).length; if (all < 3) return undefined
  if (type === 'number') return said.every((one) => one === '0' || one === '1') ? { of: 'kind', or: 'check', n: all, all } : said.every((one) => /^\d{9,15}$/.test(one)) && new Set(said).size === all ? { of: 'kind', or: 'phone', n: all, all } : undefined
  if (!['text', 'choice', 'long'].includes(type)) return undefined
  const tries: [FieldType, (words: string) => boolean][] = [['date', isDay], ['money', (one) => isFigure(one) && !!currencyOf(one)], ['number', (one) => isWrittenNumber(one)], ['email', (one) => MAIL.test(one)], ['picture', (one) => pictures(one).length > 0], ['phone', isPhone]]
  for (const [or, is] of tries) { const n = many(is); if (n >= all * .6 && n < all) return { of: 'kind', or, n, all } }
  return undefined
}

export function guess(values: string[], head = '', people?: ReadonlySet<string>): FieldType {
  const said = values.map((one) => one.trim()).filter(Boolean), few = new Set(said.map(fold)).size
  if (!said.length) return 'text'
  if (nearly(said, (one) => YES.test(one) || NO.test(one))) return 'check'
  if (nearly(said, isDay)) return 'date'
  if (nearly(said, isFigure) && said.filter((one) => currencyOf(one)).length >= said.length / 2) return 'money'
  if (nearly(said, (one) => one.endsWith('%') && isAmount(one))) return 'percent'
  if (/phone|mobile|\btel\b|điện thoại|sđt/i.test(head) && nearly(said, isPhone)) return 'phone'
  // A nought in front is a code: a postcode, an article. One of them is enough to leave the whole column as words.
  if (!said.some((one) => /^-?0\d/.test(one)) && nearly(said, (one) => isWrittenNumber(one) || (isFigure(one) && !currencyOf(one)))) return 'number'
  if (nearly(said, (one) => MAIL.test(one))) return 'email'
  if (nearly(said, (one) => pictures(one).length > 0)) return 'picture'
  if (nearly(said, (one) => WEB.test(one))) return 'url'
  if (nearly(said, isPhone)) return 'phone'
  if (people && nearly(said, (one) => people.has(fold(one)))) return 'person'
  if (said.length > 3 && few <= Math.min(12, said.length / 2)) return 'choice'
  return said.some((one) => one.length > 90 || one.includes('\n')) ? 'long' : 'text'
}
export interface Column { name: string; type: FieldType; /** What settles how its cells are read. */ order?: DayOrder; /** Its days come with the time. */ hour?: boolean; point?: '.' | ','; currency?: string; /** Its values are figures already, with a dot (an Excel file). */ exact?: boolean; /** What is under one in it is a part of the whole: 0.2 is 20%. */ share?: 'part' | 'percent'; /** Both orders of a day stand in it: one that can only be read one way is read so. */ mixed?: boolean; /** Nobody has said yet which of two it is. */ doubt?: Doubt }
export interface Sheet { name: string; cells: string[][]; exact?: boolean; merged?: number }
/** Over the column that says why a line stayed out: the file is mended and brought again, and that column is none of its own. */
export const WHY = ['Why it stayed out', 'Vì sao ở lại'] as const
const isWhy = (head: string | undefined) => WHY.some((one) => fold(one) === fold(head?.trim() ?? ''))
export interface Studied { name: string; columns: Column[]; lines: string[][]; /** Lines that are the same as one before, and lines that only add up. */ twins: number[]; sums: number[]; /** Which line the names were taken from; -1 where there are none. */ head: number; /** So many lines above it stay behind: titles, a banner over some columns, whose report it is. */ above: number }

/** A figure as Excel itself keeps one. What somebody typed there as words is still written their way. */
export const JUST = /^-?\d+(\.\d+)?(e[-+]?\d+)?$/i
/** How a column is read when it holds this kind of thing. */
export function settle(name: string, type: FieldType, values: string[], exact?: boolean): Column {
  const money = type === 'money' ? values.map(currencyOf).filter((one) => !!one) : [], many = new Map<string, number>()
  for (const one of money) many.set(one!, (many.get(one!) ?? 0) + 1)
  const figures = ['number', 'money', 'percent', 'rating'].includes(type) ? (exact ? values.filter((one) => !JUST.test(one)) : values) : [], point = figures.length ? pointOf(figures) : undefined, either = type === 'date' ? values.map((one) => PLAIN.exec(one)).filter((one) => !!one) : [], open = either.find((one) => one![1] !== one![2]), torn = figures.some((one) => pointOf([one]) === '.') && figures.some((one) => pointOf([one]) === ','), thousand = point && !torn ? undefined : figures.find((one) => MARKED.test(one))
  const share = type === 'percent' ? values.find((one) => !one.includes('%') && isAmount(one) && Math.abs(readNumber(one, 'en', exact ? '.' : point)) < 1 && readNumber(one, 'en', exact ? '.' : point) !== 0) : undefined, mixed = !!open && either.some((one) => Number(one![1]) > 12) && either.some((one) => Number(one![2]) > 12), unsure = mixed ? either.find((one) => Number(one![1]) <= 12 && Number(one![2]) <= 12 && one![1] !== one![2]) : undefined
  const doubt: Doubt | undefined = share ? { of: 'unit', said: share } : unsure ? { of: 'order', said: unsure.input.trim().split(/\s/)[0]! } : open && either.every((one) => Number(one![1]) <= 12 && Number(one![2]) <= 12) ? { of: 'order', said: open.input.trim().split(/\s/)[0]! } : thousand ? { of: 'point', said: thousand } : undefined
  return { name, type, exact, ...(mixed ? { mixed: true } : {}), ...(doubt ? { doubt } : {}), ...(type === 'date' ? { order: orderOf(values), ...(values.some((one) => timeIn(readHour(one))) ? { hour: true } : {}) } : {}), ...(['number', 'money', 'percent', 'rating'].includes(type) ? { point: pointOf(exact ? values.filter((one) => !JUST.test(one)) : values) } : {}), ...(many.size ? { currency: [...many].sort((a, z) => z[1] - a[1])[0]![0] } : {}) }
}
export const linesOf = (sheet: Sheet): string[][] => sheet.cells.filter((line) => line.some((one) => one.trim()))
const isTyped = (words: string) => isDay(words) || (isFigure(words) && !/^(19|20)\d\d$/.test(words))
/** The line with the names, where a column of days or amounts gives it away. */
export const headOf = (cells: string[][]) => headIn(cells, isTyped)
/** `head`: somebody said which line has the names; -1 for none of them. */
export function study(box: Pick<Box, 'all'>, sheet: Sheet, head?: number): Studied | null {
  const cells = linesOf(sheet), wide = cells.reduce((most, line) => Math.max(most, line.length), 0)
  if (!cells.length || !wide) return null
  // With no day and no amount to go by, the names are the first line about as wide as the rest.
  const usual = [...cells.map(filled)].sort((a, z) => a - z)[Math.floor(cells.length / 2)]!, told = head !== undefined && head < cells.length ? head : undefined, at = told === undefined ? headOf(cells) ?? Math.max(0, cells.slice(0, LOOKED).findIndex((line) => filled(line) >= Math.max(1, usual * .6))) : Math.max(0, told), top = cells[at]!
  const nameless = told === undefined ? top.some((one) => isDay(one) || (isFigure(one) && !/^(19|20)\d\d$/.test(one)) || MAIL.test(one)) : told < 0, body = cells.slice(nameless ? at : at + 1), used = Array.from({ length: wide }, (_, n) => n).filter((n) => !isWhy(top[n]) && (body.some((line) => line[n]?.trim()) || (!nameless && top[n]?.trim())))
  if (!body.length || !used.length) return null
  const lines = body.map((line) => used.map((n) => line[n]?.trim() ?? '')), people = new Set(box.all('person').filter((one) => !one.left).map((one) => fold(one.name))), names = new Map<string, number>()
  const columns = used.map((n, column) => { const values = lines.map((line) => line[column]!), said = nameless ? '' : (top[n] ?? '').trim().replace(/\s+/g, ' ') || '', name = said || String(column + 1), had = names.get(fold(name)) ?? 0; names.set(fold(name), had + 1); const type = column ? guess(values, said, people) : 'text', one = settle(had ? `${name} ${had + 1}` : name, type, values, sheet.exact), doubt = one.doubt ?? (column ? kindDoubt(values, type) : undefined); return doubt ? { ...one, doubt } : one })
  const seen = new Set<string>(), twins: number[] = [], sums: number[] = []
  lines.forEach((line, n) => { const key = JSON.stringify(line.map(fold)); if (seen.has(key)) twins.push(n); else seen.add(key); if (n >= lines.length - 2 && line.some((one) => /^(grand |sub)?totals?:?$|^sum:?$|^tổng( cộng)?:?$/i.test(one))) sums.push(n) })
  return { name: sheet.name, columns, lines, twins: twins.filter((n) => !sums.includes(n)), sums, head: nameless ? -1 : at, above: at }
}
export const ODD = Symbol('odd')
const labels = new WeakMap<Field, Map<string, string>>()
const optionsOf = (field: Field) => { let had = labels.get(field); if (!had) labels.set(field, had = new Map(field.options?.map((one) => [fold(one.label), one.id]))); return had }
/** The field a column becomes, with the choices found in it. */
export function fieldOf(column: Column, values: string[]): Field {
  const { type, name } = column, some = type === 'choice' ? values.filter(Boolean) : type === 'choices' ? values.flatMap((one) => one.split(/[,;\n]/).map((part) => part.trim()).filter(Boolean)) : [], options: Choice[] = [...new Map(some.map((one) => [fold(one), one])).values()].slice(0, 100).map((label, n) => ({ id: newId(), label, tone: TONES[(n % 5) + 1]! }))
  return { id: newId(), name, type, ...(type === 'date' && /\bdue\b|deadline|hạn/i.test(name) ? { due: true } : {}), ...(column.hour ? { hour: true } : {}), ...(column.currency ? { currency: column.currency } : {}), ...(options.length ? { options } : {}) }
}
/** One cell as its column reads it; ODD when it does not fit. */
export function readCell(box: Pick<Box, 'all'>, column: Column, field: Field, said: string): unknown {
  const words = said.trim()
  if (!words) return undefined
  const option = (one: string) => optionsOf(field).get(fold(one))
  switch (column.type) {
    case 'number': case 'money': case 'percent': case 'rating': {
      const money = currencyOf(words)
      if ((!(column.exact && JUST.test(words)) && !isAmount(words)) || (column.type === 'money' && money && column.currency && money !== column.currency) || (column.type === 'number' && !!money)) return ODD
      const n = column.exact && JUST.test(words) ? Number(words) : readNumber(words, undefined, column.point)
      if (column.type === 'percent' && column.share === 'part' && !words.includes('%') && Math.abs(n) <= 1) return Math.round(n * 1e10) / 1e8
      return !Number.isFinite(n) || (column.type === 'rating' && (n < 0 || n > 5)) ? ODD : n
    }
    case 'date': { const read = column.hour ? readHour : readDay; return isDay(words) ? read(words, column.order) ?? (column.mixed ? read(words, column.order === 'mdy' ? 'dmy' : 'mdy') : undefined) ?? ODD : ODD }
    case 'check': return YES.test(words) || words === '1' ? true : NO.test(words) || words === '0' ? undefined : ODD
    case 'choice': return option(words) ?? ODD
    case 'choices': { const ids = words.split(/[,;\n]/).map((one) => one.trim()).filter(Boolean).map(option); return ids.every((one) => !!one) ? ids : ODD }
    case 'person': { const parts = words.split(/[,;\n]/).map((one) => fold(one.trim())).filter(Boolean), ids = parts.flatMap((one) => box.all('person').find((who) => !who.left && (fold(who.name) === one || fold(who.email) === one))?.id ?? []); return ids.length === parts.length ? ids : ODD }
    case 'email': return MAIL.test(words) ? words : ODD
    case 'url': return WEB.test(words) ? words.replace(/^www\./i, 'https://www.') : ODD
    case 'picture': return pictures(words)[0] ?? ODD
    case 'phone': return PHONE.test(words) || /^\+?[\d ()./-]{5,}$/.test(words) ? words : ODD
    default: return words
  }
}
export interface Plan { name: string; columns: Column[]; lines: string[][]; /** Columns that stay behind. */ off?: ReadonlySet<number>; /** Every odd cell is kept, word for word, in a field beside its own. */ aside?: string }
/** The table a sheet becomes: one step of undo. */
export function makeFrom(box: Box, { name, columns, lines, off, aside }: Plan, words: { view: string; one: string } = { view: 'Everything', one: 'Row' }): Table {
  const used = columns.map((column, n) => ({ column, n })).filter(({ n }) => !off?.has(n)), fields = used.map(({ column, n }) => fieldOf(column, lines.map((line) => line[n] ?? ''))), odd = new Map<number, Field>()
  const rows = lines.map((line) => { const values: Record<string, unknown> = {}; used.forEach(({ column, n }, k) => { const said = line[n] ?? '', value = readCell(box, column, fields[k]!, said); if (value !== ODD) { values[fields[k]!.id] = value; return } if (aside === undefined) return; let field = odd.get(k); if (!field) odd.set(k, field = { id: newId(), name: `${column.name} ${aside}`, type: 'text' }); values[field.id] = said }); return values })
  return box.together(() => {
    const now = Date.now(), last = Math.max(0, ...box.all('table').map((one) => one.order)), table = box.put('table', { id: newId(), name, icon: iconFor(name), one: words.one, order: last + 1, fields: fields.flatMap((field, k) => { const more = odd.get(k); return more ? [field, more] : [field] }), views: [{ id: newId(), name: words.view, kind: 'grid', tests: [], sort: [], hidden: [] }], by: box.me, at: now })
    rows.forEach((values, n) => box.put('row', { id: newId(), table: table.id, order: n + 1, by: box.me, at: now, made: now, values }))
    return table
  })
}
