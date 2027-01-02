// React data hook and pure formatting helpers for the Lead Attribution & Seller EOD/SLA view.
import { useCallback, useEffect, useState } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { minor } from '../money/index.ts'
import type { AttributionMode, LeadSlaStatus } from './lead-sla.ts'
import type { LeadSlaApiResponse } from './lead-sla-server.ts'

export type LeadSlaPeriod = '1' | '7' | '28'

export function toneForSlaStatus(status: LeadSlaStatus): 'ok' | 'warn' | 'crit' | 'info' | 'quiet' {
  switch (status) {
    case 'converted': return 'ok'
    case 'on_time': return 'info'
    case 'at_risk': return 'warn'
    case 'breached': return 'crit'
    case 'unassigned': return 'quiet'
  }
}

export function formatBpsPercent(bps: number | null | undefined): string {
  if (bps === null || bps === undefined) return '—'
  return `${(bps / 100).toFixed(1)}%`
}

export function formatRoasFromBps(roasBps: number | null | undefined): string {
  if (roasBps === null || roasBps === undefined) return '—'
  return `${(roasBps / 10_000).toFixed(2)}x`
}

export function formatDurationSec(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—'
  const sign = seconds < 0 ? '-' : ''
  const abs = Math.abs(seconds)
  if (abs < 60) return `${sign}${abs}s`
  const mins = Math.floor(abs / 60)
  const rem = abs % 60
  if (mins < 60) return rem ? `${sign}${mins}m ${rem}s` : `${sign}${mins}m`
  const hours = Math.floor(mins / 60)
  const remMin = mins % 60
  return remMin ? `${sign}${hours}h ${remMin}m` : `${sign}${hours}h`
}

function utcDateRange(days: number): { from: string; to: string } {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const fromDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)))
  return { from: fromDate.toISOString().slice(0, 10), to }
}

export function useLeadSlaReport() {
  const box = useBox()
  const house = useHouse()
  const [period, setPeriod] = useState<LeadSlaPeriod>('28')
  const [mode, setMode] = useState<AttributionMode>('last_touch')
  const [data, setData] = useState<LeadSlaApiResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [forbidden, setForbidden] = useState(false)
  const [busyLead, setBusyLead] = useState<string | null>(null)
  const [draftAssignee, setDraftAssignee] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    if (!box.source.rules || typeof fetch !== 'function') return
    setLoading(true)
    setError(null)
    setForbidden(false)
    try {
      const { from, to } = utcDateRange(Number(period))
      const qs = new URLSearchParams({ from, to, mode })
      const res = await fetch(`/api/modules/marketing/lead-sla?${qs.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (res.status === 403) {
        setForbidden(true)
        setData(null)
        return
      }
      if (!res.ok) {
        setError(`HTTP ${res.status}`)
        return
      }
      const next = (await res.json()) as LeadSlaApiResponse
      setData(next)
    } catch {
      setError('network')
    } finally {
      setLoading(false)
    }
  }, [box.source.rules, period, mode])

  useEffect(() => {
    void load()
  }, [load])

  const assign = useCallback(
    async (leadId: string, assignedTo: string): Promise<boolean> => {
      if (!assignedTo) return false
      setBusyLead(leadId)
      try {
        const res = await fetch('/api/modules/marketing/lead-sla/assign', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ leadId, assignedTo }),
        })
        if (!res.ok) return false
        await load()
        return true
      } catch {
        return false
      } finally {
        setBusyLead(null)
      }
    },
    [load],
  )

  const recordReply = useCallback(
    async (leadId: string): Promise<boolean> => {
      setBusyLead(leadId)
      try {
        const res = await fetch('/api/modules/marketing/lead-sla/reply', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ leadId }),
        })
        if (!res.ok) return false
        await load()
        return true
      } catch {
        return false
      } finally {
        setBusyLead(null)
      }
    },
    [load],
  )

  const formatMoney = useCallback(
    (amount: number | null | undefined, currency?: string | null) => {
      if (amount === null || amount === undefined) return '—'
      const cur = currency || house.currency
      return minor(amount, cur, cur === house.currency, true)
    },
    [house.currency],
  )

  const pickSeller = useCallback((leadId: string, sellerId: string) => {
    setDraftAssignee((prev) => ({ ...prev, [leadId]: sellerId }))
  }, [])

  return {
    period,
    setPeriod,
    mode,
    setMode,
    data,
    loading,
    error,
    forbidden,
    busyLead,
    draftAssignee,
    pickSeller,
    load,
    assign,
    recordReply,
    formatMoney,
  }
}
