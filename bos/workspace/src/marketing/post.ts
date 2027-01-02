// origin: a partner's rules, taken over as code and set on the box. What a post is before anybody sees it: how long each network lets it be, its
// price, its breaks, where it stands, and the days on which a page of ours says nothing. Pure.
import type { Net, Outlet, Pitch, PitchForm, PitchTheme, Tone } from '../base/model.ts'

export const NETS: Net[] = ['facebook', 'instagram', 'tiktok', 'google', 'youtube', 'x']
/** Where a post made by hand can have gone: the pages the house has, or with none written down the four that need no set-up. */
export const netsOf = (outlets: Outlet[]): Net[] => { const on = outlets.filter((page) => !page.off); return NETS.filter((net) => (on.length ? on.some((page) => page.net === net) : net !== 'google' && net !== 'x')) }
/** The picture's shape in the feed, how many letters fit, and whether nothing goes without a picture. */
export const SPEC: Record<Net, { name: string; short: string; shape: [w: number, h: number]; letters: number; picture: boolean }> = {
  facebook: { name: 'Facebook', short: 'Facebook', shape: [1, 1], letters: 63_206, picture: false },
  instagram: { name: 'Instagram', short: 'Instagram', shape: [4, 5], letters: 2_200, picture: true },
  tiktok: { name: 'TikTok', short: 'TikTok', shape: [9, 16], letters: 2_200, picture: true },
  google: { name: 'Google Business', short: 'Google', shape: [4, 3], letters: 1_500, picture: false },
  youtube: { name: 'YouTube', short: 'YouTube', shape: [16, 9], letters: 5_000, picture: true },
  // Imported reports can name another platform. It is never a publishing target.
  other: { name: 'Other', short: 'Other', shape: [1, 1], letters: 0, picture: false },
  x: { name: 'X', short: 'X', shape: [16, 9], letters: 280, picture: false },
}
/** Which forms a network takes. */
export const FORMS: Record<PitchForm, Net[]> = { post: ['facebook', 'google', 'x', 'instagram'], photos: ['facebook', 'instagram', 'google', 'x', 'tiktok'], short: ['facebook', 'instagram', 'tiktok', 'youtube'], video: ['facebook', 'youtube', 'x'], story: ['facebook', 'instagram', 'tiktok'] }
export const THEMES: PitchTheme[] = ['product', 'offer', 'howto', 'story', 'season']
/** The forms that fit every page picked. */
export const formsFor = (nets: Net[]): PitchForm[] => (Object.keys(FORMS) as PitchForm[]).filter((form) => nets.every((net) => FORMS[form].includes(net)))

// ---- the price: never typed, so it cannot be an old one
const TAG = /\{(?:price|giá|gia)\}/gi
export const priceTag = (lang: 'en' | 'vi') => (lang === 'vi' ? '{giá}' : '{price}')
export const hasPrice = (words: string) => new RegExp(TAG.source, 'i').test(words)
export const withPrice = (words: string, price: string | undefined) => (price === undefined ? words : words.replace(TAG, () => price))
/** A mark of money beside a number; a model number or "2 for you" passes. */
const amount = /\d+(?:[.,]\d+)*/.source
const currencies = 'AUD|EUR|GBP|USD|VND'
const explicitPrices = [
  new RegExp(String.raw`(?:[¥£€₫$]|\b(?:${currencies})\s)\s?${amount}`, 'u'),
  new RegExp(String.raw`${amount}\s?(?:[¥£€₫]|(?:${currencies}|VNĐ|đồng|đ)(?![\d\p{L}]))`, 'iu'),
]
const localPrices = [...explicitPrices, /\d{1,3}(?:[,.]\d{3})+(?!\d)/u, /\d+(?:[,.]\d+)?\s*(?:ngàn|nghìn|triệu|tr|k)(?!\p{L})/iu]
export function typedPrice(words: string, currency: string): string | undefined {
  const text = words.replace(TAG, ' ')
  for (const pattern of currency === 'VND' ? localPrices : explicitPrices) {
    const price = pattern.exec(text)
    if (price) return price[0].trim()
  }
  return undefined
}
export function swapPrice(words: string, typed: string, tag: string) {
  return words.replace(typed, () => tag)
}

export const GAP = 2, WALL = 500
export interface Breaks { lines: number; parts: number; blanks: number; warns: Array<'spaces' | 'gap' | 'wall'> }
const splitLines = (text: string) => text.split(/\r\n?|\n/)
function visible(line: string) {
  if (!/[^\s\u200b-\u200d\u2060]/u.test(line)) return ''
  return line.replace(/[\t \u00a0\ufeff\u2060\u200b-\u200d]+$/u, '')
}
export const cleanBreaks = (words: string) => splitLines(words).map(visible).join('\n')
export function breaksOf(words: string): Breaks {
  const raw = splitLines(words), cleaned = raw.map(visible)
  const start = cleaned.findIndex(Boolean), end = cleaned.findLastIndex(Boolean)
  const body = start < 0 ? [] : cleaned.slice(start, end + 1)
  const paragraphs = body.join('\n').split(/\n{2,}/).filter(Boolean)
  const warns: Breaks['warns'] = []
  if (body.some((line, i) => !line && raw[start + i])) warns.push('spaces')
  if (body.join('\n').includes('\n'.repeat(GAP + 2))) warns.push('gap')
  if (paragraphs.some(p => Array.from(p.replaceAll('\n', '')).length >= WALL)) warns.push('wall')
  return { parts: paragraphs.length, lines: body.length, blanks: body.filter(line => !line).length, warns }
}

