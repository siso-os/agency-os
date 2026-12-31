// origin: a partner's rules, taken over as code. What brought somebody to a page of ours: a short link of ours, or the words an advert's address carries.
// Only known words of the address are read, never the rest of it. A value that holds an email address or a phone number is left out by itself, whatever
// the others say. The first time and the last time are kept, and nobody's name is in either.
import type { Came, Net, Touch } from '../base/model.ts'

const MAIL = /[^\s@/?#&=]+@[^\s@/?#&=]+\.[a-z]{2,}/i, GAP = String.raw`(?:\)\s?|[\s._/‐-―−-])?`
/** A whole phone number, written with a 0, a 00 or a + in front, with at most one sign between two digits. Never a run inside a longer number: that of an advert has fifteen and more. */
const PHONE = new RegExp(String.raw`(?<!\d)(?:\+|00|0)${GAP}\d(?:${GAP}\d){7,12}(?!\d)`)
/** And one with the number of its country in front and signs between, which nobody writes for anything else. */
const ABROAD = /(?<!\d)\d{1,3}([ .-])\d{2,4}\1\d{3,4}\1\d{3,4}(?!\d)/
/** As it reads once every % is undone, however often it was written over. */
const plain = (said: string): string => { let now = said; for (let n = 0; n < 5; n++) { let next: string; try { next = decodeURIComponent(now) } catch { break } if (next === now) break; now = next } return now.normalize('NFKC').replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '') }
/** It says who somebody is: an address of theirs, or a number. */
export const isPersonal = (said: string): boolean => { const read = plain(said); return MAIL.test(read) || PHONE.test(read) || ABROAD.test(read) }

const CLICKS: Record<string, Net> = { fbclid: 'facebook', gclid: 'google', gbraid: 'google', wbraid: 'google', ttclid: 'tiktok' }
const NETS: [test: RegExp, net: Net][] = [[/^(ig|instagram)/, 'instagram'], [/^(fb|facebook|meta)/, 'facebook'], [/^(tt|tiktok)/, 'tiktok'], [/^(yt|youtube)/, 'youtube'], [/^(google|adwords)/, 'google'], [/^(x|twitter|t\.co)$/, 'x']]
export const netOf = (source: string | undefined): Net | undefined => { const said = source?.trim().toLowerCase(); return said ? NETS.find(([test]) => test.test(said))?.[1] : undefined }
const LONG = 120, clean = (said: string | null | undefined) => { const words = said?.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LONG); return words && !isPersonal(words) ? words : undefined }
/** Leaves out what is not there, so two that say the same are the same. */
const only = <T extends object>(one: T): T => Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined)) as T

/** What the address says. Nothing, when it carries none of the words. */
export function touchIn(search: URLSearchParams, now: number): Touch | undefined {
  const said = new Map([...search].map(([key, value]) => [key.toLowerCase(), value] as const)), read = (key: string) => clean(said.get(key)), click = Object.keys(CLICKS).find((key) => said.get(key)?.trim()), source = read('utm_source')
  const one = only({ net: netOf(source) ?? (click ? CLICKS[click] : undefined), source, medium: read('utm_medium'), campaign: read('utm_campaign') ?? read('utm_id'), content: read('utm_content'), ad: read('ad_id') })
  return Object.keys(one).length ? { at: now, ...one } : undefined
}
/** One more time they came. The first stays what it was; the last is the newest. */
export function cameAgain(had: Came | undefined, touch: Touch | undefined): Came | undefined {
  if (!touch) return had
  if (!had) return { first: touch }
  return touch.at < (had.last ?? had.first).at ? had : { first: had.first, last: touch }
}
export const lastOf = (came: Came): Touch => came.last ?? came.first
/** Of what several places know of one person: the very first time and the very last. */
export function bothOf(all: readonly (Came | undefined)[]): Came | undefined {
  const every = all.flatMap((one) => (one ? [one.first, ...(one.last ? [one.last] : [])] : [])).sort((a, z) => a.at - z.at), [first] = every
  return first ? { first, ...(every.length > 1 ? { last: every.at(-1)! } : {}) } : undefined
}

/** After so long nobody can say any more that it was this that brought them. */
export const REMEMBERS = 90 * 86_400_000
const KEYS = { at: 'a', route: 'r', net: 'n', source: 's', medium: 'm', campaign: 'c', content: 'o', ad: 'd', title: 't' } as const satisfies Record<keyof Touch, string>
const NAMES = Object.fromEntries(Object.entries(KEYS).map(([long, short]) => [short, long])) as Record<string, keyof Touch>
const short = (one: Touch) => Object.fromEntries(Object.entries(one).map(([key, value]) => [KEYS[key as keyof Touch], value]))
const letters = (said: string) => btoa(String.fromCharCode(...new TextEncoder().encode(said))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
/** For the browser to bring back: letters and figures only. */
export const writeCame = (came: Came): string => letters(JSON.stringify([short(came.first), ...(came.last ? [short(came.last)] : [])]))
const KNOWN: ReadonlySet<string> = new Set<Net>(['facebook', 'instagram', 'tiktok', 'google', 'youtube', 'x'])
/** What a browser brought back. Anybody can write one, so it is read as strictly as an address, and says nothing about when is still to come. */
export function readCame(said: string | undefined, now: number): Came | undefined {
  if (!said || said.length > 3000) return
  let all: unknown; try { all = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(said.replace(/-/g, '+').replace(/_/g, '/')), (one) => one.charCodeAt(0)))) } catch { return }
  if (!Array.isArray(all) || all.length > 2) return
  const read = all.flatMap((one: unknown): Touch[] => {
    if (!one || typeof one !== 'object') return []
    const given = Object.fromEntries(Object.entries(one).flatMap(([key, value]) => (NAMES[key] ? [[NAMES[key], value]] : []))) as Record<string, unknown>, at = Number(given.at); if (!Number.isInteger(at) || at > now || now - at > REMEMBERS) return []
    const text = (key: keyof Touch) => (typeof given[key] === 'string' ? clean(given[key]) : undefined), net = text('net'), touch = only({ at, route: text('route'), net: net && KNOWN.has(net) ? (net as Net) : undefined, source: text('source'), medium: text('medium'), campaign: text('campaign'), content: text('content'), ad: text('ad'), title: text('title') })
    return Object.keys(touch).length > 1 ? [touch] : []
  })
  return bothOf(read.map((first) => ({ first })))
}
