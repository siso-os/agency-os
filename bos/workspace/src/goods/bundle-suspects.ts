// origin: siso build. Bundled-SKU suspect detector for unit catalogs.
// Extends beyond split.ts's colour-only hints to catch multi-packs, combos, kits, gift sets,
// "2x" / "6-pack" multipliers, and compound "A + B" SKUs mixed into single-unit catalogs.
import { fold } from '../base/fold.ts'
import type { Thing } from './list.ts'

export type BundleSignalKind =
  | 'explicit_keyword'
  | 'quantity_multiplier'
  | 'compound_items'
  | 'gift_or_bonus'
  | 'multi_variant_in_unit'

export type BundleKind = 'multipack' | 'combo_kit' | 'gift_bonus' | 'mixed_variants'

export type SplitStrategy =
  | 'extract_unit_and_pack_recipe'
  | 'split_into_components_and_set'
  | 'separate_primary_and_bonus'
  | 'split_variant_axis'

export interface BundleSignal {
  kind: BundleSignalKind
  matched: string
  weight: number
}

export interface BundleSplitSuggestion {
  strategy: SplitStrategy
  packCount?: number
  proposedBaseName?: string
  proposedComponents?: string[]
  summary: string
}

export interface BundleSuspect {
  id: string
  name: string
  code: string
  /** Deterministic confidence score in [0, 1]. */
  confidence: number
  band: 'high' | 'medium' | 'low'
  suggestedKind: BundleKind
  signals: BundleSignal[]
  splitSuggestion: BundleSplitSuggestion
}

export interface CatalogCandidate {
  id: string
  name: string
  code?: string
  words?: string
  /** Already modelled as a BOM/set/bundle in Agency OS (`row.make?.as === 'set'`). */
  isSet?: boolean
}

export interface DetectBundleOptions {
  /** Minimum confidence threshold to emit a suspect (default: 0.45). */
  minConfidence?: number
  /** Also scan product descriptions (`words`), at reduced weight (default: true). */
  includeWords?: boolean
}

// Explicit bundle / combo / kit / set keywords (English & Vietnamese folded ASCII).
const KEYWORD_RE =
  /\b(bundle|combo|starter\s+kit|travel\s+kit|care\s+kit|repair\s+kit|cleaning\s+kit|gift\s+set|gift\s+box|value\s+pack|twin\s+pack|triple\s+pack|family\s+pack|multi[- ]?pack|variety\s+pack|assorted\s+pack|duo\s+pack|trio\s+pack|bo\s+san\s+pham|hop\s+qua|set\s+qua)\b/i

const GENERIC_KIT_SET_RE = /\b(kit|duo|trio|set\s+of\s+\d+|bo\s+\d+|set\s+\d+)\b/i

// Gift / bonus / BOGO indicators.
const BONUS_RE = /\b(bogo|buy\s+\d+\s+get\s+\d+|with\s+free|free\s+gift|bonus\s+pack|tang\s+kem|qua\s+tang|mua\s+\d+\s+tang\s+\d+|kem\s+theo)\b/i

// Quantity multipliers: "2x Coffee", "Coffee x3", "6-pack", "pack of 6", "6pk", "lốc 6", "thùng 24", "hộp 12".
// Deliberately avoids dimensions like "20x30cm" or "4x4" by requiring space/word boundaries and rejecting dimension units.
const PREFIX_MULT_RE = /(?:^|[\s([\-/])(\d{1,3})\s*[x×](?=\s+[a-z])/i
const SUFFIX_MULT_RE = /(?:^|\s)[x×]\s*(\d{1,3})(?=$|[\s)\],;])/i
const PACK_WORD_AFTER_RE = /\b(\d{1,3})[\s-]*(pack|pk|pcs|pieces|units|bottles|cans|boxes|rolls|pairs|chai|lon|hop|cai|chiec|goi|tui)\b/i
const PACK_WORD_BEFORE_RE = /\b(pack\s+of|set\s+of|box\s+of|case\s+of|lot\s+of|bundle\s+of|loc|thung|hop|vi|bo|set)\s+(\d{1,3})\b/i
const NAMED_COUNT_RE = /\b(twin\s+pack|pair\s+of|duo|trio|dozen)\b/i