// ---- how it looks there
/** The words in pieces: each price one of its own, and what stands past the network's end marked. */
export interface Piece { text: string; price?: true; over?: true }
export function pieces(words: string, letters: number, price: string): { pieces: Piece[]; long: number } {
  const out: Piece[] = []; let long = 0
  words.split(TAG).forEach((part, n) => {
    if (n) { long += [...price].length; out.push({ text: price, price: true, ...(long > letters ? { over: true as const } : {}) }) }
    const all = [...part], fits = Math.max(0, Math.min(all.length, letters - long))
    if (fits) out.push({ text: all.slice(0, fits).join('') })
    if (fits < all.length) out.push({ text: all.slice(fits).join(''), over: true })
    long += all.length
  })
  return { pieces: out, long }
}
export type Wrong = { net: Net; what: 'long'; over: number } | { net: Net; what: 'picture' }
/** What keeps it from going out on these networks. */
export const wrongOn = (words: string, picture: boolean, nets: Net[]): Wrong[] => [...new Set(nets)].flatMap((net): Wrong[] => {
  const spec = SPEC[net], over = [...cleanBreaks(words)].length - spec.letters
  return [...(over > 0 ? [{ net, what: 'long' as const, over }] : []), ...(spec.picture && !picture ? [{ net, what: 'picture' as const }] : [])]
})

// ---- where it stands
/** `due`: its hour has come, and no wire sends it, so somebody puts it up. */
export type Stand = 'draft' | 'asks' | 'yes' | 'planned' | 'due' | 'out' | 'failed'
export const STANDS: Stand[] = ['draft', 'asks', 'yes', 'planned', 'due', 'out', 'failed']
export const STAND_TONE: Record<Stand, Tone | undefined> = { draft: undefined, asks: 'warn', yes: 'info', planned: 'info', due: 'warn', out: 'ok', failed: 'crit' }
export const standOf = (one: Pitch, now: string): Stand =>
  one.state !== 'yes' ? one.state : one.to.some((each) => each.state === 'failed') ? 'failed' : one.to.length > 0 && one.to.every((each) => each.state === 'out' && !each.withdrawnAt) ? 'out' : !one.when ? 'yes' : one.when <= now ? 'due' : 'planned'
/** The day it stands on in the calendar: when it is meant for, else when it went out. */
export const dayOfPitch = (one: Pitch, dayAndHour: (at: number) => string): string | undefined => { if (one.when) return one.when; const out = one.to.flatMap((each) => (each.at && each.state === 'out' && !each.withdrawnAt ? [each.at] : [])); return out.length ? dayAndHour(Math.min(...out)) : undefined }

// ---- days, as "2026-12-24"
export function addDays(day: string, n: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setTime(date.getTime() + n * 86400000)
  return date.toISOString().slice(0, 10)
}
export const daysFrom = (from: string, until: string) => Math.round((Date.parse(`${until}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
export interface Span { from: string; until: string }
export function spanOf(day: string, as: 'week' | 'month'): Span {
  if (as === 'month') { const [y, m] = day.split('-').map(Number) as [number, number]; return { from: `${day.slice(0, 7)}-01`, until: `${day.slice(0, 7)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` } }
  const from = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7)); return { from, until: addDays(from, 6) }
}
export const daysIn = ({ from, until }: Span) => Array.from({ length: daysFrom(from, until) + 1 }, (_, n) => addDays(from, n))
export function turnSpan(day: string, as: 'week' | 'month', n: number) {
  if (as === 'week') return addDays(day, n * 7)
  const cursor = new Date(day.slice(0, 7) + '-01T00:00:00Z')
  cursor.setUTCMonth(cursor.getUTCMonth() + n)
  return cursor.toISOString().slice(0, 10)
}
export const QUIET = 3
/** Runs of so many days in a row on which nothing stands. */
export function quietRuns(had: string[], { from, until }: Span, least = QUIET): Span[] {
  const taken = new Set(had), out: Span[] = []; let began: string | undefined
  for (const day of [...daysIn({ from, until }), addDays(until, 1)]) {
    if (day <= until && !taken.has(day)) { began ??= day; continue }
    if (began && daysFrom(began, day) >= least) out.push({ from: began, until: addDays(day, -1) })
    began = undefined
  }
  return out
}
/** Each page of ours with the days it says nothing on. */
export const quietOn = (outlets: Outlet[], posts: { to: string[]; day: string }[], span: Span): { outlet: Outlet; runs: Span[] }[] => outlets.filter((one) => !one.off).flatMap((outlet) => { const runs = quietRuns(posts.filter((one) => one.to.includes(outlet.id)).map((one) => one.day), span); return runs.length ? [{ outlet, runs }] : [] })
/** A day picked in the calendar begins in the evening, when people read; an hour from now when that is past. */
export const hourFor = (day: string, now: Date) => { const evening = `${day}T19:30`; return Date.parse(evening) > now.getTime() ? evening : stamp(new Date(now.getTime() + 3_600_000)) }
/** A moment by the clock on this wall. */
export const stamp = (at: Date) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}T${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`

/** The posts that have a day, in the order they go out, and the same ones by their day. */
export function appointments(posts: Pitch[]) {
  const entries = posts.flatMap(post => {
    const time = dayOfPitch(post, at => stamp(new Date(at)))
    return time ? [{ post, time, day: time.slice(0, 10), to: post.to.map(target => target.outlet) }] : []
  }).sort((a, b) => a.time.localeCompare(b.time))
  const dates = new Map<string, typeof entries>()
  for (const entry of entries) {
    const list = dates.get(entry.day) ?? []
    list.push(entry)
    dates.set(entry.day, list)
  }
  return { entries, dates }
}
