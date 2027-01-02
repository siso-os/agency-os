// origin: siso build. Deterministic star-flag (⭐) review & learning queue for doubtful supplier-sheet lines.
// Pure, client-agnostic, zero float money (strict BigInt basis-point arithmetic), canonical base/fold.ts normalization,
// supplier-scoped audited reversible learning rules, and strict RBAC + supplier-cost visibility enforcement.
import type { Box } from '../base/box.ts'
import { foldVi } from '../base/fold.ts'
import { works, type World } from '../base/line.ts'
import { newId, type Person, type Supply, type SupplyLine } from '../base/model.ts'
import { limitsOf, noSupplierPrices } from '../roles/api.ts'
import { MAX_SWING_BPS } from '../shop-rules/index.ts'
import type {
  StarDecision,
  StarDecisionKind,
  StarMalformedRow,
  StarPattern,
  StarReason,
  StarResolution,
  StarRule,
  StarRuleUndo,
} from './kinds.ts'
import { coloursOf, type ColourDoubt } from './match/colours.ts'
import { unitOf } from './match/known.ts'
import { colourReadable, setOf } from './match/side.ts'
import { canRelease, canReview, holdPct } from './review.ts'

export const STAR_REASONS: readonly StarReason[] = [
  'unreadable_colour',
  'ambiguous_bundle',
  'unit_mismatch',
  'price_outlier',
  'missing_code_or_name',
] as const

/** Default integer basis-point threshold for price-outlier flagging (3000 bps = 30.00%). */
export const DEFAULT_PRICE_OUTLIER_BPS = MAX_SWING_BPS
const MAX_SAFE_MINOR = 10_000_000_000_000n // 1e13, matching supply/server.ts

export interface BilingualChoice {
  value: string
  en: string
  vi: string
}

export const STAR_COLOUR_CHOICES: readonly BilingualChoice[] = [
  { value: 'Black', en: 'Black', vi: 'Đen' },
  { value: 'White', en: 'White', vi: 'Trắng' },
  { value: 'Red', en: 'Red', vi: 'Đỏ' },
  { value: 'Blue', en: 'Blue', vi: 'Xanh dương' },
  { value: 'Green', en: 'Green', vi: 'Xanh lá' },
  { value: 'Yellow', en: 'Yellow', vi: 'Vàng' },
  { value: 'Grey', en: 'Grey', vi: 'Xám' },
  { value: 'Brown', en: 'Brown', vi: 'Nâu' },
  { value: 'Pink', en: 'Pink', vi: 'Hồng' },
  { value: 'Orange', en: 'Orange', vi: 'Cam' },
  { value: 'Purple', en: 'Purple', vi: 'Tím' },
  { value: 'Cream', en: 'Cream', vi: 'Kem' },
  { value: 'Beige', en: 'Beige', vi: 'Be' },
  { value: 'Silver', en: 'Silver', vi: 'Bạc' },
  { value: 'Gold', en: 'Gold', vi: 'Vàng kim' },
  { value: 'Clear', en: 'Clear', vi: 'Trong suốt' },
] as const

export const STAR_UNIT_CHOICES: readonly BilingualChoice[] = [
  { value: 'piece', en: 'Piece', vi: 'Cái' },
  { value: 'box', en: 'Box', vi: 'Hộp' },
  { value: 'pack', en: 'Pack', vi: 'Gói' },
  { value: 'carton', en: 'Carton', vi: 'Thùng' },
  { value: 'set', en: 'Set', vi: 'Bộ' },
  { value: 'pair', en: 'Pair', vi: 'Đôi' },
  { value: 'bottle', en: 'Bottle', vi: 'Chai' },
  { value: 'bag', en: 'Bag', vi: 'Túi' },
  { value: 'roll', en: 'Roll', vi: 'Cuộn' },
] as const

const PLACEHOLDER_TOKENS = new Set([
  '-', '--', '---', '?', '??', '???', '...', 'n/a', 'na', 'tbd', 'tba', 'none', 'null', 'undefined',
  'khong co', 'chua co', 'trong', 'blank',
])

const BULK_UNITS = new Set(['carton', 'box', 'pack', 'set', 'bag', 'sack', 'roll'])
const BULK_EXTRA = new Set([
  'thung', 'hop', 'goi', 'kien', 'loc', 'ta', 'dozen', 'case', 'ctn', 'crate', 'pallet', 'tray', 'khay', 'bundle', 'bo',
])
const SINGLE_UNITS = new Set(['piece', 'bottle', 'jar', 'can', 'stick', 'sheet', 'pair'])
const SINGLE_EXTRA = new Set(['cai', 'chiec', 'pc', 'pcs', 'pce', 'ea', 'each', 'unit', 'single', 'le'])
const MEASURE_UNITS = new Set(['kg', 'm', 'litre', 'g', 'gr', 'gram', 'ml', 'cm', 'mm', 'l', 'lit', 'liter', 'oz', 'lb', 'lbs'])

const BUNDLE_PHRASE_RE = /\b(?:combo|bundle|kit|starter\s+pack|gift\s+set|value\s+pack|multi[\s-]?pack|assorted|mix\s+mau|tron\s+mau|bo\s+san\s+pham|bo\s+combo|tang\s+kem|qua\s+tang|kem\s+theo|gom\s+\d)\b/g
const ADDITIVE_BUNDLE_RE = /\b([a-z]{2,})\s*\+\s*([a-z]{2,})\b/g
const NON_BUNDLE_PLUS = new Set(['usb+c', 'type+c', 'wi+fi', 'plug+play', 'a+b', 'b+c'])
const NAME_PACK_RE = /\b(?:thung|hop|loc|goi|kien|carton|box|case|pack|set|bundle)\s*(?:of\s*)?(\d{1,4})\b|\b(\d{1,4})\s*(?:cai|chiec|pcs?|pieces?|units?)?\s*\/\s*(?:thung|hop|loc|goi|carton|box|case|ctn|pack)\b/g

/** Canonical pattern normalizer delegating strictly to `../base/fold.ts`. */
export const normalizePattern = (text: string): string => foldVi(text)

/** True when `me` is an active human reviewer (owner, deputy, or owner's stand-in with supplier cost visibility). */
export const canManageStarQueue = (here: World, me?: Person): boolean => !!me && !me.agent && canReview(here, me)

/** True when `me` is allowed to read supplier buying costs & price-outlier figures. */
export const canSeeStarCosts = (here: World, me?: Person): boolean =>
  !!me && works(me) && !me.agent && !noSupplierPrices(here, limitsOf(here, me))

export interface PriceOutlierCheck {
  isOutlier: boolean
  priorMinor: bigint
  incomingMinor: bigint
  /** Signed delta in basis points, rounded away from zero (0.01% = 1 bps). */
  deltaBps: bigint
  thresholdBps: bigint
}

