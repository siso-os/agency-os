// origin: siso build. Which contacts are firms, and the letters a firm shows. A person has a face; a firm has none.
import { fold } from './fold.ts'
import type { Bill, Kinds, Row } from './model.ts'

const plain = (words: string) => fold(words).replace(/&/g, 'and').replace(/^cong ty\s+(?:(?:tnhh|cp|co phan)\s+)?/, '').replace(/[^a-z0-9]/g, '')
/** Is this a firm's own address: at a domain spelled as the name begins, and not at a name in it? "Brass Lane Coffee" at hello@brasslane.example is; "Anna Bell" at anna@annabell.example is a person. */
export function firmsOwn(name: string, email: unknown): boolean {
  const [, box, domain] = (typeof email === 'string' && email.includes('@') && /^([^@\s]+)@([^@\s.]+)\./.exec(email.trim())) || []
  if (!box || !domain) return false
  const own = plain(name), at = plain(domain), who = plain(box.split(/[.+_-]/)[0]!)
  return at.length > 3 && own.startsWith(at) && !(who && own.includes(who))
}

/** "Công ty TNHH Nắng Mai", "Quince Homes Ltd": only a firm writes its name so. */
export const FORMED = /^công ty\s|\s(?:ltd|limited|llc|inc|plc|gmbh|sarl|jsc)\.?$/i
/** What every firm's name has in it says nothing about this one. */
const COMMON = /^(the|and|of|a|cty|cp|tnhh|mtv|ltd|limited|llc|inc|co|plc|gmbh|bv|sarl)$/i
/** "Quince Homes" is QH, "The Old Mill" OM, "Công ty TNHH Nắng Mai" NM, "Kindling" K. */
export function firmLetters(name: string): string {
  const words = name.normalize('NFC').replace(/^công ty\s+/i, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean), own = words.filter((one) => !COMMON.test(one))
  return (own.length ? own : words).slice(0, 2).map((one) => [...one][0]!.toLocaleUpperCase()).join('')
}

// Use the recorded kind, the legal form a firm writes in its own name or an address of its own, never a guess based on someone's surname.
const trades = new Set(['business', 'company', 'firm', 'hotel', 'interiors', 'lets', 'supplier'])
/** The names in the records that are a firm's. */
export function firmsIn(rows: readonly Row[], bills: readonly Bill[], repeats: readonly Kinds['repeat'][]): ReadonlySet<string> {
  const names = new Set<string>()
  for (const row of rows) {
    const { name, kind } = row.values
    if (!row.bin && typeof name === 'string' && (row.table === 'suppliers' || (typeof kind === 'string' && trades.has(kind)) || Object.values(row.values).some((one) => firmsOwn(name, one)))) names.add(name)
  }
  for (const { who, email } of [...bills, ...repeats]) if (firmsOwn(who, email)) names.add(who)
  return names
}
