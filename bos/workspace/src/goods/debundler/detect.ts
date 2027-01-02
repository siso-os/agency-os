// origin: siso build. Pure deterministic SKU debundler implementing 8 false-positive-guarded
// variant detection rules with canonical multilingual/Vietnamese diacritic folding.
import { fold, foldVi } from '../../base/fold.ts'

export type DebundleRuleId =
  | 'model_prefix_family'
  | 'plus_kit_preservation'
  | 'accessory_exclusion'
  | 'size_capacity_list'
  | 'version_pair'
  | 'numeric_opt_in'
  | 'suffix_stem'
  | 'nested_span_dedup'

export type VariantSplitRuleId = Exclude<
  DebundleRuleId,
  'plus_kit_preservation' | 'accessory_exclusion' | 'nested_span_dedup'
>

export type DetectionDisposition =
  | 'split_variants'
  | 'preserve_kit'
  | 'exclude_accessory'
  | 'skip_physical_spec'
  | 'no_split'

export interface DebundleInputItem {
  id: string
  name: string
  code?: string
  category?: string
  /** Already modelled as a BOM/set/bundle in Agency OS (`row.make?.as === 'set'`). */
  isSet?: boolean
}

export interface VariantSpan {
  rule: VariantSplitRuleId
  /** Inclusive UTF-16 offset in the trimmed item name. */
  start: number
  /** Exclusive UTF-16 offset in the trimmed item name. */
  end: number
  /** Exact matched substring in original casing. */
  raw: string
  /** Ordered, deduplicated variant replacements for this span. */
  variants: string[]
  /** Shared stem or family prefix captured inside this span, if any. */
  sharedStem?: string
  /** Deterministic confidence score in [0, 1]. */
  confidence: number
}

export interface ProposedChildVariant {
  /** Short variant label (e.g. "256GB", "Model X2", "Air Pro"). */
  variantLabel: string
  /** Full proposed child SKU display name. */
  proposedName: string
  /** Deterministic proposed child SKU code. */
  proposedCode: string
  /** Primary split rule that produced this variant. */
  rule: VariantSplitRuleId
}

export interface DebundleCandidate {
  id: string
  name: string
  code: string
  disposition: DetectionDisposition
  shouldSplit: boolean
  confidence: number
  primaryRule: DebundleRuleId | null
  rulesApplied: DebundleRuleId[]
  spans: VariantSpan[]
  dedupedSpanCount: number
  proposedVariants: ProposedChildVariant[]
  kitComponents?: string[]
  reason: string
}

export interface DetectBundledVariantsOptions {
  /** Minimum confidence threshold to emit a split disposition (default: 0.5). */
  minConfidence?: number
  /**
   * Rule 6: opt-in to splitting bare numeric / dual-electrical slash lists (default: false).
   * Dimensions (`20x30cm`) and aspect ratios (`16:9`) remain protected unless explicitly listed in `numericOptInTokens`.
   */
  allowNumericVariants?: boolean
  /**
   * Rule 6: explicit opt-in whitelist of numeric spec expressions or tokens treated as variants
   * (e.g. `['12/24V']` or `['12V', '24V']`). Matched via canonical diacritic/case folding.
   */
  numericOptInTokens?: readonly string[]
  /** When true, `detectBundledVariants` also returns guarded/non-split items with their disposition. */
  includeGuarded?: boolean
  /** Maximum Cartesian child expansions per item (default: 64). */
  maxProposedVariants?: number
}

interface FoldedTextMap {
  original: string
  folded: string
  /** Maps folded index -> inclusive start offset in `original`. */
  toOrigStart: number[]
  /** Maps folded index -> exclusive end offset in `original`. */
  toOrigEnd: number[]
}

interface ProtectedRange {
  start: number
  end: number
  kind: 'dimension' | 'electrical' | 'ratio' | 'fraction' | 'bare_numeric'
  raw: string
  /** Parsed opt-in candidate variants when the expression is a slash-separated list (e.g. 12/24V -> ['12V', '24V']). */
  optInVariants?: string[]
}

const RULE_PRIORITY: Readonly<Record<VariantSplitRuleId, number>> = {
  suffix_stem: 5,
  model_prefix_family: 4,
  version_pair: 3,
  size_capacity_list: 2,
  numeric_opt_in: 1,
}

const FAMILY_LEAD_WORDS = new Set([
  'model',
  'series',
  'type',
  'class',
  'line',
  'edition',
  'dong',
  'mau',
  'ma',
])

const COMMON_SLASH_ABBREVS = new Set([
  'a/c',
  'ac/dc',
  'b/w',
  'c/o',
  'd/c',
  'i/o',
  'in/out',
  'n/a',
  'on/off',
  'p/n',
  'r/w',
  's/n',
  'up/down',
  'w/o',
  '24/7',
])

const KIT_PREFIX_RE = /^(?:combo|kit|set|bundle|bo|duo|trio|pack)\s*[:\-–—]?\s+/i
const KIT_LEAD_KEYWORD_RE = /^(?:combo|kit|set|bundle|bo|duo|trio)\b/i

// Accessory head nouns (English & Vietnamese folded ASCII).
const ACCESSORY_NOUN_RE =
  /\b(?:case|cover|protector|screen\s+protector|tempered\s+glass|glass|sleeve|pouch|strap|band|cable|charger|adapter|holder|mount|stand|dock|docking\s+stand|filter|earpad|earpads|tip|tips|battery|skin|film|bumper|shell|folio|accessory|accessories|replacement|spare|op\s+lung|op|bao\s+da|kinh\s+cuong\s+luc|mieng\s+dan(?:\s+man\s+hinh)?|cap\s+sac|cap|cu\s+sac|bo\s+sac|day\s+deo|gia\s+do|phu\s+kien|pin\s+thay\s+the|loi\s+loc|tui\s+dung|vo\s+boc)\b/i

// Unambiguous device-compatibility connectors (even without an explicit accessory head noun).
const STRONG_COMPAT_CONNECTOR_RE =
  /\b(?:compatible\s+with|works\s+with|designed\s+for|suited\s+for|suitable\s+for|fit\s+for|fits|replacement\s+for|dung\s+cho|tuong\s+thich(?:\s+voi)?|phu\s+hop(?:\s+voi)?|ho\s+tro|lap\s+cho|thay\s+the\s+cho|danh\s+cho)\b/gi