/**
 * Validates and converts an integer minor-unit price to BigInt.
 * Rejects floating-point numbers, negative numbers, NaN, Infinity, and oversized values.
 */
export function toMinorBigInt(value: number | bigint | undefined): bigint | null {
  if (value === undefined) return null
  if (typeof value === 'bigint') return value >= 0n && value < MAX_SAFE_MINOR ? value : null
  if (!Number.isSafeInteger(value) || value < 0) return null
  const out = BigInt(value)
  return out < MAX_SAFE_MINOR ? out : null
}

/**
 * Strict BigInt integer basis-point comparison between prior and incoming minor-unit prices.
 * Zero floating-point arithmetic. Uses exact cross-multiplication (`|delta| * 10000n > thresholdBps * priorMinor`).
 */
export function evaluatePriceOutlier(
  priorMinor: bigint,
  incomingMinor: bigint,
  thresholdBps: bigint = DEFAULT_PRICE_OUTLIER_BPS,
): PriceOutlierCheck {
  if (priorMinor <= 0n || incomingMinor < 0n || thresholdBps < 0n) {
    return { isOutlier: false, priorMinor, incomingMinor, deltaBps: 0n, thresholdBps }
  }
  const delta = incomingMinor - priorMinor
  const absDelta = delta < 0n ? -delta : delta
  if (absDelta === 0n) {
    return { isOutlier: false, priorMinor, incomingMinor, deltaBps: 0n, thresholdBps }
  }
  const absBps = (absDelta * 10_000n + priorMinor - 1n) / priorMinor
  const deltaBps = delta < 0n ? -absBps : absBps
  const isOutlier = absDelta * 10_000n > thresholdBps * priorMinor
  return { isOutlier, priorMinor, incomingMinor, deltaBps, thresholdBps }
}

/** Formats a BigInt basis-point delta as signed percentage text using pure integer arithmetic (e.g. `3525n` -> `"+35.25%"`). */
export function formatBps(deltaBps: bigint | string): string {
  const value = typeof deltaBps === 'bigint' ? deltaBps : BigInt(deltaBps)
  const sign = value > 0n ? '+' : value < 0n ? '−' : ''
  const abs = value < 0n ? -value : value
  const whole = abs / 100n
  const frac = abs % 100n
  if (frac === 0n) return `${sign}${whole.toString()}%`
  const fracStr = frac.toString().padStart(2, '0').replace(/0$/, '')
  return `${sign}${whole.toString()}.${fracStr}%`
}

export interface StarLineInput {
  code?: string
  name?: string
  model?: string
  brand?: string
  group?: string
  colour?: string
  size?: string
  unit?: string
  pack?: number
  price?: number | bigint
  currency?: string
  note?: string
  of?: string
  row?: number
  missingName?: boolean
  raw?: string
}

export interface PriorPriceEntry {
  price: number | bigint
  currency: string
}

export interface StarFlagDetail {
  colourDoubt?: ColourDoubt
  detectedUnit?: string
  detectedPack?: number
  namePackHint?: number
  bundleTokens?: string[]
  multiModels?: string[]
  /** Serialized BigInt integer strings — redacted when viewer cannot see supplier costs. */
  priorMinor?: string
  incomingMinor?: string
  deltaBps?: string
  thresholdBps?: string
  currency?: string
}

export interface StarFlag {
  reason: StarReason
  patternKey: string
  raw: string
  codeKey?: string
  detail?: StarFlagDetail
}

export interface StarAppliedResolution {
  reason: StarReason
  decision: StarDecision
  resolvedByRuleId?: string
  resolvedByResolutionId?: string
  who: string
  at: number
}

export interface StarQueueItem {
  key: string
  supplier: string
  supplyId?: string
  supplyName?: string
  supplierName?: string
  row?: number
  code: string
  name: string
  colour?: string
  unit?: string
  pack?: number
  /** Integer minor-unit price — omitted when `showCosts === false`. */
  price?: number
  currency: string
  starred: boolean
  ignored: boolean
  flags: StarFlag[]
  resolved: StarAppliedResolution[]
  resolvedByRuleId?: string
  resolvedByRuleIds: string[]
  effective: {
    code: string
    name: string
    colour?: string
    unit?: string
    pack?: number
    skuKind?: 'single' | 'bundle' | 'ignored'
  }
}

export interface StarDetectContext {
  currency: string
  priorByCode?: ReadonlyMap<string, PriorPriceEntry>
  thresholdBps?: bigint
  showCosts?: boolean
}

function isMissingOrPlaceholder(text: string | undefined): boolean {
  const trimmed = (text ?? '').trim()
  if (!trimmed) return true
  const folded = foldVi(trimmed)
  if (!folded || PLACEHOLDER_TOKENS.has(folded)) return true
  return !/[\p{L}\p{N}]/u.test(trimmed)
}

function hasBlankRow(line: StarLineInput): boolean {
  return (
    !(line.code ?? '').trim() &&
    !(line.name ?? '').trim() &&
    !(line.model ?? '').trim() &&
    !(line.colour ?? '').trim() &&
    !(line.unit ?? '').trim() &&
    line.pack === undefined &&
    line.price === undefined &&
    !(line.raw ?? '').trim()
  )
}

function classifyUnitToken(rawUnit: string | undefined): { kind: 'bulk' | 'single' | 'measure' | 'unknown' | 'none'; canonical?: string } {
  const trimmed = (rawUnit ?? '').trim()
  if (!trimmed) return { kind: 'none' }
  const known = unitOf(trimmed)
  if (known) {
    if (BULK_UNITS.has(known)) return { kind: 'bulk', canonical: known }
    if (SINGLE_UNITS.has(known)) return { kind: 'single', canonical: known }
    if (MEASURE_UNITS.has(known)) return { kind: 'measure', canonical: known }
  }
  const folded = foldVi(trimmed).replace(/[^a-z0-9 ]+/g, ' ').trim()
  if (!folded) return { kind: 'unknown' }
  if (BULK_EXTRA.has(folded)) return { kind: 'bulk', canonical: folded }
  if (SINGLE_EXTRA.has(folded)) return { kind: 'single', canonical: folded }
  if (MEASURE_UNITS.has(folded)) return { kind: 'measure', canonical: folded }
  // Compound unit strings like "thung 12" or "box of 6"
  const firstWord = folded.split(' ')[0] ?? ''
  if (BULK_EXTRA.has(firstWord) || BULK_UNITS.has(unitOf(firstWord) ?? '')) return { kind: 'bulk', canonical: firstWord }
  if (SINGLE_EXTRA.has(firstWord) || SINGLE_UNITS.has(unitOf(firstWord) ?? '')) return { kind: 'single', canonical: firstWord }
  return { kind: 'unknown', canonical: folded }
}

