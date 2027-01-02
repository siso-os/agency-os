// origin: siso build. State and action controller for the COD & Return Reconciliation tab (`deliver/reconcile.tsx`).
// Keeps data hooks, filtering, and server/local commit orchestration out of JSX files.
import { useMemo, useState } from 'react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Change, Tone } from '../base/model.ts'
import { sum, typedCents } from '../base/money-say.ts'
import {
  canConfirmReturn,
  canViewCodReconcile,
  canWriteCodReconcile,
  isoDayOf,
  overdueThresholdOf,
  planCodBatchImport,
  planConfirmReturnReceipt,
  planRecordCodDispute,
  reconcileCodAndReturns,
  type CodReconcileItem,
  type CodReconcileSummary,
} from './cod-reconcile.ts'
import type { CodDiscrepancyState, CodImportAsk, CodPayoutInputRow, ReturnCondition } from './kinds.ts'
import { carriersOf, ownName } from './parcel.ts'
import { useReconcile } from './say.ts'

export const STATE_TONES: Record<CodDiscrepancyState, Tone> = {
  matched: 'ok',
  pending_cod: 'info',
  overdue_cod: 'crit',
  short_remit: 'crit',
  over_remit: 'warn',
  return_missing: 'warn',
  return_received: 'ok',
  unknown_tracking: 'crit',
  duplicate_batch: 'neutral',
}

export function stateLabelOf(r: ReturnType<typeof useReconcile>, state: CodDiscrepancyState): string {
  switch (state) {
    case 'matched': return r.stateMatched
    case 'pending_cod': return r.statePending
    case 'overdue_cod': return r.stateOverdue
    case 'short_remit': return r.stateShort
    case 'over_remit': return r.stateOver
    case 'return_missing': return r.stateReturnMissing
    case 'return_received': return r.stateReturnReceived
    case 'unknown_tracking': return r.stateUnknown
    case 'duplicate_batch': return r.stateDuplicate
  }
}

function applyLocalChanges(box: ReturnType<typeof useBox>, changes: readonly Change[]) {
  if (!changes.length) return
  box.quietly(() => {
    for (const ch of changes) {
      if (ch.now) box.put(ch.of, ch.now as never)
    }
  })
}

export interface ReconcileController {
  summary: CodReconcileSummary
  currency: string
  carriers: { id: string; label: string }[]
  carrierFilter: string
  setCarrierFilter: (next: string) => void
  stateFilter: string
  setStateFilter: (next: string) => void
  overdueDays: number
  setOverdueDays: (next: number) => void
  canView: boolean
  canWrite: boolean
  canReturn: boolean
  formatMoney: (minor: number, currency?: string) => string
  importOpen: boolean
  setImportOpen: (next: boolean) => void
  importCarrier: string
  setImportCarrier: (next: string) => void
  batchRef: string
  setBatchRef: (next: string) => void
  settledAt: string
  setSettledAt: (next: string) => void
  csvText: string
  setCsvText: (next: string) => void
  manualTracking: string
  setManualTracking: (next: string) => void
  manualRemitted: string
  setManualRemitted: (next: string) => void
  manualShipFee: string
  setManualShipFee: (next: string) => void
  manualReturnFee: string
  setManualReturnFee: (next: string) => void
  previewMsg: string
  importError: string
  runImport: (preview: boolean) => Promise<{ ok: boolean; duplicate?: boolean }>
  returnTarget: CodReconcileItem | undefined
  setReturnTarget: (item: CodReconcileItem | undefined) => void
  returnCondition: ReturnCondition
  setReturnCondition: (next: ReturnCondition) => void
  returnNote: string
  setReturnNote: (next: string) => void
  returnError: string
  submitReturn: () => Promise<boolean>
  disputeTarget: CodReconcileItem | undefined
  setDisputeTarget: (item: CodReconcileItem | undefined) => void
  disputeStatus: 'disputed' | 'resolved'
  setDisputeStatus: (next: 'disputed' | 'resolved') => void
  disputeReason: string
  setDisputeReason: (next: string) => void
  disputeError: string
  submitDispute: () => Promise<boolean>
  clearFilters: () => void
}

