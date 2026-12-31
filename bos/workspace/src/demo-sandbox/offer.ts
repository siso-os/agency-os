// What somebody sees who gives an address: the business behind it, both sides of the cost, and the link that opens it. Nothing here reaches out or knows
// where it runs, so the server, the command and the page in a browser all say the same.
import { CURRENCY_SPECS, generateDemoSandboxPackage, intakeBrandFromUrl, isValidCurrency, type BusinessIndustry, type DemoSandboxPackageResult, type RoiCalculatorInput, type SandboxCurrency } from './index.ts'

/** The ready-made business that is most like each trade. */
const READY: Readonly<Record<BusinessIndustry, string>> = { retail_shop: 'shop', clinic: 'vet', hospitality: 'restaurant', agency: 'studio', services: 'cleaning' }
export type Figures = Record<'seats' | 'seatPrice' | 'flat' | 'setup' | 'hosting' | 'aiCap', number>
/** Example figures, in whole dollars, pounds or euros. Never a quote: the page says so, and whoever looks puts in their own. */
export const EXAMPLE: Readonly<Figures> = { seats: 10, seatPrice: 60, flat: 120, setup: 3000, hosting: 60, aiCap: 100 }
export const NAMES = Object.keys(EXAMPLE) as (keyof Figures)[]
const VND = 25_000n, MOST = { seats: 5_000, money: 10_000_000 }

/** Made-up businesses to try without an address of one's own. `.example` belongs to nobody. */
export const PRESETS = [
  { id: 'shop', label: 'Shop in Vietnam', url: 'https://lua-la-boutique.example', currency: 'VND', lang: 'vi', look: '#9d174d' },
  { id: 'cafe', label: 'Café', url: 'https://second-kettle-cafe.example', currency: 'EUR', lang: 'en', look: '#7a4a1d' },
  { id: 'clinic', label: 'Clinic', url: 'https://north-street-clinic.example', currency: 'GBP', lang: 'en', look: '#0f766e' },
  { id: 'agency', label: 'Agency', url: 'https://brightside-agency.example', currency: 'USD', lang: 'en', look: '#4338ca' },
  { id: 'salon', label: 'Salon', url: 'https://willow-hair-salon.example', currency: 'GBP', lang: 'en', look: '#facc15' },
] as const

export class BadInput extends Error {}

/** What was typed, as whole numbers. Only what is missing takes the example; anything else that is no number is refused, never guessed. */
export function figures(query: URLSearchParams, examples: Readonly<Figures> = EXAMPLE): Figures {
  const out = { ...examples }
  for (const name of NAMES) {
    const typed = query.get(name)?.trim()
    if (!typed) continue
    const top = name === 'seats' ? MOST.seats : examples === EXAMPLE ? MOST.money : MOST.money * Number(VND)
    if (!/^\d{1,12}$/.test(typed) || Number(typed) > top || (name === 'seats' && typed === '0')) throw new BadInput(`${name}: a whole number up to ${top}`)
    out[name] = Number(typed)
  }
  return out
}
const IN_DONG = Object.fromEntries(NAMES.map((name) => [name, name === 'seats' ? EXAMPLE.seats : EXAMPLE[name] * Number(VND)])) as Figures
const examplesIn = (currency: SandboxCurrency) => (currency === 'VND' ? IN_DONG : EXAMPLE)

function roiOf(money: Figures, currency: SandboxCurrency): Omit<RoiCalculatorInput, 'currency'> {
  const minor = (whole: number) => BigInt(whole) * CURRENCY_SPECS[currency].minorUnitsPerMajor
  const rate = (dollars: number) => minor(dollars) * (currency === 'VND' ? VND : 1n)
  return {
    seatCount: money.seats,
    saasStack: [
      { id: 'per-seat', name: 'Tools paid per person', category: 'crm', pricingModel: 'per_seat', baseMonthlyMinor: 0n, perSeatMonthlyMinor: minor(money.seatPrice) },
      { id: 'flat', name: 'Tools at a fixed price', category: 'other', pricingModel: 'flat_monthly', baseMonthlyMinor: minor(money.flat), perSeatMonthlyMinor: 0n },
    ],
    ownedDeployment: { oneTimeSetupMinor: minor(money.setup), monthlyHostingMinor: minor(money.hosting) },
    aiTokenBudget: { mode: 'prepaid_wallet', monthlyCapMinor: minor(money.aiCap), estimatedMonthlyInputTokens: 10_000_000n, estimatedMonthlyOutputTokens: 2_000_000n, inputRatePerMillionTokensMinor: rate(2), outputRatePerMillionTokensMinor: rate(8) },
  }
}

export interface OfferOptions {
  /** The workspace to open. Without one there is no link. */
  readonly workspace?: string | null
  /** When its half hour begins. */
  readonly nowMs?: number
  /** Their front page, when it could be read. The address alone does too. */
  readonly html?: string
}
export type Offer = (Extract<DemoSandboxPackageResult, { ok: true }> & { readonly money: Figures; readonly open: string | null }) | Extract<DemoSandboxPackageResult, { ok: false }>

/** The whole answer for one address. `query` may pick a `currency`, a `look` (a colour) and a `lang`, and bring figures of one's own. */
export function offerFor(url: string, query: URLSearchParams = new URLSearchParams(), { workspace = null, nowMs = Date.now(), html }: OfferOptions = {}): Offer {
  const currencyAsked = query.get('currency')?.toUpperCase(), look = query.get('look'), lang = query.get('lang')
  if (currencyAsked && !isValidCurrency(currencyAsked)) throw new BadInput(`currency: one of ${Object.keys(CURRENCY_SPECS).join(', ')}`)
  if (look && !/^#[\da-f]{6}$/i.test(look)) throw new BadInput('look: a colour such as #1f6f78')
  if (lang && lang !== 'vi' && lang !== 'en') throw new BadInput('lang: vi or en')
  const intake = {
    ...(html ? { html } : {}),
    ...(currencyAsked && isValidCurrency(currencyAsked) ? { chosenCurrency: currencyAsked } : {}),
    ...(look ? { chosenHex: look } : {}),
    ...(lang === 'vi' || lang === 'en' ? { chosenLocale: lang } as const : {}),
  }
  const read = intakeBrandFromUrl(url, intake)
  if (!read.ok) return { ok: false, url: read.url }
  const { currency } = read.brand, money = figures(query, examplesIn(currency))
  const made = generateDemoSandboxPackage({ url, intake, seed: { nowMs }, roi: roiOf(money, currency) })
  if (!made.ok) return made
  const { brand } = made, open = workspace ? new URL(workspace) : null
  if (open) for (const [key, value] of Object.entries({ as: READY[brand.industry], name: brand.brandName, look: brand.contrast.adjustedHex, currency: brand.currency, lang: brand.locale })) open.searchParams.set(key, value)
  return { ...made, money, open: open?.href ?? null }
}

/** Whole amounts are BigInt; in JSON each is a text of digits, so none loses one. */
export const toJson = (value: unknown): string => JSON.stringify(value, (_key, one: unknown) => (typeof one === 'bigint' ? String(one) : one), 2)
