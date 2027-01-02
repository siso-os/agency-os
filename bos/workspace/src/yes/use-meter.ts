// origin: siso build. Hook and formatting helpers for the Approval Friction Meter view.
import { useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import type { Tone } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isDeputyOrOwner } from '../base/line.ts'
import {
  buildApprovalMeter,
  isApprovalKind,
  isMeterWindow,
  type ApprovalKind,
  type ApprovalMeterReport,
  type FrictionHint,
  type MeterWindow,
} from './meter.ts'
import type { MeterWords } from './meter-words.ts'

export function formatMeterDuration(ms: number | null, t: MeterWords): string {
  if (ms === null) return '—'
  if (ms < 60_000) return t.underMin
  const mins = Math.round(ms / 60_000)
  if (mins < 60) return `${mins} ${t.unitMin}`
  const hours = Math.round(ms / 3_600_000)
  if (hours < 48) return `${hours} ${t.unitHour}`
  const days = Math.round(ms / 86_400_000)
  return `${days} ${t.unitDay}`
}

export function formatWeekLabel(weekStart: string, lang: 'en' | 'vi'): string {
  const [, month, day] = weekStart.split('-')
  if (!month || !day) return weekStart
  return lang === 'vi' ? `${day}/${month}` : `${month}/${day}`
}

export function toneForHint(hint: FrictionHint): Tone {
  switch (hint) {
    case 'protected_owner_wall': return 'info'
    case 'delegate_or_threshold': return 'warn'
    case 'slow_bottleneck': return 'warn'
    case 'high_rejection_review': return 'crit'
    case 'healthy': return 'ok'
  }
}

export interface ApprovalMeterState {
  allowed: boolean
  lang: 'en' | 'vi'
  window: MeterWindow
  kind: ApprovalKind | ''
  setWindow: (value: string) => void
  setKind: (value: string) => void
  report: ApprovalMeterReport | null
}

export function useApprovalMeter(): ApprovalMeterState {
  const box = useBox()
  const me = useMe()
  const { lang } = useHouse()
  const now = useNow(60_000)
  const deeds = useAll('deed')
  const gates = useAll('gate')
  const people = useAll('person')
  const roles = useAll('role')
  const [window, setWindowState] = useState<MeterWindow>('30d')
  const [kind, setKindState] = useState<ApprovalKind | ''>('')

  const allowed = isDeputyOrOwner(box, me)

  const report = useMemo(() => {
    if (!allowed) return null
    const activeKind = kind && isApprovalKind(kind) ? kind : null
    return buildApprovalMeter(box, { window, kind: activeKind, now })
  }, [allowed, box, deeds, gates, people, roles, window, kind, now])

  const setWindow = (value: string) => {
    if (isMeterWindow(value)) setWindowState(value)
  }

  const setKind = (value: string) => {
    if (!value) setKindState('')
    else if (isApprovalKind(value)) setKindState(value)
  }

  return { allowed, lang, window, kind, setWindow, setKind, report }
}
