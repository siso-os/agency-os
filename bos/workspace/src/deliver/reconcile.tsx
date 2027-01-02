// origin: siso build. Bilingual (EN + VI) Carrier COD Reconciliation & Return-to-Warehouse Discrepancy tab inside Deliveries.
// Uses kit <Select>, <MoneyBox>, <DataTable>, and --sys-* design tokens exclusively.
import { Button, DateBox, Field, Input, Select, StateNotice, Textarea, useToast } from '@siso-blocks/bos/ui'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { TONE } from '../base/glyph.tsx'
import { Two } from '../base/list.tsx'
import { MoneyBox } from '../base/money-box.tsx'
import { Nothing } from '../base/nothing.tsx'
import { ACTIONABLE_STATES, ALL_COD_STATES, type CodReconcileItem } from './cod-reconcile.ts'
import { STATE_TONES, stateLabelOf, useCodReconcileState, type ReconcileController } from './cod-reconcile-use.ts'
import type { ReturnCondition } from './kinds.ts'
import { fill, useReconcile, useT } from './say.ts'

const OVERDUE_OPTIONS = [1, 2, 3, 5, 7, 14] as const

export function CodReconcilePage({ today }: { today: string }) {
  const ctrl = useCodReconcileState(today)
  const r = useReconcile()
  const t = useT()
  const { toast } = useToast()

  if (!ctrl.canView) {
    return <StateNotice kind="empty" title={r.tab} why={r.noAccess} />
  }

  const onImport = async (preview: boolean) => {
    const res = await ctrl.runImport(preview)
    if (!res.ok || preview) return
    toast({ type: 'success', title: res.duplicate ? r.importDuplicate : r.importSaved })
  }

  const onConfirmReturn = async () => {
    if (await ctrl.submitReturn()) toast({ type: 'success', title: r.returnSaved })
  }

  const onSaveDispute = async () => {
    if (await ctrl.submitDispute()) toast({ type: 'success', title: r.disputeSaved })
  }

  return (
    <div className="ws-dlv-part ws-dlv-rec">
      <CodReconcileStrip ctrl={ctrl} />
      <CodReconcileControls ctrl={ctrl} />
      {ctrl.importOpen && ctrl.canWrite ? <CodReconcileImport ctrl={ctrl} onRun={onImport} /> : null}
      {ctrl.returnTarget && ctrl.canReturn ? <CodReconcileReturn ctrl={ctrl} onSave={onConfirmReturn} /> : null}
      {ctrl.disputeTarget && ctrl.canWrite ? <CodReconcileDispute ctrl={ctrl} onSave={onSaveDispute} /> : null}
      <CodReconcileQueue ctrl={ctrl} cancelLabel={t.cancel} />
    </div>
  )
}

