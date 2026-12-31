// origin: siso build, after ArnasDon/wacrm src/lib/whatsapp/phone-utils.ts (MIT) and chatwoot/chatwoot app/services/whatsapp/phone_normalizers
// (MIT). One person, two ways to write their number. Licences: wires/LICENSE-wacrm.txt, wires/LICENSE-chatwoot.txt.
import type { Box } from './box.ts'

/** The digits alone, the wide ones of an Asian keyboard ("０９１２") too. */
export const digits = (said: string) => said.normalize('NFKC').replace(/\D/g, '')

/** Recognise a contact list without discarding the punctuation in a single number.
 * Example (Ofcom drama range): 020 7946 0001 / 020 7946 0002. */
export function numbersIn(said: string, country = '', long = 9): string[] {
  const domestic = long + 1
  const width = (n: string) => n.startsWith('0') ? domestic : long + (country && n.startsWith(country) ? country.length : 0)
  function* candidates(field: string) {
    if (digits(field).length <= 15) { yield field; return }
    let start = 0
    const groups = Array.from(field.matchAll(/\D*\d+/g), m => m[0])
    for (const [index, group] of groups.entries()) {
      const n = digits(group)
      let offset = 0
      while (n.length - offset >= domestic * 2 && n[offset] === '0' && n[offset + domestic] === '0') {
        yield n.substring(offset, offset + domestic)
        offset += domestic
      }
      if (offset) groups[index] = n.substring(offset)
      const part = groups.slice(start, index + 1).join('')
      const number = digits(part)
      if (number.length < width(number)) continue
      yield part
      start = index + 1
    }
    yield groups.slice(start).join('')
  }
  const fields = said.normalize('NFKC').match(/\+?[\d\s.()–—-]+/g) ?? []
  return fields.flatMap(field => [...candidates(field)]).map(value => value.trim()).filter(value => digits(value).length >= 7)
}

/** What a telephone is given to ring: of two numbers in one field, the first. */
export const dialOf = (said: string) => (numbersIn(said)[0] ?? said).normalize('NFKC').replace(/[^\d+]/g, '')