// Lighter connectors (`for`, `cho`) that count as compatibility when preceded by an accessory noun
// and NOT followed by an audience word (`men`, `women`, `kids`, `nam`, `nu`).
const ACCESSORY_FOR_CONNECTOR_RE = /\b(?:for|cho)\b/gi
const AUDIENCE_AFTER_FOR_RE =
  /^\s*(?:men|mens|men's|women|womens|women's|kids|children|boys|girls|baby|babies|adults|unisex|nam|nu|tre\s+em|be|nguoi\s+lon)\b/i

const STEM_STOPWORDS = new Set([
  'for',
  'with',
  'and',
  'the',
  'of',
  'in',
  'on',
  'to',
  'by',
  'from',
  'cho',
  'cua',
  'va',
  'voi',
  'gen',
  'ver',
  'version',
  'the',
  'he',
])

const APPAREL_SIZE_SET = new Set(['xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl', 'xxxl', '2xl', '3xl', '4xl', '5xl'])

const VERSION_TIER_SET = new Set([
  'wifi',
  'wi-fi',
  '4g',
  '5g',
  'lte',
  'cellular',
  'gps',
  'wired',
  'wireless',
  'usb-a',
  'usb-c',
  'lightning',
  'bluetooth',
  'global',
  'cn',
  'lite',
  'basic',
  'standard',
  'classic',
  'mini',
  'air',
  'se',
  'plus',
  'pro',
  'max',
  'ultra',
  'deluxe',
])

const COMMON_FRACTIONS = new Set(['1/2', '1/3', '2/3', '1/4', '3/4', '1/8', '3/8', '5/8', '7/8'])

/**
 * Character-aligned canonical folding delegating strictly to `base/fold.ts`.
 * Preserves exact UTF-16 slice boundaries back into `original` for both NFC and NFD text.
 */
function foldWithMap(original: string): FoldedTextMap {
  let folded = ''
  const toOrigStart: number[] = []
  const toOrigEnd: number[] = []

  let idx = 0
  while (idx < original.length) {
    const cp = original.codePointAt(idx)!
    const step = cp > 0xffff ? 2 : 1
    const ch = original.slice(idx, idx + step)
    const piece = fold(ch)
    if (piece.length === 0) {
      // Combining mark stripped by canonical fold(): extend previous character's end offset.
      if (toOrigEnd.length > 0) {
        toOrigEnd[toOrigEnd.length - 1] = idx + step
      }
    } else {
      for (let j = 0; j < piece.length; j += 1) {
        folded += piece[j]!
        toOrigStart.push(idx)
        toOrigEnd.push(idx + step)
      }
    }
    idx += step
  }

  return { original, folded, toOrigStart, toOrigEnd }
}

function sliceOriginal(map: FoldedTextMap, foldedStart: number, foldedEnd: number): { start: number; end: number; raw: string } {
  if (foldedEnd <= foldedStart || map.toOrigStart.length === 0) {
    return { start: 0, end: 0, raw: '' }
  }
  const s = Math.max(0, Math.min(foldedStart, map.toOrigStart.length - 1))
  const e = Math.max(s, Math.min(foldedEnd - 1, map.toOrigEnd.length - 1))
  const start = map.toOrigStart[s]!
  const end = map.toOrigEnd[e]!
  return { start, end, raw: map.original.slice(start, end) }
}

function spansOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd
}

function dedupeVariantsPreservingOrder(variants: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of variants) {
    const trimmed = raw.trim().replace(/\s+/g, ' ')
    if (!trimmed) continue
    const key = foldVi(trimmed)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}

function isPureAxisToken(token: string): boolean {
  const f = foldVi(token)
  if (!f) return true
  if (APPAREL_SIZE_SET.has(f)) return true
  if (/^\d+(?:\.\d+)?\s*(?:gb|tb|mb|ml|l|g|kg|oz|cm|mm|v|vac|vdc|hz|w|a)$/.test(f)) return true
  return false
}

/**
 * Rule 2: `+` kit preservation.
 * Recognizes sellable multi-component kits like `Lamp + Shade` or `Combo A + B`
 * while NOT falsely catching model suffix `+` tokens like `K24/K24+` or `Lamp M15 / M15+`.
 */
function detectPlusKit(original: string, folded: string): { isKit: boolean; components: string[] } {
  const hasSpacedPlus = /\s+\+\s+/.test(original)
  const hasKitLead = KIT_LEAD_KEYWORD_RE.test(folded)
  if (!hasSpacedPlus && !(hasKitLead && /[a-z0-9]\s*\+\s*[a-z0-9]/i.test(folded))) {
    return { isKit: false, components: [] }
  }

  // Split using whitespace-padded `+` (or bare `+` only when an explicit kit prefix is present).
  const splitRe = hasSpacedPlus ? /\s+\+\s+/ : /\s*\+\s*/
  const rawParts = original.split(splitRe).map((p) => p.trim()).filter(Boolean)
  if (rawParts.length < 2) return { isKit: false, components: [] }

  // Strip a leading kit label ("Combo ", "Bộ ", "Kit: ") from the first component cleanly.
  const firstOriginal = rawParts[0]!
  const firstFolded = fold(firstOriginal)
  const prefixMatch = KIT_PREFIX_RE.exec(firstFolded)
  const cleanedParts = rawParts.map((part, i) => {
    if (i === 0 && prefixMatch) {
      const m = foldWithMap(part)
      const cut = m.toOrigStart[prefixMatch[0].length] ?? part.length
      return part.slice(cut).trim()
    }
    return part
  }).filter(Boolean)

  if (cleanedParts.length < 2) return { isKit: false, components: [] }

  // Require at least one component to look like a real item (not pure bare size/capacity tokens like "S + M")
  // unless an explicit kit keyword ("Combo", "Kit", "Set", "Bộ") leads the title.
  const allPureAxis = cleanedParts.every(isPureAxisToken)
  if (allPureAxis && !hasKitLead) {
    return { isKit: false, components: [] }
  }

  // Without a kit keyword, require multi-character component names (avoiding stray math expressions like "1 + 2").
  if (!hasKitLead) {
    const validNouns = cleanedParts.every((p) => /[a-z]{2,}/i.test(fold(p)))
    if (!validNouns) return { isKit: false, components: [] }
  }

  return { isKit: true, components: cleanedParts }
}

/**
 * Rule 3: Accessory compatibility clause detection.
 * Returns the earliest UTF-16 offset in `original` where a compatibility list begins, or `null` if none.
 */