function extractNamePackHint(text: string): number | undefined {
  const folded = foldVi(text)
  for (const match of folded.matchAll(NAME_PACK_RE)) {
    const raw = match[1] ?? match[2]
    const n = raw ? Number(raw) : NaN
    if (Number.isInteger(n) && n > 1) return n
  }
  return undefined
}

function detectMultiModels(model: string | undefined): string[] {
  const trimmed = (model ?? '').trim()
  if (!trimmed) return []
  const parts = trimmed.split(/\s*[/,;|+&]\s*/).map((part) => part.trim()).filter(Boolean)
  if (parts.length < 2) return []
  const valid = parts.filter((part) => /[a-z]/i.test(foldVi(part)) && /\d/.test(part) && part.length >= 2)
  const distinct = [...new Set(valid.map((part) => foldVi(part)))]
  return distinct.length >= 2 ? valid : []
}

function detectMultiCode(code: string | undefined, of?: string): string[] {
  if (of) return []
  const trimmed = (code ?? '').trim()
  if (!trimmed) return []
  // Ignore date-like strings (e.g. 01/2027)
  if (/^\d{1,2}\/\d{2,4}$/.test(trimmed)) return []
  const parts = trimmed.split(/\s*[+/|]\s*/).map((part) => part.trim()).filter(Boolean)
  if (parts.length < 2) return []
  const skuParts = parts.filter((part) => part.length >= 2 && /\d/.test(part) && /[a-z]/i.test(foldVi(part)))
  const distinct = [...new Set(skuParts.map((part) => foldVi(part)))]
  return distinct.length >= 2 ? skuParts : []
}

/**
 * Pure deterministic doubt detector across all 5 Bucket A3 reason codes.
 * Never mutates input and never uses floating-point money arithmetic.
 */
export function detectLineFlags(line: StarLineInput, context: StarDetectContext): StarFlag[] {
  const flags: StarFlag[] = []
  const rawCode = (line.code ?? '').trim()
  const rawName = (line.name ?? '').trim()
  const codeMissing = isMissingOrPlaceholder(rawCode)
  const nameMissing = Boolean(line.missingName) || isMissingOrPlaceholder(rawName) || !/\p{L}/u.test(rawName)
  const codeKey = codeMissing ? undefined : foldVi(rawCode)

  // 1. missing_code_or_name
  if (codeMissing || nameMissing) {
    const rawDisplay = line.raw?.trim() || [rawCode, rawName].filter(Boolean).join(' · ') || 'empty'
    const patternSource = !codeMissing
      ? `code:${rawCode}`
      : !nameMissing
        ? `name:${rawName}`
        : `raw:${rawDisplay}`
    flags.push({
      reason: 'missing_code_or_name',
      patternKey: foldVi(patternSource),
      raw: rawDisplay,
      ...(codeKey ? { codeKey } : {}),
    })
  }

  // 2. unreadable_colour
  const rawColour = (line.colour ?? '').trim()
  const colourList = coloursOf(rawName, rawColour)
  if (rawColour) {
    const readable = colourReadable(rawColour, true)
    const parts = rawColour
      .split(/\s*(?:[,;/|&+\n]|(?:\s[-–]\s))\s*/)
      .map((part) => part.replace(/^(?:màu\s+sắc|mau\s+sac|màu|mầu|mau|colou?rs?)\s*[:-]?\s*/iu, '').trim())
      .filter(Boolean)
    const hasUnknownPart =
      parts.length >= 2 && parts.some((part) => !colourReadable(part, true) && !/^kem$/iu.test(part))
    const colourDoubt: ColourDoubt | undefined = colourList?.doubt ?? (hasUnknownPart ? 'unknown' : undefined)
    if (!readable || hasUnknownPart || (colourDoubt && colourDoubt !== 'set')) {
      flags.push({
        reason: 'unreadable_colour',
        patternKey: foldVi(rawColour),
        raw: rawColour,
        ...(codeKey ? { codeKey } : {}),
        ...(colourDoubt ? { detail: { colourDoubt } } : {}),
      })
    }
  } else if (colourList?.doubt === 'unknown' || colourList?.doubt === 'mixed') {
    flags.push({
      reason: 'unreadable_colour',
      patternKey: foldVi(colourList.said),
      raw: colourList.said,
      ...(codeKey ? { codeKey } : {}),
      detail: { colourDoubt: colourList.doubt },
    })
  }

  // 3. ambiguous_bundle
  const foldedText = foldVi([rawName, line.group ?? '', line.note ?? ''].filter(Boolean).join(' '))
  const bundleTokens = new Set<string>()
  for (const m of foldedText.matchAll(BUNDLE_PHRASE_RE)) bundleTokens.add(m[0])
  for (const m of foldVi(rawName).matchAll(ADDITIVE_BUNDLE_RE)) {
    const pair = `${m[1]}+${m[2]}`
    if (!NON_BUNDLE_PLUS.has(pair)) bundleTokens.add(m[0])
  }
  const setCounts = rawName ? setOf(rawName) : []
  if (setCounts.length > 0) bundleTokens.add(`set:${setCounts.join(',')}`)
  if (colourList?.doubt === 'set') bundleTokens.add('colour-set')
  const multiModels = detectMultiModels(line.model)
  const multiCodes = detectMultiCode(rawCode, line.of)
  if (bundleTokens.size > 0 || multiModels.length > 0 || multiCodes.length > 0) {
    const bundleRaw = [rawName, line.model?.trim()].filter(Boolean).join(' · ') || rawCode
    const bundlePattern = foldVi([rawCode, rawName, line.model ?? ''].filter(Boolean).join('|'))
    flags.push({
      reason: 'ambiguous_bundle',
      patternKey: bundlePattern,
      raw: bundleRaw,
      ...(codeKey ? { codeKey } : {}),
      detail: {
        ...(bundleTokens.size > 0 ? { bundleTokens: [...bundleTokens].sort() } : {}),
        ...(multiModels.length > 0 || multiCodes.length > 0 ? { multiModels: [...multiModels, ...multiCodes] } : {}),
      },
    })
  }

  // 4. unit_mismatch
  const rawUnit = (line.unit ?? '').trim()
  const unitInfo = classifyUnitToken(rawUnit)
  const pack = line.pack
  const hasMultiPack = typeof pack === 'number' && Number.isInteger(pack) && pack > 1
  const namePackHint = rawName ? extractNamePackHint(rawName) : undefined
  const bulkWithoutPack = unitInfo.kind === 'bulk' && !hasMultiPack
  const singleWithMultiPack = unitInfo.kind === 'single' && hasMultiPack
  const unknownUnit = unitInfo.kind === 'unknown'
  const nameContradictsUnit =
    namePackHint !== undefined &&
    (unitInfo.kind === 'single' || (pack !== undefined && pack !== namePackHint))

  if (bulkWithoutPack || singleWithMultiPack || unknownUnit || nameContradictsUnit) {
    const unitRaw = [
      rawUnit || undefined,
      pack !== undefined ? `pack ${pack}` : undefined,
      namePackHint !== undefined ? `name pack ${namePackHint}` : undefined,
    ].filter(Boolean).join(' · ')
    const unitPattern = foldVi([
      rawCode || rawName || 'row',
      rawUnit || 'none',
      pack !== undefined ? `pack:${pack}` : 'pack:none',
      namePackHint !== undefined ? `hint:${namePackHint}` : '',
    ].filter(Boolean).join('|'))
    flags.push({
      reason: 'unit_mismatch',
      patternKey: unitPattern,
      raw: unitRaw,
      ...(codeKey ? { codeKey } : {}),
      detail: {
        ...(rawUnit ? { detectedUnit: rawUnit } : {}),
        ...(pack !== undefined ? { detectedPack: pack } : {}),
        ...(namePackHint !== undefined ? { namePackHint } : {}),
      },
    })
  }

  // 5. price_outlier (strict BigInt integer math — zero float money)
  const showCosts = context.showCosts !== false
  const lineCurrency = line.currency ?? context.currency
  const incomingMinor = toMinorBigInt(line.price)
  if (showCosts && codeKey && incomingMinor !== null && context.priorByCode) {
    const prior = context.priorByCode.get(codeKey) ?? context.priorByCode.get(rawCode)
    if (prior && prior.currency === lineCurrency) {
      const priorMinor = toMinorBigInt(prior.price)
      if (priorMinor !== null && priorMinor > 0n) {
        const threshold = context.thresholdBps ?? DEFAULT_PRICE_OUTLIER_BPS
        const check = evaluatePriceOutlier(priorMinor, incomingMinor, threshold)
        if (check.isOutlier) {
          flags.push({
            reason: 'price_outlier',
            patternKey: foldVi(`${rawCode}|${incomingMinor.toString()}|${lineCurrency}`),
            raw: `${formatBps(check.deltaBps)} (${lineCurrency})`,
            codeKey,
            detail: {
              priorMinor: priorMinor.toString(),
              incomingMinor: incomingMinor.toString(),
              deltaBps: check.deltaBps.toString(),
              thresholdBps: threshold.toString(),
              currency: lineCurrency,
            },
          })
        }
      }
    }
  }

  return flags
}

