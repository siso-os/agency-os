// origin: a partner's rules, taken over as code and set on the box. Whom this business knows: every name, phone, address and number of somebody that stands
// in a field of its own. It is read out of what is there, so somebody written down a minute ago is hidden a minute later.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Kind, Row, Table } from '../base/model.ts'
import { lentTo } from './kept.ts'
import { digitsOf } from './numbers.ts'
import { placesOf } from './shelf.ts'
import { FAMILY, isEveryday } from './words.ts'

export type Reads = Pick<Box, 'all' | 'one'>
/** The tables whose rows were read so far, and how. `accounts`: the fields an account number stands in. */
export type TablesRead = Map<string, { table: Table; meets: boolean }> & { accounts?: Map<string, string[]> }
export interface Named { name: string; /** A person, so half of the name is theirs as well. */ person: boolean; /** What stands between the two ends of a name, in a column of its own: a word like many. */ cell?: boolean }
export interface Known { names: Named[]; places: string[]; phones: Set<string>; numbers: Set<string>; /** Long numbers that say nothing of anybody: what is printed on a thing. */ free: Set<string>; /** The words of what is sold, folded: none of them is somebody. */ goods: Set<string> }

const WHO = /^(?:contact|contact person|customer|client|name|full name|recipient|attention|owner|tenant|patient|guest|khach|khach hang|nguoi lien he|lien he|ten|ho ten|ho va ten|nguoi nhan)$/
const PLACE = /address|street|dia chi|deliver to|giao den/, NUMBER = /\b(?:tax|vat|iban|account|passport|id card|national id|insurance no|ma so thue|mst|cccd|cmnd|stk|so tai khoan)\b/
export const tail = (digits: string) => digits.slice(-9)
/** Two to four words that are nobody's trade: then each half of it is a person's too. */
const FIRM = /\b(?:gmbh|ag|kg|ltd|llc|inc|plc|co|corp|company|group|studio|shop|store|cafe|coffee|bakery|hotel|restaurant|bar|kitchen|school|clinic|house|homes|and|sons|the|of|cong ty|cua hang|quan|tiem|khach san|nha hang|truong|tnhh|cp)\b|[&\d]/
/** "Lê Ngọc Mai" is somebody though each word of it is one of every day, and "Vũ Hồng Quân" is no "quán". */
const isSomebody = (name: string) => {
  const all = name.trim().split(/\s+/); if (all.length < 2 || !all.every((one) => /^\p{Lu}/u.test(one))) return false
  const family = FAMILY.has(all[0]!.normalize('NFC').toLowerCase())
  return all.length < (family ? 6 : 5) && !FIRM.test(family ? fold(name).replace(/ (?:quan|truong|co)(?= |$)/g, ' ') : fold(name)) && (family || !all.every((one) => isEveryday(one.toLowerCase())))
}
/** A name in columns, in the order in which it is said: the family's, what stands between, and the given one. In English the given one comes first. */
const PIECES: [RegExp, number][] = [[/^(?:ho|ho dem|ho va ten dem|ho va dem|ho ten dem|ho va ten lot)$/, 1], [/^(?:ten dem|ten lot|dem|chu lot|chu dem)$/, 2], [/^ten(?: goi)?$/, 3], [/^(?:first name|given name|forename)$/, 4], [/^middle name$/, 5], [/^(?:last name|family name|surname)$/, 6]]
const FAMILIES = new Set([1, 6]), GIVEN = new Set([3, 4])
const pieceOf = (called: string) => PIECES.find(([is]) => is.test(called))?.[1]
export const none = (): Known => ({ names: [], places: [], phones: new Set(), numbers: new Set(), free: new Set(), goods: new Set() })

