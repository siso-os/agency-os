// origin: siso build. A way in for files from somebody outside: one address, for one person, until a day, for one customer, supplier, order or case.
// What came waits until one of us has looked at what it says it is; before that nobody opens it. Pure; the door itself is `server/outside.ts`.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import type { Hatch, HatchFile, Kept, Kind, Kinds, Person } from '../base/model.ts'
import { KEY, newKey, takesNow } from '../doors/keys.ts'

type Here = Pick<Box, 'one' | 'all'>
export const MOST_IN = 40, LONGEST_DAYS = 90, DAYS = [3, 7, 14, 30] as const
const DAY = /^\d{4}-\d{2}-\d{2}$/
export const isOpen = takesNow
/** What nobody has looked at yet, the oldest first. */
export const waiting = (one: Hatch): HatchFile[] => (one.came ?? []).filter((file) => !file.said)
export const hatchesOn = (here: Here, on: Hatch['on']) => here.all('hatch').filter((one) => one.on.of === on.of && one.on.id === on.id).sort((a, z) => z.at - a.at)
/** The one a file came in by, as long as nobody has let it in. */
export const heldFile = (here: Here, id: string) => here.all('hatch').find((one) => one.came?.some((file) => file.id === id && !file.said?.yes))
/** What was turned down: its bytes go. */
export const turnedDown = (here: Here) => here.all('hatch').flatMap((one) => (one.came ?? []).filter((file) => file.said && !file.said.yes).map((file) => file.id))
/** Whoever may open what it belongs to. */
export function seesOn(here: Here, one: Hatch, sees: (of: Kind, item: Kinds[Kind]) => boolean): boolean {
  const on = here.one(one.on.of, one.on.id)
  return !!on && sees(one.on.of, on)
}
export const newHatch = (id: string, on: Hatch['on'], who: string, until: string, words: string, by: string, at: number): Hatch => ({ id, key: newKey(), who: who.trim(), on, until, by, at, ...(words.trim() ? { words: words.trim() } : {}) })
/** Yes or no to one file: what is written on the way in, and the file it becomes. */
export function answered(one: Hatch, id: string, yes: boolean, by: string, at: number): { came: HatchFile[]; kept?: Kept } {
  const file = one.came?.find((each) => each.id === id)
  return { came: (one.came ?? []).map((each) => (each.id === id ? { ...each, said: { yes, by, at } } : each)), ...(yes && file ? { kept: { id, name: file.name, folder: null, type: file.type, size: file.size, by, at, of: `${one.on.of}/${one.on.id}` } } : {}) }
}
/** Why this may not be written, or nothing. The key, whom it is for and where it leads stay; what came only the server writes; a yes is said once, in one's own name. */
export function wrongHatch(me: Person, was: Hatch | null | undefined, now: Hatch | null | undefined): 'open' | 'name' | 'fixed' | 'server' | 'said' | undefined {
  if (me.agent) return 'open'
  if (!now) return was!.came?.length ? 'fixed' : undefined
  if (!was) return now.by !== me.id ? 'name' : now.came?.length || now.off ? 'server' : !KEY.test(now.key) || !DAY.test(now.until) || !now.who.trim() ? 'fixed' : undefined
  if (!same([was.key, was.by, was.at, was.on, was.who], [now.key, now.by, now.at, now.on, now.who]) || !DAY.test(now.until) || (was.off && now.off !== was.off)) return 'fixed'
  const had = was.came ?? [], has = now.came ?? []
  if (had.length !== has.length) return 'server'
  for (const [n, before] of had.entries()) {
    const { said, ...after } = has[n]!, { said: before_, ...rest } = before
    if (!same(after, rest)) return 'server'
    if (same(said, before_)) continue
    if (before_) return 'said'
    if (said!.by !== me.id) return 'name'
  }
  return undefined
}
/** What the first bytes of a file say it is. Nothing when they say nothing. */
export function sniffed(bytes: Uint8Array): 'image' | 'pdf' | 'zip' | 'old' | 'page' | 'program' | undefined {
  const at = (from: number, words: string) => [...words].every((one, n) => bytes[from + n] === one.charCodeAt(0))
  if (at(0, '\u0089PNG') || (bytes[0] === 0xff && bytes[1] === 0xd8) || at(0, 'GIF8') || (at(0, 'RIFF') && at(8, 'WEBP')) || (at(4, 'ftyp') && /^(avif|heic|heix|mif1|hevc|msf1)/.test(String.fromCharCode(...bytes.slice(8, 12))))) return 'image'
  if (at(0, '%PDF')) return 'pdf'
  if (at(0, 'PK')) return 'zip'
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return 'old'
  if (at(0, 'MZ') || at(0, '\u007fELF') || at(0, '#!')) return 'program'
  return /^\s*(<!doctype|<html|<script|<svg|<\?xml)/i.test(new TextDecoder().decode(bytes.slice(0, 200))) ? 'page' : undefined
}
/** It says it is one thing and is another. */
export function isOdd(type: string, bytes: Uint8Array): boolean {
  const is = sniffed(bytes)
  if (is === 'program' || is === 'page') return true
  if (type.startsWith('image/')) return is !== 'image'
  if (type === 'application/pdf') return is !== 'pdf'
  if (type === 'application/zip' || type.includes('openxmlformats') || type.includes('opendocument')) return is !== 'zip'
  return is === 'zip' || is === 'pdf' || is === 'image' ? !!type : false
}
