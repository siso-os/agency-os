// Sits our own engine down in front of the exam (`bank.json`): reads its files, asks what its lines are, proves its days, and says what
// was wrong.
import { readFileSync } from 'node:fs'
import { guessAll, guesses, sum, type Act, type Guess, type Told, type World } from '../../workspace/src/bank/match.ts'
import { freshOf, type Had } from '../../workspace/src/bank/fresh.ts'
import { prove, type InBooks } from '../../workspace/src/bank/prove.ts'
import { readStatement, type Sheet } from '../../workspace/src/bank/read.ts'

type Row = [on: string, cents: number, words?: string, who?: string]
interface Base { id: string; name: string }
interface House { currency: string; lang: string }
export interface ReadCase extends Base { shape: string; house: House; file: string; enc?: 'latin1' | 'utf16' | 'utf8bom'; text?: boolean; today?: string; /** What somebody presses when the file is shown. */ said?: { turned?: boolean }
  want: { wrong?: string; format?: string; sheets?: number; account?: string; currency?: string; lines?: Row[]; opens?: number; closes?: number; proved?: boolean; left?: number; twins?: number; gaps?: number[]; asks?: string[]; gross?: (number | null)[] } }
export interface BringCase extends Base { shape: string; house: House; files: string[]; want: { fresh: number[] } }
type Open = Partial<World> & { spent?: World['spent'] }
interface Wanted { first?: [string, string, number][]; sure?: boolean; why?: string[]; not?: string[]; also?: string[]; none?: boolean }
export interface MatchCase extends Base, Open { line: Told; want: Wanted }
export interface HeapCase extends Base, Open { lines: Told[]; want: Record<string, Wanted> }
export interface ProveCase extends Base { opens: number; day: string; stands?: { on: string; cents: number }[]; lines: { id: string; on: string; cents: number }[]; books: InBooks[]; want: { bank: number; books: number; diff: number; because: [string, string, number][] } }
export const exam = JSON.parse(readFileSync(new URL('./bank.json', import.meta.url), 'utf8')) as { read: ReadCase[]; bring: BringCase[]; match: MatchCase[]; heap: HeapCase[]; prove: ProveCase[] }

