// origin: a partner's landed costs, rewritten against the box. What other moneys are worth, once a day, from one public source that asks for no key. It is
// off until an owner turns it on, and asks for nothing while it is off. A rate is written down once for a money and a day; one of a day that is there
// already is left as it stands, and none is ever changed.
import { parseDecimal, roundHalfUpDiv } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { CountryPack, FxRateRow } from '../base/country-pack.ts'
import { newId, type Rate } from '../base/model.ts'
import { goodRate, rateOn, ratesOf } from '../pay/abroad.ts'
import type { Reach } from './reach.ts'

/** The source, and what it is called: it asks to be named wherever its rates are shown. */
export const SOURCE = 'open.er-api.com'
const addressOf = (base: string) => `https://${SOURCE}/v6/latest/${base}`
/** Under this the source gives too few figures of a rate: then it is asked the other way round. */
const TINY = 0.01
const BIG = 200_000, DAY = 86_400_000
/** Older than this, a last good rate is flagged stale while it stays in use. */
export const FX_STALE_MS = 20 * 3_600_000
/** An automated jump larger than this factor against the last good rate is rejected as likely broken. */
export const MAX_RATE_JUMP = 5
/** Believable range for one unit of a currency per 1 USD (broad enough for real swings, tight enough to reject broken answers). */
const PER_USD_BAND: Readonly<Record<string, readonly [number, number]>> = {
  USD: [0.9, 1.1],
  EUR: [0.4, 2.5],
  GBP: [0.35, 2.0],
  CHF: [0.4, 2.5],
  CAD: [0.6, 3.0],
  AUD: [0.6, 3.5],
  SGD: [0.6, 3.0],
  NZD: [0.7, 4.0],
  JPY: [25, 500],
  INR: [20, 300],
  VND: [5_000, 100_000],
}
const DEFAULT_BAND: readonly [number, number] = [0.0001, 100_000]
/** Believable [min, max] for how many units of `quote` one unit of `base` buys. */
export function rateBand(base: string, quote: string): readonly [number, number] {
  const b = PER_USD_BAND[base], q = PER_USD_BAND[quote]
  if (b && q) return [q[0] / b[1], q[1] / b[0]]
  return DEFAULT_BAND
}
/** Whether a numeric rate (`quote` per 1 `base`) sits inside its believable band. */
export function inRateBand(base: string, quote: string, value: number): boolean {
  if (!Number.isFinite(value) || value <= 0) return false
  const [low, high] = rateBand(base, quote)
  return value >= low && value <= high
}
/** Exact decimal text (at most 8 decimal places, half up) from a finite positive JS number via BigInt. */
export function decimalRate(r: number): string | undefined {
  if (!Number.isFinite(r) || r <= 0) return undefined
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/i.exec(String(r))
  if (!m?.[1]) return undefined
  let n = BigInt(`${m[1]}${m[2] ?? ''}`)
  let scale = (m[2] ?? '').length - Number(m[3] ?? '0')
  if (scale < 0) { n *= 10n ** BigInt(-scale); scale = 0 }
  if (scale > 8) { n = roundHalfUpDiv(n, 10n ** BigInt(scale - 8)); scale = 8 }
  if (n <= 0n) return undefined
  const s = n.toString().padStart(scale + 1, '0')
  const frac = scale ? s.slice(s.length - scale).replace(/0+$/, '') : ''
  return frac === '' ? s.slice(0, s.length - scale) : `${s.slice(0, s.length - scale)}.${frac}`
}
const asNumber = (one: Pick<Rate, 'rate' | 'per'>): number | undefined => {
  try {
    const { value, scale } = parseDecimal(one.rate, { maxDecimals: 8 })
    const raw = Number(value) / Number(scale)
    if (!Number.isFinite(raw) || raw <= 0) return undefined
    return one.per === 'ours' ? raw : 1 / raw
  } catch { return undefined }
}
interface Said { day: string; worth: Record<string, number>; bad: Set<string> }

