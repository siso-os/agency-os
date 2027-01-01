// origin: a partner's rules, taken over as code and set on our own tables.
// Many products out of one file. A line is found by its code. An empty cell changes nothing, a word in brackets empties one, and a value that is there
// already is no change, so the same file read again does nothing. Everything is said before anything is written; what is written is one step, kept as one
// run, and a run can be taken back as a whole later: what somebody changed since stays as they left it. No page in here.
import { isFormulaLike, minorDigits, safeCsvCell } from '@siso-blocks/bos'
import { holdersOf, type Holder } from './holders.ts'
export { holdersOf, type Holder } from './holders.ts'
import { newId, type Field, type Haul, type Row, type Table } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { same } from '../base/merge.ts'
import { makeRow } from '../fields/values.ts'
import { centsIn, textIn, type Thing } from './list.ts'
import { cellOf, fillFields } from './many.ts'
import { canSetFacts, validFactEdit } from './specs.ts'
import { readFact } from './measure.ts'
import { type Approved, withLabels, gapTable, gapId, possibleGaps, gapsFor, skipCell } from './gaps.ts'
import { costIn } from '../goods-prices/reprice.ts'

const YES = new Set(['yes', 'y', '1', 'true', 'x', '✓', 'co', 'roi', 'on']), NO = new Set(['no', 'n', '0', 'false', 'khong', 'an', 'off'])
/** In a cell, to empty it: [clear], [xoá]. */
const EMPTIES = new Set(['[clear]', '[empty]', '[delete]', '[xoa]', '[xoa trong]']), CODES = ['sku', 'code', 'barcode', 'item code', 'product code', 'ma', 'ma hang', 'ma vach', 'ma sp', 'ma san pham'], NAMES = ['name', 'product', 'product name', 'ten', 'ten hang', 'ten san pham', 'san pham'], PRICES = ['price', 'retail price', 'gia', 'gia ban', 'gia le']

export type Why = 'groupMismatch' | /** two lines with one code */ 'twice' | /** two products with this code */ 'shared' | /** no product with this code */ 'unknown' | /** it was thrown away */ 'binned' | /** a new one without a name */ 'nameless' | /** its name or its price cannot be emptied */ 'keeps' | /** not a number */ 'number' | /** not one of the choices */ 'choice' | /** neither yes nor no */ 'yesno' | /** a size without the family it is one of */ 'family' | /** less than it cost */ 'cost' | /** not theirs to change */ 'may'
export interface Bad { why: Why; field?: Field; said?: string }
export interface Change { field: Field; was: string; now: string; value: unknown }
export interface Line { /** In the file, counted as a spreadsheet does. */ at: number; code: string; name: string; does: 'make' | 'change' | 'same' | 'wrong'; one?: Thing; changes: Change[]; bad: Bad[] }
export interface Read { gaps?: true; heads: { name: string; field?: Field }[]; lines: Line[]; /** Lines with something in them and no code. */ codeless: number; stop?: 'empty' | 'nocode'; /** Of what it would do, and of what stands there now: another catalogue, or another file, has another one. */ print: string }

/** The columns a file may fill: what a product needs, what it costs in every place, the sizes, and whether it stands in the online shop. */
export function fileFields(table: Table): Field[] {
  const sell = table.sell!, ids = [table.fields[0]!.id, ...fillFields(table).map((one) => one.id), sell.specs?.kind, sell.was, ...(sell.channels ?? []).map((one) => one.field), sell.family, ...(sell.options ?? []), table.stock?.low, table.stock?.cost, sell.online, ...(sell.channels ?? []).map((one) => one.on)]
  return [...new Set(ids)].flatMap((id) => { const field = table.fields.find((one) => one.id === id); return field && (['text', 'long', 'number', 'money', 'percent', 'choice', 'url'].includes(field.type) || (field.type === 'check' && (id === sell.online || !!sell.channels?.some((one) => one.on === id)))) ? [field] : [] })
}
function headed(table: Table, name: string, fields: Field[], taken: Set<string>): Field | undefined {
  const said = fold(name).replace(/\([^)]*\)|[*:]/g, '').trim(), sell = table.sell!, free = fields.filter((one) => !taken.has(one.id)), byId = (id: string | undefined) => free.find((one) => one.id === id); if (!said) return
  return free.find((one) => fold(one.name) === said) ?? byId(sell.channels?.find((one) => fold(one.name) === said)?.field) ?? (CODES.includes(said) ? byId(sell.code) : NAMES.includes(said) ? byId(table.fields[0]!.id) : PRICES.includes(said) ? byId(sell.price) : undefined)
}
const bare = (code: string) => code.trim().toLowerCase(), saysOf = (table: Table, row: Row, field: Field) => (field.type === 'check' ? (row.values[field.id] ? 'yes' : 'no') : textIn(table, row, field.id))
/** Short, the same for the same words, and good enough to see that something moved. */
function printOf(words: string): string { let a = 0x811c9dc5, z = 0x1b873593; for (let n = 0; n < words.length; n += 1) { const c = words.charCodeAt(n); a = Math.imul(a ^ c, 0x01000193); z = Math.imul(z ^ c, 0x85ebca6b) ^ (z >>> 13) } return (a >>> 0).toString(36) + (z >>> 0).toString(36) }