function findAccessoryCompatStart(map: FoldedTextMap): number | null {
  let earliestFolded: number | null = null

  STRONG_COMPAT_CONNECTOR_RE.lastIndex = 0
  for (const m of map.folded.matchAll(STRONG_COMPAT_CONNECTOR_RE)) {
    const afterOffset = m.index + m[0].length
    if (!AUDIENCE_AFTER_FOR_RE.test(map.folded.slice(afterOffset))) {
      earliestFolded = earliestFolded === null ? afterOffset : Math.min(earliestFolded, afterOffset)
    }
  }

  const accessoryMatch = ACCESSORY_NOUN_RE.exec(map.folded)
  if (accessoryMatch) {
    ACCESSORY_FOR_CONNECTOR_RE.lastIndex = accessoryMatch.index + accessoryMatch[0].length
    for (const m of map.folded.matchAll(ACCESSORY_FOR_CONNECTOR_RE)) {
      if (m.index < accessoryMatch.index) continue
      const afterOffset = m.index + m[0].length
      if (!AUDIENCE_AFTER_FOR_RE.test(map.folded.slice(afterOffset))) {
        earliestFolded = earliestFolded === null ? afterOffset : Math.min(earliestFolded, afterOffset)
      }
    }
  }

  if (earliestFolded === null) return null
  if (earliestFolded >= map.toOrigStart.length) return map.original.length
  return map.toOrigStart[earliestFolded]!
}

/**
 * Rule 6: Identifies physical/electrical/ratio/fractional/bare numeric expressions so they are NEVER
 * falsely split unless explicitly opted in.
 */
