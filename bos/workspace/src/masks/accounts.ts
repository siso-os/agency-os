// origin: siso build. Account numbers, and the links that open a paper as the customer: an AI app of somebody's reads neither, in whatever shape and
// in whatever tool, and no setting of the house opens them. The door before every app asks here (`door.ts`), and what a tool searches for an
// app has them taken out before it looks (`hands/deeds.ts`), so nobody finds one out a digit at a time.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Entry, Kind, Kinds, Letter, Order, Row, Site, Statement, Table } from '../base/model.ts'
import { lentTo } from './kept.ts'
import { daysIn, digitsOf, isGrouped, MONEY_AFTER, MONEY_BEFORE } from './numbers.ts'

export const HIDDEN = '[ACCOUNT_HIDDEN]', SHUT = '[LINK_HIDDEN]'
/** It was written from what an app was told, so the real one would be lost. */
export const saysHidden = (one: unknown): boolean => { const text = JSON.stringify(one) ?? ''; return text.includes('ACCOUNT_HIDDEN') || text.includes('LINK_HIDDEN') }

type Reads = Pick<Box, 'all' | 'one'>
/** `numbers`: what is known to be one, without its spaces. `fronts`: the keys of pages everybody may open. */
export interface Accounts { numbers: Pick<Set<string>, 'has'> & Iterable<string>; fronts: Set<string> }
export const bare = (text: string) => text.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '').toUpperCase()
const FIELD = /\b(?:iban|bic|swift|account|acct|konto|kontonummer|compte|cuenta|conto|rekening|routing|aba|sort code|clabe|bsb|stk|so tai khoan|tai khoan|so tk)\b/
const LONG = /(?<![\p{L}\p{N}])\d(?:[ \u00a0.-]?\d){5,}(?![\p{L}\p{N}])/gu
/** Where a number of ours or of somebody we pay is written down as one. */
const PLACES = new Set(['iban', 'number', 'account', 'acct', 'sort', 'routing', 'clabe', 'bic', 'swift', 'code', 'reads'])
const found = new WeakMap<readonly unknown[], Accounts>()
/** Every account number this house has written down somewhere, and what a bank wrote in its lines: all long numbers there, for a bank says whose they are in no fixed way. */
export function accountsIn(box: Reads): Accounts { const lent = lentTo(box); return lent?.book.accounts(lent.theirs ? box : undefined) ?? readAll(box) }
/** What a record says is an account number, or has where one is written down. */
export function saidIn(of: Kind, one: unknown): string[] {
  const out: string[] = [], put = (each: unknown) => { if (typeof each === 'string') { const said = bare(each); if (said.replace(/\D/g, '').length >= 5) out.push(said) } }
  const inside = (each: unknown, named = false): void => { if (Array.isArray(each)) for (const every of each) { if (named) put(every); inside(every, named) } else if (each && typeof each === 'object') for (const [key, value] of Object.entries(each)) { if (named && PLACES.has(key)) { put(value); if (Array.isArray(value)) value.forEach(put) } inside(value, named || key === 'payto' || key === 'accounts') } }
  if (of === 'account') inside(one, true); else if (of === 'payee' || of === 'house' || of === 'person' || of === 'bill' || of === 'buy') inside(one)
  if (of === 'bill' || of === 'entry') put((one as { iban?: string }).iban)
  return out
}
/** Long numbers a bank wrote: whose they are is not said there. */
export function longIn(of: Kind, one: unknown): string[] {
  if (of === 'entry') { const { words, who, mark } = one as Entry; return [words, who, mark].flatMap((said) => runsIn(said ?? '')) }
  return of === 'statement' ? runsIn((one as Statement).name) : []
}
/** The fields of each table that hold one. */
export const fieldsOf = (tables: readonly Table[]) => new Map(tables.flatMap((table) => { const fields = table.fields.filter((one) => FIELD.test(fold(one.name))).map((one) => one.id); return fields.length ? [[table.id, fields] as const] : [] }))
export const frontsOf = (sites: readonly Site[]) => new Set(sites.filter((one) => one.on).map((one) => one.key))
function readAll(box: Reads): Accounts {
  const entries = box.all('entry'), had = found.get(entries), numbers = new Set<string>()
  if (had && stamp.get(had) === marks(box)) return had
  for (const kind of ['account', 'payee', 'house', 'person', 'bill', 'buy', 'entry'] as const) for (const one of box.all(kind)) for (const said of saidIn(kind, one)) numbers.add(said)
  const ours = new Set([...box.all('bill').map((one) => bare(one.number)), ...box.all('order').map((one: Order) => bare(one.number))])
  for (const kind of ['entry', 'statement'] as const) for (const one of box.all(kind)) for (const run of longIn(kind, one)) if (!ours.has(run)) numbers.add(run)
  const fields = fieldsOf(box.all('table'))
  if (fields.size) for (const row of box.all('row') as readonly Row[]) for (const one of fields.get(row.table) ?? []) { const said = row.values[one]; if (typeof said === 'string') { const number = bare(said); if (number.replace(/\D/g, '').length >= 5) numbers.add(number) } }
  const all: Accounts = { numbers, fronts: frontsOf(box.all('site')) }; found.set(entries, all); stamp.set(all, marks(box)); return all
}
/** Which lists it was read from: another one is there as soon as anything in it changes. */
const stamp = new WeakMap<Accounts, string>(), names = new WeakMap<object, number>(); let last = 0
const marks = (box: Reads) => (['account', 'payee', 'house', 'person', 'bill', 'buy', 'order', 'statement', 'table', 'row', 'site'] as const).map((of) => { const list = box.all(of); let n = names.get(list); if (!n) names.set(list, n = ++last); return n }).join(' ')
/** Long numbers that are no day and no sum. */
function runsIn(text: string): string[] {
  const days = daysIn(text); return [...text.matchAll(LONG)].filter((one) => !isGrouped(one[0]) && !MONEY_AFTER.test(text.slice(one.index + one[0].length, one.index + one[0].length + 8)) && !days.some((day) => one.index >= day.start && one.index + one[0].length <= day.end)).flatMap((one) => { const all = digitsOf(one[0]); return all.length < 6 ? [] : [all, ...one[0].split(/[ \u00a0]/).map(digitsOf).filter((part) => part.length >= 7)] })
}

