// origin: a partner's rules, taken over as code and set on the box.
// What another shop may sell of ours: how many, and for how much. A few are held back, so that two who buy at the same time do not both get the last one;
// where we are short it is none. Every number is worked out at the moment it leaves. When nobody could say whether one arrived, it is read back there
// first and never sent again blind. No page, no server, and no other firm's service in here: a way out (`Outway`) is handed in.
import { isFormulaLike, safeCsvCell } from '@siso-blocks/bos'
import { themFor, toldOf } from '../supply/theirs.ts'
import type { Box } from '../base/box.ts'
import type { Row, Stall, Table } from '../base/model.ts'
import { costIn } from '../goods-prices/reprice.ts'
import { mayStand, thingsOf, type Thing } from '../goods/list.ts'

/** So many are held back where nobody says otherwise, and the most one can say. */
export const BUFFER = 2, MOST_BUFFER = 999
/** What there is to sell there. Nothing: nobody counts them, so nobody can say. */
export const toSell = (free: number | undefined, buffer: number): number | null => (free === undefined ? null : Math.max(0, Math.floor(free) - Math.max(0, Math.floor(buffer))))
export interface Offer { id: string; code: string; name: string; brand: string; group: string; cents: number; currency: string; /** Nothing: it is not counted. */ n: number | null; picture?: string }

const channelOf = (table: Table, stall: Pick<Stall, 'price'>) => table.sell!.channels?.find((one) => one.id === stall.price)
/** Does it stand there? The tick of that place says so where it has one, else the tick for the shop on the web. */
const isThere = (one: Thing, stall: Pick<Stall, 'price'>): boolean => { const on = channelOf(one.table, stall)?.on; return mayStand(one) && (on ? (one.row as Row).values[on] === true : one.online) }
/** What a supplier has goes with it; what nobody counts stays uncounted, unless the switch on it says always. */
const told = (ours: number | null, one: Thing, them: { n?: number } | undefined) => (ours === null ? null : toldOf(ours, one.row, them))
/** One of ours as that shop sees it now. Nothing: it is not for sale there. Without a code nobody there could name it. */
export function offerOf(one: Thing, stall: Pick<Stall, 'price' | 'keep'>, them?: { n?: number }): Offer | undefined {
  const price = one.prices.find((each) => each.id === stall.price) ?? one.prices[0]!, cost = costIn(one)
  if (!one.code || price.cents === undefined || !isThere(one, stall) || (!price.deal && cost !== undefined && price.cents < cost)) return undefined
  return { id: one.id, code: one.code, name: one.name, brand: one.brand, group: one.group, cents: price.cents, currency: price.currency, n: told(toSell(one.free, stall.keep), one, them), ...(one.pictures[0]?.startsWith('https://') ? { picture: one.pictures[0] } : {}) }
}
/** Everything for that shop. One code names one thing: of two with the same, the first one is told. */
export function offersFor(box: Box, stall: Pick<Stall, 'price' | 'keep'>): Offer[] {
  const seen = new Set<string>(), them = themFor(box); return thingsOf(box).flatMap((one) => { const offer = offerOf(one, stall, them(one.row)); if (!offer || seen.has(offer.code)) return []; seen.add(offer.code); return [offer] })
}

// ---- our own feed: an address with a key, read by whoever has it

