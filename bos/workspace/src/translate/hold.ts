// origin: siso build. What a translation may not touch: codes, invoice numbers, amounts, dates, addresses and the names somebody gave. Each is taken out before
// the model sees the sentence and put back after, so a model cannot change a figure: it can only lose one or make one up, and both are caught. Pure.
export type Language = 'vi' | 'en' | 'zh'
export interface Held { /** What the model gets, a mark in place of each thing. */ text: string; marks: { mark: string; is: string }[] }
export type HoldWhy = 'lost' | 'twice' | 'made-up' | 'language' | 'long' | 'empty'

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Letters, never a digit: whatever digit then stands in an answer, the model made up. */
const markOf = (n: number): string => { let name = '', left = n; do { name = String.fromCharCode(65 + (left % 26)) + name; left = Math.floor(left / 26) - 1 } while (left >= 0); return `⟦${name}⟧` }
const MARK = /⟦[A-Z]+⟧/g
const LINK = String.raw`https?://[^\s<>"⟦⟧]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+`
/** A code: Latin letters and digits together, in one piece or in pieces ("GM-CH-024", "1C27TAA-00000017", "SN/24.B7"). */
const CODE = String.raw`(?<![A-Za-z\d])(?=[A-Za-z\d_/.-]*\d)(?=[A-Za-z\d_/.-]*[A-Za-z])[A-Za-z\d]+(?:[-_/.][A-Za-z\d]+)*(?![A-Za-z\d])`
const SIGN = String.raw`₫|\$|¥|€|£|VND|VNĐ|USD|CNY|RMB|EUR|GBP`, NUMBER = String.raw`\d+(?:[.,:/-]\d+)*%?`
/** An amount goes with its money, so dollars stay dollars. "đ" right behind a figure is money, before another letter it is a word. */
const AMOUNT = String.raw`(?:(?:${SIGN})\s?)?${NUMBER}(?:\s?(?:₫|\$|€|£|(?:VND|VNĐ|USD|CNY|RMB|EUR|GBP)(?![\p{L}])|đ(?![\p{L}])|美元|人民币|元(?!素)))?`
/** Money named without an amount ("quote in USD"). */
const MONEY = String.raw`(?<![\p{L}])(?:VND|VNĐ|USD|CNY|RMB|EUR|GBP)(?![\p{L}])`
const SPOKEN: Record<Language, (text: string) => boolean> = {
  vi: (text) => /[ăâđêôơưĂÂĐÊÔƠƯ\u1ea0-\u1ef9]/.test(text), zh: (text) => /\p{Script=Han}/u.test(text),
  en: (text) => /[a-z]{2}/i.test(text) && !/\p{Script=Han}|[ăđơưĂĐƠƯ\u1ea0-\u1ef9]/u.test(text),
}
/** Chinese says its money behind the figure in Chinese letters; everybody else gets the sign. The figure itself is never written another way. */
const inWords = (is: string, to: Language) => (to === 'zh' ? is : is.replace(/^(.*?)\s?美元$/, '$$$1').replace(/^(.*?)\s?(?:人民币|元)$/, '¥$1'))

/** The language of a few words, by its letters: enough for a line on a paper. */
export const languageOf = (text: string): Language => (SPOKEN.zh(text) ? 'zh' : SPOKEN.vi(text.normalize('NFC')) ? 'vi' : 'en')

/** Takes out what may not change. `names`: people, shops and products that stay as they are; the longest is looked for first. */
export function hold(text: string, names: readonly string[] = []): Held {
  const plain = text.normalize('NFC').replace(/[⟦⟧]/g, ''), own = [...new Set(names.map((one) => one.normalize('NFC').trim()).filter(Boolean))].sort((a, z) => z.length - a.length).map((one) => `(?<![A-Za-z\\d])${escaped(one)}(?![A-Za-z\\d])`)
  const marks: Held['marks'] = [], find = new RegExp([...own, LINK, CODE, AMOUNT, MONEY].join('|'), 'gu')
  return { text: plain.replace(find, (is) => { const mark = markOf(marks.length); marks.push({ mark, is }); return mark }), marks }
}
/** Is there anything left to translate? */
export const hasWords = (held: Held) => /\p{L}/u.test(held.text.replace(MARK, ''))

/** Puts everything back, or says what went wrong. Nothing is mended: an answer that lost a figure is no translation. */
export function giveBack(held: Held, said: string, to: Language): { ok: true; text: string } | { ok: false; why: HoldWhy } {
  const answer = said.normalize('NFC').trim(), bare = answer.replace(MARK, ' '), found = answer.match(MARK) ?? []
  if (!answer) return { ok: false, why: 'empty' }
  if (answer.length > held.text.length * 5 + 200) return { ok: false, why: 'long' }
  // A digit, a money sign or a bracket of ours outside the marks came from nowhere.
  if (/[\p{N}⟦⟧₫$¥€£]|\b(?:VND|VNĐ|USD|CNY|RMB|EUR|GBP)\b|美元|人民币|\p{L}+:\/\//u.test(bare)) return { ok: false, why: 'made-up' }
  for (const { mark } of held.marks) { const many = found.filter((one) => one === mark).length; if (many !== 1) return { ok: false, why: many ? 'twice' : 'lost' } }
  if (found.length !== held.marks.length) return { ok: false, why: 'made-up' }
  if (!SPOKEN[to](bare)) return { ok: false, why: 'language' }
  const is = new Map(held.marks.map((one) => [one.mark, inWords(one.is, to)]))
  return { ok: true, text: answer.replace(MARK, (mark) => is.get(mark)!) }
}