/** How the rows of a table are read. Where a family name has a column of its own there are people in it, whether they can be rung or not. */
export const readAs = (table: Table) => ({ table, meets: !table.sell && (table.fields.some((one) => one.type === 'phone' || one.type === 'email') || (table.fields.some((one) => FAMILIES.has(pieceOf(fold(one.name)) ?? 0)) && table.fields.some((one) => GIVEN.has(pieceOf(fold(one.name)) ?? 0)))) })
export function rowsOf(rows: Row[], box: Reads, tables: TablesRead = new Map()): Known {
  const out = none()
  for (const row of rows) {
    let has = tables.get(row.table)
    if (!has) { const table = box.one('table', row.table); if (!table) continue; tables.set(row.table, has = readAs(table)) }
    const { table, meets } = has, pieces: { text: string; is: number }[] = []
    for (const [n, field] of table.fields.entries()) {
      const value = row.values[field.id], text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
      if (!text) continue
      const called = fold(field.name)
      if (table.sell) { const digits = digitsOf(text); if (digits.length > 6 && digits.length === text.length) out.free.add(digits); if (!n) for (const word of fold(text).split(/[^a-z0-9]+/)) if (word.length > 1) out.goods.add(word); continue }
      if (field.type === 'phone') out.phones.add(tail(digitsOf(text)))
      else if (NUMBER.test(called)) out.numbers.add(digitsOf(text))
      else if (PLACE.test(called)) out.places.push(...placesOf(text))
      else if (field.type === 'text' && meets && (!n || WHO.test(called))) out.names.push({ name: text, person: isSomebody(text) })
      const piece = field.type === 'text' && meets ? pieceOf(called) : undefined
      // Each of them alone as well: a cell has no more of it than that.
      if (piece) { pieces.push({ text, is: piece }); if (n && !WHO.test(called)) out.names.push({ name: text, person: false, ...((piece === 2 || piece === 5) && !/\s/.test(text) ? { cell: true } : {}) }) }
    }
    if (pieces.length > 1) { const name = pieces.sort((a, z) => a.is - z.is).map((one) => one.text).join(' '); out.names.push({ name, person: isSomebody(name) }) }
  }
  return out
}
type Whose = { who?: unknown; name?: unknown; phone?: string; email?: string; place?: string; to?: { name?: string; phone?: string }; placed?: { name?: string; phone?: string; to?: string }; places?: { who?: string; phone?: string; place?: string }[]; number?: string; iban?: string; way?: string; agent?: boolean }
/** What each other kind of thing says of somebody. */
export const FROM: Partial<Record<Kind, (one: Whose, out: Known) => void>> = {
  person: (one, out) => { if (!one.agent) { out.names.push({ name: String(one.name ?? ''), person: true }); if (one.phone) out.phones.add(tail(digitsOf(one.phone))) } },
  thread: (one, out) => { const who = one.who as { name?: string; phone?: string } | undefined; if (who?.name && /\p{L}/u.test(who.name)) out.names.push({ name: who.name, person: true }); if (who?.phone) out.phones.add(tail(digitsOf(who.phone))) },
  order: (one, out) => { if (typeof one.who === 'string') out.names.push({ name: one.who, person: false }); if (one.place) out.places.push(...placesOf(one.place)); if (one.to?.name) out.names.push({ name: one.to.name, person: true }); if (one.to?.phone) out.phones.add(tail(digitsOf(one.to.phone))); if (one.placed?.name) out.names.push({ name: one.placed.name, person: false }); if (one.placed?.phone) out.phones.add(tail(digitsOf(one.placed.phone))); if (one.placed?.to) out.places.push(...placesOf(one.placed.to)) },
  bill: (one, out) => { if (typeof one.who === 'string') out.names.push({ name: one.who, person: false }) },
  visit: (one, out) => { out.names.push({ name: String(one.name ?? ''), person: true }) },
  claim: (one, out) => { out.names.push({ name: String(one.who ?? ''), person: true }); if (one.phone) out.phones.add(tail(digitsOf(one.phone))) },
  errand: (one, out) => { out.names.push({ name: String(one.who ?? ''), person: true }); if (one.phone) out.phones.add(tail(digitsOf(one.phone))); if (one.place) out.places.push(...placesOf(one.place)) },
  buyer: (one, out) => { for (const each of one.places ?? []) { if (each.who) out.names.push({ name: each.who, person: true }); if (each.phone) out.phones.add(tail(digitsOf(each.phone))); if (each.place) out.places.push(...placesOf(each.place)) } },
  account: (one, out) => { if (one.number) out.numbers.add(digitsOf(one.number)) },
  entry: (one, out) => { if (one.iban) out.numbers.add(digitsOf(one.iban)) },
}
/** A list of the box is another one as soon as anything in it changed: what did not is not read again. */
const read = new WeakMap<object, { known: Known; with?: object }>()
/** All of it. From the kept book when that is certain to be complete, and else read out of everything. */
export function knownIn(box: Reads): Known[] { const lent = lentTo(box); return (lent && !lent.theirs && lent.book.known()) || readAll(box) }
function readAll(box: Reads): Known[] {
  const all: Known[] = [], from = (list: object[], make: () => Known, beside?: object[]) => { let had = read.get(list); if (!had || had.with !== beside) read.set(list, had = { known: make(), ...(beside ? { with: beside } : {}) }); all.push(had.known) }
  from(box.all('row'), () => rowsOf(box.all('row'), box), box.all('table'))
  for (const [of, take] of Object.entries(FROM) as [Kind, (one: Whose, out: Known) => void][]) { const list = box.all(of); from(list, () => { const out = none(); for (const one of list) take(one as Whose, out); return out }) }
  return all
}
