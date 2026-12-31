// origin: siso build. What a "worked out" field can say, read by hand and never run as code.
//   {Price} * {Count}                                 the row's other fields, by name
//   IF({Due} < TODAY(), "late", "in time")            words, days, yes and no
//   SUM({Order lines.Amount})                         rows this one is linked to, or that are linked to it
//   COUNT({Tasks}, {Tasks.State} = "Done") / COUNT({Tasks})   only those that pass
// A formula nobody can read says what is wrong with it (`fault`), so the person writing it can put it right.
import { getLocale, intlLocale } from '@siso-blocks/ui'
import { fold } from '../base/words.ts'

export type Plain = number | string | boolean | null
export type Value = Plain | Plain[]
export type Fault = { why: 'field' | 'function' | 'end' | 'bracket' | 'extra' | 'sign' | 'circle' | 'few' | 'nought' | 'figure' | 'above'; at: string; near?: string }
export class Broken extends Error { readonly fault: Fault; constructor(fault: Fault) { super(`${fault.why} ${fault.at}`); this.fault = fault } }
type Node = { is: 'value'; value: Plain } | { is: 'field'; path: string } | { is: 'call'; name: string; args: Node[] } | { is: 'two'; sign: string; left: Node; right: Node }

const DAY = 86_400_000, ISO = /^\d{4}-\d{2}-\d{2}/
const two = (n: number) => String(n).padStart(2, '0')
const days = (iso: string) => Math.round(Date.parse(iso.slice(0, 10)) / DAY), isoOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
const isDay = (value: unknown): value is string => typeof value === 'string' && ISO.test(value)
const all = (value: Value): Plain[] => (Array.isArray(value) ? value : [value]), filled = (value: Plain) => value !== null && value !== '' && value !== false
/** One figure out of a value: several are added up, nothing is nought, words that are not a figure are nothing at all. */
const figure = (value: Value): number => {
  if (Array.isArray(value)) return value.filter(filled).reduce<number>((n, one) => n + figure(one), 0)
  if (value === null || value === '') return 0
  const n = typeof value === 'string' ? Number(value.replace(/[\s,]/g, '')) : Number(value)
  if (Number.isNaN(n)) throw new Broken({ why: 'figure', at: String(value).slice(0, 24) })
  return n
}
const wordsOf = (value: Value): string => all(value).filter((one) => one !== null && one !== '').map((one) => (typeof one === 'number' ? String(Math.round(one * 1e10) / 1e10) : String(one))).join(', ')
/** The same in a sentence somebody reads: a day the way the house writes days. */
const readOut = (value: Value): string => wordsOf(all(value).map((one) => (isDay(one) ? new Intl.DateTimeFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(one.slice(0, 10))) : one)))
const truth = (value: Value) => all(value).some(filled)
const day = (value: Value): string | null => { const one = all(value).find(isDay); return one ? one.slice(0, 10) : null }
const same = (a: Plain, z: Plain) => (typeof a === 'string' && typeof z === 'string' ? (isDay(a) && isDay(z) ? a.slice(0, 10) === z.slice(0, 10) : fold(a) === fold(z)) : filled(a) || a === 0 || filled(z) || z === 0 ? a === z || (a !== null && z !== null && a !== '' && z !== '' && Number(a) === Number(z)) : true)
const under = (a: Plain, z: Plain): boolean => { if (a === null || z === null || a === '' || z === '') return false; return isDay(a) && isDay(z) ? days(a) < days(z) : figure(a) < figure(z) }
const compare: Record<string, (a: Plain, z: Plain) => boolean> = { '=': same, '!=': (a, z) => !same(a, z), '<': under, '>': (a, z) => under(z, a), '<=': (a, z) => under(a, z) || same(a, z), '>=': (a, z) => under(z, a) || same(a, z) }
/** The items whose test, at the same place in its own list, holds. */
const only = (value: Value, test?: Value): Plain[] => { const list = all(value); if (test === undefined) return list; const tests = all(test); return Array.isArray(test) ? list.filter((_, n) => filled(tests[n] ?? null)) : truth(test) ? list : [] }
const numbers = (value: Value, test?: Value) => only(value, test).filter((one) => one !== null && one !== '').map((one) => figure(one))
const edge = (value: Value, test: Value | undefined, last: boolean): Plain => { const list = only(value, test).filter(filled); if (!list.length) return null; if (list.every(isDay)) { const sorted = (list as string[]).sort(); return sorted[last ? sorted.length - 1 : 0]! } if (list.every((one) => typeof one === 'string' && Number.isNaN(Number(one.replace(/[\s,]/g, ''))))) return (list as string[]).toSorted((a, z) => a.localeCompare(z)).at(last ? -1 : 0)!; const some = list.map((one) => figure(one)); return last ? some.reduce((a, z) => Math.max(a, z)) : some.reduce((a, z) => Math.min(a, z)) }
const shift = (from: Value, months: number) => { const at = day(from); if (!at) return null; const [y, m, d] = at.split('-').map(Number) as [number, number, number], end = new Date(Date.UTC(y, m + months, 0)); return `${end.getUTCFullYear()}-${two(end.getUTCMonth() + 1)}-${two(Math.min(d, end.getUTCDate()))}` }
const part = (value: Value, of: (at: Date) => number) => { const at = day(value); return at ? of(new Date(`${at}T00:00:00Z`)) : null }
const today = () => { const now = new Date(); return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` }
/** Mondays to Fridays from one day to the next, both counted. */
const workdays = (from: number, to: number): number => { if (to < from) return -workdays(to, from); let n = 0; const whole = Math.floor((to - from + 1) / 7); n = whole * 5; for (let at = from + whole * 7; at <= to; at++) { const week = (at + 4) % 7; if (week !== 0 && week !== 6) n += 1 } return n }

type Does = { /** How it is written, for the person choosing it. */ how: string; least: number; gives?: 'words' | 'day'; run: (...args: Value[]) => Value }
/** Every function, by name. Add one here and the field form offers it. */
export const FUNCTIONS: Record<string, Does> = {
  IF: { how: 'IF({Paid}, "yes", "no")', least: 2, run: (test, yes, no) => (truth(test!) ? yes! : (no ?? null)) },
  SUM: { how: 'SUM({Lines.Amount})', least: 1, run: (value, test) => numbers(value!, test).reduce((n, one) => n + one, 0) },
  COUNT: { how: 'COUNT({Tasks}, {Tasks.State} = "Done")', least: 1, run: (value, test) => only(value!, test).filter(filled).length },
  AVG: { how: 'AVG({Reviews.Stars})', least: 1, run: (value, test) => { const list = numbers(value!, test); return list.length ? list.reduce((n, one) => n + one, 0) / list.length : null } },
  MIN: { how: 'MIN({Tasks.Due})', least: 1, run: (value, test) => edge(value!, test, false) },
  MAX: { how: 'MAX({Visits.Day})', least: 1, run: (value, test) => edge(value!, test, true) },
  ROUND: { how: 'ROUND({Price} * 1.2, 2)', least: 1, run: (value, places) => { const by = 10 ** figure(places ?? 0), n = figure(value!) * by; return Math.sign(n) * Math.round(Math.abs(n) + 1e-9) / by } },
  UP: { how: 'UP({Guests} / 8)', least: 1, run: (value) => Math.ceil(figure(value!) - 1e-9) },
  DOWN: { how: 'DOWN({Minutes} / 60)', least: 1, run: (value) => Math.floor(figure(value!) + 1e-9) },
  ABS: { how: 'ABS({Plan} - {Spent})', least: 1, run: (value) => Math.abs(figure(value!)) },
  REST: { how: 'REST({Minutes}, 60)', least: 2, run: (value, by) => { const n = figure(by!); return n ? figure(value!) - n * Math.floor(figure(value!) / n) : null } },
  TODAY: { how: 'TODAY()', least: 0, gives: 'day', run: today },
  DAYS: { how: 'DAYS({From}, {Until})', least: 2, run: (from, to) => { const a = day(from!), z = day(to!); return a && z ? days(z) - days(a) : null } },
  WORKDAYS: { how: 'WORKDAYS({From}, {Until})', least: 2, run: (from, to) => { const a = day(from!), z = day(to!); return a && z ? workdays(days(a), days(z)) : null } },
  MONTHS: { how: 'MONTHS({Start}, 3)', least: 2, gives: 'day', run: (from, n) => shift(from!, Math.trunc(figure(n!))) },
  YEAR: { how: 'YEAR({Day})', least: 1, run: (value) => part(value!, (at) => at.getUTCFullYear()) },
  MONTH: { how: 'MONTH({Day})', least: 1, run: (value) => part(value!, (at) => at.getUTCMonth() + 1) },
  DAY: { how: 'DAY({Birthday})', least: 1, run: (value) => part(value!, (at) => at.getUTCDate()) },
  WEEKDAY: { how: 'WEEKDAY({Day})', least: 1, run: (value) => part(value!, (at) => at.getUTCDay() || 7) },
  JOIN: { how: 'JOIN({Lines.Name}, " and ")', least: 1, gives: 'words', run: (value, between) => all(value!).filter(filled).map((one) => readOut(one)).join(between === undefined ? ', ' : wordsOf(between)) },
  UPPER: { how: 'UPPER({Code})', least: 1, gives: 'words', run: (value) => wordsOf(value!).toLocaleUpperCase() },
  LOWER: { how: 'LOWER({Email})', least: 1, gives: 'words', run: (value) => wordsOf(value!).toLocaleLowerCase() },
  LEFT: { how: 'LEFT({Name}, 3)', least: 2, gives: 'words', run: (value, n) => [...wordsOf(value!)].slice(0, Math.max(0, figure(n!))).join('') },
  RIGHT: { how: 'RIGHT({Number}, 4)', least: 2, gives: 'words', run: (value, n) => { const most = Math.max(0, figure(n!)); return most ? [...wordsOf(value!)].slice(-most).join('') : '' } },
  LENGTH: { how: 'LENGTH({Note})', least: 1, run: (value) => [...wordsOf(value!)].length },
  HAS: { how: 'HAS({Note}, "urgent")', least: 2, run: (value, what) => { const wanted = fold(wordsOf(what!)); return Array.isArray(value) ? value.map((one) => fold(wordsOf(one)).includes(wanted)) : fold(wordsOf(value!)).includes(wanted) } },
  EMPTY: { how: 'EMPTY({Due})', least: 1, run: (value) => (Array.isArray(value) && value.length ? value.map((one) => !filled(one) && one !== 0) : !all(value!).some((one) => filled(one) || one === 0)) },
  NOT: { how: 'NOT({Paid})', least: 1, run: (value) => (Array.isArray(value) ? value.map((one) => !filled(one)) : !truth(value!)) },
  AND: { how: 'AND({Paid}, {Sent})', least: 1, run: (...each) => together(each, (list) => list.every(filled)) },
  OR: { how: 'OR({Late}, {Stuck})', least: 1, run: (...each) => together(each, (list) => list.some(filled)) },
}
/** AND and OR over whole values, or place by place when they were asked about linked rows. */
const together = (each: Value[], hold: (list: Plain[]) => boolean): Value => { const lists = each.filter((one): one is Plain[] => Array.isArray(one)); if (!lists.length) return hold(each as Plain[]); return lists.reduce((most, one) => (one.length > most.length ? one : most)).map((_, n) => hold(each.map((one) => (Array.isArray(one) ? (one[n] ?? null) : one)))) }

const TOKEN = /\s*(?:(\{[^}]+\})|("[^"]*"|'[^']*'|“[^”]*”)|(\d+(?:\.\d+)?|\.\d+)|(<=|>=|!=|<>|≠|≤|≥|[-+*/&=<>(),;%])|([\p{L}_][\p{L}\d_]*))/uy
type Token = { is: 'field' | 'text' | 'number' | 'sign' | 'name'; at: string }
function cut(text: string): Token[] {
  const out: Token[] = []
  for (let at = 0; text.slice(at).trim();) {
    TOKEN.lastIndex = at
    const found = TOKEN.exec(text)
    if (!found) throw new Broken({ why: 'sign', at: text.slice(at).trim().slice(0, 12) })
    at = TOKEN.lastIndex
    const [, field, said, number, sign, name] = found
    out.push(field ? { is: 'field', at: field.slice(1, -1).trim() } : said ? { is: 'text', at: said.slice(1, -1) } : number ? { is: 'number', at: number } : sign ? { is: 'sign', at: ({ '<>': '!=', '≠': '!=', '≤': '<=', '≥': '>=', ';': ',' } as Record<string, string>)[sign] ?? sign } : { is: 'name', at: name! })
  }
  return out
}
const HOLD: Record<string, number> = { '=': 1, '!=': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4 }
/** What is closest to a word somebody mistyped. */
export function near(word: string, among: string[]): string | undefined {
  const far = (a: string, z: string) => { let row = Array.from({ length: z.length + 1 }, (_, n) => n); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= z.length; j++) next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === z[j - 1] ? 0 : 1)); row = next } return row[z.length]! }
  const said = fold(word), best = among.map((one) => ({ one, off: fold(one).startsWith(said) && said ? .5 : far(said, fold(one)) })).sort((a, z) => a.off - z.off)[0]
  return best && best.off <= Math.max(1, word.length / 3) ? best.one : undefined
}
function plan(text: string): Node {
  const tokens = cut(text)
  let at = 0
  const sign = (one: string) => tokens[at]?.is === 'sign' && tokens[at]!.at === one
  const one = (): Node => {
    const token = tokens[at++]
    if (!token) throw new Broken({ why: 'end', at: text.trim().slice(-12) })
    if (token.is === 'field') return { is: 'field', path: token.at }
    if (token.is === 'text') return { is: 'value', value: token.at }
    if (token.is === 'number') { const value = Number(token.at); if (sign('%')) { at++; return { is: 'value', value: value / 100 } } return { is: 'value', value } }
    if (token.is === 'name') {
      const name = token.at.toUpperCase()
      if (name === 'TRUE' || name === 'FALSE') return { is: 'value', value: name === 'TRUE' }
      if (!Object.hasOwn(FUNCTIONS, name)) throw new Broken({ why: sign('(') ? 'function' : 'field', at: token.at, near: near(token.at, Object.keys(FUNCTIONS)) })
      if (!sign('(')) throw new Broken({ why: 'bracket', at: name })
      at++
      const args: Node[] = []
      while (!sign(')')) { args.push(whole(0)); if (sign(',')) at++; else if (!sign(')')) throw new Broken({ why: 'bracket', at: name }) }
      at++
      if (args.length < FUNCTIONS[name]!.least) throw new Broken({ why: 'few', at: name })
      return { is: 'call', name, args }
    }
    if (token.at === '(') { const inside = whole(0); if (!sign(')')) throw new Broken({ why: 'bracket', at: '(' }); at++; return inside }
    if (token.at === '-') return { is: 'two', sign: '-', left: { is: 'value', value: 0 }, right: whole(4) }
    throw new Broken({ why: 'sign', at: token.at })
  }
  const whole = (least: number): Node => {
    let left = one()
    for (;;) { const token = tokens[at]; if (token?.is !== 'sign') return left; const hold = HOLD[token.at]; if (hold === undefined || hold <= least) return left; at++; left = { is: 'two', sign: token.at, left, right: whole(hold) } }
  }
  if (!tokens.length) throw new Broken({ why: 'end', at: '' })
  const made = whole(0)
  if (at < tokens.length) throw new Broken({ why: tokens[at]!.at === ')' ? 'bracket' : 'extra', at: tokens[at]!.at })
  return made
}
const kept = new Map<string, Node | Broken>()
function planned(text: string): Node {
  let made = kept.get(text)
  if (!made) { try { made = plan(text) } catch (error) { if (!(error instanceof Broken)) throw error; made = error } if (kept.size > 500) kept.clear(); kept.set(text, made) }
  if (made instanceof Broken) throw made
  return made
}
/** Where a formula finds "{Lines.Amount}". Undefined: there is no such field. */
export type Look = (path: string) => Value | undefined
function work(node: Node, look: Look): Value {
  if (node.is === 'value') return node.value
  if (node.is === 'field') { const value = look(node.path); if (value === undefined) throw new Broken({ why: 'field', at: node.path }); return value }
  if (node.is === 'call') {
    // Only the side that is taken is worked out, so IF({Count} = 0, 0, {Sum} / {Count}) holds.
    if (node.name === 'IF') return truth(work(node.args[0]!, look)) ? work(node.args[1]!, look) : node.args[2] ? work(node.args[2], look) : null
    return FUNCTIONS[node.name]!.run(...node.args.map((one) => work(one, look)))
  }
  const left = work(node.left, look), right = work(node.right, look), { sign } = node
  if (sign === '&') return readOut(left) + readOut(right)
  const test = compare[sign]
  if (test) { if (Array.isArray(left)) return left.map((one) => test(one, Array.isArray(right) ? (right[0] ?? null) : right)); return Array.isArray(right) ? right.map((one) => test(left, one)) : test(left, right) }
  // Days: one from another is a number of days, a number added to one is another day.
  if (sign === '+' || sign === '-') {
    const from = day(left), to = day(right)
    if (from && to && sign === '-') return days(from) - days(to)
    if (from && !to) return right === null || right === '' ? (sign === '+' ? from : null) : isoOf(days(from) + (sign === '+' ? 1 : -1) * Math.round(figure(right)))
    if (to) return sign === '+' ? isoOf(days(to) + Math.round(figure(left))) : null
  }
  const a = figure(left), z = figure(right)
  // Nothing filled in yet is no mistake; a nought somebody wrote is.
  if (sign === '/' && z === 0) { if (all(right).some((one) => one === 0) || (Array.isArray(right) && right.length)) throw new Broken({ why: 'nought', at: node.right.is === 'field' ? node.right.path : '0' }); return null }
  const out = sign === '+' ? a + z : sign === '-' ? a - z : sign === '*' ? a * z : a / z
  return Number.isFinite(out) ? out : null
}
/** What a formula comes to, or nothing when it cannot be worked out: then `wrong` hears why. */
export function workOut(text: string, look: Look, wrong?: (fault: Fault) => void): Value { try { const value = work(planned(text), look); return typeof value === 'number' && !Number.isFinite(value) ? null : value } catch (error) { wrong?.(error instanceof Broken ? error.fault : { why: 'sign', at: '' }); return null } }
/** What is wrong with a formula, for the person writing it. */
export function faultOf(text: string, names: string[]): Fault | null {
  try { for (const path of pathsIn(planned(text))) if (!names.some((one) => fold(one) === fold(path))) return { why: 'field', at: path, near: near(path, names) }; return null } catch (error) { return error instanceof Broken ? error.fault : { why: 'sign', at: text } }
}
const pathsIn = (node: Node): string[] => (node.is === 'field' ? [node.path] : node.is === 'call' ? node.args.flatMap(pathsIn) : node.is === 'two' ? [...pathsIn(node.left), ...pathsIn(node.right)] : [])
/** What kind of thing a formula gives, so a column of words is not set like figures. `kind` says what a field holds. */
export function gives(text: string, kind: (path: string) => 'figure' | 'words' | 'day' | 'yes'): 'figure' | 'words' | 'day' | 'yes' {
  const of = (node: Node): 'figure' | 'words' | 'day' | 'yes' => {
    if (node.is === 'value') return typeof node.value === 'number' ? 'figure' : typeof node.value === 'boolean' ? 'yes' : isDay(node.value) ? 'day' : 'words'
    if (node.is === 'field') return kind(node.path)
    if (node.is === 'call') { if (node.name === 'IF') { const yes = of(node.args[1]!); return yes === 'words' && node.args[1]!.is === 'value' && node.args[1]!.value === '' && node.args[2] ? of(node.args[2]) : yes } if (node.name === 'MIN' || node.name === 'MAX') { const kind = of(node.args[0]!); return kind === 'day' || kind === 'words' ? kind : 'figure' } return ['HAS', 'EMPTY', 'NOT', 'AND', 'OR'].includes(node.name) ? 'yes' : (FUNCTIONS[node.name]!.gives ?? 'figure') }
    if (node.sign === '&') return 'words'
    if (compare[node.sign]) return 'yes'
    return (node.sign === '+' || node.sign === '-') && of(node.left) === 'day' && of(node.right) !== 'day' ? 'day' : node.sign === '+' && of(node.right) === 'day' ? 'day' : 'figure'
  }
  try { return of(planned(text)) } catch { return 'figure' }
}
/** The same formula with its names said another way: `{Lines.Amount}` is given as "Lines" and "Amount". */
export const repath = (text: string, to: (head: string, tail: string | undefined) => string): string => text.replace(/\{([^}]+)\}/g, (_, path: string) => { const dot = path.indexOf('.'); return `{${dot > 0 ? to(path.slice(0, dot).trim(), path.slice(dot + 1).trim()) : to(path.trim(), undefined)}}` })