/** Creates a deterministic, audited, supplier-scoped classification rule with folded pattern normalization. */
export function createStarRule(input: {
  id?: string
  supplier: string
  reason: StarReason
  pattern: string
  code?: string
  raw?: string
  decision: StarDecision
  who: string
  at: number
}): StarRule {
  const folded = foldVi(input.pattern)
  if (!input.supplier.trim()) throw new Error('supplier required')
  if (!folded) throw new Error('pattern required')
  if (!input.who.trim()) throw new Error('who required')
  const normalizedCode = input.code?.trim() ? foldVi(input.code) : undefined
  return {
    id: input.id ?? newId(),
    supplier: input.supplier,
    pattern: {
      reason: input.reason,
      folded,
      ...(normalizedCode ? { code: normalizedCode } : {}),
      ...(input.raw?.trim() ? { raw: input.raw.trim().slice(0, 200) } : {}),
    },
    decision: normalizeDecision(input.decision),
    who: input.who,
    at: input.at,
  }
}

function normalizeDecision(decision: StarDecision): StarDecision {
  const out: StarDecision = { kind: decision.kind }
  if (decision.colour?.trim()) out.colour = decision.colour.trim().slice(0, 80)
  if (decision.unit?.trim()) out.unit = decision.unit.trim().slice(0, 80)
  if (decision.pack !== undefined && Number.isInteger(decision.pack) && decision.pack >= 1) out.pack = decision.pack
  if (decision.code?.trim()) out.code = decision.code.trim().slice(0, 100)
  if (decision.name?.trim()) out.name = decision.name.trim().slice(0, 300)
  if (decision.acceptedPrice !== undefined && Number.isSafeInteger(decision.acceptedPrice) && decision.acceptedPrice >= 0) {
    out.acceptedPrice = decision.acceptedPrice
  }
  if (decision.currency?.trim()) out.currency = decision.currency.trim().toUpperCase().slice(0, 10)
  if (decision.note?.trim()) out.note = decision.note.trim().slice(0, 300)
  return out
}

/** Validates a StarDecision against its reason & kind before storing. */
export function isValidDecision(reason: StarReason, decision: StarDecision): boolean {
  if (decision.kind === 'ignore_non_product') return true
  if (decision.kind === 'map_colour') return reason === 'unreadable_colour' && Boolean(decision.colour?.trim())
  if (decision.kind === 'single_sku') return reason === 'ambiguous_bundle'
  if (decision.kind === 'bundle_kit') {
    return reason === 'ambiguous_bundle' && (decision.pack === undefined || (Number.isInteger(decision.pack) && decision.pack >= 2 && decision.pack <= 1000))
  }
  if (decision.kind === 'unit_factor') {
    return reason === 'unit_mismatch' && Boolean(decision.unit?.trim()) && Number.isInteger(decision.pack) && (decision.pack ?? 0) >= 1 && (decision.pack ?? 0) <= 10_000
  }
  if (decision.kind === 'accept_price') {
    return reason === 'price_outlier' && decision.acceptedPrice !== undefined && toMinorBigInt(decision.acceptedPrice) !== null
  }
  if (decision.kind === 'map_identity') {
    return reason === 'missing_code_or_name' && Boolean(decision.code?.trim()) && Boolean(decision.name?.trim())
  }
  return false
}

/** Non-destructively revokes (undoes) a learned rule by ID while preserving its audit trail. */
export function revokeStarRule(rules: readonly StarRule[], ruleId: string, undo: StarRuleUndo): StarRule[] {
  return rules.map((rule) => (rule.id === ruleId && !rule.undo ? { ...rule, undo } : rule))
}

/** Non-destructively undoes a one-off resolution by ID. */
export function undoStarResolution(resolutions: readonly StarResolution[], resolutionId: string, undo: StarRuleUndo): StarResolution[] {
  return resolutions.map((one) => (one.id === resolutionId && !one.undo ? { ...one, undo } : one))
}