// Compound "Item A + Item B" or "Item A & Item B" (ignoring brand/spec fragments like "100% + 50%").
const COMPOUND_PLUS_RE = /([a-z][a-z0-9\s-]{2,40}?)\s*\+\s*([a-z][a-z0-9\s-]{2,40})/i
const COMPOUND_AND_RE = /^([a-z][a-z0-9\s-]{3,35}?)\s+(?:&|and|va)\s+([a-z][a-z0-9\s-]{3,35}?)(?:\s+(?:set|kit|combo|bundle|pack|duo))?$/i

// Multi-size or multi-volume packed into one unit SKU (beyond split.ts's colour-only regex).
const MULTI_SIZE_RE = /\b(?:xs|s|m|l|xl|xxl)\s*[/,+&]\s*(?:xs|s|m|l|xl|xxl)\b/i
const MULTI_VOLUME_RE = /\b\d+(?:\.\d+)?\s*(?:ml|l|g|kg|oz|cm|mm)\s*[/+&]\s*\d+(?:\.\d+)?\s*(?:ml|l|g|kg|oz|cm|mm)\b/i

// Exclude technical dimension or hardware ratios (e.g. "20x30cm", "16x9", "4x4").
const DIMENSION_GUARD_RE = /\b\d+\s*[x×]\s*\d+\s*(?:mm|cm|m|in|inch|px|ft)?\b/i

function namedCountOf(word: string): number | undefined {
  const lower = word.toLowerCase()
  if (lower.includes('twin') || lower.includes('pair') || lower === 'duo') return 2
  if (lower === 'trio') return 3
  if (lower === 'dozen') return 12
  return undefined
}

function parsePackCount(foldedName: string): { count: number; matched: string } | undefined {
  const before = PACK_WORD_BEFORE_RE.exec(foldedName)
  if (before?.[2]) {
    const n = Number(before[2])
    if (n >= 2 && n <= 500) return { count: n, matched: before[0].trim() }
  }

  const after = PACK_WORD_AFTER_RE.exec(foldedName)
  if (after?.[1]) {
    const n = Number(after[1])
    if (n >= 2 && n <= 500) return { count: n, matched: after[0].trim() }
  }

  if (!DIMENSION_GUARD_RE.test(foldedName)) {
    const pre = PREFIX_MULT_RE.exec(foldedName)
    if (pre?.[1]) {
      const n = Number(pre[1])
      if (n >= 2 && n <= 100) return { count: n, matched: `${n}x` }
    }
    const suf = SUFFIX_MULT_RE.exec(foldedName)
    if (suf?.[1]) {
      const n = Number(suf[1])
      if (n >= 2 && n <= 100) return { count: n, matched: `x${n}` }
    }
  }

  const named = NAMED_COUNT_RE.exec(foldedName)
  if (named?.[1]) {
    const count = namedCountOf(named[1])
    if (count) return { count, matched: named[1] }
  }

  return undefined
}

