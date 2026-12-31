// origin: siso build (row 48: guard against type-conversion data loss when changing custom field types).
// Pure conversion engine: previews exactly how many values convert cleanly vs are lost before a type change applies.
import { parseDate, parseNumber } from './import-engine.ts'

export type CustomFieldType = 'text' | 'number' | 'money' | 'date' | 'bool' | 'email' | 'phone' | 'url' | 'select'

export interface CustomFieldDef {
  id: string
  label: string
  type: CustomFieldType
  required?: boolean
  options?: string[]
  /** For `money`, scale factor when converting from decimal strings to whole minor units (default 1). */
  minorScale?: number
}

export type FieldValue = string | number | boolean | null | undefined

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_RE = /^[+]?[\d\s().-]{6,20}$/

function isSafeUrl(raw: string): boolean {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')
  } catch {
    return false
  }
}

/** Convert one value to `target`. Returns `{ ok: true, value }` or `{ ok: false }` when the value would be lost. */
export function convertFieldValue(
  raw: FieldValue,
  target: CustomFieldType,
  opts: { options?: readonly string[]; minorScale?: number } = {},
): { ok: true; value: string | number | boolean | null } | { ok: false; raw: FieldValue } {
  if (raw == null || raw === '') return { ok: true, value: null }
  const text = String(raw).trim()
  if (!text) return { ok: true, value: null }

  switch (target) {
    case 'text':
      return { ok: true, value: text }
    case 'number': {
      const n = typeof raw === 'number' ? raw : parseNumber(text)
      return n != null && Number.isFinite(n) ? { ok: true, value: n } : { ok: false, raw }
    }
    case 'money': {
      const n = typeof raw === 'number' ? raw : parseNumber(text)
      if (n == null || !Number.isFinite(n)) return { ok: false, raw }
      const scale = opts.minorScale ?? 1
      const minor = Math.round(n * scale)
      return Number.isSafeInteger(minor) ? { ok: true, value: minor } : { ok: false, raw }
    }
    case 'date': {
      const d = parseDate(text, { allowExcelSerial: false })
      return d ? { ok: true, value: d } : { ok: false, raw }
    }
    case 'bool': {
      if (typeof raw === 'boolean') return { ok: true, value: raw }
      const low = text.toLowerCase()
      if (['true', 'yes', 'y', '1', 'có', 'co'].includes(low)) return { ok: true, value: true }
      if (['false', 'no', 'n', '0', 'không', 'khong'].includes(low)) return { ok: true, value: false }
      return { ok: false, raw }
    }
    case 'email':
      return EMAIL_RE.test(text) ? { ok: true, value: text.toLowerCase() } : { ok: false, raw }
    case 'phone': {
      if (!PHONE_RE.test(text)) return { ok: false, raw }
      const digits = text.replace(/\D/g, '')
      return digits.length >= 6 && digits.length <= 15 ? { ok: true, value: text } : { ok: false, raw }
    }
    case 'url':
      return isSafeUrl(text) ? { ok: true, value: /^https?:\/\//i.test(text) ? text : `https://${text}` } : { ok: false, raw }
    case 'select': {
      const optsList = opts.options ?? []
      if (!optsList.length) return { ok: false, raw }
      const hit = optsList.find((o) => o.toLowerCase() === text.toLowerCase())
      return hit ? { ok: true, value: hit } : { ok: false, raw }
    }
  }
}

export interface TypeChangePreview {
  total: number
  empty: number
  converted: number
  lost: number
  samplesLost: string[]
  values: Array<string | number | boolean | null>
}

/** Preview changing a custom field's type across all existing values. Never silently discards data. */
export function previewTypeChange(
  values: readonly FieldValue[],
  target: CustomFieldType,
  opts: { options?: readonly string[]; minorScale?: number } = {},
): TypeChangePreview {
  let empty = 0
  let converted = 0
  let lost = 0
  const samplesLost: string[] = []
  const next: Array<string | number | boolean | null> = []

  for (const v of values) {
    if (v == null || String(v).trim() === '') {
      empty++
      next.push(null)
      continue
    }
    const res = convertFieldValue(v, target, opts)
    if (res.ok) {
      converted++
      next.push(res.value)
    } else {
      lost++
      if (samplesLost.length < 5) samplesLost.push(String(v))
      next.push(null)
    }
  }

  return { total: values.length, empty, converted, lost, samplesLost, values: next }
}
