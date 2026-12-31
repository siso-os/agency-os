// origin: siso build. Shared tiny primitives for the together parts (actor badge, relative/clock formatting, date math).
import type { ReactNode } from 'react'
import { Bot, Cog } from 'lucide-react'
import { formatVnDate, getLocale, intlLocale } from '@siso-blocks/ui'
import { Face } from '../art/index.ts'

export type TogetherActorKind = 'person' | 'agent' | 'system'

export interface TogetherActor {
  id: string
  name: string
  kind?: TogetherActorKind
  role?: string
  avatar?: string
}

/** Person face, agent geometric mark, or system cog — told apart at a glance without emoji. */
export function ActorMark({ actor, size = 32, className }: { actor: TogetherActor; size?: number; className?: string }) {
  if (actor.kind === 'agent') {
    return (
      <span
        className={['bos-actor-agent', className].filter(Boolean).join(' ')}
        style={{ inlineSize: size, blockSize: size }}
        aria-hidden="true"
      >
        <Bot size={Math.max(13, Math.round(size * 0.52))} strokeWidth={1.75} />
      </span>
    )
  }
  if (actor.kind === 'system') {
    return (
      <span
        className={['bos-actor-system', className].filter(Boolean).join(' ')}
        style={{ inlineSize: size, blockSize: size }}
        aria-hidden="true"
      >
        <Cog size={Math.max(13, Math.round(size * 0.5))} strokeWidth={1.75} />
      </span>
    )
  }
  return <Face name={actor.name} src={actor.avatar} size={size} className={className} />
}

export function formatClock(iso: string | Date, timeZone?: string): string {
  const date = iso instanceof Date ? iso : new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat(intlLocale(getLocale()), {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {}),
    }).format(date)
  } catch {
    return formatVnDate(date)
  }
}

export function formatDayShort(iso: string | Date, timeZone?: string): string {
  const date = iso instanceof Date ? iso : new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat(intlLocale(getLocale()), {
      day: '2-digit',
      month: 'short',
      ...(timeZone ? { timeZone } : {}),
    }).format(date)
  } catch {
    return formatVnDate(date)
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString(intlLocale(getLocale()), { maximumFractionDigits: 1 })} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString(intlLocale(getLocale()), { maximumFractionDigits: 1 })} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toLocaleString(intlLocale(getLocale()), { maximumFractionDigits: 2 })} GB`
}

export function dayKeyInZone(iso: string | Date, timeZone?: string): string {
  const date = iso instanceof Date ? iso : new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      ...(timeZone ? { timeZone } : {}),
    }).formatToParts(date)
    const y = parts.find((p) => p.type === 'year')?.value
    const m = parts.find((p) => p.type === 'month')?.value
    const d = parts.find((p) => p.type === 'day')?.value
    if (y && m && d) return `${y}-${m}-${d}`
  } catch {
    // fall through
  }
  return date.toISOString().slice(0, 10)
}

export function addDaysKey(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + delta))
  return date.toISOString().slice(0, 10)
}

export function startOfWeekKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1))
  const day = date.getUTCDay()
  const diff = day === 0 ? -6 : 1 - day // Monday start
  date.setUTCDate(date.getUTCDate() + diff)
  return date.toISOString().slice(0, 10)
}

export function monthGridDays(year: number, monthIndex: number): string[] {
  const first = new Date(Date.UTC(year, monthIndex, 1))
  const firstKey = first.toISOString().slice(0, 10)
  const gridStart = startOfWeekKey(firstKey)
  return Array.from({ length: 42 }, (_, i) => addDaysKey(gridStart, i))
}

export function formatMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(total)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function joinCls(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

export const TOGETHER_UNDO_MS = 8000

/** Optional small slot to keep markup crisp when rendering nothing. */
export const orNull = (cond: unknown, node: ReactNode) => (cond ? node : null)