/**
 * Deterministic supplier-scoped rule matcher.
 * Strict cross-supplier isolation: rules from Supplier A NEVER match Supplier B.
 * Revoked rules (`rule.undo` set) NEVER match.
 */
export function ruleMatchesFlag(
  rule: StarRule,
  supplier: string,
  flag: StarFlag,
  itemIdentityKeys: readonly string[],
): boolean {
  if (rule.undo) return false
  if (rule.supplier !== supplier) return false
  if (rule.decision.kind === 'ignore_non_product') {
    if (rule.pattern.folded === flag.patternKey) return true
    if (rule.pattern.code && flag.codeKey && rule.pattern.code === flag.codeKey) return true
    return itemIdentityKeys.includes(rule.pattern.folded)
  }
  if (rule.pattern.reason !== flag.reason) return false
  if (rule.pattern.folded === flag.patternKey) return true
  if (flag.reason === 'ambiguous_bundle' && rule.pattern.code && flag.codeKey && rule.pattern.code === flag.codeKey) {
    return true
  }
  return false
}

function applyDecisionToEffective(effective: StarQueueItem['effective'], decision: StarDecision): void {
  if (decision.kind === 'ignore_non_product') {
    effective.skuKind = 'ignored'
    return
  }
  if (decision.kind === 'map_colour' && decision.colour) effective.colour = decision.colour
  if (decision.kind === 'single_sku') effective.skuKind = 'single'
  if (decision.kind === 'bundle_kit') {
    effective.skuKind = 'bundle'
    if (decision.pack !== undefined) effective.pack = decision.pack
  }
  if (decision.kind === 'unit_factor') {
    if (decision.unit) effective.unit = decision.unit
    if (decision.pack !== undefined) effective.pack = decision.pack
  }
  if (decision.kind === 'map_identity') {
    if (decision.code) effective.code = decision.code
    if (decision.name) effective.name = decision.name
  }
}

export interface ClassifyImportInput {
  supplier: string
  currency: string
  lines: readonly StarLineInput[]
  priorLines?: readonly (Pick<SupplyLine, 'code' | 'price'> & { currency?: string })[]
  priorByCode?: ReadonlyMap<string, PriorPriceEntry>
  rules?: readonly StarRule[]
  resolutions?: readonly StarResolution[]
  thresholdBps?: bigint
  showCosts?: boolean
  supplyId?: string
  supplyName?: string
  supplierName?: string
}

export interface StarQueueSummary {
  items: StarQueueItem[]
  starred: StarQueueItem[]
  resolved: StarQueueItem[]
  countsByReason: Record<StarReason, number>
}

function buildPriorMap(
  priorLines: readonly (Pick<SupplyLine, 'code' | 'price'> & { currency?: string })[] | undefined,
  defaultCurrency: string,
  extra?: ReadonlyMap<string, PriorPriceEntry>,
): Map<string, PriorPriceEntry> {
  const map = new Map<string, PriorPriceEntry>()
  if (extra) for (const [key, entry] of extra) map.set(foldVi(key), entry)
  if (priorLines) {
    for (const line of priorLines) {
      if (line.price === undefined) continue
      const key = foldVi(line.code)
      if (key) map.set(key, { price: line.price, currency: line.currency ?? defaultCurrency })
    }
  }
  return map
}

function emptyReasonCounts(): Record<StarReason, number> {
  return {
    unreadable_colour: 0,
    ambiguous_bundle: 0,
    unit_mismatch: 0,
    price_outlier: 0,
    missing_code_or_name: 0,
  }
}

/**
 * Classifies incoming supplier lines deterministically, applies active supplier-scoped learned rules
 * and one-off resolutions, never drops malformed rows, and enforces cost-visibility redaction.
 */
export function classifySupplierLines(input: ClassifyImportInput): StarQueueSummary {
  const showCosts = input.showCosts !== false
  const priorByCode = buildPriorMap(input.priorLines, input.currency, input.priorByCode)
  // Latest matching active rule wins deterministically by `at` desc, then `id` asc.
  const activeRules = [...(input.rules ?? [])]
    .filter((rule) => !rule.undo && rule.supplier === input.supplier && (showCosts || (rule.pattern.reason !== 'price_outlier' && rule.decision.kind !== 'accept_price')))
    .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
  const activeResolutions = [...(input.resolutions ?? [])]
    .filter((one) => !one.undo && (showCosts || (one.reason !== 'price_outlier' && one.decision.kind !== 'accept_price')))
    .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))

  const items: StarQueueItem[] = []
  const countsByReason = emptyReasonCounts()

  input.lines.forEach((line, idx) => {
    if (hasBlankRow(line)) return
    const rawCode = (line.code ?? '').trim()
    const rawName = (line.name ?? '').trim()
    const codeMissing = isMissingOrPlaceholder(rawCode)
    const key = codeMissing
      ? `${input.supplier}/malformed:${line.row !== undefined ? `row:${line.row}` : `idx:${idx}`}`
      : `${input.supplier}/${rawCode}`

    const detected = detectLineFlags(line, {
      currency: line.currency ?? input.currency,
      priorByCode,
      thresholdBps: input.thresholdBps,
      showCosts,
    })

    const identityKeys = [
      ...(codeMissing ? [] : [foldVi(`code:${rawCode}`), foldVi(rawCode)]),
      ...(rawName && !isMissingOrPlaceholder(rawName) ? [foldVi(`name:${rawName}`), foldVi(rawName)] : []),
      ...(line.raw?.trim() ? [foldVi(`raw:${line.raw}`)] : []),
      ...detected.map((flag) => flag.patternKey),
    ]

    const unresolved: StarFlag[] = []
    const resolved: StarAppliedResolution[] = []
    const ruleIds: string[] = []
    const effective: StarQueueItem['effective'] = {
      code: rawCode,
      name: rawName,
      ...(line.colour?.trim() ? { colour: line.colour.trim() } : {}),
      ...(line.unit?.trim() ? { unit: line.unit.trim() } : {}),
      ...(line.pack !== undefined ? { pack: line.pack } : {}),
    }

    let ignored = false
    for (const flag of detected) {
      const matchedRule = activeRules.find((rule) => ruleMatchesFlag(rule, input.supplier, flag, identityKeys))
      if (matchedRule) {
        resolved.push({
          reason: flag.reason,
          decision: matchedRule.decision,
          resolvedByRuleId: matchedRule.id,
          who: matchedRule.who,
          at: matchedRule.at,
        })
        if (!ruleIds.includes(matchedRule.id)) ruleIds.push(matchedRule.id)
        applyDecisionToEffective(effective, matchedRule.decision)
        if (matchedRule.decision.kind === 'ignore_non_product') ignored = true
        continue
      }
      const matchedOneOff = activeResolutions.find(
        (res) => res.itemKey === key && (res.reason === flag.reason || res.decision.kind === 'ignore_non_product'),
      )
      if (matchedOneOff) {
        resolved.push({
          reason: flag.reason,
          decision: matchedOneOff.decision,
          resolvedByResolutionId: matchedOneOff.id,
          who: matchedOneOff.who,
          at: matchedOneOff.at,
        })
        applyDecisionToEffective(effective, matchedOneOff.decision)
        if (matchedOneOff.decision.kind === 'ignore_non_product') ignored = true
        continue
      }
      unresolved.push(flag)
    }

    // If an ignore_non_product rule cleared the row, clear any remaining flags too.
    const activeFlags = ignored ? [] : unresolved
    for (const flag of activeFlags) countsByReason[flag.reason] += 1

    const safePrice = showCosts && line.price !== undefined ? toMinorBigInt(line.price) : null
    const priceNum = safePrice !== null ? Number(safePrice) : undefined

    items.push({
      key,
      supplier: input.supplier,
      ...(input.supplyId ? { supplyId: input.supplyId } : {}),
      ...(input.supplyName ? { supplyName: input.supplyName } : {}),
      ...(input.supplierName ? { supplierName: input.supplierName } : {}),
      ...(line.row !== undefined ? { row: line.row } : {}),
      code: rawCode,
      name: rawName,
      ...(line.colour?.trim() ? { colour: line.colour.trim() } : {}),
      ...(line.unit?.trim() ? { unit: line.unit.trim() } : {}),
      ...(line.pack !== undefined ? { pack: line.pack } : {}),
      ...(priceNum !== undefined ? { price: priceNum } : {}),
      currency: line.currency ?? input.currency,
      starred: activeFlags.length > 0,
      ignored,
      flags: activeFlags,
      resolved,
      ...(ruleIds[0] ? { resolvedByRuleId: ruleIds[0] } : {}),
      resolvedByRuleIds: ruleIds,
      effective,
    })
  })

  return {
    items,
    starred: items.filter((one) => one.starred),
    resolved: items.filter((one) => !one.starred && one.resolved.length > 0),
    countsByReason,
  }
}