function CodReconcileStrip({ ctrl }: { ctrl: ReconcileController }) {
  const r = useReconcile()
  const { totals, byCarrier } = ctrl.summary
  return (
    <div className="ws-dlv-rec-head">
      <div className="ws-dlv-rec-kpis" aria-label={r.tab}>
        <div className="ws-dlv-rec-kpi">
          <small>{r.expected}</small>
          <b>{ctrl.formatMoney(totals.totalExpectedMinor)}</b>
        </div>
        <div className="ws-dlv-rec-kpi">
          <small>{r.remitted}</small>
          <b>{ctrl.formatMoney(totals.totalRemittedMinor)}</b>
        </div>
        <div className="ws-dlv-rec-kpi">
          <small>{r.overdue}</small>
          <b className={totals.outstandingOverdueMinor > 0 ? 'text-crit' : undefined}>{ctrl.formatMoney(totals.outstandingOverdueMinor)}</b>
        </div>
        <div className="ws-dlv-rec-kpi">
          <small>{r.delta}</small>
          <b className={totals.netDiscrepancyDeltaMinor !== 0 ? 'text-warn' : undefined}>{ctrl.formatMoney(totals.netDiscrepancyDeltaMinor)}</b>
        </div>
        <div className="ws-dlv-rec-kpi">
          <small>{r.pendingReturns}</small>
          <b className={totals.pendingReturnsCount > 0 ? 'text-warn' : undefined}>{totals.pendingReturnsCount}</b>
        </div>
      </div>
      {byCarrier.length ? (
        <ul className="ws-dlv-rec-carriers" aria-label={r.carrierFilter}>
          {byCarrier.map((one) => (
            <li key={one.carrier}>
              <button
                type="button"
                className="ws-dlv-rec-carrier"
                data-active={ctrl.carrierFilter === one.carrier || undefined}
                onClick={() => ctrl.setCarrierFilter(ctrl.carrierFilter === one.carrier ? '' : one.carrier)}
              >
                <strong>{one.carrierName}</strong>
                <span>{ctrl.formatMoney(one.totalRemittedMinor)} / {ctrl.formatMoney(one.totalExpectedMinor)}</span>
                <small>{r.overdue}: {ctrl.formatMoney(one.outstandingOverdueMinor)} · {r.pendingReturns}: {one.pendingReturnsCount}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function CodReconcileControls({ ctrl }: { ctrl: ReconcileController }) {
  const r = useReconcile()
  return (
    <div className="dk-tools ws-dlv-rec-tools" role="group" aria-label={r.tab}>
      <Select aria-label={r.carrierFilter} value={ctrl.carrierFilter} onChange={(e) => ctrl.setCarrierFilter(e.target.value)}>
        <option value="">{r.allCarriers}</option>
        {ctrl.carriers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </Select>
      <Select aria-label={r.stateFilter} value={ctrl.stateFilter} onChange={(e) => ctrl.setStateFilter(e.target.value)}>
        <option value="all">{r.allStates}</option>
        <option value="actionable">{r.actionable}</option>
        {ALL_COD_STATES.map((state) => (
          <option key={state} value={state}>{stateLabelOf(r, state)}</option>
        ))}
      </Select>
      <Select
        aria-label={r.overdueThreshold}
        value={String(ctrl.overdueDays)}
        onChange={(e) => ctrl.setOverdueDays(Number(e.target.value) || 3)}
      >
        {OVERDUE_OPTIONS.map((d) => (
          <option key={d} value={String(d)}>{r.overdueThreshold}: {fill(r.daysCount, { n: d })}</option>
        ))}
      </Select>
      {ctrl.canWrite ? (
        <Button variant={ctrl.importOpen ? 'outline' : 'default'} size="sm" onClick={() => ctrl.setImportOpen(!ctrl.importOpen)}>
          {ctrl.importOpen ? r.importClose : r.importOpen}
        </Button>
      ) : null}
    </div>
  )
}

function CodReconcileImport({ ctrl, onRun }: { ctrl: ReconcileController; onRun: (preview: boolean) => Promise<void> }) {
  const r = useReconcile()
  return (
    <section className="ws-dlv-ask ws-dlv-rec-box" aria-label={r.importTitle}>
      <h3 className="ws-dlv-h">{r.importTitle}</h3>
      <div className="ws-dlv-pair">
        <Field label={r.carrierFilter}>
          {(props) => (
            <Select {...props} value={ctrl.importCarrier} onChange={(e) => ctrl.setImportCarrier(e.target.value)}>
              {ctrl.carriers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
          )}
        </Field>
        <Field label={r.batchRef}>
          {(props) => <Input {...props} value={ctrl.batchRef} onChange={(e) => ctrl.setBatchRef(e.target.value)} />}
        </Field>
      </div>
      <Field label={r.settledAt}>
        {(props) => <DateBox {...props} value={ctrl.settledAt} onChange={(e) => ctrl.setSettledAt(e.target.value)} />}
      </Field>
      <Field label={r.csvLabel} help={r.csvHint}>
        {(props) => <Textarea {...props} rows={4} value={ctrl.csvText} onChange={(e) => ctrl.setCsvText(e.target.value)} />}
      </Field>
      <p className="ws-dlv-soft">{r.quickRowTitle}</p>
      <div className="ws-dlv-pair">
        <Field label={r.trackingInput}>
          {(props) => <Input {...props} value={ctrl.manualTracking} onChange={(e) => ctrl.setManualTracking(e.target.value)} />}
        </Field>
        <MoneyBox label={r.remittedInput} value={ctrl.manualRemitted} onValueChange={ctrl.setManualRemitted} currency={ctrl.currency} />
      </div>
      <div className="ws-dlv-pair">
        <MoneyBox label={r.shippingFeeInput} value={ctrl.manualShipFee} onValueChange={ctrl.setManualShipFee} currency={ctrl.currency} />
        <MoneyBox label={r.returnFeeInput} value={ctrl.manualReturnFee} onValueChange={ctrl.setManualReturnFee} currency={ctrl.currency} />
      </div>
      {ctrl.previewMsg ? <p className="ws-dlv-soft" role="status">{ctrl.previewMsg}</p> : null}
      {ctrl.importError ? <p className="text-crit" role="alert">{ctrl.importError}</p> : null}
      <span className="ws-dlv-two">
        <Button size="sm" variant="outline" onClick={() => void onRun(true)}>{r.previewBtn}</Button>
        <Button size="sm" onClick={() => void onRun(false)}>{r.applyBtn}</Button>
      </span>
    </section>
  )
}

function CodReconcileReturn({ ctrl, onSave }: { ctrl: ReconcileController; onSave: () => Promise<void> }) {
  const r = useReconcile()
  const t = useT()
  const target = ctrl.returnTarget!
  return (
    <section className="ws-dlv-ask ws-dlv-rec-box" aria-label={r.confirmReturn}>
      <h3 className="ws-dlv-h">{r.confirmReturn} · {target.trackingCode}</h3>
      <Field label={r.returnCondition}>
        {(props) => (
          <Select {...props} value={ctrl.returnCondition} onChange={(e) => ctrl.setReturnCondition(e.target.value as ReturnCondition)}>
            <option value="good">{r.condGood}</option>
            <option value="damaged">{r.condDamaged}</option>
            <option value="missing_items">{r.condMissing}</option>
          </Select>
        )}
      </Field>
      <Field label={r.returnNote}>
        {(props) => <Input {...props} value={ctrl.returnNote} onChange={(e) => ctrl.setReturnNote(e.target.value)} />}
      </Field>
      {ctrl.returnError ? <p className="text-crit" role="alert">{ctrl.returnError}</p> : null}
      <span className="ws-dlv-two">
        <Button size="sm" onClick={() => void onSave()}>{r.confirmReturn}</Button>
        <Button size="sm" variant="ghost" onClick={() => ctrl.setReturnTarget(undefined)}>{t.cancel}</Button>
      </span>
    </section>
  )
}

function CodReconcileDispute({ ctrl, onSave }: { ctrl: ReconcileController; onSave: () => Promise<void> }) {
  const r = useReconcile()
  const t = useT()
  const target = ctrl.disputeTarget!
  return (
    <section className="ws-dlv-ask ws-dlv-rec-box" aria-label={r.recordDispute}>
      <h3 className="ws-dlv-h">{r.recordDispute} · {target.trackingCode}</h3>
      <Field label={r.disputeStatus}>
        {(props) => (
          <Select {...props} value={ctrl.disputeStatus} onChange={(e) => ctrl.setDisputeStatus(e.target.value as 'disputed' | 'resolved')}>
            <option value="disputed">{r.disputeOpen}</option>
            <option value="resolved">{r.disputeResolved}</option>
          </Select>
        )}
      </Field>
      <Field label={r.disputeReason}>
        {(props) => <Input {...props} value={ctrl.disputeReason} onChange={(e) => ctrl.setDisputeReason(e.target.value)} />}
      </Field>
      {ctrl.disputeError ? <p className="text-crit" role="alert">{ctrl.disputeError}</p> : null}
      <span className="ws-dlv-two">
        <Button size="sm" onClick={() => void onSave()}>{r.disputeSave}</Button>
        <Button size="sm" variant="ghost" onClick={() => ctrl.setDisputeTarget(undefined)}>{t.cancel}</Button>
      </span>
    </section>
  )
}

function CodReconcileQueue({ ctrl }: { ctrl: ReconcileController; cancelLabel: string }) {
  const r = useReconcile()
  const items = ctrl.summary.items
  const columns: DeskColumn<CodReconcileItem>[] = [
    {
      id: 'tracking',
      header: r.tracking,
      sortable: true,
      value: (one) => one.trackingCode,
      cell: (one) => (
        <Two
          who={one.carrierName}
          top={one.trackingCode}
          under={[one.carrierName, one.orderNumber, one.batchRef, one.daysSinceDelivered !== undefined ? fill(r.deliveredDays, { n: one.daysSinceDelivered }) : ''].filter(Boolean).join(' · ')}
        />
      ),
    },
    {
      id: 'state',
      header: r.statusCol,
      sortable: true,
      value: (one) => one.state,
      cell: (one) => (
        <span className="ws-dlv-two">
          <span className="ws-dlv-state" style={TONE[STATE_TONES[one.state]]}>{stateLabelOf(r, one.state)}</span>
          {one.dispute ? (
            <small className="ws-dlv-soft">
              {one.dispute.status === 'resolved' ? r.resolvedTag : r.disputedTag}: {one.dispute.reason}
            </small>
          ) : null}
        </span>
      ),
    },
    {
      id: 'expected',
      header: r.expectedCol,
      numeric: true,
      sortable: true,
      priority: 2,
      value: (one) => one.expectedMinor,
      cell: (one) => <span className="ws-dlv-sum">{ctrl.formatMoney(one.expectedMinor, one.currency)}</span>,
    },
    {
      id: 'remitted',
      header: r.remittedCol,
      numeric: true,
      sortable: true,
      priority: 2,
      value: (one) => one.remittedMinor,
      cell: (one) => <span className="ws-dlv-sum">{ctrl.formatMoney(one.remittedMinor, one.currency)}</span>,
    },
    {
      id: 'delta',
      header: r.deltaCol,
      numeric: true,
      sortable: true,
      phone: 'end',
      value: (one) => one.deltaMinor,
      cell: (one) => (
        <span className={`ws-dlv-sum${one.deltaMinor < 0 ? ' text-crit' : one.deltaMinor > 0 ? ' text-warn' : ''}`}>
          {ctrl.formatMoney(one.deltaMinor, one.currency)}
        </span>
      ),
    },
    {
      id: 'act',
      header: r.actionCol,
      sortable: false,
      phone: 'sub',
      cell: (one) => (
        <span className="ws-dlv-do">
          {one.state === 'return_missing' && ctrl.canReturn ? (
            <Button size="sm" variant="outline" onClick={() => ctrl.setReturnTarget(one)}>{r.confirmReturn}</Button>
          ) : null}
          {ACTIONABLE_STATES.includes(one.state) && ctrl.canWrite ? (
            <Button size="sm" variant="ghost" onClick={() => ctrl.setDisputeTarget(one)}>
              {one.dispute?.status === 'disputed' ? r.resolveDispute : r.recordDispute}
            </Button>
          ) : null}
        </span>
      ),
    },
  ]

  if (!items.length && !ctrl.carrierFilter && ctrl.stateFilter === 'all') {
    return <Nothing under scene="payday" title={r.emptyTitle} line={r.emptyLine} />
  }
  if (!items.length) {
    return <StateNotice kind="no-results" title={r.noneMatch} action={<Button variant="outline" onClick={ctrl.clearFilters}>{r.clearFilters}</Button>} />
  }
  return (
    <DataTable<CodReconcileItem>
      label={r.tab}
      columns={columns}
      rows={items}
      rowKey={(one) => one.key}
      columnFilters={false}
      state="ready"
    />
  )
}