export interface How { currency: string; /** Make the ones that are not there yet. */ fresh?: boolean; may?: (table: Table, row: Row | undefined, field: string) => boolean; /** The codes of what was thrown away. */ binned?: ReadonlySet<string> }
export function readFile(all: readonly Thing[], table: Table, cells: string[][], { currency, fresh, may = () => true, binned }: How): Read {
  const fields = fileFields(table), sell = table.sell!, taken = new Set<string>(), top = cells.findIndex((line) => line.some((one) => one.trim())), none: Read = { heads: [], lines: [], codeless: 0, stop: 'empty', print: '' }; if (top < 0) return none
  const marker = gapTable(cells), gaps = marker !== undefined, allowed = gaps ? possibleGaps(table) : []
  if (gaps && marker !== table.id) return { ...none,stop:'nocode' }
  const heads = cells[top]!.map((name,index) => {
    const field = !gaps ? headed(table, name, fields, taken) : !index ? fields.find(f=>f.id===sell.code) : allowed.find(f=>f.id===gapId(name) && !taken.has(f.id))
    if (field) taken.add(field.id); return { name: name.trim(), ...(field ? { field } : {}) } }), codeAt = heads.findIndex((one) => one.field && one.field.id === sell.code); if (codeAt < 0) return { ...none, heads, stop: 'nocode' }
  const mine = all.filter((one) => one.table.id === table.id), by = new Map<string, Thing | null>(), seen = new Map<string, number>(); for (const one of mine) { const code = bare(one.code); if (code) by.set(code, by.has(code) ? null : one) }
  const codeOf = (value='') => gaps ? value.trim().replace(/^'(?=[=+@-])/, '') : value.trim()
  const body = cells.slice(top + 1).map((line, n) => ({ line, at: top + n + 2, code: codeOf(line[codeAt]) })).filter(({ line }) => line.some((one) => one.trim())); for (const { code } of body) if (code) seen.set(bare(code), (seen.get(bare(code)) ?? 0) + 1)
  const lines = body.filter(({ code }) => code).map(({ line, at, code }): Line => {
    const found = by.get(bare(code)), one = found ?? undefined, out: Line = { at, code, name: one?.name ?? '', does: 'same', ...(one ? { one } : {}), changes: [], bad: [] }, wrong = (bad: Bad): Line => ({ ...out, does: 'wrong', bad: [bad] })
    if (seen.get(bare(code))! > 1) return wrong({ why: 'twice' })
    if (found === null) return wrong({ why: 'shared' })
    if (!one && binned?.has(bare(code))) return wrong({ why: 'binned' })
    if (!one && (gaps || !fresh)) return wrong({ why: 'unknown' })
    const open = gaps && one ? new Set(gapsFor(table,one.row).map(f=>f.id)) : undefined
    heads.forEach(({ field }, n) => {
      const typed = line[n]?.trim() ?? ''; if (!field || !typed || (one && n === codeAt) || (open && (typed === skipCell || !open.has(field.id) || EMPTIES.has(fold(typed))))) return
      const was = one ? saysOf(table, one.row, field) : '', bad = (why: Why) => { out.bad.push({ why, field, said: typed }) }, put = (value: unknown, now: string) => { if (may(table, one?.row, field.id)) out.changes.push({ field, was, now, value }); else bad('may') }
      if (EMPTIES.has(fold(typed))) { if (n === codeAt || field.id === table.fields[0]!.id || field.id === sell.price) bad('keeps'); else if (one && was && was !== 'no') put(undefined, ''); return }
      if (field.type === 'check') { const said = fold(typed), on = YES.has(said) ? true : NO.has(said) ? false : undefined; if (on === undefined) bad('yesno'); else if (on !== (one ? !!one.row.values[field.id] : false)) put(on || undefined, on ? 'yes' : 'no'); return }
      if (one && typed === was) return
      const value = field.fact?.unit ? readFact(field,typed) : cellOf(field, typed, currency); if (value === null || value === undefined) { bad(field.type === 'choice' ? 'choice' : 'number'); return }
      if (one && same(value, one.row.values[field.id])) return
      put(value, field.type === 'choice' ? field.options!.find((each) => each.id === value)!.label : String(value))
    })
    const said = (id: string | undefined) => { const change = out.changes.find((each) => each.field.id === id); return change ? change.value : id ? one?.row.values[id] : undefined }
    if (gaps && one && !validFactEdit(table,one.row,{...one.row,values:{...one.row.values,...Object.fromEntries(out.changes.map(c=>[c.field.id,c.value]))}})) out.bad.push({why:'groupMismatch'})
    if (!one) { out.name = String(said(table.fields[0]!.id) ?? ''); if (!out.name) out.bad.push({ why: 'nameless' }) }
    if (sell.family && !said(sell.family) && sell.options?.some((id) => out.changes.some((each) => each.field.id === id && each.value !== undefined))) out.bad.push({ why: 'family' })
    const cost = table.stock?.cost ? centsIn(said(table.stock.cost), currency) ?? (one && costIn(one)) : undefined
    for (const id of [sell.price, ...(sell.channels ?? []).map((each) => each.field)]) { const change = out.changes.find((each) => each.field.id === id), cents = change && centsIn(change.value, change.field.currency ?? currency); if (cost !== undefined && cents !== undefined && cents < cost) out.bad.push({ why: 'cost', field: change!.field, said: change!.now }) }
    return { ...out, does: out.bad.length ? 'wrong' : !one ? 'make' : out.changes.length ? 'change' : 'same' }
  })
  return { ...(gaps ? {gaps:true as const} : {}), heads, lines, codeless: body.filter(({ code }) => !code).length, print: printOf(JSON.stringify(lines.map((each) => [each.code, each.does, each.changes.map((one) => [one.field.id, one.was, one.value ?? null])]))) }
}
/** Does what was shown, and only that: when the catalogue moved in between it does nothing and says so. */
export function runFile(box: Box, table: Table, name: string, shown: Read, now: Read, labels: Approved[] = []): Haul | 'moved' | 'nothing' {
  const todo = now.lines.filter((one) => one.does === 'make' || one.does === 'change'); if (shown.print !== now.print || shown.gaps !== now.gaps) return 'moved';
  if (now.gaps && todo.some(line => {
    const row = box.one('row',line.one?.id), live = box.one('table',table.id)
    if (!row || row.bin || !live?.sell || !same(live.sell,table.sell) || !same(live.fields,table.fields)) return true
    const empty = new Set(gapsFor(live,row).map(f=>f.id))
    return line.changes.some(c=>!empty.has(c.field.id))
  })) return 'moved'
  if (!todo.length) return 'nothing'
  const used = labels.filter(l=>todo.some(line=>line.changes.some(c=>c.field.id===l.field && c.value===l.id)))
  if (used.length && (!now.gaps || !canSetFacts(box,box.one('person',box.me)!))) return 'moved'
  return box.together(() => {
    if(used.length)box.patch('table',table.id,{...withLabels(box.one('table',table.id)!,used),at:Date.now(),by:box.me})
    const at = Date.now(), lines = todo.map((line): Haul['lines'][number] => {
      const next = Object.fromEntries(line.changes.map((one) => [one.field.id, one.value ?? null]))
      if (!line.one) return { row: makeRow(box, table, Object.fromEntries(Object.entries(next).filter(([, value]) => value !== null))).id, made: true, was: {}, now: next }
      const row = box.one('row', line.one.id)!; box.patch('row', row.id, { values: { ...row.values, ...Object.fromEntries(Object.entries(next).map(([id, value]) => [id, value ?? undefined])) }, at, by: box.me })
      return { row: row.id, was: Object.fromEntries(line.changes.map((one) => [one.field.id, row.values[one.field.id] ?? null])), now: next }
    })
    return keepHaul(box, { file: name, table: table.id, lines, at, ...(now.gaps ? {gaps:now.print} : {}), ...(used.length ? {addedLabels:used} : {}) })!
  })
}
const MUCH = 250_000
/** Writes down what a file did. A long one is kept in several, so that no single one is too big to be sent; they go back as one. */
export function keepHaul(box: Box, { lines, ...rest }: Pick<Haul, 'addedLabels' | 'gaps' | 'file' | 'table' | 'lines' | 'at' | 'with' | 'until' | 'fresh' | 'source' | 'own' | 'to' | 'grew' | 'proof'>): Haul | undefined {
  const parts: Haul['lines'][] = []; let size = Infinity; for (const line of lines) { const own = JSON.stringify(line).length; if (size + own > MUCH) { parts.push([]); size = 0 } parts.at(-1)!.push(line); size += own }
  const word = rest.with ?? (parts.length > 1 ? newId() : undefined); let first: Haul | undefined
  for (const part of parts) { const one = box.put('haul', { ...rest, id: newId(), lines: part, by: box.me, ...(word ? { with: word } : {}) }) as Haul; first ??= one }
  return first
}
/** All that was one step with it. */
export const stepOf = (box: Pick<Box, 'all'>, haul: Haul): Haul[] => (haul.with ? box.all('haul').filter((one) => one.with === haul.with) : [haul])
type Did = Haul['lines'][number]
/** A line that only says what stood in the old system changed nothing here. */
const wrote = (line: Did): boolean => !!line.made || !!line.binned || Object.keys(line.now).length > 0 || !!line.had?.bin
export const linesIn = (box: Pick<Box, 'all'>, haul: Haul): number => stepOf(box, haul).reduce((n, one) => n + one.lines.filter(wrote).length, 0)
/** One of each step, the newest first. */
export const steps = (all: readonly Haul[]): Haul[] => { const seen = new Set<string>(); return [...all].sort((a, z) => z.at - a.at).filter((one) => { const word = one.with ?? one.id; return seen.has(word) ? false : !!seen.add(word) }) }
export const mayGoBack = (haul: Haul, at = Date.now()): boolean => !haul.back && (haul.until === undefined || at < haul.until)
/** How many there are is written as a number and kept as a count of that day: the same number is no change. */
const counted = (value: unknown, said: unknown): unknown => (typeof said === 'number' && typeof value === 'object' && value !== null && 'n' in value && 'on' in value ? value.n : value)
export type Stays = 'gone' | 'moved' | 'used' | /** a later sheet changed it again */ 'later'
/** What taking it back would do, line by line: back as it was, or left alone, with why. */
export function backOf(box: Pick<Box, 'one' | 'all'>, haul: Haul): { row: string; name: string; stays?: Stays; /** What stands on it. */ by?: Holder }[] {
  const step = stepOf(box, haul), used = holdersOf(box, new Set(step.flatMap((one) => one.lines.flatMap((line) => (line.made ? [line.row] : []))))), later = new Set(box.all('haul').flatMap((one) => (one.source === undefined || one.back || one.at < haul.at || step.includes(one) ? [] : one.lines.flatMap((line) => (wrote(line) ? [line.row] : []))))), first = box.one('table', haul.table)?.fields[0]?.id ?? ''
  return haul.lines.filter(wrote).map(({ row: id, made, now, binned }) => {
    const row = box.one('row', id), name = String(row?.values[first] ?? ''); if (binned && row) return row.bin ? { row: id, name } : { row: id, name, stays: 'moved' }; if (!row || row.bin) return { row: id, name, stays: 'gone' }
    if (haul.source !== undefined && later.has(id)) return { row: id, name, stays: 'later' }
    if (Object.entries(now).some(([field, value]) => !same(counted(row.values[field], value) ?? null, value))) return { row: id, name, stays: 'moved' }
    return made && (used.has(id) || row.at > haul.at + 1000) ? { row: id, name, stays: used.has(id) ? 'used' : 'moved', ...(used.has(id) ? { by: used.get(id)! } : {}) } : { row: id, name }
  })
}
/** The row as it stood before. Who wrote it last is only said again where that is the one who takes it back: nobody writes in somebody else's name. */
function asBefore(box: Box, row: Row, { was, had }: Did, at: number): void {
  const values = { ...row.values }; for (const [field, value] of Object.entries(was)) if (value === null) delete values[field]; else values[field] = value
  box.patch('row', row.id, { values, ...(had && had.by === box.me ? { at: had.at, by: had.by } : { at, by: box.me }), ...(had?.bin ? { bin: had.bin } : {}) }); if (had && box.one('row', row.id)?.done !== had.done) box.patch('row', row.id, { done: had.done })
}
/** The choices it brought leave with it, unless a row has one of them by now. */
function lessChoices(box: Box, table: string, grew: Record<string, string[]>): void {
  const now = box.one('table', table); if (!now) return
  const uses = new Set(box.all('row').filter((row) => row.table === table).flatMap((row) => Object.keys(grew).flatMap((field) => { const said = row.values[field]; return Array.isArray(said) ? said.map(String) : [String(said ?? '')] })))
  box.patch('table', table, { fields: now.fields.map((field) => { const some = grew[field.id]; return some && field.options ? { ...field, options: field.options.filter((one) => !some.includes(one.id) || uses.has(one.id)) } : field }) })
}
/** Takes the whole run back, once. What was made goes to the bin, or altogether where it came from an old system and whoever takes it back sees all there is;
 *  what somebody changed since stays, and so does what something was built on. */
export function takeBack(box: Box, id: string, selected?:ReadonlySet<string>): number {
  const asked = box.one('haul', id), at = Date.now(); if (!asked || !mayGoBack(asked, at)) return 0
  const all = stepOf(box, asked).filter((one) => !one.back && one.by === asked.by), plans = all.map((haul) => new Map(backOf(box, haul).map((one) => [one.row, one])))
  const who = box.one('person', box.me), sees = box.whole || (who?.access === 'owner' && !who.agent)
  return box.together(() => {
    let sum = 0; all.forEach((haul, k) => {
      const prior = new Set(haul.partial?.flatMap(b=>b.rows)), rows:string[] = []
      let n = 0; for (const line of haul.lines) {
        if (prior.has(line.row) || (selected && !selected.has(line.row))) continue
        const { row: of, made, was, binned } = line; if (!wrote(line) || plans[k]!.get(of)!.stays) continue
        const row = box.one('row', of)!; rows.push(of); n += 1; if (binned) box.patch('row', of, { bin: undefined, ...(line.had?.by === box.me ? { at: line.had.at } : {}) }); else if (made && haul.source !== undefined && sees) box.drop('row', of); else if (!made && haul.source !== undefined) asBefore(box, row, line, at); else if (made) box.patch('row', of, { bin: at }); else box.patch('row', of, { values: { ...row.values, ...Object.fromEntries(Object.entries(was).map(([field, value]) => [field, value ?? undefined])) }, at, by: box.me })
      }
      if (selected && !n) return
      const partial = [...(haul.partial ?? []),{at,by:box.me,rows}]
      if (selected && prior.size+n<haul.lines.length) box.patch('haul',haul.id,{partial})
      else box.patch('haul',haul.id,{back:{at,by:box.me,n:n+prior.size}})
      sum += n
    })
    for (const haul of all) if (haul.grew && box.one('haul',haul.id)?.back) lessChoices(box, haul.table, haul.grew)
    return sum
  })
}
/** The products as such a file, to fill in with a spreadsheet: brought in again untouched it changes nothing. A price worked out by a rule stays empty. */
export function exportColumns(table: Table, sees: (field: Field) => boolean = () => true): Field[] {
  const code = table.sell!.code, fields = fileFields(table).filter(sees)
  return [...fields.filter((one) => one.id === code), ...fields.filter((one) => one.id !== code)]
}
export function asFile(some: readonly Thing[], table: Table, sees: (field: Field) => boolean = () => true): string[][] {
  const sorted = exportColumns(table, sees)
  return [sorted.map((one) => one.name), ...some.filter((one) => one.table.id === table.id && one.code).map((one) => sorted.map((field) => (field.type === 'money' && typeof one.row.values[field.id] === 'number' ? (one.row.values[field.id] as number).toFixed(minorDigits(field.currency ?? one.currency)) : saysOf(table, one.row, field))))]
}
export const asCsv = (cells: string[][]) => cells.map((line) => line.map((one) => { const safe = isFormulaLike(one) ? `'${one}` : one; return /[",;\r\n]/.test(safe) || /^\s|\s$/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safeCsvCell(one) }).join(',')).join('\r\n')
