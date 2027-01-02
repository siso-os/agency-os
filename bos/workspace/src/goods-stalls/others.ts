// origin: siso build. What others ask for the same thing. Theirs counts only when it is the same down to every
// choice: one code on another size is another thing, and what is not sure waits for a person. An old price, one of something they have none of, or one
// that is far off, says nothing. Automated price readings flow through `./compet/` (multi-tier extraction + SSRF/robots/rate-limit guard in `./compet/fetch.ts`).
import { compare, identity, maxAge, normalized, readings } from '../prices/rivals.ts'
import { type Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { newId, type Rival, type RivalSeen } from '../base/model.ts'
import type { Point } from '../supply/match/score.ts'
import { indexOf, judgeOf, knownOf, type Index } from '../supply/match/search.ts'
import { sideOf } from '../supply/match/side.ts'
import { oursOf } from '../supply/work.ts'
import { valuesOf } from '../goods/kinds.ts'
import type { Thing } from '../goods/list.ts'
import { toRivalBringPayload, type EvaluatedOffer } from './compet/index.ts'

export {
  detectPriceAnomaly,
  evaluateCompetitorOffer,
  extractCompetitorPrice,
  parsePriceToMinor,
  toRivalBringPayload,
  type AnomalyOptions,
  type Availability,
  type EvaluatedOffer,
  type EvaluateOfferInput,
  type ExtractedPrice,
  type ExtractionConfidence,
  type ExtractionTier,
  type PriceAnomaly,
  type ReviewReason,
  type RivalBringPayload,
} from './compet/index.ts'

/** So many days a price is news. */
export const FRESH = 14
const KEPT = 60, FAR = 3
export type Fit = /** the same, by its code and all it says, or because somebody said so */ 'same' | /** a person has to look */ 'ask' | /** something about it differs */ 'other'
export interface Judged { fit: Fit; /** What differs, or what they do not say. */ points: Point[]; /** Choices of ours that stand nowhere in what they call it. */ unsaid: string[] }

const kept = new WeakMap<Box, { said: string; index: Index }>()
/** Our own things as the rules read them, worked out again only when one of them is different. */
export function shelfOf(box: Box): Index {
  const ours = oursOf(box).map(row => ({ ...row, name: normalized(row.name) })), viet = box.one('house', 'house')?.lang === 'vi', said = JSON.stringify([ours, viet]), had = kept.get(box); if (had?.said === said) return had.index
  const index = indexOf(ours, knownOf(ours, [], { groups: [...new Set(ours.map((one) => one.group ?? '').filter(Boolean))], viet })); kept.set(box, { said, index }); return index
}
export function judge(index: Index, thing: Thing, { title = '', code = '', said, needsReview }: Pick<Rival, 'title' | 'code' | 'said' | 'needsReview'>): Judged {
  if (said) return { fit: said.same ? 'same' : 'other', points: [], unsaid: [] }
  if (needsReview) return { fit: 'ask', points: [], unsaid: [] }
  if ((!title.trim() && !code.trim()) || !index.sides.has(thing.id)) return { fit: 'ask', points: [], unsaid: valuesOf(thing).filter(Boolean) }
  const line = sideOf(index.known, { name: title || code, code, barcode: code, models: code ? [code] : [] }), { heap, points, how } = judgeOf(index, line, thing.id), off = points.filter((one) => one.is === 'differs' && one.of !== 'barcode'), words = ` ${fold(title).replace(/[^\p{L}\p{N}]+/gu, ' ')} `
  // The number under the bars is of one thing in one size and one colour; a model code may be on all of them.
  const unsaid = how === 'barcode' ? [] : valuesOf(thing).filter((value) => value && !words.includes(` ${fold(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `) && !points.some((one) => one.is === 'same' && one.of === 'fact' && fold(value) === fold(one.ours.join(' '))))
  if (off.length) return { fit: 'other', points: off, unsaid }
  // A size that our own name says and theirs does not, or the other way round, is not known to be the same.
  const own = sideOf(index.known, { name: thing.name }), open = how === 'barcode' ? [] : points.filter((one) => one.is === 'missing' && (one.lone || (one.of === 'fact' && !!one.ours.length && own.measures.has(one.fact as 'length'))))
  return { fit: heap === 'sure' && !unsaid.length && !open.length ? 'same' : 'ask', points: open, unsaid }
}

export type Quiet = /** nobody has looked yet */ 'never' | /** last automatic read failed */ 'failed' | /** too long ago */ 'old' | /** they have none */ 'gone' | /** in other money */ 'money' | /** so far off that it is hardly the same */ 'far'
export interface Theirs { one: Rival; judged: Judged; last?: RivalSeen; /** The one before, when they asked something else. */ before?: number; /** Why it says nothing now. */ quiet?: Quiet; /** In hundredths of a percent: how much more than ours. */ vs?: number }
export interface Stand extends ReturnType<typeof compare> { all: Theirs[]; /** Those that count, the cheapest first. */ count: Theirs[]; asks: Theirs[]; cheapest?: Theirs; /** In hundredths of a percent: how far we are above the cheapest of them; under nothing, below. */ gap?: number }
export function standOf(index: Index, thing: Thing, rivals: readonly Rival[], now: number, threshold = thing.row.rivalRules?.outlier ?? 50): Stand {
  const ours = thing.price, all = rivals.map((one): Theirs => {
    const seen = readings(one), last = seen.at(-1)
    const title = normalized([one.title, one.variant === 'Default Title' ? '' : one.variant].filter(Boolean).join(' '))
    const judged = identity(thing, one, judge(index, thing, { ...one, title })), before = last?.cents === undefined ? undefined : seen.slice(0, -1).reverse().find((each) => each.cents !== undefined && each.cents !== last.cents && each.currency === last.currency)?.cents
    const failed = !!one.failed && (!last || one.failed.at >= last.at)
    const quiet: Quiet | undefined = failed ? 'failed' : !last ? 'never' : last.cents === undefined ? 'gone' : now - last.at > maxAge(one) ? 'old' : last.currency !== thing.currency ? 'money' : ours && !one.said && (last.cents > ours * FAR || last.cents * FAR < ours) ? 'far' : undefined
    return { one, judged, ...(last ? { last } : {}), ...(before === undefined ? {} : { before }), ...(quiet ? { quiet } : {}), ...(ours && last?.cents !== undefined && last.currency === thing.currency ? { vs: Math.round(((last.cents - ours) * 10_000) / ours) } : {}) }
  })
  const comparison = compare(all, ours, threshold), { count } = comparison, cheapest = count[0], low = cheapest?.last!.cents
  return { ...comparison, all: all.sort((a, z) => Number(!count.includes(a)) - Number(!count.includes(z)) || (a.last?.cents ?? Infinity) - (z.last?.cents ?? Infinity) || a.one.shop.localeCompare(z.one.shop)), count, asks: all.filter((one) => one.judged.fit === 'ask' || (one.judged.fit === 'same' && one.quiet === 'far')), ...(cheapest ? { cheapest } : {}), ...(low && ours ? { gap: Math.round(((ours - low) * 10_000) / low) } : {}) }
}
export type Side = 'above' | 'level' | 'under'
export const sideOfGap = (gap: number): Side => (gap >= 50 ? 'above' : gap <= -50 ? 'under' : 'level')

/** The name of a shop, from where it stands on the web: "www.pots.example/x" is pots.example. */
export function shopOf(url: string): string { try { return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '') } catch { return '' } }
/** A page on the web, or nothing. */
export function pageOf(said: string): string | undefined { const word = said.trim(); if (!word) return undefined; try { const url = new URL(/^https?:\/\//i.test(word) ? word : `https://${word}`); return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : undefined } catch { return undefined } }
export interface Brought { replace?: string; variant?: string; tier?: Rival['tier']; shop?: string; url?: string; title?: string; code?: string; /** Nothing: they have none. */ cents?: number; currency: string; /** Whoever types it has looked, and it is the same. */ same?: boolean; /** Explicit review flag for low-confidence or anomalous automated readings. */ needsReview?: boolean }
/** Writes down what somebody saw today. The same page, or the same shop without one, is the one we have already: its price goes behind those before. */
export function bringPrice(box: Box, row: string, { shop = '', url, title, code, cents, currency, same, variant, tier, replace, needsReview }: Brought, at = Date.now()): Rival {
  const name = shop.trim() || shopOf(url ?? ''), seen: RivalSeen = { ...(cents === undefined ? {} : { cents }), currency, at, by: box.me }, had = box.all('rival').find((one) => one.row === row && (replace ? one.id === replace : url && one.url ? one.url === url : fold(one.shop) === fold(name) && (one.url ?? '') === (url ?? one.url ?? '')))
  const replaced = !!had && !!replace && had.url !== url
  if (replaced) seen.newLink = true
  const details = {
    ...(tier || replace ? { tier } : {}),
    ...(variant ? { variant } : {}),
    ...(needsReview === true ? { needsReview: true as const } : needsReview === false ? { needsReview: undefined } : {}),
  }
  const said = same === undefined ? {} : { said: { same, by: box.me, at } }
  if (!had) return box.put('rival', { id: newId(), row, shop: name, ...details, ...(url ? { url } : {}), ...(title ? { title } : {}), ...(code ? { code } : {}), ...said, seen: [seen], by: box.me, at }) as Rival
  // Another name than before is another thing until somebody says otherwise.
  const other = replaced || (variant !== undefined && variant !== had.variant) || (title !== undefined && fold(title) !== fold(had.title ?? '')) || (code !== undefined && fold(code) !== fold(had.code ?? ''))
  box.patch('rival', had.id, { ...details, seen: [...had.seen, seen].slice(-KEPT), failed: undefined, ...(shop.trim() ? { shop: name } : {}), ...(url || replaced ? { url } : {}), ...(title ? { title } : {}), ...(code ? { code } : {}), ...(same !== undefined ? said : other && !box.one('person', box.me)?.agent ? { said: undefined } : {}) }); return box.one('rival', had.id)!
}
/** Persist an automatically extracted and evaluated competitor offer, flagging low-confidence or anomalous prices for review. */
export function bringExtractedPrice(
  box: Box,
  row: string,
  evaluated: EvaluatedOffer,
  opts: { url?: string; shop?: string; tier?: Rival['tier']; replace?: string; fallbackCurrency?: string } = {},
  at = Date.now(),
): Rival {
  const payload = toRivalBringPayload(evaluated, opts)
  return bringPrice(box, row, {
    shop: payload.shop,
    url: payload.url,
    title: payload.title,
    variant: payload.variant,
    code: payload.code,
    cents: payload.cents,
    currency: payload.currency,
    tier: payload.tier,
    replace: payload.replace,
    needsReview: payload.needsReview || undefined,
  }, at)
}
export const sayRival = (box: Box, id: string, same: boolean) => box.patch('rival', id, { said: { same, by: box.me, at: Date.now() } })
/** Mark one or many competitor matches as same/different in a single undoable step. */
export function sayRivals(box: Box, ids: readonly string[], same: boolean, at = Date.now()): { changed: number; undo: () => number } {
  const prev: { id: string; was: Rival['said']; at: number }[] = []
  const seen = new Set<string>()
  box.together(() => {
    for (const raw of ids) {
      const id = raw.trim()
      if (!id || seen.has(id)) continue
      seen.add(id)
      const rival = box.one('rival', id)
      if (!rival || rival.said?.same === same) continue
      prev.push({ id, was: rival.said, at })
      box.patch('rival', id, { said: { same, by: box.me, at } })
    }
  }, { separate: true })
  return {
    changed: prev.length,
    undo: () => {
      let restored = 0
      box.together(() => {
        for (const item of prev) {
          const cur = box.one('rival', item.id)
          if (!cur || cur.said?.at !== item.at || cur.said?.same !== same || cur.said?.by !== box.me) continue
          box.patch('rival', item.id, { said: item.was })
          restored += 1
        }
      }, { separate: true })
      return restored
    },
  }
}