/** Collects all StarRules belonging strictly to `supplier` across every Supply record in the store. */
export function rulesForSupplier(lists: readonly Supply[], supplier: string): StarRule[] {
  const byId = new Map<string, StarRule>()
  for (const list of lists) {
    if (list.seller !== supplier) continue
    for (const rule of list.starRules ?? []) {
      if (rule.supplier !== supplier) continue
      const existing = byId.get(rule.id)
      // If a rule appears on multiple lists, prefer revoked version or newer entry deterministically.
      if (!existing || (!existing.undo && rule.undo)) byId.set(rule.id, rule)
    }
  }
  return [...byId.values()].sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
}

/** Builds prior price references for a Supply from pending heldPrices, price change history, or explicit prior lines. */
function priorPricesForSupply(supply: Supply, explicit?: readonly SupplyLine[]): Map<string, PriorPriceEntry> {
  const map = new Map<string, PriorPriceEntry>()
  // 1. Price change history for current lines (oldest -> newest so latest prior price wins).
  const priceChanges = [...supply.changes]
    .filter((ch) => ch.what === 'price' && typeof ch.was === 'number' && typeof ch.now === 'number')
    .sort((a, b) => a.at - b.at)
  const liveByCode = new Map(supply.lines.map((line) => [line.code, line]))
  for (const ch of priceChanges) {
    const live = liveByCode.get(ch.code)
    if (live && live.price === ch.now && typeof ch.was === 'number') {
      map.set(foldVi(ch.code), { price: ch.was, currency: supply.currency })
    }
  }
  // 2. Pending held price swings (authoritative BigInt reference before release).
  for (const hold of supply.heldPrices ?? []) {
    if (hold.status === 'pending' && hold.hold === 'price-swing' && hold.was !== undefined && (!hold.wasCurrency || hold.wasCurrency === hold.currency)) {
      map.set(foldVi(hold.code), { price: hold.was, currency: hold.currency })
    }
  }
  // 3. Explicit prior lines override if supplied.
  if (explicit) {
    for (const line of explicit) {
      if (line.price !== undefined) map.set(foldVi(line.code), { price: line.price, currency: supply.currency })
    }
  }
  return map
}

/** Classifies a single Supply record, merging its lines, pending held price swings, and preserved malformed rows. */
export function classifySupply(
  supply: Supply,
  options: {
    supplierRules?: readonly StarRule[]
    priorLines?: readonly SupplyLine[]
    showCosts?: boolean
    supplierName?: string
  } = {},
): StarQueueSummary {
  const showCosts = options.showCosts !== false
  const missingNameByCode = new Map<string, StarMalformedRow>()
  const droppedMalformed: StarMalformedRow[] = []
  for (const row of supply.starMalformed ?? []) {
    if (row.missingName && row.code) missingNameByCode.set(row.code, row)
    else droppedMalformed.push(row)
  }

  // Pending held price swings hold the incoming price outside `supply.lines` until released.
  const pendingSwingByCode = new Map<string, { now: number; currency: string }>()
  if (showCosts) {
    for (const hold of supply.heldPrices ?? []) {
      if (hold.status === 'pending' && hold.hold === 'price-swing') {
        pendingSwingByCode.set(hold.code, { now: hold.now, currency: hold.currency })
      }
    }
  }

  const inputs: StarLineInput[] = supply.lines.map((line) => {
    const blankName = missingNameByCode.get(line.code)
    const pendingSwing = pendingSwingByCode.get(line.code)
    return {
      code: line.code,
      name: blankName ? '' : line.name,
      model: line.model,
      brand: line.brand,
      group: line.group,
      colour: line.colour,
      size: line.size,
      unit: line.unit,
      pack: line.pack,
      price: pendingSwing ? pendingSwing.now : line.price,
      currency: pendingSwing ? pendingSwing.currency : supply.currency,
      note: line.note,
      of: line.of,
      ...(blankName ? { row: blankName.row, missingName: true, raw: blankName.raw } : {}),
    }
  })

  for (const row of droppedMalformed) {
    inputs.push({
      code: row.code ?? '',
      name: row.name ?? '',
      colour: row.colour,
      unit: row.unit,
      pack: row.pack,
      price: row.price,
      currency: supply.currency,
      row: row.row,
      missingName: row.missingName,
      raw: row.raw,
    })
  }

  const thresholdBps = BigInt(holdPct(supply)) * 100n
  return classifySupplierLines({
    supplier: supply.seller,
    currency: supply.currency,
    lines: inputs,
    priorByCode: showCosts ? priorPricesForSupply(supply, options.priorLines) : undefined,
    rules: options.supplierRules ?? supply.starRules ?? [],
    resolutions: supply.starResolutions ?? [],
    thresholdBps,
    showCosts,
    supplyId: supply.id,
    supplyName: supply.name,
    supplierName: options.supplierName,
  })
}

