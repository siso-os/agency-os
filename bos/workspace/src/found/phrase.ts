// origin: a partner's rules, taken over as code and set on the box. The words we want to be found for: where we stand, day by day, and when to look again.
// A day that is over is never changed; today's may be looked at once more. What the search console hands out as a file is read here. Pure.
import type { Phrase, PhraseStand } from '../base/model.ts'

/** Found among the first hundred it is looked at again after so many days, else after the longer time, or sooner when its page changed since. */
export const RANKED = 6, UNRANKED = 27, DEEPEST = 100
export const MOST_WORDS = 500
export const bareWords = (said: string) => said.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
const DAY = /^\d{4}-\d{2}-\d{2}$/
export const isDay = (day: string) => DAY.test(day) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day
export const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const inOrder = (all: readonly PhraseStand[]) => [...all].sort((a, z) => (a.day < z.day ? -1 : 1))
export const lastOf = (one: Pick<Phrase, 'stands'>): PhraseStand | undefined => inOrder(one.stands).at(-1)
/** How many places it went up (or down, below 0) since so many days before the last look. Nothing where it stood nowhere at one of the two. */
export function movedBy(one: Pick<Phrase, 'stands'>, days = 28): number | undefined {
  const last = lastOf(one); if (!last || last.at === null) return
  const before = inOrder(one.stands).filter((each) => each.day < last.day && each.at !== null), then = before.findLast((each) => daysFrom(each.day, last.day) >= days) ?? before[0]
  return then ? Math.round((then.at! - last.at) * 10) / 10 : undefined
}
/** `changed`: the day its page was last worked on. */
export function isDue(one: Pick<Phrase, 'stands'>, today: string, changed?: string): boolean {
  const last = lastOf(one); if (!last) return true
  const age = daysFrom(last.day, today)
  return last.at !== null ? age >= RANKED : age >= UNRANKED || (age >= RANKED && !!changed && changed > last.day)
}
export type PhraseStop = 'empty' | 'long' | 'twice' | 'ahead' | 'over' | 'place' | 'day'
export function wrongWords(said: string, others: readonly Pick<Phrase, 'id' | 'words'>[], id = ''): PhraseStop | undefined {
  const words = bareWords(said)
  return !words ? 'empty' : words.length > 120 ? 'long' : others.some((one) => one.id !== id && bareWords(one.words) === words) ? 'twice' : undefined
}
/** Where it stood on a day. What was written down on a day that is over stays; a day nobody looked at may still be filled in. */
export function stood(one: Pick<Phrase, 'stands'>, look: PhraseStand, today: string): { stands: PhraseStand[] } | { stop: PhraseStop } {
  if (!isDay(look.day)) return { stop: 'day' }
  if (look.day > today) return { stop: 'ahead' }
  if (look.at !== null && !(Number.isFinite(look.at) && look.at >= 1 && look.at <= 1000)) return { stop: 'place' }
  if (look.day < today && one.stands.some((each) => each.day === look.day)) return { stop: 'over' }
  const at = look.at === null || look.at > DEEPEST ? null : Math.round(look.at * 10) / 10
  return { stands: inOrder([...one.stands.filter((each) => each.day !== look.day), { ...look, at }]) }
}
/** Was a day that is over changed or taken away? The server asks this of every edit. `now` may only add days, or change `today`. */
export const keptPast = (was: readonly PhraseStand[], now: readonly PhraseStand[], today: string): boolean => was.every((one) => one.day >= today || now.some((each) => JSON.stringify(each) === JSON.stringify(one)))

