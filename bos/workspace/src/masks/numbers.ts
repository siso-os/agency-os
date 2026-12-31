// origin: a partner's rules, taken over as code and widened. Which runs of digits say who somebody is: a phone, an account, a tax or an identity number. A day,
// an hour and a price are none.
const clock = /\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/
const calendar = String.raw`\d{4}-\d{2}(?:-\d{2})?(?:[T ]${clock.source})?`
const localDate = /\d{1,2}[-./]\d{1,2}[-./]\d{2}(?:\d{2})?/
const DATE = new RegExp(String.raw`(?<!\d)(?:${calendar}|${localDate.source}|\d{1,2}:\d\d(?::\d\d)?)(?!\d)`, 'g')
const edge = /[\p{N}\p{L}]/u.source
const separated = /[(+]?\d(?:[- .()/\u00a0]{0,3}[0-9oO])+/
const RUN = new RegExp(`(?<!${edge})${separated.source}(?!${edge})`, 'gu')
const GLUED = /(?<=\p{L})[+]?[0-9](?:[-. ]?[0-9]){7,}(?![0-9])/gu
const IBAN = /(?<![\p{L}\p{N}])[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?(?![\p{L}\p{N}])/gu
/** Groups with a line, a dot in the middle or a comma between them. Only a number that is known is looked for like that: it may as well be a list of how many. */
const GROUPS = /(?<![\p{L}\p{N}])\+?\d+(?:[_,·•‧∙]\d+)+(?![\p{L}\p{N}])/gu
/** Said to be one: then it need not be long. */
const CALLED = /(?:\b(?:tax|vat|ein|ssn|passport|id card|sort code|account|acct|iban|national insurance)\b|mst|mã số thuế|số tài khoản|stk|tài khoản|cccd|cmnd|căn cước|hộ chiếu)[ \t]*(?:number|no\.?|nr\.?|code|id|số|#|:|is|là)?[ \t:#.]*((?=[\w .-]*\d{3})[A-Z]{0,3}\d[\w-]*(?:[ .-]\d[\w-]*)*)/giu
const currencyExceptions = new Set(["XAF", "XCD", "XOF", "XPF"])
const CURRENCY = Intl.supportedValuesOf("currency").filter(code => code[0] !== "X" || currencyExceptions.has(code)).join("|")
const signs = /[€¥£₫$]/.source
const suffix = /đ(?!\p{L})|vnđ|đồng|dong\b|triệu|(?:tr|k)\b/u
export const MONEY_AFTER = new RegExp(String.raw`^\s?(?:${signs}|${suffix.source}|(?:${CURRENCY})(?![a-zA-Z]))`, 'u')
export const MONEY_BEFORE = new RegExp(String.raw`(?:vnđ ?|${signs}|(?<![A-Z])(?:${CURRENCY})[\u00a0 ]?)-?$`, 'u')

export function digitsOf(text: string) {
  return text.normalize('NFKC').replace(/[^0-9oO]/g, '').replace(/o/gi, '0')
}
export function isGrouped(run: string): boolean {
  const marks = /^[1-9]\d{0,2}([., \u00a0])/.exec(run)
  if (!marks) return false
  const groups = run.replace(/[.,]\d{1,2}$/, '').split(marks[1]!)
  return groups.length > 1 && groups.slice(1).every(group => /^\d{3}$/.test(group))
}
export function daysIn(text: string): { start: number; end: number }[] {
  return Array.from(text.matchAll(DATE), ({ index, 0: value }) => ({ start: index, end: index + value.length }))
}
export interface Found { start: number; end: number; is: 'phone' | 'number' }

function isMoney(run: string, text: string, at: number): boolean {
  const after = text.slice(at + run.length, at + run.length + 8), before = text.slice(Math.max(0, at - 5), at), plain = /^[1-9]\d*(?:[.,]\d{1,2})?$/.test(run)
  if (!plain && !isGrouped(run)) return false
  return MONEY_AFTER.test(after) || MONEY_BEFORE.test(before) || (plain ? /[.,]/.test(run) : !run.includes(' ') || digitsOf(run).length <= 8)
}
// Split off a count only if the contact number can stand on its own.
function whole(run: string): string {
  const count = /(?<=\d)\s+[0-9]{1,2}$/.exec(run)
  if (!count) return run
  const prefix = run.slice(0, count.index), digits = digitsOf(prefix)
  if (!/\s/.test(prefix) && digits.length >= 9) return prefix
  return /^(?:0\d{9,10}|84\d{9})$/.test(digits) ? prefix : run
}
/** A phone in pairs, or a number that is known, where a part of it reads as a day. */
export function likeDays(text: string, isKnown: (digits: string) => 'phone' | 'number' | 'free' | undefined): Found[] {
  return [...text.matchAll(RUN)].flatMap((all) => {
    if (all[0].search(DATE) < 0) return []
    const parts = [...all[0].matchAll(/[^ \u00a0]+/g)].map((one) => ({ at: one.index, run: one[0] }))
    return [{ at: 0, run: all[0] }, ...(parts.length > 1 ? parts : [])].flatMap(({ at, run: raw }) => {
      const run = raw.replace(/[\s.()/oO-]+$/, ''), digits = digitsOf(run), known = digits.length > 8 ? isKnown(digits) : undefined, is = known === 'phone' || known === 'number' ? known : /^0\d([./-])\d\d(?:\1\d\d){3}$/.test(run) ? 'phone' as const : undefined
      return is ? [{ start: all.index + at, end: all.index + at + run.length, is }] : []
    })
  })
}
/** Every one of them in a text, `least` digits or more, or fewer when it is a known one. */
export function numbersIn(text: string, isKnown: (digits: string) => 'phone' | 'number' | 'free' | undefined, least = 9): Found[] {
  const out: Found[] = [], occupied = new Uint8Array(text.length)
  function add(start: number, run: string, is: Found['is']) {
    const end = start + run.length
    if (end <= start || occupied[start] || occupied[end - 1]) return
    out.push({ is, start, end })
    occupied.fill(1, start, end)
  }
  for (const { index, 0: iban } of text.matchAll(IBAN)) {
    if ((iban.match(/\d/g)?.length ?? 0) >= 6) add(index, iban, 'number')
  }
  for (const match of text.matchAll(CALLED)) {
    const value = match[1]!, id = value.replace(/[-.\s]+$/, '')
    if (digitsOf(id).length >= 5) add(match.index + match[0].length - value.length, id, 'number')
  }
  for (const one of [...text.matchAll(RUN), ...text.matchAll(GLUED)]) {
    const run = whole(one[0].replace(/[\s.()/oO-]+$/, '')), digits = digitsOf(run), known = isKnown(digits)
    // One that is known is no sum, however it is written. A short one with a currency beside it may be.
    if (known === 'free' || ((!known || digits.length < 8) && isMoney(run, text, one.index)) || (!known && digits.length < least)) continue
    add(one.index, run, known ?? (/^[+(0]/.test(run) || /^84\d{9}$/.test(digits) ? 'phone' : 'number'))
  }
  for (const one of text.matchAll(GROUPS)) {
    const parts = [...one[0].matchAll(/\d+/g)]
    for (let from = 0; from < parts.length; from += 1) for (let to = Math.min(parts.length - 1, from + 6); to > from; to -= 1) {
      const start = parts[from]!.index, run = one[0].slice(start, parts[to]!.index + parts[to]![0].length), digits = digitsOf(run), known = digits.length > 8 && digits.length < 16 ? isKnown(digits) : undefined
      if (known === 'phone' || known === 'number') { add(one.index + start, run, known); from = to; break }
    }
  }
  return out
}