export interface WorkspaceStarQueue extends StarQueueSummary {
  rules: StarRule[]
  activeRules: StarRule[]
  showCosts: boolean
  /** True only when the server delivers unredacted cost & held-price fields (`canSeeStarCosts && canRelease`), so aggregate counts match the owner's total. */
  seesWholeCount: boolean
  canManage: boolean
  suppliers: { id: string; name: string; starred: number }[]
}

/** Aggregates the full ⭐ review queue and learned rules across all active Supply lists in `box`. */
export function starQueueOf(box: Box, options?: { seller?: string }): WorkspaceStarQueue {
  const me = box.one('person', box.me)
  const showCosts = canSeeStarCosts(box, me)
  const seesWholeCount = showCosts && canRelease(box, me)
  const canManage = canManageStarQueue(box, me)
  const allLists = box.all('supply').filter((one) => !one.off)
  const targetLists = options?.seller ? allLists.filter((one) => one.seller === options.seller) : allLists

  const items: StarQueueItem[] = []
  const countsByReason = emptyReasonCounts()
  const rulesById = new Map<string, StarRule>()
  const supplierCounts = new Map<string, { id: string; name: string; starred: number }>()

  const supplierNameOf = (sellerId: string, fallback: string) => {
    const row = box.one('row', sellerId)
    const named = row && typeof row.values.name === 'string' && row.values.name.trim() ? row.values.name.trim() : ''
    return named || fallback
  }

  for (const list of targetLists) {
    const supplierRules = rulesForSupplier(allLists, list.seller)
    for (const rule of supplierRules) {
      if (!showCosts && (rule.pattern.reason === 'price_outlier' || rule.decision.kind === 'accept_price')) continue
      const existing = rulesById.get(rule.id)
      if (!existing || (!existing.undo && rule.undo)) rulesById.set(rule.id, rule)
    }
    const supplierName = supplierNameOf(list.seller, list.name)
    const summary = classifySupply(list, { supplierRules, showCosts, supplierName })
    items.push(...summary.items)
    for (const reason of STAR_REASONS) countsByReason[reason] += summary.countsByReason[reason]
    const entry = supplierCounts.get(list.seller) ?? { id: list.seller, name: supplierName, starred: 0 }
    entry.starred += summary.starred.length
    supplierCounts.set(list.seller, entry)
  }

  const rules = [...rulesById.values()].sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
  return {
    items,
    starred: items.filter((one) => one.starred),
    resolved: items.filter((one) => !one.starred && one.resolved.length > 0),
    countsByReason,
    rules,
    activeRules: rules.filter((one) => !one.undo),
    showCosts,
    seesWholeCount,
    canManage,
    suppliers: [...supplierCounts.values()].sort((a, b) => a.name.localeCompare(b.name)),
  }
}

export type StarMutationResult =
  | { ok: true; supply: Supply; rule?: StarRule; resolution?: StarResolution }
  | { ok: false; error: 'forbidden' | 'missing' | 'invalid' }

/**
 * RBAC-enforced resolution of a starred supplier line.
 * When `remember` is true, records a supplier-scoped classification rule so subsequent imports auto-clear ⭐.
 */
export function resolveStarItem(
  box: Box,
  params: {
    supplyId: string
    item: StarQueueItem
    flag: StarFlag
    decision: StarDecision
    remember: boolean
    at?: number
  },
): StarMutationResult {
  const me = box.one('person', box.me)
  if (!canManageStarQueue(box, me)) return { ok: false, error: 'forbidden' }
  if (params.flag.reason === 'price_outlier' && !canSeeStarCosts(box, me)) return { ok: false, error: 'forbidden' }
  if (!isValidDecision(params.flag.reason, params.decision)) return { ok: false, error: 'invalid' }
  const supply = box.one('supply', params.supplyId)
  if (!supply || supply.seller !== params.item.supplier) return { ok: false, error: 'missing' }
  const at = params.at ?? Date.now()
  const cleanDecision = normalizeDecision(params.decision)

  if (params.remember) {
    const rule = createStarRule({
      supplier: supply.seller,
      reason: params.flag.reason,
      pattern: params.flag.patternKey,
      code: params.flag.codeKey,
      raw: params.flag.raw,
      decision: cleanDecision,
      who: me!.id,
      at,
    })
    const next: Supply = { ...supply, starRules: [...(supply.starRules ?? []), rule] }
    const saved = box.put('supply', next)
    return { ok: true, supply: saved, rule }
  }

  const resolution: StarResolution = {
    id: newId(),
    itemKey: params.item.key,
    reason: params.flag.reason,
    decision: cleanDecision,
    who: me!.id,
    at,
  }
  const next: Supply = { ...supply, starResolutions: [...(supply.starResolutions ?? []), resolution] }
  const saved = box.put('supply', next)
  return { ok: true, supply: saved, resolution }
}

/** RBAC-enforced revocation/undo of a learned supplier-scoped rule across the supplier's lists. */
export function revokeStarRuleInBox(
  box: Box,
  params: { ruleId: string; supplyId?: string; note?: string; at?: number },
): StarMutationResult {
  const me = box.one('person', box.me)
  if (!canManageStarQueue(box, me)) return { ok: false, error: 'forbidden' }
  const target = params.supplyId
    ? box.one('supply', params.supplyId)
    : box.all('supply').find((one) => one.starRules?.some((rule) => rule.id === params.ruleId))
  if (!target) return { ok: false, error: 'missing' }
  const existing = target.starRules?.find((rule) => rule.id === params.ruleId)
  if (!existing || existing.undo) return { ok: false, error: 'missing' }
  if ((existing.pattern.reason === 'price_outlier' || existing.decision.kind === 'accept_price') && !canSeeStarCosts(box, me)) {
    return { ok: false, error: 'forbidden' }
  }
  const undo: StarRuleUndo = { by: me!.id, at: params.at ?? Date.now(), ...(params.note?.trim() ? { note: params.note.trim().slice(0, 300) } : {}) }
  const next: Supply = { ...target, starRules: revokeStarRule(target.starRules ?? [], params.ruleId, undo) }
  const saved = box.put('supply', next)
  return { ok: true, supply: saved, rule: saved.starRules?.find((rule) => rule.id === params.ruleId) }
}

