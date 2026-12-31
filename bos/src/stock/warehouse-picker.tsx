// uihub: siso:bos-warehouse-picker
// Pick the warehouse to ship or pick from, seeing what each holds. Warehouses short of the order are flagged and
// disabled unless `orderable` (supplier dropship/backorder) is true, in which case the option stays selectable with its
// lead note. Native radios for arrow keys and Space; long lists come a page at a time.
import { useId } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './stock.css'

export interface Warehouse {
  id: string
  name: string
  onHand: number
  /** Unit for this warehouse's count; defaults to the picker's unit. */
  unit?: string
  /** One line: the address, the district. */
  note?: string
  /** True when this warehouse can fulfil via supplier dropship/backorder even when own onHand < need. */
  orderable?: boolean
  /** Lead-time or dropship note shown when `orderable` is selected or short. */
  leadNote?: string
}

export interface StockHold {
  id: string
  qty: number
  state: 'waiting' | 'converted' | 'cancelled'
  reason: string
  /** ISO timestamp when an unpaid waiting hold expires and releases automatically. */
  expiresAt: string
}

/** Counts only active unexpired waiting holds so abandoned unpaid orders never lock inventory forever. */
export function activeHeldQty(holds: readonly StockHold[], nowIso: string): number {
  const now = Date.parse(nowIso)
  let total = 0
  for (const hold of holds) {
    if (hold.state !== 'waiting') continue
    const exp = Date.parse(hold.expiresAt)
    if (!Number.isNaN(exp) && exp <= now) continue
    total += Math.max(0, hold.qty)
  }
  return total
}

export interface WarehousePickerProps extends BosCommon {
  warehouses: Warehouse[]
  value: string | null
  onChange?: (id: string) => void
  /** How many the order needs; warehouses with less are flagged and disabled unless `orderable`. */
  need?: number
  unit?: string
}

export function WarehousePicker({ warehouses, value, onChange, need, unit: unitProp, status, why, onRetry, readOnly, className }: WarehousePickerProps) {
  const t = useBosT()
  const unit = unitProp ?? t('core.unit')
  const name = useId()
  const win = useWindow(warehouses, 50)
  const effective = (status == null || status === 'ready') && !warehouses.length ? 'empty' : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('wh.label')} height={56 * Math.min(Math.max(warehouses.length, 2), 5) + 32}>
      {() => {
        const anyPickable = need == null || warehouses.some((wh) => wh.onHand >= need || wh.orderable)
        return (
          <fieldset className={['bos bos-wh', className].filter(Boolean).join(' ')} disabled={readOnly || undefined}>
            <legend className="bos-wh-legend">
              <span>{readOnly ? t('wh.chosen') : t('wh.legend')}</span>
              {need != null ? <span className="bos-sub bos-num">{t('wh.need', { qty: formatNumber(need), unit })}</span> : null}
            </legend>
            {!anyPickable ? <p className="bos-sub bos-wh-none" role="status">{t('wh.none')}</p> : null}
            <ul className="bos-list">
              {win.shown.map((wh) => {
                const short = need != null && wh.onHand < need
                const blocked = short && !wh.orderable
                const id = `${name}-${wh.id}`
                return (
                  <li key={wh.id}>
                    <label htmlFor={id} className="bos-wh-row" data-short={blocked || undefined} data-orderable={(short && wh.orderable) || undefined} data-checked={value === wh.id || undefined}>
                      <input id={id} type="radio" name={name} value={wh.id} checked={value === wh.id} disabled={blocked && value !== wh.id} onChange={() => onChange?.(wh.id)} />
                      <span className="bos-wh-name"><Trunc>{wh.name}</Trunc>{wh.note ? <span className="bos-sub"><Trunc>{wh.note}</Trunc></span> : null}</span>
                      <span className="bos-wh-qty bos-num" data-tone={wh.onHand < 0 ? 'crit' : undefined}>{t('wh.onHand', { qty: formatNumber(wh.onHand), unit: wh.unit ?? unit })}</span>
                      {short && wh.orderable ? (
                        <span className="bos-chip" data-tone="info">{wh.leadNote ?? t('wh.orderable')}</span>
                      ) : short ? (
                        <span className="bos-chip" data-tone="warn">{t('wh.short', { qty: formatNumber(need! - wh.onHand) })}</span>
                      ) : <span />}
                    </label>
                  </li>
                )
              })}
            </ul>
            {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
          </fieldset>
        )
      }}
    </BosFrame>
  )
}