function cleanBaseName(original: string): string {
  return original
    .replace(/\(\s*(?:\d+\s*[-]?(?:pack|pk|pcs|pieces|set)|pack\s+of\s+\d+|bundle|combo|set|kit|x\d+|\d+x)\s*\)/gi, ' ')
    .replace(/\b(?:\d+\s*[x×]|[x×]\s*\d+|\d+[\s-]*(?:pack|pk|pcs|pieces|units)|(?:pack|set|box|case|lot)\s+of\s+\d+|bundle|combo|value\s+pack|twin\s+pack|multi[- ]?pack|lốc\s+\d+|thùng\s+\d+|hộp\s+\d+)\b/giu, ' ')
    .replace(/\s*[-–—:,/]\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractComponents(original: string): string[] | undefined {
  if (original.includes('+')) {
    const parts = original
      .replace(/^(?:combo|bundle|set|kit|bộ)\s*[:\-–]?\s*/iu, '')
      .split(/\s*\+\s*/)
      .map((p) => p.replace(/\s*\((?:free|gift|bonus|tặng)\)\s*$/iu, '').trim())
      .filter((p) => p.length >= 2)
    if (parts.length >= 2) return parts
  }
  const amp = COMPOUND_AND_RE.exec(fold(original))
  if (amp?.[1] && amp?.[2]) {
    // Re-split on original casing using the same separator.
    const parts = original
      .replace(/\s+(?:set|kit|combo|bundle|pack|duo)\s*$/iu, '')
      .split(/\s+(?:&|and|và)\s+/iu)
      .map((p) => p.trim())
      .filter((p) => p.length >= 2)
    if (parts.length >= 2) return parts
  }
  return undefined
}

function normalizeCandidate(item: Thing | CatalogCandidate): CatalogCandidate {
  if ('row' in item) {
    return {
      id: item.id,
      name: item.name,
      code: item.code,
      words: item.words,
      isSet: item.row.make?.as === 'set',
    }
  }
  return item
}

/** Inspect one catalog item and return a structured bundle suspect if signals cross `minConfidence`. */
export function inspectBundleSuspect(
  item: Thing | CatalogCandidate,
  opts: DetectBundleOptions = {},
): BundleSuspect | null {
  const candidate = normalizeCandidate(item)
  if (candidate.isSet) return null
  const minConfidence = opts.minConfidence ?? 0.45
  const includeWords = opts.includeWords ?? true

  const rawName = candidate.name.trim()
  if (!rawName) return null
  const foldedName = fold(rawName)
  const foldedWords = includeWords && candidate.words ? fold(candidate.words) : ''

  const signals: BundleSignal[] = []
  let packCount: number | undefined

  const kw = KEYWORD_RE.exec(foldedName)
  if (kw?.[1]) {
    signals.push({ kind: 'explicit_keyword', matched: kw[1], weight: 0.6 })
  } else {
    const gen = GENERIC_KIT_SET_RE.exec(foldedName)
    if (gen?.[1]) {
      signals.push({ kind: 'explicit_keyword', matched: gen[1], weight: 0.5 })
    }
  }

  const mult = parsePackCount(foldedName)
  if (mult) {
    packCount = mult.count
    signals.push({ kind: 'quantity_multiplier', matched: mult.matched, weight: 0.6 })
  }

  const bonus = BONUS_RE.exec(foldedName)
  if (bonus?.[1]) {
    signals.push({ kind: 'gift_or_bonus', matched: bonus[1], weight: 0.55 })
  }

  const compoundPlus = COMPOUND_PLUS_RE.exec(foldedName)
  const compoundAnd = !compoundPlus ? COMPOUND_AND_RE.exec(foldedName) : null
  if (compoundPlus) {
    signals.push({ kind: 'compound_items', matched: `${compoundPlus[1]!.trim()} + ${compoundPlus[2]!.trim()}`, weight: 0.55 })
  } else if (compoundAnd && (kw || bonus || mult)) {
    signals.push({ kind: 'compound_items', matched: `${compoundAnd[1]!.trim()} & ${compoundAnd[2]!.trim()}`, weight: 0.35 })
  }

  const multiSize = MULTI_SIZE_RE.exec(foldedName) ?? MULTI_VOLUME_RE.exec(foldedName)
  if (multiSize?.[0]) {
    signals.push({ kind: 'multi_variant_in_unit', matched: multiSize[0], weight: 0.5 })
  }

  // Secondary description check (lower weight so marketing copy alone does not dominate).
  if (foldedWords && signals.length === 0) {
    const descKw = KEYWORD_RE.exec(foldedWords) ?? BONUS_RE.exec(foldedWords)
    const descMult = parsePackCount(foldedWords)
    if (descKw?.[1] && descMult) {
      packCount = descMult.count
      signals.push({ kind: 'explicit_keyword', matched: `desc:${descKw[1]}`, weight: 0.3 })
      signals.push({ kind: 'quantity_multiplier', matched: `desc:${descMult.matched}`, weight: 0.25 })
    }
  }

  if (signals.length === 0) return null

  // Combine independent signal weights with diminishing returns: 1 - Π(1 - w_i).
  const combined = 1 - signals.reduce((acc, s) => acc * (1 - Math.min(0.95, s.weight)), 1)
  const confidence = Math.round(combined * 100) / 100
  if (confidence < minConfidence) return null

  const band: BundleSuspect['band'] = confidence >= 0.8 ? 'high' : confidence >= 0.6 ? 'medium' : 'low'
  const kinds = new Set(signals.map((s) => s.kind))
  const components = extractComponents(rawName)
  const baseName = cleanBaseName(rawName)

  let suggestedKind: BundleKind
  let splitSuggestion: BundleSplitSuggestion

  if (kinds.has('gift_or_bonus')) {
    suggestedKind = 'gift_bonus'
    splitSuggestion = {
      strategy: 'separate_primary_and_bonus',
      ...(components ? { proposedComponents: components } : {}),
      ...(baseName && baseName !== rawName ? { proposedBaseName: baseName } : {}),
      summary: components
        ? `Split primary SKU and bonus item (${components.join(' + ')}) and model the offer as a set or promo.`
        : `Separate the free/bonus item from "${rawName}" so unit stock and margin stay accurate.`,
    }
  } else if (kinds.has('compound_items') || (kinds.has('explicit_keyword') && !packCount)) {
    suggestedKind = 'combo_kit'
    splitSuggestion = {
      strategy: 'split_into_components_and_set',
      ...(components ? { proposedComponents: components } : {}),
      summary: components
        ? `Create ${components.length} unit SKUs (${components.join(', ')}) and convert "${rawName}" into a set recipe.`
        : `Convert "${rawName}" into a set/recipe backed by its underlying unit SKUs.`,
    }
  } else if (kinds.has('multi_variant_in_unit') && !packCount) {
    suggestedKind = 'mixed_variants'
    splitSuggestion = {
      strategy: 'split_variant_axis',
      ...(baseName && baseName !== rawName ? { proposedBaseName: baseName } : {}),
      summary: `Split "${rawName}" along its size/volume variant axis into individual unit SKUs.`,
    }
  } else {
    suggestedKind = 'multipack'
    splitSuggestion = {
      strategy: 'extract_unit_and_pack_recipe',
      ...(packCount ? { packCount } : {}),
      ...(baseName && baseName !== rawName ? { proposedBaseName: baseName } : {}),
      summary: packCount
        ? `Track single unit "${baseName || rawName}" in stock and define "${rawName}" as a ${packCount}x pack set.`
        : `Extract the single unit SKU from "${rawName}" and represent the multi-pack as a set recipe.`,
    }
  }

  return {
    id: candidate.id,
    name: rawName,
    code: candidate.code ?? '',
    confidence,
    band,
    suggestedKind,
    signals,
    splitSuggestion,
  }
}

/** Scan a product catalog and return suspected bundled/multi-pack SKUs sorted by confidence descending. */
export function detectBundleSuspects(
  items: readonly (Thing | CatalogCandidate)[],
  opts: DetectBundleOptions = {},
): BundleSuspect[] {
  const suspects: BundleSuspect[] = []
  for (const item of items) {
    const found = inspectBundleSuspect(item, opts)
    if (found) suspects.push(found)
  }
  return suspects.sort((a, b) => b.confidence - a.confidence || a.name.localeCompare(b.name))
}