export interface Seen { words: string; at: number | null; shown: number; taps: number; page?: string }
type Column = 'words' | 'taps' | 'shown' | 'at' | 'page'
/** What stands above the columns, in the languages the search console speaks to our houses, and in the lists other tools hand out. */
const HEADS: [Column, RegExp][] = [
  ['words', /^(top )?(queries|query|keywords?|search terms?)$|^(cụm từ tìm kiếm|truy vấn|từ khóa|từ khoá)( hàng đầu)?$/], ['taps', /^clicks?$|^(số )?(lượt|lần) nhấp$/], ['shown', /^impressions?$|^(số )?(lượt|lần) hiển thị$/],
  ['at', /^(average |avg\.? )?(position|rank)$|^(vị trí|thứ hạng)( trung bình)?$/], ['page', /^(top )?(pages?|urls?)$|^trang( hàng đầu)?$/]]
const isOf = (cell: string): Column | undefined => { const said = bareWords(cell); return HEADS.find(([, look]) => look.test(said))?.[0] }
const whole = (cell = '') => Number(cell.replace(/[^\d]/g, '')) || 0
/** "8.5", "8,5" and "1,204.3" are a place; "1,204" with three behind the comma is one too, and none anybody looks at. */
const place = (cell = ''): number | null => { const said = cell.trim(), n = Number(/^\d+,\d{1,2}$/.test(said) ? said.replace(',', '.') : said.replace(/,/g, '')); return said && Number.isFinite(n) && n >= 1 ? n : null }
export interface Console { all: Seen[]; /** The last day it speaks of, where the file says so. */ day?: string }
/** The sheets of an export: the one with the words in it, and the days it is about. The same words twice are one, weighed by how often they were seen. */
export function readConsole(sheets: readonly { cells: string[][] }[]): Console | undefined {
  let all: Seen[] | undefined, day: string | undefined
  for (const { cells } of sheets) {
    const top = cells.slice(0, 12).findIndex((row) => { const is = row.map(isOf); return is.includes('words') && is.includes('at') })
    if (top >= 0 && !all) { const is = cells[top]!.map(isOf); all = gathered(cells.slice(top + 1).map((row) => { const of = (what: Column) => row[is.indexOf(what)] ?? ''; return { words: of('words'), at: place(of('at')), shown: whole(of('shown')), taps: whole(of('taps')), ...(is.includes('page') && of('page') ? { page: of('page') } : {}) } })) }
    else if (/^(date|ngày)$/.test(bareWords(cells[0]?.[0] ?? ''))) for (const [at = ''] of cells.slice(1)) if (isDay(at) && at > (day ?? '')) day = at
  }
  return all?.length ? { all, ...(day ? { day } : {}) } : undefined
}
export function gathered(rows: readonly Seen[]): Seen[] {
  const by = new Map<string, Seen & { sum: number; plain: number; n: number; most: number }>()
  for (const row of rows) {
    const words = bareWords(row.words); if (!words || (row.at === null && !row.shown)) continue
    const one = by.get(words) ?? { words, at: null, shown: 0, taps: 0, sum: 0, plain: 0, n: 0, most: -1 }
    one.shown += row.shown; one.taps += row.taps
    if (row.at !== null) { one.sum += row.at * row.shown; one.plain += row.at; one.n += 1 }
    if (row.page && row.shown > one.most) { one.most = row.shown; one.page = row.page }
    by.set(words, one)
  }
  return [...by.values()].map(({ sum, plain, n, most: _, ...one }) => ({ ...one, at: !n ? null : Math.round((one.shown > 0 && sum ? sum / one.shown : plain / n) * 10) / 10 })).sort((a, z) => z.shown - a.shown || (a.words < z.words ? -1 : 1))
}
/** What of a file is about words we follow, and what else we were found for. */
export function sorted(all: readonly Seen[], phrases: readonly Pick<Phrase, 'id' | 'words'>[]): { ours: { id: string; seen: Seen }[]; others: Seen[] } {
  const by = new Map(phrases.map((one) => [bareWords(one.words), one.id]))
  return { ours: all.flatMap((seen) => { const id = by.get(seen.words); return id ? [{ id, seen }] : [] }), others: all.filter((seen) => !by.has(seen.words)) }
}
