// origin: siso build. Canonical Vietnamese and multilingual diacritic folding and search tokenization. Pure, zero React/DOM deps.
const COMBINING_MARKS = /[\u0300-\u036f]|\p{M}/gu
const TONES = /[\u0300\u0301\u0303\u0309\u0323]/g
const TOKEN_RE = /[\p{L}\p{N}]+/gu

/**
 * Strips combining diacritics (after NFC -> NFD normalization) and folds Vietnamese đ/Đ to d/D
 * while preserving letter case and spacing.
 */
export function stripDiacritics(text: string): string {
  return text
    .normalize('NFC')
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
}

/** The letters without their tone (huyền, sắc, ngã, hỏi, nặng). The hat, the horn and đ stay, for a printer that has those and not the tone. */
export const withoutTone = (text: string): string => text.normalize('NFD').replace(TONES, '').normalize('NFC')

/** One Vietnamese word may be written two ways, "huỷ" and "hủy", "khoá" and "khóa": the mark on the first vowel or on the last. Both are read as one. */
export const oneTone = (word: string) => (word === fold(word) ? word : word.normalize('NFD').replace(/(o)([\u0300\u0301\u0303\u0309\u0323])([ae])$|(u)([\u0300\u0301\u0303\u0309\u0323])(y)$/u, (_all, o, a, e, u, b, y) => (o ? o + e + a : u + y + b)).normalize('NFC'))

/** Lowercased diacritic-folded text preserving whitespace (for character-aligned search & matchers). */
export const fold = (text: string): string => stripDiacritics(text).toLowerCase()

/**
 * Canonical Vietnamese diacritic folder: NFC/NFD normalization, combining mark removal,
 * đ/Đ -> d folding, lowercasing, and whitespace collapsing.
 */
export function foldVi(text: string): string {
  return stripDiacritics(text).toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Produces deduplicated search tokens containing both tone-stripped and original NFC lowercased forms,
 * preserving short 1-2 character monosyllables (e.g. "áo", "ly", "đá").
 */
export function vietnameseKeys(text: string): string[] {
  if (!text) return []
  const matches = text.normalize('NFC').toLowerCase().match(TOKEN_RE)
  if (!matches) return []
  const out = new Set<string>()
  for (const token of matches) {
    const folded = fold(token)
    if (folded) out.add(folded)
    out.add(token)
  }
  return [...out]
}
