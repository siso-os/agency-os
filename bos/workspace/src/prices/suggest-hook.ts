// Hook and pure formatting helpers for the owner-only price-suggestion queue UI.
import { useCallback, useEffect, useState } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { readNumber } from '../base/number.ts'
import { minor } from '../money/index.ts'
import { emptyReasonCounts, type SuggestionReason, type SuggestionStatus } from './suggest.ts'
import type { PriceSuggestionView } from './suggest-server.ts'

export type QueueStatusFilter = SuggestionStatus | 'all'
export type QueueReasonFilter = 'all' | SuggestionReason

export interface QueueResponse {
  summary: {
    total: number
    pending: number
    applied: number
    dismissed: number
    byReason: Record<SuggestionReason, number>
  }
  items: PriceSuggestionView[]
  generatedAt: number
}

const EMPTY_SUMMARY: QueueResponse['summary'] = {
  total: 0,
  pending: 0,
  applied: 0,
  dismissed: 0,
  byReason: emptyReasonCounts(),
}

export function toneForReason(reason: SuggestionReason): 'crit' | 'warn' | 'info' | 'ok' {
  switch (reason) {
    case 'below_margin_floor': return 'crit'
    case 'rival_below_floor': return 'warn'
    case 'overpriced_vs_rival': return 'warn'
    case 'missing_cost': return 'info'
    case 'underpriced_vs_rival': return 'ok'
  }
}

export function formatBps(bps: number | null): string {
  if (bps === null) return '—'
  const pct = bps / 100
  return `${pct.toFixed(1)}%`
}

export function minorToInput(cents: number | null, currency: string): string {
  if (cents === null) return ''
  const digits = minorDigits(currency)
  return digits === 0 ? String(cents) : (cents / 10 ** digits).toFixed(digits)
}

export function inputToMinor(raw: string, currency: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const parsed = readNumber(trimmed)
  if (parsed === undefined || !Number.isFinite(parsed) || parsed <= 0) return null
  const scaled = Math.round(parsed * 10 ** minorDigits(currency))
  return Number.isSafeInteger(scaled) && scaled > 0 ? scaled : null
}

export function usePriceSuggestions() {
  const box = useBox()
  const house = useHouse()
  const me = useMe()
  const allowed = isOwner(me)
  const [status, setStatus] = useState<QueueStatusFilter>('pending')
  const [reasonFilter, setReasonFilter] = useState<QueueReasonFilter>('all')
  const [summary, setSummary] = useState<QueueResponse['summary']>(EMPTY_SUMMARY)
  const [items, setItems] = useState<PriceSuggestionView[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyRow, setBusyRow] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    if (!allowed || !box.source.rules || typeof fetch !== 'function') return
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ status })
      if (reasonFilter !== 'all') qs.set('reason', reasonFilter)
      const res = await fetch(`/api/modules/goods/price-suggestions?${qs.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) {
        setError(`HTTP ${res.status}`)
        return
      }
      const data = await res.json() as QueueResponse
      setSummary(data.summary ?? EMPTY_SUMMARY)
      setItems(Array.isArray(data.items) ? data.items : [])
    } catch {
      setError('network')
    } finally {
      setLoading(false)
    }
  }, [allowed, box.source.rules, status, reasonFilter])

  useEffect(() => {
    void load()
  }, [load])

  const formatMoney = useCallback(
    (cents: number | null, currency: string) =>
      cents === null ? '—' : minor(cents, currency, currency === house.currency, true),
    [house.currency],
  )

  const setDraft = useCallback((row: string, value: string) => {
    setDrafts((cur) => ({ ...cur, [row]: value }))
  }, [])

  const setNote = useCallback((row: string, value: string) => {
    setNotes((cur) => ({ ...cur, [row]: value }))
  }, [])

  const approve = useCallback(async (item: PriceSuggestionView): Promise<{ ok: boolean; error?: string }> => {
    if (!allowed) return { ok: false, error: 'forbidden' }
    const rawDraft = drafts[item.row]
    const nextPrice = rawDraft !== undefined
      ? inputToMinor(rawDraft, item.currency)
      : item.suggestedPrice
    if (nextPrice === null || !Number.isSafeInteger(nextPrice) || nextPrice <= 0) {
      return { ok: false, error: 'invalid_price' }
    }
    const reason = (notes[item.row] ?? '').trim()
    setBusyRow(item.row)
    try {
      const res = await fetch('/api/modules/goods/price-suggestions/approve', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          row: item.row,
          price: nextPrice,
          ...(reason ? { reason } : {}),
        }),
      })
      const body = await res.json().catch(() => ({})) as { ok?: boolean; error?: string }
      if (!res.ok || !body.ok) return { ok: false, error: body.error ?? 'failed' }
      setDrafts((cur) => { const next = { ...cur }; delete next[item.row]; return next })
      setNotes((cur) => { const next = { ...cur }; delete next[item.row]; return next })
      await load()
      return { ok: true }
    } catch {
      return { ok: false, error: 'network' }
    } finally {
      setBusyRow(null)
    }
  }, [allowed, drafts, notes, load])

  const dismiss = useCallback(async (item: PriceSuggestionView): Promise<{ ok: boolean; error?: string }> => {
    if (!allowed) return { ok: false, error: 'forbidden' }
    const reason = (notes[item.row] ?? '').trim()
    if (!reason) return { ok: false, error: 'reason_required' }
    setBusyRow(item.row)
    try {
      const res = await fetch('/api/modules/goods/price-suggestions/dismiss', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ row: item.row, reason }),
      })
      const body = await res.json().catch(() => ({})) as { ok?: boolean; error?: string }
      if (!res.ok || !body.ok) return { ok: false, error: body.error ?? 'failed' }
      setNotes((cur) => { const next = { ...cur }; delete next[item.row]; return next })
      await load()
      return { ok: true }
    } catch {
      return { ok: false, error: 'network' }
    } finally {
      setBusyRow(null)
    }
  }, [allowed, notes, load])

  return {
    allowed,
    status,
    setStatus,
    reasonFilter,
    setReasonFilter,
    summary,
    items,
    loading,
    error,
    busyRow,
    drafts,
    notes,
    setDraft,
    setNote,
    formatMoney,
    load,
    approve,
    dismiss,
  }
}