/** An IBAN as people write it, a wrong digit in it or not. In small letters only when it adds up: an address of ours looks much the same. */
const IBAN = /(?<![\p{L}\p{N}_/-])[A-Za-z]{2}\d{2}(?:[ \u00a0-]?[A-Za-z0-9]{4}){2,7}(?:[ \u00a0-]?[A-Za-z0-9]{1,3})?(?![\p{L}\p{N}_-])/gu
const adds = (iban: string) => { const one = bare(iban), turned = one.slice(4) + one.slice(0, 4); let rest = 0; for (const each of turned) for (const digit of /\d/.test(each) ? each : String(each.charCodeAt(0) - 55)) rest = (rest * 10 + Number(digit)) % 97; return rest === 1 }
/** Sort code and account, either first. */
const SORT = /(?<!\d)(?:\d{2}[ -]\d{2}[ -]\d{2}|\d{6})(?=[^\d\n]{1,24}\d{7,8}(?!\d))[^\d\n]{1,24}\d{7,8}(?!\d)|(?<!\d)\d{7,8}[^\d\n]{1,24}\d{2}-\d{2}-\d{2}(?!\d)/gu
const ACCOUNT_WORD = String.raw`\b(?:iban|account|acct|acc|a\/c|konto(?:nummer|nr)?|kto|blz|compte|cuenta|conto|rekening(?:nummer)?|routing|rtn|aba|sort[ -]?code|clabe|bsb|bic|swift|stk|số tài khoản|so tai khoan|tài khoản|tai khoan|số tk|so tk|tk)\b`
const CALLED = new RegExp(String.raw`(?<![\w/])${ACCOUNT_WORD.replace(/^\\b/, '')}\.?[ \t]*(?:number|no\.?|nr\.?|nummer|code|số|ending(?: in)?|:|#|=|is|là)*[ \t:#=.]*((?:[A-Z]{2,6}[ ]?)?\d(?:[ \u00a0.-]?[A-Z0-9]){3,33}(?![\p{L}\p{N}]))`, 'giu')
/** A bank of Vietnam beside a long number: no word there says that it is an account. */
const BANK = /(?:vietcombank|vcb|techcombank|tcb|vietinbank|bidv|agribank|mbbank|mb bank|acb|sacombank|vpbank|tpbank|vib|hdbank|shb|msb|ocb|scb|eximbank|seabank|napas)/iu
const ROUTE = /(?<!\d)\d{9}(?!\d)/g
const routes = (one: string) => /^(?:0\d|1[0-2]|2[1-9]|3[0-2])/.test(one) && [...one].reduce((sum, each, n) => sum + Number(each) * [3, 7, 1][n % 3]!, 0) % 10 === 0
const KEY = /(\/(?:o|in)\/)([\w-]{20,})/g