/** What the source said, or nothing where it is not what was asked for. */
export function readSaid(bytes: Uint8Array, base: string, now: number): Said | undefined {
  let said: unknown; try { said = JSON.parse(new TextDecoder().decode(bytes)) } catch { return undefined }
  const { result, base_code: of, time_last_update_unix: at, rates } = (said ?? {}) as Record<string, unknown>
  if (result !== 'success' || of !== base || typeof at !== 'number' || !Number.isFinite(at) || at * 1000 > now + DAY || !rates || typeof rates !== 'object') return undefined
  const worth: Record<string, number> = {}, bad = new Set<string>()
  for (const [code, val] of Object.entries(rates)) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) worth[code] = val
    else bad.add(code)
  }
  return { day: new Date(at * 1000).toISOString().slice(0, 10), worth, bad }
}
/** Age of the last good rate for one currency against `now`. */
export function rateAge(rates: readonly Rate[], currency: string, day: string, now: number): { rate: Rate; ageMs: number; stale: boolean } | undefined {
  const rate = rateOn(rates, currency, day); if (!rate) return undefined
  const ageMs = Math.max(0, now - rate.at)
  return { rate, ageMs, stale: ageMs > FX_STALE_MS }
}
/** Oldest age among all currencies a house uses; `undefined` when any required currency has no rate yet. */
export function oldestRateAge(box: Pick<Box, 'one' | 'all'>, now: number): { ageMs: number; stale: boolean } | undefined {
  const day = new Date(now).toISOString().slice(0, 10), all = ratesOf(box), wants = moneysOf(box)
  if (!wants.length) return undefined
  let oldest = 0
  for (const currency of wants) {
    const one = rateAge(all, currency, day, now); if (!one) return undefined
    if (one.ageMs > oldest) oldest = one.ageMs
  }
  return { ageMs: oldest, stale: oldest > FX_STALE_MS }
}
/** The moneys this house has to do with: somebody is paid in it, something was bought in it, or a rate of it was written down before. */
export function moneysOf(box: Pick<Box, 'one' | 'all'>): string[] {
  const home = box.one('house', 'house')!.currency, all = new Set<string>()
  for (const one of ratesOf(box)) all.add(one.currency)
  for (const one of box.all('terms')) if (one.in) all.add(one.in)
  for (const one of box.all('buy')) { all.add(one.currency); for (const top of one.tops ?? []) if (top.of) all.add(top.of.currency) }
  for (const one of box.all('supply')) all.add(one.currency)
  for (const one of box.all('sharesale')) all.add(one.currency)
  all.delete(home)
  return [...all].filter((one) => /^[A-Z]{3}$/.test(one)).sort()
}
interface Rates { box: Box; reach: Reach | undefined; inTurn: <T>(run: () => Promise<T>) => Promise<T>; countryPack?: CountryPack }
export function openRates({ box, reach, inTurn, countryPack }: Rates) {
  return async (now = Date.now()): Promise<number> => {
    const house = box.one('house', 'house')!, home = house.currency
    if (!house.readsRates) return 0
    const today = new Date(now).toISOString().slice(0, 10), there = (currency: string, day: string) => ratesOf(box).some((one) => one.currency === currency && one.from === day)
    const wants = moneysOf(box).filter((one) => !there(one, today)); if (!wants.length) return 0

    // When a CountryPack provides bank FX rates for the house's home currency, read them first.
    // If the bank does not answer (stale/unavailable/error), keep every last stored rate with its date intact.
    if (countryPack?.fxRates && home === countryPack.currency) {
      const existing = ratesOf(box)
      const lastKnown: FxRateRow[] = wants.flatMap((currency) => {
        const prior = rateOn(existing, currency, today)
        if (!prior) return []
        const worth = asNumber(prior)
        const homePerForeign = prior.per === 'theirs' ? prior.rate : worth ? decimalRate(1 / worth) ?? null : null
        return [{ currency, buy: null, transfer: homePerForeign, sell: null, date: prior.from, source: prior.source ?? countryPack.fxRates!.source }]
      })
      let res: Awaited<ReturnType<NonNullable<CountryPack['fxRates']>['fetch']>>
      try {
        res = await countryPack.fxRates.fetch(lastKnown)
      } catch {
        return 0
      }
      if (res.status !== 'ok' || !res.rates.length) return 0
      const found: (Pick<Rate, 'currency' | 'rate' | 'per' | 'from'> & { source: string })[] = []
      for (const currency of wants) {
        const row = res.rates.find((r) => r.currency === currency)
        if (!row) continue
        const rawText = row.transfer ?? row.sell ?? row.buy
        if (!rawText) continue
        const back = Number(rawText)
        if (!inRateBand(currency, home, back)) continue
        const prior = rateOn(existing, currency, today), priorWorth = prior && asNumber(prior)
        const backWorth = 1 / back
        if (priorWorth !== undefined && inRateBand(home, currency, priorWorth) && (backWorth > priorWorth * MAX_RATE_JUMP || backWorth < priorWorth / MAX_RATE_JUMP)) continue
        const text = decimalRate(back); if (!text) continue
        found.push({ currency, rate: text, per: 'theirs', from: row.date || res.date || today, source: row.source || res.source })
      }
      if (!found.length) return 0
      return inTurn(async () => {
        if (!box.one('house', 'house')!.readsRates) return 0
        const fresh = found.map((one): Rate => ({ id: newId(), ...one, by: box.me, at: now })).filter((one) => goodRate(one, home) && !there(one.currency, one.from))
        for (const one of fresh) box.put('rate', one)
        await box.settled(); return fresh.length
      })
    }

    if (!reach) return 0
    const asked = async (base: string) => { const said = readSaid((await reach(addressOf(base), BIG)).bytes, base, now); if (!said) throw new Error('No rates could be read from the source'); return said }
    const ours = await asked(home), existing = ratesOf(box), found: Pick<Rate, 'currency' | 'rate' | 'per' | 'from'>[] = []
    for (const currency of wants) {
      if (ours.bad.has(currency)) throw new Error(`FX_INVALID_RATE:${currency}`)
      const worth = ours.worth[currency]; if (worth === undefined) continue
      if (!inRateBand(home, currency, worth)) throw new Error(`FX_RATE_OUT_OF_BOUNDS:${currency}`)
      const prior = rateOn(existing, currency, today), priorWorth = prior && asNumber(prior)
      if (priorWorth !== undefined && inRateBand(home, currency, priorWorth) && (worth > priorWorth * MAX_RATE_JUMP || worth < priorWorth / MAX_RATE_JUMP)) throw new Error(`FX_RATE_OUT_OF_BOUNDS:${currency}`)
      if (worth >= TINY) {
        const text = decimalRate(worth); if (!text) throw new Error(`FX_INVALID_RATE:${currency}`)
        found.push({ currency, rate: text, per: 'ours', from: ours.day }); continue
      }
      const theirs = await asked(currency)
      if (theirs.bad.has(home)) throw new Error(`FX_INVALID_RATE:${currency}`)
      const back = theirs.worth[home]; if (back === undefined) continue
      if (!inRateBand(currency, home, back)) throw new Error(`FX_RATE_OUT_OF_BOUNDS:${currency}`)
      const backWorth = 1 / back
      if (priorWorth !== undefined && inRateBand(home, currency, priorWorth) && (backWorth > priorWorth * MAX_RATE_JUMP || backWorth < priorWorth / MAX_RATE_JUMP)) throw new Error(`FX_RATE_OUT_OF_BOUNDS:${currency}`)
      const text = decimalRate(back); if (!text) throw new Error(`FX_INVALID_RATE:${currency}`)
      found.push({ currency, rate: text, per: 'theirs', from: theirs.day })
    }
    return inTurn(async () => {
      // It may have been turned off while the source was asked.
      if (!box.one('house', 'house')!.readsRates) return 0
      const fresh = found.map((one): Rate => ({ id: newId(), ...one, source: SOURCE, by: box.me, at: now })).filter((one) => goodRate(one, home) && !there(one.currency, one.from))
      for (const one of fresh) box.put('rate', one)
      await box.settled(); return fresh.length
    })
  }
}
