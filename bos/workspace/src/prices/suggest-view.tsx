// Owner-only price suggestion queue integrated into the Rivals/Pricing screen.
// Never renders cost, margin, floor, or suggestion data for non-owner roles.
import { Button, Input, StateNotice, StatusBadge, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Chips } from '@siso-blocks/bos/desk'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { to } from '../base/words.ts'
import { SUGGESTION_REASONS, type SuggestionReason } from './suggest.ts'
import type { PriceSuggestionView } from './suggest-server.ts'
import {
  formatBps,
  toneForReason,
  usePriceSuggestions,
  type QueueReasonFilter,
  type QueueStatusFilter,
} from './suggest-hook.ts'
import { useSuggestWords } from './suggest-words.ts'
import './prices.css'

const STATUSES: readonly QueueStatusFilter[] = ['pending', 'applied', 'dismissed', 'all']

export function PriceSuggestionsQueue() {
  const t = useSuggestWords()
  const { toast } = useToast()
  const state = usePriceSuggestions()

  if (!state.allowed) return null

  const onApprove = async (item: PriceSuggestionView) => {
    const res = await state.approve(item)
    if (res.ok) {
      toast({ type: 'success', title: t.appliedOk })
      return
    }
    toast({ type: 'error', title: res.error === 'invalid_price' ? t.needPrice : t.failed })
  }

  const onDismiss = async (item: PriceSuggestionView) => {
    const res = await state.dismiss(item)
    if (res.ok) {
      toast({ type: 'success', title: t.dismissedOk })
      return
    }
    toast({ type: 'error', title: res.error === 'reason_required' ? t.needReason : t.failed })
  }

  const statusOptions = STATUSES.map((value) => ({
    value,
    label: t[value],
    ...(value === 'pending' ? { count: state.summary.pending }
      : value === 'applied' ? { count: state.summary.applied }
        : value === 'dismissed' ? { count: state.summary.dismissed }
          : {}),
  }))

  const reasonOptions: { value: QueueReasonFilter; label: string; count?: number }[] = [
    { value: 'all', label: t.all, count: state.summary.pending },
    ...SUGGESTION_REASONS.map((reason: SuggestionReason) => ({
      value: reason,
      label: t[reason],
      count: state.summary.byReason[reason],
    })),
  ]

  return (
    <section className="pr-suggest" aria-label={t.title}>
      <div className="pr-suggest-bar">
        <Chips
          label={t.title}
          value={state.status}
          onValueChange={(next: string) => state.setStatus(next as QueueStatusFilter)}
          options={statusOptions}
        />
        <Button size="sm" variant="outline" disabled={state.loading} onClick={() => void state.load()}>
          {t.refresh}
        </Button>
      </div>
      <div className="pr-suggest-bar">
        <Chips
          label={t.title}
          value={state.reasonFilter}
          onValueChange={(next: string) => state.setReasonFilter(next as QueueReasonFilter)}
          options={reasonOptions}
        />
      </div>

      {state.error ? <StateNotice kind="error" title={t.loadError} why={state.error} /> : null}
      {state.loading && !state.items.length ? <p className="pr-suggest-note">{t.loading}</p> : null}
      {!state.loading && !state.error && !state.items.length ? (
        <StateNotice kind="empty" title={t.empty} why={t.emptyWhy} />
      ) : null}

      {state.items.length ? (
        <ul className="pr-suggest-list">
          {state.items.map((item) => {
            const busy = state.busyRow === item.row
            const draft = state.drafts[item.row] ?? typedOf(item.suggestedPrice ?? undefined, item.currency)
            const note = state.notes[item.row] ?? ''
            return (
              <li key={`${item.row}-${item.status}-${item.fingerprint}`} className="pr-suggest-item">
                <div className="pr-suggest-head">
                  <div className="pr-suggest-title">
                    <a href={to('goods', item.row)}><b>{item.name}</b></a>
                    {item.code ? <small>{item.code}</small> : null}
                  </div>
                  <StatusBadge tone={toneForReason(item.reason)}>{t[item.reason]}</StatusBadge>
                </div>

                <div className="pr-suggest-metrics">
                  <span>{t.current}: <b>{state.formatMoney(item.currentPrice, item.currency)}</b></span>
                  <span>{t.cost}: <b>{state.formatMoney(item.cost, item.currency)}</b></span>
                  <span>{t.margin}: <b>{formatBps(item.currentMarginBps)}</b></span>
                  <span>{t.floor}: <b>{state.formatMoney(item.floorPrice, item.currency)}</b></span>
                  <span>{t.rivalMin}: <b>{state.formatMoney(item.rivalMin, item.currency)}</b></span>
                  <span>{t.rivalMedian}: <b>{state.formatMoney(item.rivalMedian, item.currency)}</b></span>
                  <span>{t.rivals}: <b>{formatNumber(item.rivalCount)}</b></span>
                  <span>{t.suggested}: <b>{state.formatMoney(item.suggestedPrice, item.currency)}</b></span>
                </div>

                {item.reason === 'rival_below_floor' ? <p className="pr-suggest-note">{t.holdFloorNote}</p> : null}
                {item.reason === 'missing_cost' ? <p className="pr-suggest-note">{t.missingCostNote}</p> : null}

                {item.status === 'pending' ? (
                  <div className="pr-suggest-actions">
                    <MoneyBox
                      hideLabel
                      label={t.customPrice}
                      placeholder={t.customPrice}
                      currency={item.currency}
                      disabled={busy}
                      value={draft}
                      onValueChange={(value) => state.setDraft(item.row, value)}
                    />
                    <Input
                      aria-label={t.note}
                      placeholder={t.note}
                      value={note}
                      onChange={(e) => state.setNote(item.row, e.target.value)}
                    />
                    <Button size="sm" disabled={busy || !draft.trim()} onClick={() => void onApprove(item)}>
                      {t.apply}
                    </Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void onDismiss(item)}>
                      {t.dismiss}
                    </Button>
                  </div>
                ) : item.decision ? (
                  <p className="pr-suggest-note">
                    {t[item.decision.status]} · {item.decision.reason}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