/** The one function: what may be told to an app of this text. */
export function hideAccounts(text: string, { numbers, fronts }: Accounts): string {
  if (!text) return text
  let out = text.replace(KEY, (all, before: string, key: string) => (fronts.has(key) ? all : before + SHUT))
  if (!/\d{4}|\d[ .-]\d/.test(out)) return out
  const gone: { start: number; end: number }[] = [], hide = (start: number, length: number) => gone.push({ start, end: start + length })
  for (const one of out.matchAll(IBAN)) if (/^[A-Z]{2}\d{2}/.test(one[0]) ? /\d{4}/.test(one[0].slice(4)) : adds(one[0])) hide(one.index, one[0].length)
  for (const one of out.matchAll(SORT)) hide(one.index, one[0].length)
  for (const one of out.matchAll(CALLED)) if (digitsOf(one[1]!.replace(/[a-z]/gi, '')).length >= 4 && !daysIn(one[1]!).length && !isSum(out, one.index + one[0].length - one[1]!.length, one[1]!)) hide(one.index + one[0].length - one[1]!.length, one[1]!.length)
  const days = daysIn(out), runs = [...out.matchAll(LONG)].filter((one) => !days.some((day) => one.index >= day.start && one.index + one[0].length <= day.end)), lineOf = (at: number) => { const from = out.lastIndexOf('\n', at) + 1, to = out.indexOf('\n', at); return out.slice(from, to < 0 ? undefined : to) }
  for (const one of runs) {
    const digits = digitsOf(one[0]), at = one.index, line = () => lineOf(at)
    if (numbers.has(digits) || [...parts(digits, numbers)].length) { if (!isSum(out, at, one[0]) || numbers.has(digits)) hide(at, one[0].length) }
    // A CLABE has eighteen, a card sixteen; nothing we count with is that long.
    else if (digits.length >= 15 && !isSum(out, at, one[0])) hide(at, one[0].length)
    else if (digits.length >= 8 && !isSum(out, at, one[0]) && BANK.test(line())) hide(at, one[0].length)
  }
  for (const one of out.matchAll(ROUTE)) if (routes(one[0])) { const near = runs.filter((each) => each.index !== one.index && Math.abs(each.index - one.index) < 48 && !out.slice(Math.min(each.index, one.index), Math.max(each.index, one.index)).includes('\n') && !isSum(out, each.index, each[0])); if (near.length) { hide(one.index, 9); for (const each of near) hide(each.index, each[0].length) } }
  // Known ones with letters in them, as they were written down.
  for (const one of out.matchAll(/(?<![\p{L}\p{N}])[\p{L}\p{N}](?:[ \u00a0.-]?[\p{L}\p{N}]){4,40}(?![\p{L}\p{N}])/gu)) if (/\d/.test(one[0]) && /\p{L}/u.test(one[0])) { const said = bare(one[0]); if (numbers.has(said)) hide(one.index, one[0].length); else for (const word of one[0].matchAll(/[^ \u00a0]+/g)) if (numbers.has(bare(word[0]))) hide(one.index + word.index, word[0].length) }
  for (const { start, end } of merged(gone).reverse()) out = out.slice(0, start) + HIDDEN + out.slice(end)
  return out
}
const isSum = (text: string, at: number, run: string) => MONEY_AFTER.test(text.slice(at + run.length, at + run.length + 8)) || MONEY_BEFORE.test(text.slice(Math.max(0, at - 5), at)) || (isGrouped(run) && /[.,\u00a0]/.test(run))
/** A known number of ten digits or more that stands inside a longer run. */
function parts(run: string, numbers: Accounts['numbers']): string[] { if (run.length < 11) return []; for (const one of numbers) if (one.length >= 10 && one.length < run.length && run.includes(one)) return [one]; return [] }
const merged = (some: { start: number; end: number }[]) => some.sort((a, z) => a.start - z.start).reduce<{ start: number; end: number }[]>((all, one) => { const had = all.at(-1); if (had && one.start <= had.end) had.end = Math.max(had.end, one.end); else all.push({ ...one }); return all }, [])

const cleaned = new WeakMap<object, { by: Accounts; item: object }>()
/** A thing as an app may look through it. Its own keys and names stay, so it can still be opened. */
export function without<K extends Kind>(of: K, item: Kinds[K], accounts: Accounts): Kinds[K] {
  const had = cleaned.get(item); if (had?.by === accounts) return had.item as Kinds[K]
  const walk = (one: unknown, key = ''): unknown => (typeof one === 'string' ? (key === 'id' || key === 'by' || one.length < 6 ? one : key === 'iban' || (of === 'account' && key === 'number') ? HIDDEN : hideAccounts(one, accounts)) : Array.isArray(one) ? one.map((each) => walk(each, key)) : one && typeof one === 'object' ? Object.fromEntries(Object.entries(one).map(([name, each]) => [name, walk(each, name)])) : one)
  const next = { ...(walk(item) as Kinds[K]), id: item.id }
  if (of === 'letter' || of === 'visit' || of === 'claim' || of === 'errand' || of === 'shortlist' || of === 'hatch') (next as unknown as Letter).key = SHUT
  cleaned.set(item, { by: accounts, item: next }); return next
}
