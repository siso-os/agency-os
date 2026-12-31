// The kit's region: the time zone its days turn over in and the language a page opens in before anyone picks one. Neutral
// until a host says otherwise (UTC, English): a host in Hà Nội calls configureRegion({ timeZone: 'Asia/Ho_Chi_Minh',
// locale: 'vi' }) once at start, before the first render, and every date, "today" and chat time follows. Dependency-free,
// so '@siso-blocks/ui/i18n' and Node-side code can read it too.

export type RegionLocale = 'vi' | 'en'
export interface Region {
  /** An IANA time zone name: the zone every calendar day, "today" and clock time of the kit is read in. */
  timeZone: string
  /** The language a page opens in until a person picks one (saved on the user and in localStorage). */
  locale: RegionLocale
  /** An ISO 4217 code: the one currency every amount of the kit is written in. Amounts are whole minor units of it (pence for
   *  GBP, đồng for VND, which has none). VND until a host says otherwise, as the kit has always written money. */
  currency: string
}

export const NEUTRAL_REGION: Readonly<Region> = Object.freeze({ timeZone: 'UTC', locale: 'en', currency: 'VND' })

let current: Region = { ...NEUTRAL_REGION }
const listeners = new Set<() => void>()
const cache = new Map<string, Intl.DateTimeFormat>()

export const getRegion = (): Readonly<Region> => current

/** Sets the region (any part of it); throws on a time zone, language or currency the runtime does not know. Listeners (the kit's
 *  language, for one) hear of a change. */
export function configureRegion(next: Partial<Region>): Readonly<Region> {
  const merged: Region = { ...current, ...next }
  if (merged.locale !== 'vi' && merged.locale !== 'en') throw new RangeError(`region.locale: '${String(merged.locale)}' is not 'vi' or 'en'`)
  new Intl.DateTimeFormat('en-GB', { timeZone: merged.timeZone }) // RangeError for an unknown zone
  new Intl.NumberFormat('en-GB', { style: 'currency', currency: merged.currency }) // RangeError for a malformed code
  if (merged.timeZone === current.timeZone && merged.locale === current.locale && merged.currency === current.currency) return current
  current = merged
  for (const listener of listeners) listener()
  return current
}

export function subscribeRegion(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Amounts are kept as whole numbers of the smallest unit, so how many decimals a currency has is part of what is stored. It is written down
// here as ISO 4217 has it, and not asked of the runtime: its data follows how prices are spoken, and changes with its version (rupiah, forint
// and Colombian pesos have two decimals in one Node and none in the next). There every amount kept before would be a hundred times off.
const WHOLE = new Set('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF'.split(' '))
const THOUSANDTHS = new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '))
/** How many decimal digits a currency has: 0 for VND and JPY, 3 for KWD, 2 for GBP, USD and nearly all others. */
export const digitsOf = (currency: string): number => (WHOLE.has(currency.toUpperCase()) ? 0 : THOUSANDTHS.has(currency.toUpperCase()) ? 3 : 2)
/** The same of the region's own currency. */
export const currencyDigits = (): number => digitsOf(current.currency)

// Where a day in figures starts with its month, and where English is written with AM and PM (CLDR 46: en-US; and en-CA, en-AU, en-NZ, en-IN, en-PH, en-PK, en-BD).
const STATES = /^(US\/|America\/(New_York|Detroit|Indiana|Indianapolis|Fort_Wayne|Kentucky|Louisville|Chicago|Menominee|North_Dakota|Denver|Shiprock|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak)|Pacific\/Honolulu$)/
const TWELVE = /^(Canada\/|Australia\/|America\/(Toronto|Montreal|Vancouver|Edmonton|Winnipeg|Halifax|Moncton|Glace_Bay|Goose_Bay|St_Johns|Regina|Whitehorse|Yellowknife)$|Pacific\/(Auckland|Guam)$|Asia\/(Kolkata|Calcutta|Manila|Karachi|Dhaka)$)/
export const monthFirstIn = (zone: string): boolean => STATES.test(zone)
export const twelveIn = (zone: string): boolean => STATES.test(zone) || TWELVE.test(zone)

/** As `new Intl.DateTimeFormat(locale, options)`, but an hour in English is written as the country of the region writes it: "4:00 PM" in the US,
 *  "16:00" in Britain. Who says which clock (`hour12`, `hourCycle`) gets that one, so what a machine reads back stays as it was. */
export function writerOf(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  if (!options.hour || options.hour12 !== undefined || options.hourCycle || !/^en(-GB)?$/.test(locale) || !twelveIn(current.timeZone)) return new Intl.DateTimeFormat(locale, options)
  const one = new Intl.DateTimeFormat('en-GB', { ...options, hour: 'numeric', hourCycle: 'h12' }), say = one.format
  return Object.defineProperty(one, 'format', { value: (at?: Date | number) => say(at).replace(/\s([ap]m)\b/, (_, half: string) => ` ${half.toUpperCase()}`) })
}

/** An Intl.DateTimeFormat for `locale` and `options` in the region's time zone (made once per zone). */
export function zoneFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${current.timeZone}|${JSON.stringify(options)}`
  let f = cache.get(key)
  if (!f) {
    f = writerOf(locale, { ...options, timeZone: current.timeZone })
    cache.set(key, f)
  }
  return f
}

/** The zone's offset from UTC at `at`, in milliseconds. */
export function zoneOffsetMs(at: Date): number {
  const parts = Object.fromEntries(zoneFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((p) => [p.type, p.value]))
  const wall = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second))
  return wall - Math.floor(at.getTime() / 1000) * 1000
}

/** Noon of the calendar day `key` (YYYY-MM-DD) in the region's zone, as an instant: a day that stays that day when read there. */
export function noonOf(key: string): Date {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number)
  const guess = new Date(Date.UTC(y, m - 1, d, 12))
  return new Date(guess.getTime() - zoneOffsetMs(guess))
}

/** Milliseconds until the next midnight in the region's zone. */
export function msUntilMidnight(at: Date = new Date()): number {
  const parts = Object.fromEntries(zoneFormat('en-CA', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((p) => [p.type, p.value]))
  const sinceMidnight = ((Number(parts.hour) * 60 + Number(parts.minute)) * 60 + Number(parts.second)) * 1000 + (at.getTime() % 1000)
  return 86_400_000 - sinceMidnight
}