export function useCodReconcileState(today: string): ReconcileController {
  const box = useBox()
  const house = useHouse()
  const parcels = useAll('parcel')
  const orders = useAll('order')
  const payments = useAll('payment')
  const batches = useAll('codBatch')
  const disputes = useAll('codDispute')
  const people = useAll('person')
  const roles = useAll('role')
  const r = useReconcile()

  const defaultOverdue = overdueThresholdOf(house)
  const [carrierFilter, setCarrierFilter] = useState('')
  const [stateFilter, setStateFilter] = useState('all')
  const [overdueDays, setOverdueDays] = useState(defaultOverdue)

  const carriers = useMemo(
    () => carriersOf(house).map((c) => ({ id: c.id, label: c.id === 'own' ? ownName(house.lang, c.name) : c.name })),
    [house],
  )

  const [importOpen, setImportOpen] = useState(false)
  const [importCarrier, setImportCarrier] = useState(carriers.find((c) => c.id !== 'own')?.id ?? carriers[0]?.id ?? 'own')
  const [batchRef, setBatchRef] = useState('')
  const [settledAt, setSettledAt] = useState(today || isoDayOf(Date.now()))
  const [csvText, setCsvText] = useState('')
  const [manualTracking, setManualTracking] = useState('')
  const [manualRemitted, setManualRemitted] = useState('')
  const [manualShipFee, setManualShipFee] = useState('')
  const [manualReturnFee, setManualReturnFee] = useState('')
  const [previewMsg, setPreviewMsg] = useState('')
  const [importError, setImportError] = useState('')

  const [returnTarget, setReturnTarget] = useState<CodReconcileItem>()
  const [returnCondition, setReturnCondition] = useState<ReturnCondition>('good')
  const [returnNote, setReturnNote] = useState('')
  const [returnError, setReturnError] = useState('')

  const [disputeTarget, setDisputeTarget] = useState<CodReconcileItem>()
  const [disputeStatus, setDisputeStatus] = useState<'disputed' | 'resolved'>('disputed')
  const [disputeReason, setDisputeReason] = useState('')
  const [disputeError, setDisputeError] = useState('')

  const me = useMemo(() => box.one('person', box.me), [box, people])
  const canView = useMemo(() => canViewCodReconcile(box, me), [box, me, roles, people])
  const canWrite = useMemo(() => canWriteCodReconcile(box, me), [box, me, roles, people])
  const canReturn = useMemo(() => canConfirmReturn(box, me), [box, me, roles, people])

  const summary = useMemo(
    () => reconcileCodAndReturns(box, {
      ...(carrierFilter ? { carrier: carrierFilter } : {}),
      state: stateFilter as CodDiscrepancyState | 'actionable' | 'all',
      overdueDays,
      today,
    }),
    [box, carrierFilter, stateFilter, overdueDays, today, parcels, orders, payments, batches, disputes, house],
  )

  const formatMoney = (minor: number, currency = house.currency) => sum(minor, currency, currency === house.currency)

  const buildImportAsk = (preview: boolean): CodImportAsk | undefined => {
    const trimmedCsv = csvText.trim()
    if (trimmedCsv) {
      return {
        csv: trimmedCsv,
        ...(importCarrier ? { carrier: importCarrier } : {}),
        ...(batchRef.trim() ? { batchRef: batchRef.trim() } : {}),
        ...(settledAt ? { settledAt } : {}),
        preview,
      }
    }
    const track = manualTracking.trim()
    const remitted = typedCents(manualRemitted, house.currency)
    if (!track || remitted === undefined) return undefined
    const ship = manualShipFee.trim() ? (typedCents(manualShipFee, house.currency) ?? 0) : 0
    const ret = manualReturnFee.trim() ? (typedCents(manualReturnFee, house.currency) ?? 0) : 0
    const row: CodPayoutInputRow = {
      carrier: importCarrier,
      trackingCode: track,
      remittedMinor: remitted,
      shippingFeeMinor: ship,
      returnFeeMinor: ret,
      settledAt: settledAt || today,
      batchRef: batchRef.trim() || `BATCH-${settledAt || today}`,
    }
    return { rows: [row], preview }
  }

  const runImport = async (preview: boolean): Promise<{ ok: boolean; duplicate?: boolean }> => {
    setImportError('')
    setPreviewMsg('')
    const ask = buildImportAsk(preview)
    if (!ask) {
      setImportError(r.importFailed)
      return { ok: false }
    }
    const plan = planCodBatchImport(box, me, ask)
    if (!plan.ok) {
      setImportError(r.importFailed)
      return { ok: false }
    }
    if (preview) {
      setPreviewMsg(r.previewReady.replace('{n}', String(plan.batch.lines.length)).replace('{d}', String(plan.duplicateCount)))
      return { ok: true, duplicate: plan.duplicate }
    }
    if (box.source.deliver?.codImport) {
      try {
        await box.source.deliver.codImport(ask)
      } catch {
        applyLocalChanges(box, plan.changes)
      }
    } else {
      applyLocalChanges(box, plan.changes)
    }
    if (!plan.duplicate) {
      setCsvText('')
      setManualTracking('')
      setManualRemitted('')
      setManualShipFee('')
      setManualReturnFee('')
    }
    return { ok: true, duplicate: plan.duplicate }
  }

  const submitReturn = async (): Promise<boolean> => {
    if (!returnTarget?.parcelId) return false
    setReturnError('')
    const ask = {
      parcelId: returnTarget.parcelId,
      trackingCode: returnTarget.trackingCode,
      condition: returnCondition,
      ...(returnNote.trim() ? { note: returnNote.trim() } : {}),
    }
    const plan = planConfirmReturnReceipt(box, me, ask)
    if (!plan.ok) {
      setReturnError(r.returnFailed)
      return false
    }
    if (box.source.deliver?.codReturnConfirm) {
      try {
        await box.source.deliver.codReturnConfirm(ask)
      } catch {
        applyLocalChanges(box, plan.changes)
      }
    } else {
      applyLocalChanges(box, plan.changes)
    }
    setReturnTarget(undefined)
    setReturnCondition('good')
    setReturnNote('')
    return true
  }

  const submitDispute = async (): Promise<boolean> => {
    if (!disputeTarget) return false
    setDisputeError('')
    const ask = {
      key: disputeTarget.key,
      ...(disputeTarget.parcelId ? { parcelId: disputeTarget.parcelId } : {}),
      trackingCode: disputeTarget.trackingCode,
      carrier: disputeTarget.carrier,
      ...(disputeTarget.batchRef ? { batchRef: disputeTarget.batchRef } : {}),
      status: disputeStatus,
      reason: disputeReason.trim(),
    }
    const plan = planRecordCodDispute(box, me, ask)
    if (!plan.ok) {
      setDisputeError(r.disputeFailed)
      return false
    }
    if (box.source.deliver?.codDispute) {
      try {
        await box.source.deliver.codDispute(ask)
      } catch {
        applyLocalChanges(box, plan.changes)
      }
    } else {
      applyLocalChanges(box, plan.changes)
    }
    setDisputeTarget(undefined)
    setDisputeReason('')
    setDisputeStatus('disputed')
    return true
  }

  const clearFilters = () => {
    setCarrierFilter('')
    setStateFilter('all')
    setOverdueDays(defaultOverdue)
  }

  return {
    summary,
    currency: house.currency,
    carriers,
    carrierFilter,
    setCarrierFilter,
    stateFilter,
    setStateFilter,
    overdueDays,
    setOverdueDays,
    canView,
    canWrite,
    canReturn,
    formatMoney,
    importOpen,
    setImportOpen,
    importCarrier,
    setImportCarrier,
    batchRef,
    setBatchRef,
    settledAt,
    setSettledAt,
    csvText,
    setCsvText,
    manualTracking,
    setManualTracking,
    manualRemitted,
    setManualRemitted,
    manualShipFee,
    setManualShipFee,
    manualReturnFee,
    setManualReturnFee,
    previewMsg,
    importError,
    runImport,
    returnTarget,
    setReturnTarget,
    returnCondition,
    setReturnCondition,
    returnNote,
    setReturnNote,
    returnError,
    submitReturn,
    disputeTarget,
    setDisputeTarget,
    disputeStatus,
    setDisputeStatus,
    disputeReason,
    setDisputeReason,
    disputeError,
    submitDispute,
    clearFilters,
  }
}