const TODAY = '2026-12-24'
/** A file as the bank sends it: bytes, in the letters it uses. */
export function bytesOf(text: string, enc?: ReadCase['enc']): Uint8Array {
  if (enc === 'latin1') return Uint8Array.from(text, (one) => ({ '€': 0x80, '–': 0x96, '’': 0x92 })[one] ?? one.charCodeAt(0))
  if (enc === 'utf16') return new Uint8Array([0xff, 0xfe, ...new Uint8Array(Uint16Array.from(text, (one) => one.charCodeAt(0)).buffer)])
  return new Uint8Array([...(enc === 'utf8bom' ? [0xef, 0xbb, 0xbf] : []), ...new TextEncoder().encode(text)])
}
const order = <T extends { on: string; cents: number }>(some: T[]) => [...some].sort((a, z) => (a.on === z.on ? a.cents - z.cents : a.on < z.on ? -1 : 1))
const differ = (wrong: string[], what: string, want: unknown, got: unknown) => { if (want !== undefined && JSON.stringify(want) !== JSON.stringify(got)) wrong.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`) }

export function sitRead(one: ReadCase): string[] {
  const wrong: string[] = [], { want } = one, got = readStatement(one.text ? one.file : bytesOf(one.file, one.enc), { currency: one.house.currency, today: one.today ?? TODAY, ...(one.said ? { said: one.said } : {}) })
  if ('wrong' in got || want.wrong) { differ(wrong, 'wrong', want.wrong ?? 'nothing', 'wrong' in got ? got.wrong : 'nothing'); return wrong }
  const sheet = got.sheets[0]!, lines = order(sheet.lines), rows = order((want.lines ?? []).map(([on, cents, words, who]) => ({ on, cents, words, who })))
  differ(wrong, 'format', want.format, sheet.format); differ(wrong, 'sheets', want.sheets, got.sheets.length); differ(wrong, 'account', want.account, sheet.account); differ(wrong, 'currency', want.currency, sheet.currency)
  differ(wrong, 'lines', rows.map(({ on, cents }) => [on, cents]), lines.map(({ on, cents }) => [on, cents]))
  rows.forEach((row, n) => { const there = lines[n]; const said = `${there?.who ?? ''} ${there?.words}`; if (row.words && !said.toLowerCase().includes(row.words.toLowerCase())) wrong.push(`words ${n}: ${said}, not ${row.words}`); if (row.who) differ(wrong, `who ${n}`, row.who, there?.who) })
  differ(wrong, 'opens', want.opens, sheet.opens?.cents); differ(wrong, 'closes', want.closes, sheet.closes?.cents); differ(wrong, 'proved', want.proved, sheet.proved); differ(wrong, 'left', want.left ?? 0, sheet.left.length); differ(wrong, 'twins', want.twins ?? 0, sheet.twins.length)
  differ(wrong, 'gaps', want.gaps ?? [], sheet.gaps.map((gap) => gap.cents)); differ(wrong, 'asks', want.asks ?? [], got.asks.filter((each) => each !== 'columns')); differ(wrong, 'gross', want.gross, want.gross && lines.map((line) => line.gross ?? null))
  return wrong
}
/** Reads files one after the other into one account, as a person would bring them in. */
export function sitBring(one: BringCase): string[] {
  const had: Had[] = [], wrong: string[] = []
  const fresh = one.files.map((file) => { const got = readStatement(bytesOf(file), { currency: one.house.currency, today: TODAY }); if ('wrong' in got) return -1; const sheet: Sheet = got.sheets[0]!, lines = freshOf(sheet.lines, had, sheet.format).fresh; for (const line of lines) had.push({ ...line, id: String(had.length), format: sheet.format }); return lines.length })
  differ(wrong, 'fresh', one.want.fresh, fresh)
  return wrong
}
const worldOf = (one: Open): World => ({ currency: 'GBP', dues: one.dues ?? [], noted: one.noted ?? [], spent: one.spent ?? [], spares: one.spares ?? [], others: one.others ?? [], accounts: one.accounts ?? [], habits: one.habits ?? [], past: one.past ?? [] })
const idOf = (act: Act) => ('id' in act ? act.id : act.do === 'heap' ? act.heap : '')
function judge(want: Wanted, got: Guess[], cents: number): string[] {
  const wrong: string[] = [], [top] = got
  for (const one of got) if (sum(one) !== cents) wrong.push(`a guess comes to ${sum(one)}, not ${cents}`)
  if (want.none) { if (got.length) wrong.push(`made up ${JSON.stringify(top)}`); return wrong }
  if (want.first) differ(wrong, 'first', want.first.map(([what, id, much]) => [what, id === '*' ? '*' : id, much]), top?.acts.map((act, n) => [act.do, want.first![n]?.[1] === '*' ? '*' : idOf(act), act.cents]))
  differ(wrong, 'sure', want.sure, !!top?.sure)
  const why = new Set<string>(top?.why.map((each) => each.say))
  for (const each of want.why ?? []) if (!why.has(each)) wrong.push(`does not say ${each}, but ${[...why].join(', ')}`)
  for (const each of want.not ?? []) if (why.has(each)) wrong.push(`says ${each}`)
  for (const each of want.also ?? []) if (!got.some((guess) => guess.acts.some((act) => idOf(act) === each))) wrong.push(`does not offer ${each}`)
  return wrong
}
export const sitMatch = (one: MatchCase) => judge(one.want, guesses(one.line, worldOf(one)), one.line.cents)
export function sitHeap(one: HeapCase): string[] { const all = guessAll(one.lines, worldOf(one)); return one.lines.flatMap((line) => judge(one.want[line.id] ?? {}, all.get(line.id)!, line.cents).map((each) => `${line.id}: ${each}`)) }
export function sitProve(one: ProveCase): string[] {
  const wrong: string[] = [], got = prove(one), { want } = one, sorted = (some: unknown[]) => some.map((each) => JSON.stringify(each)).sort()
  differ(wrong, 'bank', want.bank, got.bank); differ(wrong, 'books', want.books, got.books); differ(wrong, 'diff', want.diff, got.diff)
  differ(wrong, 'because', sorted(want.because), sorted(got.because.map((each) => [each.why, 'line' in each ? each.line : 'id' in each ? each.id : each.on, each.cents])))
  if (got.because.reduce((n, each) => n + each.cents, 0) !== got.diff) wrong.push('the reasons do not come to the difference')
  return wrong
}
