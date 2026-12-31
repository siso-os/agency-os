// origin: siso build. What is being written: kept for every room until it is sent, with names typed and shown as names. And the list
// of people, pages and rows that comes up behind an "@", the nearest first.
import { useSyncExternalStore } from 'react'
import { called } from '../base/called.ts'
import { fold } from '../base/words.ts'

export interface Draft { replyTo?:string; words: string; /** "Hana Sato" is person:hana. */ names: Record<string, string>; files?: string[]; at: number; /** When its first letter was written. */ begun?: number; /** To a customer: only for ourselves. Said at all, it is kept without a word in it. */ note?: boolean; /** What it becomes when it is sent (make.ts). */ does?: string; /** Its link goes without a card. */ plain?: boolean; /** To a customer: the kept line it began as. */ saying?: string }
const KEY = 'ws-drafts', EMPTY: Draft = { words: '', names: {}, at: 0 }, hear = new Set<() => void>()
let kept: Record<string, Draft> | null = null
const all = (): Record<string, Draft> => { if (!kept) { try { kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Draft> } catch { kept = {} } } return kept }
/** A draft left for a month is not coming back. */
const MONTH = 30 * 86_400_000
export function keepDraft(at: string, draft: Partial<Draft> | null) {
  const now = Date.now(), next = Object.fromEntries(Object.entries(all()).filter(([key, one]) => key !== at && one.at > now - MONTH))
  if (draft && (draft.words?.trim() || draft.files?.length || draft.replyTo || draft.does || draft.note !== undefined)) next[at] = { ...EMPTY, begun: now, ...draft, at: now }
  kept = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* A private window keeps it until it is closed. */ }
  for (const one of hear) one()
}
const listen = (run: () => void) => { hear.add(run); return () => { hear.delete(run) } }
export const currentDraft = (at: string) => all()[at]
export const useDraft = (at: string): Draft => useSyncExternalStore(listen, () => all()[at] ?? EMPTY)
export const useHasDraft = (at: string): boolean => useSyncExternalStore(listen, () => at in all())
export const draftAt = (me: string, room: string, under?: string) => [me, room, under].filter(Boolean).join('/')

/** "@[person:hana]" as it is written on the line, "@Hana Sato", and which name was which. */
export function namesOut(words: string, nameOf: (of: string, id: string) => string): Pick<Draft, 'words' | 'names'> {
  const names: Record<string, string> = {}
  return { words: words.replace(/@\[(\w+):([^\]]+)\]/g, (whole, of: string, id: string) => { const name = nameOf(of, id); if (!name || (names[name] && names[name] !== `${of}:${id}`)) return whole; names[name] = `${of}:${id}`; return `@${name}` }), names }
}
const safe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** And back: the longest name first, so "@Ann" never takes the start of "@Anna". A name nobody picked counts when one person has it. */
export function namesIn(words: string, names: Record<string, string>, people: { id: string; name: string; called?: string }[] = []): string {
  const known = new Map(Object.entries(names).map(([name, token]) => [fold(name), token])), firsts = new Map<string, string | null>()
  for (const one of people) { const whole = fold(one.name); if (!known.has(whole)) known.set(whole, `person:${one.id}`); for (const short of new Set([whole.split(' ')[0]!, fold(called(one))])) firsts.set(short, firsts.has(short) ? null : `person:${one.id}`) }
  for (const [first, token] of firsts) if (token && !known.has(first)) known.set(first, token)
  const list = [...known.keys()].filter(Boolean).sort((a, z) => z.length - a.length)
  if (!list.length || !words.includes('@')) return words
  // Folded letter by letter, so what is found stands at the same place in the words as they were typed.
  const plain = [...words].map((letter) => fold(letter).slice(0, 1) || letter.slice(0, 1)), text = plain.join(''), letters = [...words], find = new RegExp(`(?<![\\w@])@(${list.map(safe).join('|')})(?![\\p{L}\\p{N}])`, 'gu')
  let said = '', from = 0
  for (const met of text.matchAll(find)) { said += `${letters.slice(from, met.index).join('')}@[${known.get(met[1]!)!}]`; from = met.index + met[0].length }
  return said + letters.slice(from).join('')
}

/** What is typed behind the "@" the caret stands after, and where that begins. A name may have a space in it. */
export function asked(words: string, caret: number, chosen: string[] = []): { from: number; query: string } | null {
  const met = /(?:^|[\s(])@([^@\n]{0,32})$/.exec(words.slice(0, caret)), from = met ? caret - met[1]!.length - 1 : -1
  // Standing in a name that is already chosen asks for nothing.
  return met && !chosen.some((name) => words.startsWith(name, from + 1)) ? { from, query: met[1]! } : null
}
/** The way it is written, then without marks, then the start of a later word. Nothing for the middle of one: that is noise. */
export function nearest<T extends { label: string }>(items: T[], query: string, most = 7): T[] {
  const typed = query.toLowerCase().normalize('NFC'), plain = fold(query).trimEnd()
  if (!plain) return items.slice(0, most)
  const worth = (one: T) => { const label = one.label.toLowerCase().normalize('NFC'), folded = fold(one.label); return label.startsWith(typed) ? (typed === plain && folded !== label ? 1 : 0) : folded.startsWith(plain) ? 2 : folded.includes(` ${plain}`) ? 3 : 9 }
  return items.map((one, n) => ({ one, n, worth: worth(one) })).filter((each) => each.worth < 9).sort((a, z) => a.worth - z.worth || a.n - z.n).slice(0, most).map((each) => each.one)
}
