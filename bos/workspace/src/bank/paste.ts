// origin: siso build. Lines copied from the page of a bank, or out of its messages: a day, some words and an amount, on one line or with
// every part on a line of its own.
import { minorDigits } from '@siso-blocks/bos'
import { daysOf, figure, pointOf, usualOrder, written, type DayOrder } from './figures.ts'
import { whole, type Left, type Line, type Sheet } from './sheet.ts'

const MARK = '(?:\\p{Sc}|GBP|EUR|USD|VND|AUD|CAD|CHF|JPY|SEK|NOK|DKK|PLN|SGD|đ)', FIGURE = '(?:\\d{1,3}(?:[.,\\s\\u00a0\'’]\\d{3})+(?:[.,]\\d{1,2})?|\\d+[.,]\\d{1,2}|\\d+)'
/** An amount among words: with cents, thousands, a sign or the mark of a money. A bare figure is not one. */
const MONEY = new RegExp(`(?<![\\p{L}\\d.,/:-])(?:\\((?:${MARK}\\s?)?${FIGURE}\\)|[-−–+]?\\s?${MARK}\\s?[-−–+]?${FIGURE}(?:\\s?(?:CR|DR)\\b)?|[-−–+]${FIGURE}(?:\\s?${MARK}(?!\\p{L}))?|${FIGURE}\\s?${MARK}(?!\\p{L})-?|(?:\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{2})?|\\d+[.,]\\d{2})(?:\\s?(?:CR|DR)\\b|[-−–])?)(?![\\d\\p{L}/:]|[.,]\\d)`, 'giu')
interface Found { on: string; words: string[]; money: string[] }
export function readLines(text: string, { currency, today, order }: { currency: string; today: string; order?: DayOrder }): { sheets: Sheet[]; order: DayOrder; sure: boolean } | undefined {
  const rows = text.split(/\r?\n/).map((one) => one.replace(/[\t\u00a0]+/g, ' ').trim()).filter(Boolean), found: (Found & { n: number })[] = [], left: Left[] = []
  let day = '', open: (Found & { n: number }) | undefined
  rows.forEach((row, n) => {
    const at = written(row, today), rest = at ? row.slice(at.end).trim() : row, money = [...rest.matchAll(MONEY)].map((one) => one[0]), words = rest.replace(MONEY, ' ').replace(/\s+/g, ' ').replace(/^[\s,;|·-]+|[\s,;|·-]+$/g, '')
    if (at) { day = row.slice(0, at.end); open = undefined }
    if (!day) { left.push({ row: n, text: row, why: 'day' }); return }
    // An amount closes what was open; words after it begin the next line of the same day.
    if (!open || (open.money.length && words)) { if (!words && !money.length) return; open = { on: day, words: [], money: [], n }; found.push(open) }
    if (words) open.words.push(words)
    open.money.push(...money)
  })
  const full = found.filter((one) => one.money.length > 0)
  for (const one of found) if (!one.money.length) left.push({ row: one.n, text: one.words.join(' '), why: 'amount' })
  if (!full.length || full.length < found.length / 2) return undefined
  const digits = minorDigits(currency), point = pointOf(full.flatMap((one) => one.money), digits) ?? (digits ? '.' : ','), days = daysOf(full.map((one) => one.on), usualOrder(currency), today, order), read = (one: string | undefined) => (one ? figure(one, point, digits) : undefined)
  const lines = full.flatMap((one, n): Line[] => {
    const on = days.days[n], signed = one.money.findIndex((each) => /[-−–+(]/.test(each)), at = signed < 0 ? 0 : signed, amount = read(one.money[at]), after = read(one.money[at + 1])
    if (!on || !amount) { left.push({ row: one.n, text: one.words.join(' '), why: on ? 'amount' : 'day' }); return [] }
    const [who, ...more] = one.words
    return [{ on, cents: amount.side === 'out' ? -Math.abs(amount.cents) : amount.cents, words: more.join(' ') || who || '', ...(more.length ? { who: who! } : {}), ...(after ? { after: after.side === 'out' ? -after.cents : after.cents } : {}) }]
  })
  return lines.length ? { sheets: [whole({ format: 'lines', currency, lines, left })], order: days.order, sure: days.sure } : undefined
}