const inMoney = (cents: number, digits: number) => (cents / 10 ** digits).toFixed(digits)
/** What it costs us is never in it. */
export const feedJson = (all: Offer[], { shop, digits, at }: { shop: string; digits: number; at: number }): string => JSON.stringify({ shop, at: new Date(at).toISOString(), goods: all.map(({ id, code, name, brand, group, cents, currency, n, picture }) => ({ id, code, name, ...(brand ? { brand } : {}), ...(group ? { group } : {}), price: inMoney(cents, digits), currency, stock: n, ...(picture ? { picture } : {}) })) })
/** A sheet would work out what begins like a sum, so such a word begins with a mark that stops it. */
const cell = (value: string | number | null) => { if (value === null || typeof value === 'number') return safeCsvCell(value); const safe = isFormulaLike(value) ? `'${value}` : value; return /[",;\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe }
export const feedCsv = (all: Offer[], digits: number): string => `\uFEFF${[['id', 'code', 'name', 'brand', 'group', 'price', 'currency', 'stock', 'picture'], ...all.map((one) => [one.id, one.code, one.name, one.brand, one.group, Number(inMoney(one.cents, digits)), one.currency, one.n, one.picture ?? ''])].map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`

// ---- the shape of a way out to somebody else's shop

/** What they have of one of ours. */
export interface Theirs { n: number | null; cents: number }
/** It may have arrived and nobody could say: the line was cut, or they took too long. */
export class Unsure extends Error { /** They asked us to stay away for so long, in milliseconds. */ readonly wait?: number; constructor(message?: string, wait?: number) { super(message); if (wait !== undefined) this.wait = wait } }
/** They said no, and will say no again until somebody looks. */
export class Refused extends Error {}
/** A way out to one other shop. A business brings it in a block of its own (`export const outways` in its server.ts); none of ours calls another firm. */
export interface Outway {
  /** Update only these fields on an existing SKU. Never create or publish a listing. */
  sendFields?(change: { code: string; currency: string; cents?: number; n?: number | null; command: string }, signal: AbortSignal): Promise<void>
  id: string; name: [en: string, vi: string]; /** Sets how many there are and what one costs. Throws `Unsure` or `Refused`. */ send(offer: Offer, signal: AbortSignal): Promise<void>; /** What stands there for this code. Nothing: they do not have it. */ readBack(code: string, signal: AbortSignal): Promise<Theirs | null> }
/** What we know of each code over there. */
export type Known = Record<string, Theirs & { command?: string; at: number; is: 'sent' | 'unsure' | 'failed'; tries: number }>
export interface Went { sent: number; /** They had it already. */ same: number; unsure: number; failed: number; /** They wait for a person: five times no. */ needs: number; /** They want to be left alone for so long. */ wait?: number }
export const TRIES = 5, /** So many without an answer, one after the other, and nobody is there: the rest waits for the next time. */ MUTE = 3
const alike = (a: Theirs, z: Theirs) => a.n === z.n && a.cents === z.cents
/** Sends what changed. `now_` reads one of ours anew, right before it goes. What is not for sale there any more is set to none. `keep` writes down what is known before and after, so a crash in between reads as unsure. */
export async function sendOut(way: Outway, { list, look, known, keep, signal, now = Date.now, most = 200, active = () => true, retire = true, command }: { command?: (offer: Offer, previous?: string) => string; active?: () => boolean; retire?: boolean; list: Offer[]; look: (id: string) => Offer | undefined; known: Known; keep: (known: Known) => Promise<void>; signal: AbortSignal; now?: () => number; most?: number }): Promise<Went> {
  const went: Went = { sent: 0, same: 0, unsure: 0, failed: 0, needs: 0 }, codes = new Map(list.map((one) => [one.code, one.id])), gone = Object.keys(known).filter((code) => retire && !codes.has(code) && (known[code]!.n !== 0 || known[code]!.is !== 'sent')); let left = most, mute = 0
  // What got no answer goes last, the longest ago first: one bad code must not keep the others waiting for ever.
  const late = (code: string) => (known[code]?.is === 'unsure' ? known[code]!.at : 0), order = [...codes.keys(), ...gone].map((code) => [code, late(code)] as const).sort((a, z) => a[1] - z[1]).map(([code]) => code)
  const none = (code: string): Offer => ({ id: '', code, name: '', brand: '', group: '', cents: known[code]!.cents, currency: '', n: 0 })
  for (const code of order) {
    if (!active() || signal.aborted || left <= 0) break
    const was = known[code], first = codes.has(code) ? look(codes.get(code)!) ?? (was ? none(code) : undefined) : none(code); if (!first) continue
    if (was?.is === 'sent' && alike(was, first)) { went.same += 1; continue }
    if (was?.is === 'failed' && was.tries >= TRIES && alike(was, first)) { went.needs += 1; continue }
    left -= 1
    try {
      if (was?.is === 'unsure') { const there = await way.readBack(code, signal), fresh = codes.has(code) ? look(codes.get(code)!) ?? none(code) : first; if (there && alike(there, fresh)) { known[code] = { ...there, ...(was.command && { command: was.command }), at: now(), is: 'sent', tries: 0 }; went.same += 1; await keep(known); continue } }
      const offer = codes.has(code) ? look(codes.get(code)!) ?? none(code) : first, tries = was && was.is !== 'sent' && alike(was, offer) ? was.tries : 0
      if (!retire && !offer.id) continue
      const key = command && (tries && was?.command ? was.command : command(offer, was?.command))
      known[code] = { ...(key && { command: key }), n: offer.n, cents: offer.cents, at: now(), is: 'unsure', tries: tries + 1 }; await keep(known)
      if (!active() || signal.aborted) break
      await way.send(offer, signal); known[code] = { ...(key && { command: key }), n: offer.n, cents: offer.cents, at: now(), is: 'sent', tries: 0 }; went.sent += 1; mute = 0
    } catch (error) {
      // Whatever is not a clear no may have arrived.
      const no = error instanceof Refused, had = known[code] ?? { n: first.n, cents: first.cents, at: now(), is: 'unsure' as const, tries: 0 }; known[code] = { ...had, at: now(), is: no ? 'failed' : 'unsure' }; if (no) went.failed += 1; else went.unsure += 1
      if (error instanceof Unsure) { mute += 1; went.wait = error.wait }
      if (went.wait !== undefined || mute >= MUTE) { await keep(known); break }
    }
    await keep(known)
  }
  return went
}
