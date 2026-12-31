// origin: a partner's rules, taken over as code and set on the box. An old address goes on working: it leads to where the thing is now. Refused, each with its own
// reason: one is there already, the old one still answers, the new one does not, it would go round in a ring. Pure: whether an address answers is asked of `pages.ts`.
import type { Moved } from '../base/model.ts'

export type MovedStop = 'from' | 'to' | 'twice' | 'answers' | 'nowhere' | 'ring'
/** What tools that count visitors hang on an address: the page is the same without it. */
const TAGS = /^(utm_\w+|fbclid|gclid|gad_source|gbraid|wbraid|msclkid|ttclid|zarsrc|srsltid|came)$/
/** An address as it is kept: a path, without the house before it, without a slash at its end and without what visitors are counted by. */
export function pathOf(said: string): string | undefined {
  const words = said.trim(); if (!words || /[\u0000-\u0020\\<>"]/.test(words) || !/^(https?:\/\/|\/)/i.test(words)) return
  let at: URL; try { at = new URL(words, 'https://own.invalid') } catch { return }
  for (const name of [...at.searchParams.keys()]) if (TAGS.test(name)) at.searchParams.delete(name)
  let path = at.pathname.replace(/\/{2,}/g, '/'); try { path = decodeURI(path) } catch { /* it stays as it was written */ }
  return `${path.length > 1 ? path.replace(/\/+$/, '') : path}${at.searchParams.size ? `?${at.searchParams}` : ''}`.slice(0, 400)
}
/** Large and small letters are one: whoever types an address off a leaflet writes it either way. */
const key = (path: string) => path.toLowerCase()
export const same = (a: string, b: string) => key(a) === key(b)
/** Which one leads on from here: the address with all it says, or else its page alone. */
export function leads(all: readonly Moved[], said: string): Moved | undefined {
  const path = pathOf(said); if (!path) return
  const bare = path.split('?')[0]!
  return all.find((one) => same(one.from, path)) ?? all.find((one) => same(one.from, bare))
}
/** Where somebody goes on to: what counts them came with the old address and stays with them. */
export function onwards(to: string, said: string): string {
  const has = new URL(said, 'https://own.invalid').searchParams, more = new URLSearchParams([...has].filter(([name]) => TAGS.test(name))); if (!more.size) return to
  return `${to}${to.includes('?') ? '&' : '?'}${more}`
}
type Answers = (path: string) => boolean
/** `others`: those there are, without this one. */
export function wrongMoved({ from, to }: Pick<Moved, 'from' | 'to'>, others: readonly Moved[], answers: Answers): MovedStop | undefined {
  const old = pathOf(from), next = pathOf(to)
  if (!old || old === '/' || old !== from) return 'from'
  if (!next) return 'to'
  if (others.some((one) => same(one.from, old))) return 'twice'
  if (same(old, next)) return 'ring'
  // Never to an address that itself leads on: one step, and one only.
  for (let at: Moved | undefined = leads(others, next), n = 0; at && n < 20; at = leads(others, at.to), n += 1) if (same(at.to, old)) return 'ring'
  if (answers(old)) return 'answers'
  return answers(next) && !leads(others, next) ? undefined : 'nowhere'
}
/** Those that led to an address which is itself old now go straight on, so nobody is sent twice. */
export const straight = (all: readonly Moved[], one: Pick<Moved, 'from' | 'to'>): { id: string; to: string }[] => all.filter((each) => same(each.to, one.from)).map((each) => ({ id: each.id, to: one.to }))

export interface Line { from: string; to: string; stop?: MovedStop }
/** Lines of a list, two addresses each. The first line may say what the columns are. Each is judged as if those before it were in already. */
export function readList(cells: readonly string[][], had: readonly Moved[], answers: Answers): Line[] {
  const rows = cells.map((row) => row.map((one) => one.trim()).filter(Boolean)).map((row) => (row.length === 1 ? row[0]!.split(/\s+(?=\/|https?:)/) : row)).filter((row) => row.length), begins = rows[0] && !/^(\/|https?:)/i.test(rows[0][0]!) ? 1 : 0, all = [...had]
  return rows.slice(begins, begins + 2000).map(([a = '', b = '']) => {
    const from = pathOf(a) ?? a, to = pathOf(b) ?? b, stop = wrongMoved({ from, to }, all, answers)
    if (!stop) all.push({ id: `line-${all.length}`, from, to, by: '', at: 0 })
    return { from, to, ...(stop ? { stop } : {}) }
  })
}
export const usesOf = (one: Pick<Moved, 'uses'>, since = '') => Object.entries(one.uses ?? {}).reduce((n, [day, many]) => (day >= since ? n + many : n), 0)
export const lastUse = (one: Pick<Moved, 'uses'>): string | undefined => Object.keys(one.uses ?? {}).filter((day) => day.length === 10).sort().at(-1)