/** The same line under the other names WhatsApp has for it. Argentina is left as it is: there the shorter number can be somebody else's. */
export function namesOf(number: string): string[] {
  const one = digits(number), all = new Set(one ? [one] : [])
  // Brazil put a 9 before every mobile number, and WhatsApp still knows many without it.
  if (/^55\d{2}[6-9]\d{7}$/.test(one)) all.add(`${one.slice(0, 4)}9${one.slice(4)}`)
  if (/^55\d{2}9[6-9]\d{7}$/.test(one)) all.add(`${one.slice(0, 4)}${one.slice(5)}`)
  // Mexico had a 1 after the country, WhatsApp kept it.
  if (/^521\d{10}$/.test(one)) all.add(`52${one.slice(3)}`)
  if (/^52[2-9]\d{9}$/.test(one)) all.add(`521${one.slice(2)}`)
  return [...all]
}
/** "+44 (0)20 7946 0123" is "442079460123": people write the 0 that is dialled at home. */
const trunk = (a: string, z: string) => {
  const [short, long] = a.length < z.length ? [a, z] : [z, a]
  return long.length - short.length === 1 && short.length >= 8 && [1, 2, 3].some((country) => short[country] !== '0' && `${short.slice(0, country)}0${short.slice(country)}` === long)
}
/** Nothing but zeros is what somebody types who has no number: it is nobody's. */
const sameLine = (one: string, other: string) => /[1-9]/.test(one) && !!other && (namesOf(one).includes(other) || trunk(one, other))
/** The same line, or for a field with two numbers in it: one of them the same. */
export function samePhone(a: string, z: string): boolean {
  if (sameLine(digits(a), digits(z))) return true
  const others = numbersIn(z).map(digits)
  return numbersIn(a).some((one) => others.some((other) => sameLine(digits(one), other)))
}
/** A number at home, "090 555 0100", as the world dials it, when the country is known. `long`: so many digits a whole number has there, for those written without a 0. */
export function abroad(number: string, country: string, long = 0): string {
  const one = digits(number), plus = /^\s*[+＋]/.test(number)
  // "+84 090 555 0100": the 0 dialled at home, left in after the country.
  if (country && one.startsWith(`${country}0`) && (plus || (!!long && one.length > country.length + long))) return `${country}${one.slice(country.length + 1)}`
  return plus ? one : one.startsWith('00') ? one.slice(2) : one.startsWith('0') ? `${country}${one.slice(1)}` : long && one.length === long ? `${country}${one}` : one
}
/** Digits in heaps that can be read: "+84 90 555 0100", or a local number starting with 0 without a "+". */
export function shown(number: string | undefined): string {
  const one = digits(number ?? '')
  if (!one) return ''
  if (one.startsWith('0') && !one.startsWith('00')) {
    const heaps: string[] = []
    for (let at = 0; at < one.length;) { const left = one.length - at, take = left === 4 ? 4 : left < 3 ? left : 3; heaps.push(one.slice(at, at + take)); at += take }
    return heaps.join(' ')
  }
  if (/^447\d{9}$/.test(one)) return `+44 ${one.slice(2, 6)} ${one.slice(6)}` // a British mobile is read four and six
  const country = /^(1|7)/.test(one) ? 1 : /^(2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58])/.test(one) ? 2 : 3, rest = one.slice(country), heaps: string[] = []
  for (let at = 0; at < rest.length;) { const left = rest.length - at, take = left === 4 ? 4 : left < 3 ? left : 3; heaps.push(rest.slice(at, at + take)); at += take }
  return `+${one.slice(0, country)} ${heaps.join(' ')}`
}
const HOME: Record<string, [country: string, long?: number]> = { VND: ['84', 9], GBP: ['44', 10], USD: ['1', 10], JPY: ['81', 10], INR: ['91', 10], AUD: ['61', 9], SGD: ['65', 8], THB: ['66', 9] }
const homeOf = (box: Pick<Box, 'one'>) => HOME[box.one('house', 'house')?.currency ?? ''] ?? ['']
/** "0912…" is a number at home: in the country of the house's money, where that has one. Of two in one field, the first. */
export const numberOf = (box: Pick<Box, 'one'>, said: string) => { const [country, long] = homeOf(box); return abroad(numbersIn(said, country, long)[0] ?? said, country, long) }
/** The same, or nothing where nobody can say which country a 0 at the front stands for: a message must not go to a stranger. */
export const sureOf = (box: Pick<Box, 'one'>, said: string) => { const typed = numbersIn(said, ...homeOf(box))[0] ?? said, own = digits(typed), one = numberOf(box, typed); return one.length < 8 || one.length > 15 || (/^\s*0(?!0)/.test(typed) && one.length < own.length) ? undefined : one }
/** Every number of a field, each as it was typed, and the country and length of a number at home. */
export const typedIn = (box: Pick<Box, 'one'>, said: string): string[] => numbersIn(said, ...homeOf(box)).map(digits)
export const countryOf = (box: Pick<Box, 'one'>): string => homeOf(box)[0]
/** Every number of a field as the world dials it: how two people are found to be one. */
export const linesOf = (box: Pick<Box, 'one'>, said: string): string[] => { const [country, long] = homeOf(box); return [...new Set(numbersIn(said, country, long).map((one) => abroad(one, country, long)))] }
/** Is this field theirs? However either of the two was written: at home or from abroad, one number or two. */
export function hasPhone(box: Pick<Box, 'one'>, phone: string): (field: string) => boolean {
  const mine = linesOf(box, phone)
  return (field) => !!field && (samePhone(field, phone) || linesOf(box, field).some((one) => mine.some((each) => samePhone(one, each))))
}