function scanProtectedNumericSpecs(map: FoldedTextMap): ProtectedRange[] {
  const ranges: ProtectedRange[] = []
  const text = map.folded

  const pushMatch = (
    foldedStart: number,
    foldedEnd: number,
    kind: ProtectedRange['kind'],
    optInVariants?: string[],
  ) => {
    const orig = sliceOriginal(map, foldedStart, foldedEnd)
    if (!orig.raw) return
    ranges.push({ start: orig.start, end: orig.end, kind, raw: orig.raw, ...(optInVariants ? { optInVariants } : {}) })
  }

  // 1. Dimensions: 20x30cm, 20 x 30 x 40 mm, 1920x1080, 20×30cm
  const dimRe = /\b\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?(?:\s*[x×*]\s*\d+(?:\.\d+)?)?\s*(?:mm|cm|m|in|inch|ft|px)?\b/g
  for (const m of text.matchAll(dimRe)) {
    pushMatch(m.index, m.index + m[0].length, 'dimension')
  }

  // 2. Aspect / optical ratios: 16:9, 4:3, 21:9, f/1.8
  const ratioRe = /\b\d{1,3}:\d{1,3}\b|\bf\/\d+(?:\.\d+)?\b/g
  for (const m of text.matchAll(ratioRe)) {
    pushMatch(m.index, m.index + m[0].length, 'ratio')
  }

  // 3. Electrical / frequency / network dual ratings:
  //    12/24V, 110/220V, 50/60Hz, 2.4/5GHz, 10/100/1000Mbps, 12V/24V, 50Hz/60Hz, 4/8 Ohm
  const elecSharedUnitRe =
    /\b(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)+)\s*(v|vac|vdc|hz|khz|mhz|ghz|a|ma|ohm|mbps|gbps|kbps|psi|bar|rpm|db|w)\b/g
  for (const m of text.matchAll(elecSharedUnitRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const unitMatch = /([a-zA-ZΩ]+)$/.exec(orig.raw.trim())
    const origUnit = unitMatch ? unitMatch[1]! : m[2]!
    const nums = m[1]!.split('/').map((n) => n.trim()).filter(Boolean)
    const expanded = nums.map((n) => `${n}${origUnit}`)
    pushMatch(m.index, m.index + m[0].length, 'electrical', expanded)
  }

  const elecEachUnitRe =
    /\b\d+(?:\.\d+)?\s*(?:v|vac|vdc|hz|khz|mhz|ghz|a|ma|ohm|mbps|gbps|psi|bar|rpm|db|w)(?:\s*\/\s*\d+(?:\.\d+)?\s*(?:v|vac|vdc|hz|khz|mhz|ghz|a|ma|ohm|mbps|gbps|psi|bar|rpm|db|w))+\b/g
  for (const m of text.matchAll(elecEachUnitRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const parts = orig.raw.split('/').map((s) => s.trim()).filter(Boolean)
    pushMatch(m.index, m.index + m[0].length, 'electrical', parts)
  }

  // 4. Fractional imperial / metric measures (e.g. 1/2", 3/4 inch, 1/2L), never mid-chain like X1/2/3.
  const fracMeasureRe =
    /(?<![a-z0-9/])(\d{1,2})\s*\/\s*(\d{1,2})(?!\s*\/)(?:\s*(?:"|''|in|inch|ft|l|kg|ml|g|cm|mm))?(?=$|[\s,;)\\]|")/g
  for (const m of text.matchAll(fracMeasureRe)) {
    const key = `${m[1]}/${m[2]}`
    if (COMMON_FRACTIONS.has(key)) {
      pushMatch(m.index, m.index + m[0].length, 'fraction')
    }
  }

  // 5. Bare numeric slash lists (e.g. 10/12/14, 2/4/6) not already tagged as electrical/fraction or preceded by "size"
  const bareNumRe = /(?<![a-z0-9./:-])\b(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)+)\b(?![a-z0-9./:-])/g
  for (const m of text.matchAll(bareNumRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    if (ranges.some((r) => spansOverlap(orig.start, orig.end, r.start, r.end))) continue
    const before = text.slice(Math.max(0, m.index - 12), m.index)
    if (/\b(?:size|sz|co)\s*[:#-]?\s*$/.test(before)) continue
    const nums = m[1]!.split('/').map((s) => s.trim()).filter(Boolean)
    // Skip calendar dates like 12/2026 or 01/02/2026
    if (nums.some((n) => n.length === 4 && Number(n) >= 1900 && Number(n) <= 2100)) continue
    pushMatch(m.index, m.index + m[0].length, 'bare_numeric', nums)
  }

  return ranges
}

function isProtectedRangeOptedIn(range: ProtectedRange, options: DetectBundledVariantsOptions): string[] | null {
  const tokens = (options.numericOptInTokens ?? []).map((t) => foldVi(t)).filter(Boolean)
  const tokenSet = new Set(tokens)

  // Explicit expression opt-in (e.g. numericOptInTokens: ['12/24V'] or ['20x30cm'])
  const rawFolded = foldVi(range.raw)
  if (tokenSet.has(rawFolded) && range.optInVariants && range.optInVariants.length >= 2) {
    return dedupeVariantsPreservingOrder(range.optInVariants)
  }

  // Explicit per-variant token opt-in (e.g. numericOptInTokens: ['12V', '24V'])
  if (range.optInVariants && range.optInVariants.length >= 2 && tokenSet.size > 0) {
    const allOpted = range.optInVariants.every((v) => tokenSet.has(foldVi(v)))
    if (allOpted) {
      return dedupeVariantsPreservingOrder(range.optInVariants)
    }
  }

  // General numeric opt-in allows slash-separated electrical / bare numeric lists,
  // while keeping physical dimensions (`20x30cm`), aspect ratios (`16:9`), and fractions (`1/2`) protected.
  if (
    options.allowNumericVariants === true
    && (range.kind === 'electrical' || range.kind === 'bare_numeric')
    && range.optInVariants
    && range.optInVariants.length >= 2
  ) {
    return dedupeVariantsPreservingOrder(range.optInVariants)
  }

  return null
}

/**
 * Rule 4: Size / capacity lists (`128GB/256GB/512GB`, `S/M/L/XL`, `30ml/50ml`, `1L/2L`).
 */
function detectSizeCapacitySpans(map: FoldedTextMap): VariantSpan[] {
  const spans: VariantSpan[] = []
  const text = map.folded

  const toStorageMb = (num: number, unit: string): number => {
    if (unit === 'tb') return num * 1024 * 1024
    if (unit === 'gb') return num * 1024
    return num
  }

  // 4a. Storage/volume/mass tokens where each token carries a unit: 128GB/256GB/512GB, 30ml/50ml, 1L/2L, 250g/500g/1kg
  const eachUnitRe =
    /\b(\d+(?:\.\d+)?\s*(?:mb|gb|tb|ml|l|g|gr|kg|mg|oz|lb|lbs)(?:\s*[/|,]\s*\d+(?:\.\d+)?\s*(?:mb|gb|tb|ml|l|g|gr|kg|mg|oz|lb|lbs))+)\b/g
  for (const m of text.matchAll(eachUnitRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const parts = orig.raw.split(/\s*[/|,]\s*/).map((p) => p.trim()).filter(Boolean)
    const variants = dedupeVariantsPreservingOrder(parts)
    if (variants.length < 2) continue

    // Guard against single-SKU RAM/Storage specs like "8GB/128GB" or "12GB/256GB".
    const parsedStorage = variants.map((v) => /^(\d+(?:\.\d+)?)\s*(mb|gb|tb)$/i.exec(v))
    if (parsedStorage.length === 2 && parsedStorage[0] && parsedStorage[1]) {
      const a = toStorageMb(Number(parsedStorage[0][1]), parsedStorage[0][2]!.toLowerCase())
      const b = toStorageMb(Number(parsedStorage[1][1]), parsedStorage[1][2]!.toLowerCase())
      if (a <= 32 * 1024 && b >= 64 * 1024 && b / a >= 8) {
        continue
      }
    }

    spans.push({
      rule: 'size_capacity_list',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      variants,
      confidence: variants.length >= 3 ? 0.92 : 0.88,
    })
  }

  // 4b. Trailing shared unit capacity lists: 128/256/512GB, 30/50ml, 250/500g (guards fractions like 1/2L)
  const sharedUnitRe = /\b(\d+(?:\.\d+)?(?:\s*[/|]\s*\d+(?:\.\d+)?)+)\s*(mb|gb|tb|ml|l|g|gr|kg|oz)\b/g
  for (const m of text.matchAll(sharedUnitRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const nums = m[1]!.split(/\s*[/|]\s*/).map((n) => n.trim()).filter(Boolean)
    if (nums.length < 2) continue
    if (nums.length === 2 && COMMON_FRACTIONS.has(`${nums[0]}/${nums[1]}`)) continue
    if (nums.length === 2 && Number(nums[0]) < 10 && m[2] !== 'gb' && m[2] !== 'tb') continue

    const unitMatch = /([a-zA-Z]+)$/.exec(orig.raw.trim())
    const origUnit = unitMatch ? unitMatch[1]! : m[2]!
    const variants = dedupeVariantsPreservingOrder(nums.map((n) => `${n}${origUnit}`))
    if (variants.length < 2) continue

    spans.push({
      rule: 'size_capacity_list',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      variants,
      confidence: variants.length >= 3 ? 0.9 : 0.84,
    })
  }

  // 4c. Apparel size lists: S/M/L/XL, XS / S / M / L, M, L, XL
  const apparelRe =
    /\b((?:xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|4xl|5xl)(?:\s*[/|,]\s*(?:xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|4xl|5xl))+)\b/g
  for (const m of text.matchAll(apparelRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const parts = orig.raw.split(/\s*[/|,]\s*/).map((p) => p.trim().toUpperCase()).filter(Boolean)
    const variants = dedupeVariantsPreservingOrder(parts)
    if (variants.length < 2) continue

    spans.push({
      rule: 'size_capacity_list',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      variants,
      confidence: variants.length >= 3 ? 0.92 : 0.85,
    })
  }

  // 4d. Explicit numeric shoe/garment size lists preceded by "Size" / "Cỡ": Size 38/39/40
  const numberedSizeRe = /\b((?:size|sz|co)\s*[:#-]?\s*)(\d{2}(?:\s*[/|,]\s*\d{2})+)\b/g
  for (const m of text.matchAll(numberedSizeRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const prefixOrig = sliceOriginal(map, m.index, m.index + m[1]!.length).raw.trim()
    const nums = dedupeVariantsPreservingOrder(m[2]!.split(/\s*[/|,]\s*/))
    if (nums.length < 2) continue

    spans.push({
      rule: 'size_capacity_list',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      sharedStem: prefixOrig,
      variants: nums.map((n) => `${prefixOrig} ${n}`),
      confidence: 0.88,
    })
  }

  return spans
}

/**
 * Rule 5: Version pairs (`V1/V2`, `Gen 2/Gen 3`, `WiFi/5G`, `Pro/Max`).
 */
function detectVersionPairSpans(map: FoldedTextMap): VariantSpan[] {
  const spans: VariantSpan[] = []
  const text = map.folded

  // 5a. Explicit V1/V2, v2.0/v3.0, Ver 1/Ver 2, Mk1/Mk2
  const vNumRe =
    /\b((?:v|ver\.?|version|mk)\s*\d+(?:\.\d+)?(?:\s*[/|]\s*(?:v|ver\.?|version|mk)\s*\d+(?:\.\d+)?)+)\b/g
  for (const m of text.matchAll(vNumRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const variants = dedupeVariantsPreservingOrder(orig.raw.split(/\s*[/|]\s*/))
    if (variants.length < 2) continue
    spans.push({
      rule: 'version_pair',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      variants,
      confidence: 0.9,
    })
  }

  // 5b. Generation lists: Gen 2/Gen 3, Gen2/Gen3, 2nd Gen / 3rd Gen, Thế hệ 1 / Thế hệ 2
  const genRe =
    /\b((?:(?:gen|the\s+he)\s*\d+|\d+(?:st|nd|rd|th)\s+gen)(?:\s*[/|]\s*(?:(?:gen|the\s+he)\s*\d+|\d+(?:st|nd|rd|th)\s+gen))+)\b/g
  for (const m of text.matchAll(genRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const variants = dedupeVariantsPreservingOrder(orig.raw.split(/\s*[/|]\s*/))
    if (variants.length < 2) continue
    spans.push({
      rule: 'version_pair',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      variants,
      confidence: 0.9,
    })
  }

  // 5c. Connectivity & edition/tier lists: WiFi/5G, Pro/Max, Standard/Pro/Max, USB-A/USB-C
  const tierToken = '(?:wi-?fi|4g|5g|lte|cellular|gps|wired|wireless|usb-a|usb-c|lightning|bluetooth|global|cn|lite|basic|standard|classic|mini|air|se|plus|pro|max|ultra|deluxe)'
  const tierRe = new RegExp(`\\b(${tierToken}(?:\\s*[/|]\\s*${tierToken})+)\\b`, 'g')
  for (const m of text.matchAll(tierRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const parts = orig.raw.split(/\s*[/|]\s*/).map((s) => s.trim()).filter(Boolean)
    const variants = dedupeVariantsPreservingOrder(parts)
    if (variants.length < 2) continue
    // Ensure every token is genuinely in our tier/connectivity vocabulary.
    if (!variants.every((v) => VERSION_TIER_SET.has(foldVi(v)))) continue
    spans.push({
      rule: 'version_pair',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      variants,
      confidence: 0.87,
    })
  }

  return spans
}

/**
 * Rule 1: Model prefix families (`Model X1/X2/X3`, `Series A/B/C`, `Widget M100/M200`).
 */
function detectModelPrefixFamilySpans(map: FoldedTextMap): VariantSpan[] {
  const spans: VariantSpan[] = []
  const text = map.folded

  // 1a. Explicit family lead keyword + slash-separated model identifiers:
  //     "Model X1/X2/X3", "Series A/B/C", "Model X1/2/3", "Mẫu M1/M2/M3"
  const leadWords = [...FAMILY_LEAD_WORDS].join('|')
  const leadRe = new RegExp(
    `\\b(${leadWords})\\s+([a-z0-9][a-z0-9+-]*(?:\\s*[/|]\\s*[a-z0-9][a-z0-9+-]*)+)(?=$|[\\s,;()\\[\\]])`,
    'g',
  )
  for (const m of text.matchAll(leadRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const stemOrig = sliceOriginal(map, m.index, m.index + m[1]!.length).raw
    const listStartFolded = m.index + m[1]!.length
    const listOrig = sliceOriginal(map, listStartFolded, m.index + m[0].length).raw.trim()
    const rawTokens = listOrig.split(/\s*[/|]\s*/).map((t) => t.trim()).filter(Boolean)
    if (rawTokens.length < 2) continue

    const foldedList = rawTokens.map((t) => foldVi(t)).join('/')
    if (COMMON_SLASH_ABBREVS.has(foldedList)) continue

    // Shorthand expansion: e.g. "Model X1/2/3" -> ["X1", "X2", "X3"].
    const firstAlpha = /^([a-zA-Z]+)\d/.exec(rawTokens[0]!)
    const expanded = rawTokens.map((tok, i) => {
      if (i > 0 && firstAlpha && /^\d+[a-zA-Z+-]*$/.test(tok)) {
        return `${firstAlpha[1]}${tok}`
      }
      return tok
    })

    const dedupedTokens = dedupeVariantsPreservingOrder(expanded)
    if (dedupedTokens.length < 2) continue

    // Do not swallow pure capacity lists like "Series 128GB/256GB" or electrical specs like "Model 12/24V".
    if (dedupedTokens.every((t) => /^\d+(?:\.\d+)?(?:mb|gb|tb|ml|l|g|kg|v|hz|w)$/i.test(t))) continue

    spans.push({
      rule: 'model_prefix_family',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      sharedStem: stemOrig,
      variants: dedupedTokens.map((tok) => `${stemOrig} ${tok}`),
      confidence: dedupedTokens.length >= 3 ? 0.94 : 0.9,
    })
  }

  // 1b. Standalone alphanumeric model code families sharing a letter prefix (without "Model"/"Series"):
  //     "X1/X2/X3", "M100/M200/M300", "K24/K24+"
  const codeFamilyRe =
    /(?<![a-z0-9/])([a-z]{1,5}\d+[a-z0-9+-]*(?:\s*[/|]\s*(?:[a-z]{1,5}\d+[a-z0-9+-]*|\d+[a-z+-]*))+)(?=$|[\s,;()[\]])/g
  for (const m of text.matchAll(codeFamilyRe)) {
    const orig = sliceOriginal(map, m.index, m.index + m[0].length)
    const rawTokens = orig.raw.split(/\s*[/|]\s*/).map((t) => t.trim()).filter(Boolean)
    if (rawTokens.length < 2) continue

    // Leave version tokens (V1/V2, Gen2/Gen3, Mk1/Mk2) to Rule 5 (`version_pair`).
    if (rawTokens.every((t) => /^(?:v|ver|mk|gen)\d+(?:\.\d+)?$/i.test(t))) continue
    // Leave apparel sizes (2XL/3XL) and connectivity (4G/5G) to Rules 4 and 5.
    if (rawTokens.every((t) => APPAREL_SIZE_SET.has(foldVi(t)) || VERSION_TIER_SET.has(foldVi(t)))) continue

    const firstPrefix = /^([a-z]+)/i.exec(rawTokens[0]!)?.[1]?.toLowerCase()
    if (!firstPrefix) continue

    const expanded: string[] = []
    let sameFamily = true
    for (let i = 0; i < rawTokens.length; i += 1) {
      const tok = rawTokens[i]!
      if (i > 0 && /^\d+[a-z+-]*$/i.test(tok)) {
        const origPrefix = /^([a-zA-Z]+)/.exec(rawTokens[0]!)![1]!
        expanded.push(`${origPrefix}${tok}`)
      } else {
        const p = /^([a-z]+)/i.exec(tok)?.[1]?.toLowerCase()
        if (p !== firstPrefix) {
          sameFamily = false
          break
        }
        expanded.push(tok)
      }
    }
    if (!sameFamily) continue

    const variants = dedupeVariantsPreservingOrder(expanded)
    if (variants.length < 2) continue

    spans.push({
      rule: 'model_prefix_family',
      start: orig.start,
      end: orig.end,
      raw: orig.raw,
      variants,
      confidence: variants.length >= 3 ? 0.9 : 0.85,
    })
  }

  return spans
}

interface WordToken {
  raw: string
  folded: string
  start: number
  end: number
}

function tokenizeWords(segment: string, baseOffset: number): WordToken[] {
  const tokens: WordToken[] = []
  const re = /[^\s,;|/()[\]]+/g
  for (const m of segment.matchAll(re)) {
    const raw = m[0]
    tokens.push({
      raw,
      folded: fold(raw),
      start: baseOffset + m.index,
      end: baseOffset + m.index + raw.length,
    })
  }
  return tokens
}

/**
 * Rule 7: Suffix stems — shared leading stem with distinct variant tails (e.g. `Air Mini / Air Pro`,
 * `Widget Air Mini / Air Pro`, `Lamp Home Mini / Home Max / Home Plus`).
 */
function detectSuffixStemSpans(original: string): VariantSpan[] {
  const spans: VariantSpan[] = []
  if (!/[\/|]/.test(original)) return spans

  // Collect raw segments split by `/` or `|` along with their exact UTF-16 offsets.
  const segments: { text: string; start: number; end: number; words: WordToken[] }[] = []
  const sepRe = /\s*[\/|]\s*/g
  let last = 0
  for (const m of original.matchAll(sepRe)) {
    const segText = original.slice(last, m.index)
    segments.push({ text: segText, start: last, end: m.index, words: tokenizeWords(segText, last) })
    last = m.index + m[0].length
  }
  const tailText = original.slice(last)
  segments.push({ text: tailText, start: last, end: original.length, words: tokenizeWords(tailText, last) })

  if (segments.length < 2) return spans

  // Slide over contiguous runs of segments [i .. j] (length >= 2) where segments[i+1..j]
  // share a leading stem S (1..3 words) and segments[i] ends with S + tail_0.
  for (let i = 0; i < segments.length - 1; i += 1) {
    const firstSeg = segments[i]!
    const secondSeg = segments[i + 1]!
    if (firstSeg.words.length < 2 || secondSeg.words.length < 2) continue

    // Try candidate stem lengths from longest (3 words) down to 1 word.
    for (let stemLen = Math.min(3, secondSeg.words.length - 1, firstSeg.words.length - 1); stemLen >= 1; stemLen -= 1) {
      const stemFolded = secondSeg.words.slice(0, stemLen).map((w) => w.folded)
      if (stemFolded.some((w) => !w || STEM_STOPWORDS.has(w) || /^\d+$/.test(w))) continue
      if (stemLen === 1 && FAMILY_LEAD_WORDS.has(stemFolded[0]!)) continue

      // Locate matching stem inside `firstSeg` followed by 1..3 tail words right up to the end of `firstSeg`.
      let firstStemIdx = -1
      for (let pos = firstSeg.words.length - stemLen - 1; pos >= Math.max(0, firstSeg.words.length - stemLen - 3); pos -= 1) {
        let matches = true
        for (let k = 0; k < stemLen; k += 1) {
          if (firstSeg.words[pos + k]?.folded !== stemFolded[k]) {
            matches = false
            break
          }
        }
        if (matches) {
          firstStemIdx = pos
          break
        }
      }
      if (firstStemIdx < 0) continue

      const firstTailWords = firstSeg.words.slice(firstStemIdx + stemLen)
      if (firstTailWords.length < 1 || firstTailWords.length > 3) continue

      // Extend greedily across subsequent segments that start with the exact same stem.
      const matchedVariants: string[] = []
      const seenTails = new Set<string>()
      const firstVariantStart = firstSeg.words[firstStemIdx]!.start
      const firstVariantEnd = firstSeg.words[firstSeg.words.length - 1]!.end
      const firstTailKey = firstTailWords.map((w) => w.folded).join(' ')
      seenTails.add(firstTailKey)
      matchedVariants.push(original.slice(firstVariantStart, firstVariantEnd).trim())

      let lastEnd = firstVariantEnd
      let matchedSegCount = 1

      for (let j = i + 1; j < segments.length; j += 1) {
        const seg = segments[j]!
        if (seg.words.length <= stemLen) break
        let stemMatches = true
        for (let k = 0; k < stemLen; k += 1) {
          if (seg.words[k]?.folded !== stemFolded[k]) {
            stemMatches = false
            break
          }
        }
        if (!stemMatches) break

        // On the final segment of this suffix-stem run (either end of string or next segment starts a new axis,
        // e.g. "Air Mini / Air Pro 128GB/256GB"), cap the tail to match `firstTailWords.length` so trailing
        // independent axes are not swallowed into the suffix-stem span.
        const nextSeg = segments[j + 1]
        const nextContinuesStem = nextSeg !== undefined
          && nextSeg.words.length > stemLen
          && stemFolded.every((w, k) => nextSeg.words[k]?.folded === w)
        const isLastInRun = !nextContinuesStem
        const maxTail = isLastInRun && seg.words.length - stemLen > firstTailWords.length
          ? firstTailWords.length
          : seg.words.length - stemLen
        if (maxTail < 1 || maxTail > 3) break

        const tailWords = seg.words.slice(stemLen, stemLen + maxTail)
        const tailKey = tailWords.map((w) => w.folded).join(' ')
        if (!tailKey || seenTails.has(tailKey)) break

        seenTails.add(tailKey)
        const segStart = seg.words[0]!.start
        const segEnd = seg.words[stemLen + maxTail - 1]!.end
        matchedVariants.push(original.slice(segStart, segEnd).trim())
        lastEnd = segEnd
        matchedSegCount += 1
      }

      if (matchedSegCount >= 2) {
        const sharedStem = original
          .slice(firstSeg.words[firstStemIdx]!.start, firstSeg.words[firstStemIdx + stemLen - 1]!.end)
          .trim()
        const raw = original.slice(firstVariantStart, lastEnd)
        spans.push({
          rule: 'suffix_stem',
          start: firstVariantStart,
          end: lastEnd,
          raw,
          sharedStem,
          variants: dedupeVariantsPreservingOrder(matchedVariants),
          confidence: matchedSegCount >= 3 ? 0.93 : 0.9,
        })
        break
      }
    }
  }

  return spans
}

/**
 * Rule 8: Nested-span deduplication.
 * Keeps longest non-overlapping spans with deterministic confidence/rule/offset tie-breaking,
 * returning winning spans sorted left-to-right alongside the suppressed overlap count.
 */
export function deduplicateSpans(candidates: readonly VariantSpan[]): {
  spans: VariantSpan[]
  dedupedCount: number
} {
  const valid = candidates
    .map((s) => ({
      ...s,
      variants: dedupeVariantsPreservingOrder(s.variants),
    }))
    .filter((s) => s.end > s.start && s.variants.length >= 2)

  if (valid.length <= 1) {
    return { spans: valid, dedupedCount: 0 }
  }

  const ranked = [...valid].sort((a, b) => {
    const lenDiff = (b.end - b.start) - (a.end - a.start)
    if (lenDiff !== 0) return lenDiff
    const confDiff = b.confidence - a.confidence
    if (confDiff !== 0) return confDiff
    const prioDiff = RULE_PRIORITY[b.rule] - RULE_PRIORITY[a.rule]
    if (prioDiff !== 0) return prioDiff
    const startDiff = a.start - b.start
    if (startDiff !== 0) return startDiff
    return a.raw.localeCompare(b.raw)
  })

  const kept: VariantSpan[] = []
  let dedupedCount = 0

  for (const span of ranked) {
    const overlaps = kept.some((existing) => spansOverlap(span.start, span.end, existing.start, existing.end))
    if (overlaps) {
      dedupedCount += 1
      continue
    }
    kept.push(span)
  }

  kept.sort((a, b) => a.start - b.start || a.end - b.end)
  return { spans: kept, dedupedCount }
}

function slugifyVariantToken(text: string): string {
  const cleaned = foldVi(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase()
  return cleaned || 'VAR'
}

function buildProposedChildren(
  originalName: string,
  parentId: string,
  parentCode: string,
  spans: readonly VariantSpan[],
  maxVariants: number,
): ProposedChildVariant[] {
  if (spans.length === 0) return []

  // Build deterministic Cartesian combinations left-to-right across non-overlapping spans.
  type Combo = { chosen: { span: VariantSpan; variant: string }[] }
  let combos: Combo[] = [{ chosen: [] }]

  for (const span of spans) {
    const next: Combo[] = []
    for (const combo of combos) {
      for (const variant of span.variants) {
        if (next.length >= maxVariants) break
        next.push({ chosen: [...combo.chosen, { span, variant }] })
      }
      if (next.length >= maxVariants) break
    }
    combos = next
  }

  const baseCode = (parentCode.trim() || parentId.trim()).replace(/\s+/g, '-')
  const usedCodes = new Set<string>()

  return combos.map(({ chosen }) => {
    // Reconstruct full display name by splicing each span's chosen variant left-to-right.
    let built = ''
    let cursor = 0
    for (const { span, variant } of chosen) {
      built += originalName.slice(cursor, span.start)
      built += variant
      cursor = span.end
    }
    built += originalName.slice(cursor)
    const proposedName = built.replace(/\s+/g, ' ').trim()

    const labelParts = chosen.map(({ span, variant }) => {
      if (span.sharedStem && fold(variant).startsWith(fold(span.sharedStem) + ' ')) {
        return variant
      }
      return variant
    })
    const variantLabel = labelParts.join(' / ')

    const slugParts = chosen.map(({ span, variant }) => {
      // Keep SKU code suffix compact: strip redundant shared stem when present.
      const shortToken = span.sharedStem && fold(variant).startsWith(fold(span.sharedStem) + ' ')
        ? variant.slice(span.sharedStem.length).trim()
        : variant
      return slugifyVariantToken(shortToken)
    })

    const rawCode = `${baseCode}-${slugParts.join('-')}`
    let proposedCode = rawCode
    let suffix = 2
    while (usedCodes.has(proposedCode)) {
      proposedCode = `${rawCode}-${suffix}`
      suffix += 1
    }
    usedCodes.add(proposedCode)

    return {
      variantLabel,
      proposedName,
      proposedCode,
      rule: chosen[0]!.span.rule,
    }
  })
}

/**
 * Inspects a single catalog item against all 8 debundler rules and returns its full
 * disposition, winning non-overlapping spans, proposed child SKUs, and rule attribution.
 */
export function inspectBundledVariant(
  item: DebundleInputItem,
  options: DetectBundledVariantsOptions = {},
): DebundleCandidate {
  const minConfidence = options.minConfidence ?? 0.5
  const maxProposedVariants = options.maxProposedVariants ?? 64
  const rawName = item.name.trim()
  const code = item.code?.trim() ?? ''

  if (!rawName) {
    return {
      id: item.id,
      name: '',
      code,
      disposition: 'no_split',
      shouldSplit: false,
      confidence: 0,
      primaryRule: null,
      rulesApplied: [],
      spans: [],
      dedupedSpanCount: 0,
      proposedVariants: [],
      reason: 'Empty SKU name.',
    }
  }

  if (item.isSet) {
    return {
      id: item.id,
      name: rawName,
      code,
      disposition: 'no_split',
      shouldSplit: false,
      confidence: 0,
      primaryRule: null,
      rulesApplied: [],
      spans: [],
      dedupedSpanCount: 0,
      proposedVariants: [],
      reason: 'Item is already modeled as a BOM/set.',
    }
  }

  const map = foldWithMap(rawName)

  // Rule 2: `+` kit preservation — keep genuine sellable kits intact instead of falsely splitting.
  const kitCheck = detectPlusKit(rawName, map.folded)
  if (kitCheck.isKit) {
    return {
      id: item.id,
      name: rawName,
      code,
      disposition: 'preserve_kit',
      shouldSplit: false,
      confidence: 0.92,
      primaryRule: 'plus_kit_preservation',
      rulesApplied: ['plus_kit_preservation'],
      spans: [],
      dedupedSpanCount: 0,
      proposedVariants: [],
      kitComponents: kitCheck.components,
      reason: `Preserved as a sellable '+' kit (${kitCheck.components.join(' + ')}) instead of splitting into independent variants.`,
    }
  }

  // Rule 6: Scan physical/electrical/ratio/fraction specs first to guard against false splits
  // and emit opted-in numeric variant spans when explicitly allowed.
  const numericSpecs = scanProtectedNumericSpecs(map)
  const blockedSpecRanges: ProtectedRange[] = []
  const optedInNumericSpans: VariantSpan[] = []

  for (const spec of numericSpecs) {
    const optedVariants = isProtectedRangeOptedIn(spec, options)
    if (optedVariants && optedVariants.length >= 2) {
      optedInNumericSpans.push({
        rule: 'numeric_opt_in',
        start: spec.start,
        end: spec.end,
        raw: spec.raw,
        variants: optedVariants,
        confidence: 0.85,
      })
    } else {
      blockedSpecRanges.push(spec)
    }
  }

  // Gather candidate spans from Rules 1, 4, 5, 6 (opted-in), and 7.
  const rawCandidates: VariantSpan[] = [
    ...detectModelPrefixFamilySpans(map),
    ...detectSizeCapacitySpans(map),
    ...detectVersionPairSpans(map),
    ...detectSuffixStemSpans(rawName),
    ...optedInNumericSpans,
  ]

  // Filter out any candidate span overlapping a protected (non-opted-in) physical/electrical spec.
  let blockedByNumericSpec = false
  const specFiltered = rawCandidates.filter((span) => {
    if (span.rule === 'numeric_opt_in') return true
    const hitsSpec = blockedSpecRanges.some((r) => spansOverlap(span.start, span.end, r.start, r.end))
    if (hitsSpec) blockedByNumericSpec = true
    return !hitsSpec
  })

  // Rule 3: Accessory exclusion — drop spans appearing inside compatibility clauses ("Case for X1/X2/X3", "Ốp dùng cho A/B/C").
  const compatStart = findAccessoryCompatStart(map)
  let excludedByAccessory = false
  const compatFiltered = specFiltered.filter((span) => {
    if (compatStart !== null && span.start >= compatStart) {
      excludedByAccessory = true
      return false
    }
    return true
  })
  if (compatStart !== null && !excludedByAccessory) {
    const compatTailFolded = fold(rawName.slice(compatStart))
    if (/[a-z0-9][a-z0-9+-]*\s*[/|]\s*[a-z0-9][a-z0-9+-]*/.test(compatTailFolded)) {
      excludedByAccessory = true
    }
  }

  // Rule 8: Nested-span deduplication (longest non-overlapping spans, deterministic stable order).
  const { spans: winningSpans, dedupedCount } = deduplicateSpans(compatFiltered)

  if (winningSpans.length === 0) {
    if (excludedByAccessory) {
      return {
        id: item.id,
        name: rawName,
        code,
        disposition: 'exclude_accessory',
        shouldSplit: false,
        confidence: 0.9,
        primaryRule: 'accessory_exclusion',
        rulesApplied: ['accessory_exclusion'],
        spans: [],
        dedupedSpanCount: dedupedCount,
        proposedVariants: [],
        reason: 'Excluded accessory compatibility list from variant splitting.',
      }
    }

    if (blockedSpecRanges.length > 0 || blockedByNumericSpec) {
      return {
        id: item.id,
        name: rawName,
        code,
        disposition: 'skip_physical_spec',
        shouldSplit: false,
        confidence: 0.85,
        primaryRule: 'numeric_opt_in',
        rulesApplied: ['numeric_opt_in'],
        spans: [],
        dedupedSpanCount: dedupedCount,
        proposedVariants: [],
        reason: `Protected physical/electrical numeric specification (${blockedSpecRanges.map((r) => r.raw).join(', ')}); opt-in required to split.`,
      }
    }

    return {
      id: item.id,
      name: rawName,
      code,
      disposition: 'no_split',
      shouldSplit: false,
      confidence: 0,
      primaryRule: null,
      rulesApplied: [],
      spans: [],
      dedupedSpanCount: 0,
      proposedVariants: [],
      reason: 'No bundled variant spans detected.',
    }
  }

  // Combined confidence across independent non-overlapping spans.
  const combined = winningSpans.length === 1
    ? winningSpans[0]!.confidence
    : Math.round(
        (1 - winningSpans.reduce((acc, s) => acc * (1 - Math.min(0.95, s.confidence)), 1)) * 100,
      ) / 100

  if (combined < minConfidence) {
    return {
      id: item.id,
      name: rawName,
      code,
      disposition: 'no_split',
      shouldSplit: false,
      confidence: combined,
      primaryRule: null,
      rulesApplied: [],
      spans: [],
      dedupedSpanCount: dedupedCount,
      proposedVariants: [],
      reason: `Candidate confidence (${combined}) below threshold (${minConfidence}).`,
    }
  }

  const proposedVariants = buildProposedChildren(rawName, item.id, code, winningSpans, maxProposedVariants)

  const rulesOrdered: DebundleRuleId[] = []
  for (const s of winningSpans) {
    if (!rulesOrdered.includes(s.rule)) rulesOrdered.push(s.rule)
  }
  if (excludedByAccessory) rulesOrdered.push('accessory_exclusion')
  if (blockedSpecRanges.length > 0) rulesOrdered.push('numeric_opt_in')
  if (dedupedCount > 0) rulesOrdered.push('nested_span_dedup')

  const primarySpan = [...winningSpans].sort(
    (a, b) =>
      b.confidence - a.confidence
      || RULE_PRIORITY[b.rule] - RULE_PRIORITY[a.rule]
      || a.start - b.start,
  )[0]!

  return {
    id: item.id,
    name: rawName,
    code,
    disposition: 'split_variants',
    shouldSplit: true,
    confidence: combined,
    primaryRule: primarySpan.rule,
    rulesApplied: rulesOrdered,
    spans: winningSpans,
    dedupedSpanCount: dedupedCount,
    proposedVariants,
    reason: `Detected ${proposedVariants.length} variants via ${rulesOrdered.join(', ')}.`,
  }
}

/**
 * Scans a catalog of items and returns deterministic bundled-variant detections sorted by
 * confidence descending, then stable ID ascending.
 *
 * By default returns only actionable `split_variants` items; pass `{ includeGuarded: true }`
 * to also return items preserved as kits, excluded as accessories, or skipped as physical specs.
 */
export function detectBundledVariants(
  items: readonly DebundleInputItem[],
  options: DetectBundledVariantsOptions = {},
): DebundleCandidate[] {
  const includeGuarded = options.includeGuarded === true
  const out: DebundleCandidate[] = []

  for (const item of items) {
    const candidate = inspectBundledVariant(item, options)
    if (candidate.shouldSplit || (includeGuarded && candidate.disposition !== 'no_split')) {
      out.push(candidate)
    }
  }

  return out.sort((a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id))
}
