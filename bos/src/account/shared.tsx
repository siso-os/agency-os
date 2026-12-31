// origin: siso build. Shared helpers for the account parts (money with optional currency override, dates, drawn service marks,
// inline save status, and clipboard helper).
import type { ReactNode } from 'react'
import { Check, CircleAlert, LoaderCircle, RotateCcw } from 'lucide-react'
import { formatMoney, formatVnDate, getLocale, intlLocale } from '@siso-blocks/ui'
import { hueOf } from '../art/face.tsx'
import { useBosT } from './say.ts'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Format whole minor units in an explicit currency when given, else the kit's configured region currency. */
export function formatAcctMoney(minor: number | null | undefined, currency?: string, digits = 0): string {
  if (minor == null || !Number.isFinite(minor)) return '—'
  if (!currency || currency.toUpperCase() === 'VND') return formatMoney(minor)
  const locale = intlLocale(getLocale())
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(minor / 10 ** digits)
  } catch {
    return `${formatMoney(minor)} ${currency}`
  }
}

/** ISO yyyy-mm-dd or timestamp formatted in the page's language. */
export function formatAcctDate(value: string | null | undefined): string {
  if (!value) return '—'
  return formatVnDate(value)
}

/** Short label for how many days from now (signed integer) or a formatted date. */
export function formatDaysShort(days: number): string {
  return new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits: 0 }).format(Math.abs(days))
}

/** First 1–2 letters of a service or business name for a drawn mark. */
export function markLetters(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  if (words.length === 1) return words[0]!.slice(0, 2).toLocaleUpperCase('vi')
  return `${words[0]!.charAt(0)}${words[1]!.charAt(0)}`.toLocaleUpperCase('vi')
}

/** Drawn letter mark used whenever a service or business does not pass its own logo node. */
export function ServiceMark({ name, mark, size = 40, className }: { name: string; mark?: ReactNode; size?: number; className?: string }) {
  if (mark) {
    return (
      <span className={['bos-acct-mark', className].filter(Boolean).join(' ')} style={{ inlineSize: size, blockSize: size }} data-custom="" aria-hidden="true">
        {mark}
      </span>
    )
  }
  return (
    <span
      className={['bos-acct-mark', className].filter(Boolean).join(' ')}
      style={{ inlineSize: size, blockSize: size, fontSize: Math.round(size * 0.38), ['--acct-h' as string]: hueOf(name) }}
      aria-hidden="true"
    >
      {markLetters(name)}
    </span>
  )
}

/** Quiet inline save indicator shown beside each autosaving setting. */
export function SaveStatusMark({ state, error, onRetry }: { state?: SaveState; error?: string; onRetry?: () => void }) {
  const t = useBosT()
  if (!state || state === 'idle') return null
  if (state === 'saving') {
    return (
      <span className="bos-acct-save" data-state="saving" role="status" aria-live="polite">
        <LoaderCircle className="bos-acct-spin" size={14} aria-hidden="true" />
        <span>{t('acctSet.saving')}</span>
      </span>
    )
  }
  if (state === 'saved') {
    return (
      <span className="bos-acct-save" data-state="saved" role="status" aria-live="polite">
        <Check size={14} aria-hidden="true" />
        <span>{t('acctSet.saved')}</span>
      </span>
    )
  }
  return (
    <span className="bos-acct-save" data-state="error" role="alert">
      <CircleAlert size={14} aria-hidden="true" />
      <span>{error ?? t('acctSet.saveError')}</span>
      {onRetry ? (
        <button type="button" className="bos-acct-save-retry" onClick={onRetry}>
          <RotateCcw size={12} aria-hidden="true" />
          <span>{t('acctSet.retry')}</span>
        </button>
      ) : null}
    </span>
  )
}

/** Normalize undefined and null to the same empty sentinel when comparing settings objects. */
export function settingsEqual(a: unknown, b: unknown): boolean {
  const na = a === undefined ? null : a
  const nb = b === undefined ? null : b
  if (Object.is(na, nb)) return true
  if (Array.isArray(na) && Array.isArray(nb)) {
    return na.length === nb.length && na.every((item, i) => settingsEqual(item, nb[i]))
  }
  return false
}

/** Return keys whose values actually changed, treating missing keys, undefined, and null as equal. */
export function changedSettingKeys(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  const changed: string[] = []
  for (const key of keys) {
    if (!settingsEqual(before[key], after[key])) changed.push(key)
  }
  return changed
}

/** Build a minimal patch object containing only genuinely changed keys. */
export function settingsPatchOf(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  for (const key of changedSettingKeys(before, after)) {
    patch[key] = after[key] === undefined ? null : after[key]
  }
  return patch
}

const SECRET_KEY_RE = /^(password|passwd|pwd|secret|token|ciphertext|credential|private_?key|api_?key|access_?key|client_?secret)$|(_(password|passwd|secret|token|ciphertext|private_key|api_key|access_key|client_secret)|(Password|Secret|Token|Ciphertext|PrivateKey|ApiKey|AccessKey|ClientSecret))$/

/** Return any credential-shaped keys that must not be saved inside ordinary settings payloads. */
export function findSecretKeys(payload: Record<string, unknown>): string[] {
  const bad: string[] = []
  for (const key of Object.keys(payload)) {
    if (SECRET_KEY_RE.test(key)) bad.push(key)
  }
  return bad
}

/** Merge user-entered entries with a locked floor (upper-cased, trimmed, deduplicated, sorted) so members can widen, never narrow. */
export function mergeLockedFloor(userList: readonly string[], lockedFloor: readonly string[]): string[] {
  const out = new Set<string>()
  for (const entry of lockedFloor) {
    const norm = entry.trim().toUpperCase()
    if (norm) out.add(norm)
  }
  for (const entry of userList) {
    const norm = entry.trim().toUpperCase()
    if (norm) out.add(norm)
  }
  return [...out].sort()
}

/** Validate a Vietnamese tax ID (10-digit MST or 13-digit branch MST) using its mod-11 check digit. */
export function validateVnTaxId(raw: string): { valid: boolean; formatted: string; reason?: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { valid: false, formatted: '', reason: 'empty' }
  const digits = trimmed.replace(/[\s-]/g, '')
  if (!/^\d{10}(\d{3})?$/.test(digits)) {
    return { valid: false, formatted: trimmed, reason: 'format' }
  }
  const weights = [31, 29, 23, 19, 17, 13, 7, 5, 3]
  let sum = 0
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * weights[i]!
  }
  const expected = 10 - (sum % 11)
  if (expected >= 10 || Number(digits[9]) !== expected) {
    return { valid: false, formatted: trimmed, reason: 'checksum' }
  }
  const formatted = digits.length === 13 ? `${digits.slice(0, 10)}-${digits.slice(10)}` : digits
  return { valid: true, formatted }
}

/** Copy text safely; resolves true if clipboard accepted it, false otherwise (never throws in restricted environments). */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // ignore clipboard permission errors
  }
  return false
}
