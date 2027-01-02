// Bilingual EN/VI UI for Marketing Lead Attribution, Lead Assignment & First-Response SLA,
// and Seller EOD / Channel Attribution rollups. Pure presentational view backed by useLeadSlaReport.
import { Button, SegmentedControl, Select, StateNotice, StatusBadge, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import type { AttributionMode } from './lead-sla.ts'
import type {
  SerializedChannelRow,
  SerializedEvaluatedLead,
  SerializedSellerEodRow,
} from './lead-sla-server.ts'
import {
  formatBpsPercent,
  formatDurationSec,
  formatRoasFromBps,
  toneForSlaStatus,
  useLeadSlaReport,
  type LeadSlaPeriod,
} from './lead-sla-hook.ts'
import { useLeadSlaWords } from './lead-sla-words.ts'
import './lead-sla.css'

const PERIODS: readonly LeadSlaPeriod[] = ['1', '7', '28']
const MODES: readonly AttributionMode[] = ['last_touch', 'first_touch']

export function LeadAttributionSla() {
  const t = useLeadSlaWords()
  const { toast } = useToast()
  const state = useLeadSlaReport()
  const report = state.data
  const currency = report?.currency ?? null

  const onAssign = async (lead: SerializedEvaluatedLead) => {
    const target = state.draftAssignee[lead.leadId] ?? lead.assignedTo ?? report?.sellers[0]?.id ?? ''
    const ok = await state.assign(lead.leadId, target)
    toast({ type: ok ? 'success' : 'error', title: ok ? t.assignedOk : t.actionFailed })
  }

  const onReply = async (lead: SerializedEvaluatedLead) => {
    const ok = await state.recordReply(lead.leadId)
    toast({ type: ok ? 'success' : 'error', title: ok ? t.repliedOk : t.actionFailed })
  }

  const leadColumns: DeskColumn<SerializedEvaluatedLead>[] = [
    {
      id: 'lead',
      header: t.colLead,
      value: (row) => row.displayLabel,
      cell: (row) => (
        <span className="ws-lsla-cell">
          <b>{row.displayLabel}</b>
          <small>{row.createdAtIso.slice(0, 16).replace('T', ' ')} UTC</small>
        </span>
      ),
    },
    {
      id: 'channel',
      header: t.colChannel,
      value: (row) => `${row.channel} ${row.campaignId}`,
      cell: (row) => (
        <span className="ws-lsla-cell">
          <b>{row.channel}</b>
          <small>{row.campaignId}</small>
        </span>
      ),
    },
    {
      id: 'status',
      header: t.colStatus,
      value: (row) => row.status,
      cell: (row) => <StatusBadge tone={toneForSlaStatus(row.status)}>{t[row.status]}</StatusBadge>,
    },
    {
      id: 'response',
      header: t.colResponse,
      numeric: true,
      value: (row) => row.responseSec ?? row.remainingSec ?? 0,
      cell: (row) => formatDurationSec(row.responseSec ?? row.remainingSec),
    },
    {
      id: 'assignee',
      header: t.colAssignee,
      value: (row) => row.assignedToName ?? t.unassigned,
      cell: (row) => row.assignedToName ?? t.unassigned,
    },
    {
      id: 'action',
      header: t.colAction,
      value: (row) => row.assignedTo ?? '',
      cell: (row) => {
        const busy = state.busyLead === row.leadId
        const selected = state.draftAssignee[row.leadId] ?? row.assignedTo ?? ''
        return (
          <span className="ws-lsla-act">
            {report?.canAssign ? (
              <>
                <Select
                  aria-label={t.pickSeller}
                  className="ws-lsla-select"
                  value={selected}
                  disabled={busy}
                  onChange={(event) => state.pickSeller(row.leadId, event.target.value)}
                >
                  <option value="">{t.pickSeller}</option>
                  {report.sellers.map((seller) => (
                    <option key={seller.id} value={seller.id}>{seller.name}</option>
                  ))}
                </Select>
                <Button size="sm" variant="outline" disabled={busy || !selected} onClick={() => void onAssign(row)}>
                  {row.assignedTo ? t.reassign : t.assign}
                </Button>
              </>
            ) : null}
            {row.uncontacted && row.assignedTo ? (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void onReply(row)}>
                {t.markReplied}
              </Button>
            ) : null}
          </span>
        )
      },
    },
  ]

  const sellerColumns: DeskColumn<SerializedSellerEodRow>[] = [
    { id: 'seller', header: t.colAssignee, value: (row) => row.sellerName, cell: (row) => row.sellerName },
    { id: 'assigned', header: t.colAssigned, numeric: true, value: (row) => row.leadsAssigned, cell: (row) => formatNumber(row.leadsAssigned) },
    { id: 'onTime', header: t.colOnTime, numeric: true, value: (row) => row.repliedWithinSla, cell: (row) => formatNumber(row.repliedWithinSla) },
    { id: 'breached', header: t.colBreached, numeric: true, value: (row) => row.slaBreached, cell: (row) => formatNumber(row.slaBreached) },
    { id: 'uncontacted', header: t.colUncontacted, numeric: true, value: (row) => row.uncontactedCount, cell: (row) => formatNumber(row.uncontactedCount) },
    { id: 'hitRate', header: t.colHitRate, numeric: true, value: (row) => row.slaHitRateBps ?? -1, cell: (row) => formatBpsPercent(row.slaHitRateBps) },
    { id: 'median', header: t.colMedian, numeric: true, value: (row) => row.medianResponseSec ?? -1, cell: (row) => formatDurationSec(row.medianResponseSec) },
    { id: 'orders', header: t.colOrders, numeric: true, value: (row) => row.ordersClosed, cell: (row) => formatNumber(row.ordersClosed) },
    { id: 'revenue', header: t.colRevenue, numeric: true, value: (row) => row.attributedRevenueMinor, cell: (row) => state.formatMoney(row.attributedRevenueMinor, currency) },
  ]

  const channelColumns: DeskColumn<SerializedChannelRow>[] = [
    {
      id: 'channel',
      header: t.colChannel,
      value: (row) => `${row.channel} ${row.campaignId}`,
      cell: (row) => (
        <span className="ws-lsla-cell">
          <b>{row.channel}</b>
          <small>{row.campaignId}</small>
        </span>
      ),
    },
    { id: 'leads', header: t.colLeads, numeric: true, value: (row) => row.leadsCount, cell: (row) => formatNumber(row.leadsCount) },
    { id: 'onTime', header: t.colOnTime, numeric: true, value: (row) => row.repliedWithinSla, cell: (row) => formatNumber(row.repliedWithinSla) },
    { id: 'breached', header: t.colBreached, numeric: true, value: (row) => row.slaBreached, cell: (row) => formatNumber(row.slaBreached) },
    { id: 'orders', header: t.colOrders, numeric: true, value: (row) => row.ordersClosed, cell: (row) => formatNumber(row.ordersClosed) },
    { id: 'conv', header: t.colConvRate, numeric: true, value: (row) => row.conversionRateBps ?? -1, cell: (row) => formatBpsPercent(row.conversionRateBps) },
    { id: 'revenue', header: t.colRevenue, numeric: true, value: (row) => row.attributedRevenueMinor, cell: (row) => state.formatMoney(row.attributedRevenueMinor, currency) },
    ...(report?.canSeeSpend
      ? [
          { id: 'spend', header: t.colSpend, numeric: true, value: (row: SerializedChannelRow) => row.spendMinor ?? 0, cell: (row: SerializedChannelRow) => state.formatMoney(row.spendMinor, currency) } satisfies DeskColumn<SerializedChannelRow>,
          { id: 'roas', header: t.colRoas, numeric: true, value: (row: SerializedChannelRow) => row.roasBps ?? -1, cell: (row: SerializedChannelRow) => formatRoasFromBps(row.roasBps) } satisfies DeskColumn<SerializedChannelRow>,
          { id: 'cpa', header: t.colCpa, numeric: true, value: (row: SerializedChannelRow) => row.cpaMinor ?? -1, cell: (row: SerializedChannelRow) => state.formatMoney(row.cpaMinor, currency) } satisfies DeskColumn<SerializedChannelRow>,
        ]
      : []),
  ]

  if (state.forbidden) {
    return <StateNotice kind="empty" title={t.title} why={t.forbidden} />
  }

  return (
    <div className="ws-lsla" aria-label={t.title}>
      <div className="ws-lsla-head">
        <p className="ws-lsla-sub">{report?.scope === 'own' ? t.subtitleOwn : t.subtitleTeam}</p>
        <span>
          <SegmentedControl
            label={t.mode}
            value={state.mode}
            onValueChange={(value) => state.setMode(value as AttributionMode)}
            options={MODES.map((value) => ({ value, label: t[value] }))}
          />
          <SegmentedControl
            label={t.period}
            value={state.period}
            onValueChange={(value) => state.setPeriod(value as LeadSlaPeriod)}
            options={PERIODS.map((value) => ({ value, label: t[`d${value}`] }))}
          />
          <Button size="sm" variant="outline" disabled={state.loading} onClick={() => void state.load()}>
            {t.refresh}
          </Button>
        </span>
      </div>

      {state.error ? <StateNotice kind="error" title={t.loadError} why={state.error} /> : null}
      {state.loading && !report ? <p className="ws-lsla-sub" role="status">{t.loading}</p> : null}

      {report ? (
        <>
          <div className="ws-lsla-kpis">
            <div className="ws-lsla-kpi"><span>{t.summaryTotal}</span><b>{formatNumber(report.totals.totalLeads)}</b></div>
            <div className="ws-lsla-kpi"><span>{t.summaryHitRate}</span><b>{formatBpsPercent(report.totals.slaHitRateBps)}</b></div>
            <div className="ws-lsla-kpi"><span>{t.summaryBreached}</span><b>{formatNumber(report.totals.slaBreached)}</b></div>
            <div className="ws-lsla-kpi"><span>{t.summaryUnassigned}</span><b>{formatNumber(report.totals.unassignedLeads)}</b></div>
            <div className="ws-lsla-kpi"><span>{t.summaryOrders}</span><b>{formatNumber(report.totals.ordersClosed)}</b></div>
            <div className="ws-lsla-kpi"><span>{t.summaryRevenue}</span><b>{state.formatMoney(report.totals.attributedRevenueMinor, currency)}</b></div>
            {report.canSeeSpend ? (
              <div className="ws-lsla-kpi"><span>{t.summarySpend}</span><b>{state.formatMoney(report.totals.totalSpendMinor, currency)}</b></div>
            ) : null}
          </div>

          <section className="ws-lsla-sec">
            <h3 className="ws-lsla-sec-title">{t.sectionLeads}</h3>
            <DataTable
              label={t.sectionLeads}
              maxHeight="none"
              memoryKey="ad-attribution-leads"
              rows={report.leads as SerializedEvaluatedLead[]}
              rowKey={(row) => row.leadId}
              columnFilters={false}
              columns={leadColumns}
              empty={{ title: t.emptyLeads, why: t.emptyLeadsWhy }}
            />
          </section>

          <section className="ws-lsla-sec">
            <h3 className="ws-lsla-sec-title">{t.sectionSellers}</h3>
            <DataTable
              label={t.sectionSellers}
              maxHeight="none"
              memoryKey="ad-attribution-sellers"
              rows={report.bySeller as SerializedSellerEodRow[]}
              rowKey={(row) => row.sellerId}
              columnFilters={false}
              columns={sellerColumns}
              empty={{ title: t.emptySellers }}
            />
          </section>

          <section className="ws-lsla-sec">
            <h3 className="ws-lsla-sec-title">{t.sectionChannels}</h3>
            <DataTable
              label={t.sectionChannels}
              maxHeight="none"
              memoryKey="ad-attribution-channels"
              rows={report.byChannel as SerializedChannelRow[]}
              rowKey={(row) => `${row.channel}:${row.campaignId}`}
              columnFilters={false}
              columns={channelColumns}
              empty={{ title: t.emptyChannels }}
            />
          </section>
        </>
      ) : null}
    </div>
  )
}