/** RBAC-enforced undo of a one-off star-flag resolution. */
export function undoStarResolutionInBox(
  box: Box,
  params: { supplyId: string; resolutionId: string; note?: string; at?: number },
): StarMutationResult {
  const me = box.one('person', box.me)
  if (!canManageStarQueue(box, me)) return { ok: false, error: 'forbidden' }
  const target = box.one('supply', params.supplyId)
  if (!target) return { ok: false, error: 'missing' }
  const existing = target.starResolutions?.find((one) => one.id === params.resolutionId)
  if (!existing || existing.undo) return { ok: false, error: 'missing' }
  if ((existing.reason === 'price_outlier' || existing.decision.kind === 'accept_price') && !canSeeStarCosts(box, me)) {
    return { ok: false, error: 'forbidden' }
  }
  const undo: StarRuleUndo = { by: me!.id, at: params.at ?? Date.now(), ...(params.note?.trim() ? { note: params.note.trim().slice(0, 300) } : {}) }
  const next: Supply = { ...target, starResolutions: undoStarResolution(target.starResolutions ?? [], params.resolutionId, undo) }
  const saved = box.put('supply', next)
  return { ok: true, supply: saved, resolution: saved.starResolutions?.find((one) => one.id === params.resolutionId) }
}

const VALID_REASONS = new Set<string>(STAR_REASONS)
const VALID_DECISIONS = new Set<StarDecisionKind>([
  'map_colour', 'single_sku', 'bundle_kit', 'unit_factor', 'accept_price', 'map_identity', 'ignore_non_product',
])

function validStarRuleEntry(rule: StarRule, seller: string): boolean {
  if (!rule || typeof rule !== 'object') return false
  if (!rule.id || rule.supplier !== seller || !rule.who || typeof rule.at !== 'number') return false
  if (!rule.pattern || !VALID_REASONS.has(rule.pattern.reason) || !rule.pattern.folded?.trim()) return false
  if (rule.pattern.folded !== foldVi(rule.pattern.folded)) return false
  if (!rule.decision || !VALID_DECISIONS.has(rule.decision.kind)) return false
  if (!isValidDecision(rule.pattern.reason, rule.decision)) return false
  return true
}

function validStarResolutionEntry(res: StarResolution): boolean {
  if (!res || typeof res !== 'object') return false
  if (!res.id || !res.itemKey || !res.who || typeof res.at !== 'number') return false
  if (!VALID_REASONS.has(res.reason)) return false
  if (!res.decision || !VALID_DECISIONS.has(res.decision.kind)) return false
  if (!isValidDecision(res.reason, res.decision)) return false
  return true
}

/**
 * Server-side write gate for `supply.starRules` and `supply.starResolutions` (`supply/server.ts`).
 * Enforces RBAC, supplier scoping, append-or-revoke immutability, and strict actor attribution.
 */
export function validStarEdit(
  here: World,
  me: Person,
  was: Supply | null | undefined,
  now: Supply,
  same: (a: unknown, b: unknown) => boolean,
): true | 'role' | 'fixed' | 'name' {
  const rulesChanged = !same(was?.starRules, now.starRules)
  const resChanged = !same(was?.starResolutions, now.starResolutions)
  if (!rulesChanged && !resChanged) return true
  if (!canManageStarQueue(here, me)) return 'role'
  const showCosts = canSeeStarCosts(here, me)

  if (rulesChanged) {
    const prevRules = was?.starRules ?? []
    const nextRules = now.starRules ?? []
    if (nextRules.length < prevRules.length) return 'fixed'
    const seen = new Set<string>()
    for (let i = 0; i < nextRules.length; i += 1) {
      const rule = nextRules[i]!
      if (seen.has(rule.id)) return 'fixed'
      seen.add(rule.id)
      if (!validStarRuleEntry(rule, now.seller)) return 'fixed'
      if (!showCosts && (rule.pattern.reason === 'price_outlier' || rule.decision.kind === 'accept_price')) return 'role'
      if (i < prevRules.length) {
        const before = prevRules[i]!
        if (same(before, rule)) continue
        // Only immutable append-only revocation is allowed on an existing rule.
        const { undo: _prevUndo, ...beforeCore } = before
        const { undo: nextUndo, ...afterCore } = rule
        if (before.undo || !nextUndo || !same(beforeCore, afterCore)) return 'fixed'
        if (nextUndo.by !== me.id || typeof nextUndo.at !== 'number') return 'name'
      } else {
        if (rule.who !== me.id) return 'name'
        if (rule.undo) return 'fixed'
      }
    }
  }

  if (resChanged) {
    const prevRes = was?.starResolutions ?? []
    const nextRes = now.starResolutions ?? []
    if (nextRes.length < prevRes.length) return 'fixed'
    const seen = new Set<string>()
    for (let i = 0; i < nextRes.length; i += 1) {
      const res = nextRes[i]!
      if (seen.has(res.id)) return 'fixed'
      seen.add(res.id)
      if (!validStarResolutionEntry(res)) return 'fixed'
      if (!showCosts && (res.reason === 'price_outlier' || res.decision.kind === 'accept_price')) return 'role'
      if (i < prevRes.length) {
        const before = prevRes[i]!
        if (same(before, res)) continue
        const { undo: _prevUndo, ...beforeCore } = before
        const { undo: nextUndo, ...afterCore } = res
        if (before.undo || !nextUndo || !same(beforeCore, afterCore)) return 'fixed'
        if (nextUndo.by !== me.id || typeof nextUndo.at !== 'number') return 'name'
      } else {
        if (res.who !== me.id) return 'name'
        if (res.undo) return 'fixed'
      }
    }
  }

  return true
}

/**
 * Server-side cost-visibility redaction for `Supply` star-queue fields (`plainly.supply`).
 * Never exposes `price_outlier` rules, accepted prices, or malformed-row prices to cost-blind viewers.
 */
export function redactSupplyStar<T extends Partial<Supply>>(supply: T, showCosts: boolean): T {
  if (showCosts) return supply
  const next: Partial<Supply> = { ...supply }
  if (next.starMalformed) {
    next.starMalformed = next.starMalformed.map(({ price: _price, ...rest }) => rest)
  }
  if (next.starRules) {
    next.starRules = next.starRules
      .filter((rule) => rule.pattern.reason !== 'price_outlier' && rule.decision.kind !== 'accept_price')
      .map((rule) => {
        const { acceptedPrice: _p, currency: _c, ...cleanDecision } = rule.decision
        return { ...rule, decision: cleanDecision }
      })
  }
  if (next.starResolutions) {
    next.starResolutions = next.starResolutions
      .filter((res) => res.reason !== 'price_outlier' && res.decision.kind !== 'accept_price')
      .map((res) => {
        const { acceptedPrice: _p, currency: _c, ...cleanDecision } = res.decision
        return { ...res, decision: cleanDecision }
      })
  }
  return next as T
}
