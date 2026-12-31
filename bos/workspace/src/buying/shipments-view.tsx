// Import shipments holding several purchases with shared freight, duty and port costs, close/reopen, and late-cost proposals.
import { useState } from 'react'
import { Check, Lock, LockOpen, Plus, Ship, X } from 'lucide-react'
import { Button, Field, Input, SearchSelect, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { minorDigits } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Bar } from '../base/page-bar.tsx'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import { finance } from './accounts.ts'
import type { BuyTop, Shipment, ShipmentCostKind } from './kinds.ts'
import { day, sum } from './say.ts'

const useText = words({
  title: 'Import shipments',
  back: 'Buying',
  forbidden: 'Only finance and owners can manage import shipments and landed costs.',
  newTitle: 'Open import shipment',
  name: 'Shipment name',
  currency: 'Currency',
  rate: 'FX rate (optional)',
  create: 'Open shipment',
  empty: 'No import shipments yet',
  emptyWhy: 'Group purchases arriving together so shared freight, duty and port costs spread accurately by value, weight or count.',
  open: 'Open',
  closed: 'Closed',
  cancelled: 'Cancelled',
  purchases: 'Attached purchases',
  addBuy: 'Attach purchase',
  costs: 'Shared costs',
  freight: 'Freight',
  duty: 'Duty',
  port: 'Port / handling',
  customs: 'Customs',
  insurance: 'Insurance',
  inland: 'Inland delivery',
  other: 'Other',
  value: 'By value',
  weight: 'By weight',
  count: 'By count',
  amount: 'Amount',
  pending: 'not shared out yet',
  posted: 'shared out',
  addCost: 'Add cost',
  post: 'Allocate pending costs',
  close: 'Close shipment',
  reopen: 'Reopen shipment',
  proposals: 'Late-cost adjustment proposals',
  approve: 'Approve',
  reject: 'Reject',
  saved: 'Shipment updated',
}, {
  title: 'Lô nhập khẩu & chi phí phân bổ',
  back: 'Mua hàng',
  forbidden: 'Chỉ kế toán và chủ cửa hàng quản lý lô nhập khẩu và phân bổ chi phí.',
  newTitle: 'Mở lô nhập khẩu',
  name: 'Tên lô hàng',
  currency: 'Tiền tệ',
  rate: 'Tỷ giá (tuỳ chọn)',
  create: 'Mở lô hàng',
  empty: 'Chưa có lô nhập khẩu nào',
  emptyWhy: 'Gộp nhiều phiếu mua về cùng chuyến để phân bổ cước vận chuyển, thuế nhập khẩu và phí cảng theo giá trị, khối lượng hoặc số lượng.',
  open: 'Đang mở',
  closed: 'Đã đóng',
  cancelled: 'Đã huỷ',
  purchases: 'Phiếu mua trong lô',
  addBuy: 'Gắn phiếu mua',
  costs: 'Chi phí chung',
  freight: 'Cước vận chuyển',
  duty: 'Thuế nhập khẩu',
  port: 'Phí cảng',
  customs: 'Hải quan',
  insurance: 'Bảo hiểm',
  inland: 'Vận chuyển nội địa',
  other: 'Chi phí khác',
  value: 'Theo giá trị',
  weight: 'Theo khối lượng',
  count: 'Theo số lượng',
  amount: 'Số tiền',
  pending: 'chưa phân bổ',
  posted: 'đã phân bổ',
  addCost: 'Thêm chi phí',
  post: 'Phân bổ chi phí chờ',
  close: 'Đóng lô hàng',
  reopen: 'Mở lại lô hàng',
  proposals: 'Đề xuất điều chỉnh chi phí đến muộn',
  approve: 'Duyệt',
  reject: 'Từ chối',
  saved: 'Đã cập nhật lô nhập khẩu',
})

export function ShipmentsView() {
  const box = useBox(), house = useHouse(), t = useText(), { toast } = useToast()
  const allowed = finance(box, box.one('person', box.me))
  const shipments = [...useAll('shipment')].sort((a, z) => z.at - a.at)
  const buys = useAll('buy').filter((b) => b.state !== 'off')
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState(house.currency)
  const [rate, setRate] = useState('')
  const [pickBuy, setPickBuy] = useState<Record<string, string | null>>({})
  const [costKind, setCostKind] = useState<ShipmentCostKind>('freight')
  const [costBasis, setCostBasis] = useState<BuyTop['by']>('value')
  const [costAmount, setCostAmount] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const sayMoney = (cents: number) => sum(cents, house.currency, true)

  if (!allowed) {
    return (
      <div className="ws-sheet ws-work">
        <Bar title={t.title} say="" back={{ at: ['buying'], label: t.back }} />
        <p className="text-sm text-muted-foreground">{t.forbidden}</p>
      </div>
    )
  }

  const send = async (body: object) => {
    if (!box.source.shipments) return null
    setBusy(true)
    try {
      const res = await box.source.shipments(body)
      return res.ok ? res.json() : null
    } finally { setBusy(false) }
  }

  const createShipment = async () => {
    if (!name.trim()) return
    const res = await send({ action: 'create', name: name.trim(), currency: currency.trim().toUpperCase() || house.currency, ...(rate.trim() ? { rate: rate.trim() } : {}) })
    if (res) { setName(''); setRate(''); toast({ type: 'success', title: t.saved }) }
  }

  const addCost = async (s: Shipment) => {
    const raw = Number(costAmount[s.id] ?? '')
    const amt = Math.round(raw * 10 ** minorDigits(s.currency))
    if (!Number.isSafeInteger(amt) || amt <= 0) return
    const res = await send({ action: 'add_cost', shipmentId: s.id, kind: costKind, by: costBasis, amount: amt, currency: s.currency, words: t[costKind] })
    if (res) { setCostAmount({ ...costAmount, [s.id]: '' }); toast({ type: 'success', title: t.saved }) }
  }

  return (
    <div className="ws-sheet ws-work grid gap-4">
      <Bar title={t.title} say="" back={{ at: ['buying'], label: t.back }} />

      <section className="grid gap-3 rounded-md border border-[var(--sys-line)] p-3">
        <h3 className="text-sm font-medium">{t.newTitle}</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          <Field label={t.name}>{(props) => <Input {...props} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label={t.currency}>{(props) => <Input {...props} value={currency} onChange={(e) => setCurrency(e.target.value)} />}</Field>
          <Field label={t.rate}>{(props) => <Input {...props} value={rate} onChange={(e) => setRate(e.target.value)} />}</Field>
        </div>
        <div>
          <Button size="sm" disabled={busy} onClick={() => void createShipment()}>
            <Ship className="size-3.5" aria-hidden="true" />
            {t.create}
          </Button>
        </div>
      </section>

      {shipments.length === 0 ? (
        <Nothing scene="all-done" title={t.empty} line={t.emptyWhy} />
      ) : (
        <ul className="grid min-w-0 gap-3">
          {shipments.map((s) => {
            const attached = new Set(s.buys)
            const freeBuys = buys.filter((b) => !attached.has(b.id))
            const pendingCount = s.costs.filter((c) => c.state === 'pending').length
            const proposed = s.adjustments.filter((a) => a.state === 'proposed')
            return (
              <li key={s.id} className="grid min-w-0 gap-3 overflow-hidden rounded-md border border-[var(--sys-line)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium"><span translate="no" className="notranslate">{s.number}</span> · {s.name}</div>
                    <div className="text-xs text-muted-foreground">{day(s.day)} · {s.currency}{s.rate ? ` (${s.rate.rate})` : ''} · {t[s.state]}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.state === 'open' ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void send({ action: 'close', shipmentId: s.id })}>
                        <Lock className="size-3.5" aria-hidden="true" />
                        {t.close}
                      </Button>
                    ) : s.state === 'closed' ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void send({ action: 'reopen', shipmentId: s.id })}>
                        <LockOpen className="size-3.5" aria-hidden="true" />
                        {t.reopen}
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-2 text-sm">
                  <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t.purchases} ({s.buys.length})</div>
                  <div className="flex flex-wrap gap-2">
                    {s.buys.map((id) => {
                      const b = box.one('buy', id)
                      return (
                        <span key={id} className="inline-flex items-center gap-1 rounded border border-[var(--sys-line)] px-2 py-1 text-xs">
                          {b ? <><span translate="no" className="notranslate">{b.number}</span> · {b.who}</> : <span translate="no" className="notranslate">{id}</span>}
                          {s.state === 'open' ? (
                            <button type="button" aria-label={id} onClick={() => void send({ action: 'detach', shipmentId: s.id, buyId: id })}><X className="size-3" /></button>
                          ) : null}
                        </span>
                      )
                    })}
                  </div>
                  {s.state === 'open' && freeBuys.length > 0 ? (
                    <div translate="no" className="flex flex-wrap items-end gap-2 notranslate">
                      <SearchSelect
                        label={t.addBuy}
                        placeholder={t.addBuy}
                        emptyMessage={t.addBuy}
                        value={pickBuy[s.id] ?? null}
                        onValueChange={(v) => setPickBuy({ ...pickBuy, [s.id]: v })}
                        options={freeBuys.map((b) => ({ value: b.id, label: `${b.number} · ${b.who}` }))}
                      />
                      <Button size="sm" variant="outline" disabled={busy || !pickBuy[s.id]} onClick={() => { if (pickBuy[s.id]) void send({ action: 'attach', shipmentId: s.id, buyId: pickBuy[s.id] }) }}>
                        <Plus className="size-3.5" aria-hidden="true" />
                        {t.addBuy}
                      </Button>
                    </div>
                  ) : null}
                </div>

                <div className="grid min-w-0 gap-2 text-sm">
                  <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t.costs}</div>
                  {s.costs.filter((c) => c.state !== 'removed').map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span>{c.words} · {t[c.by]} · {c.state === 'posted' ? t.posted : t.pending}</span>
                      <strong>{sayMoney(c.cents)}</strong>
                    </div>
                  ))}
                  {s.state === 'open' ? (
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <div className="max-w-full overflow-x-auto">
                        <SegmentedControl
                          label={t.costs}
                          value={costKind}
                          onValueChange={(v) => setCostKind(v as ShipmentCostKind)}
                          options={[{ value: 'freight', label: t.freight }, { value: 'duty', label: t.duty }, { value: 'port', label: t.port }]}
                        />
                      </div>
                      <div className="max-w-full overflow-x-auto">
                        <SegmentedControl
                          label={t.value}
                          value={costBasis}
                          onValueChange={(v) => setCostBasis(v as BuyTop['by'])}
                          options={[{ value: 'value', label: t.value }, { value: 'weight', label: t.weight }, { value: 'count', label: t.count }]}
                        />
                      </div>
                      <Input className="w-32" type="number" aria-label={t.amount} placeholder={t.amount} value={costAmount[s.id] ?? ''} onChange={(e) => setCostAmount({ ...costAmount, [s.id]: e.target.value })} />
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void addCost(s)}>{t.addCost}</Button>
                      {pendingCount > 0 ? (
                        <Button size="sm" disabled={busy} onClick={() => void send({ action: 'post', shipmentId: s.id })}>
                          <Check className="size-3.5" aria-hidden="true" />
                          {t.post} ({pendingCount})
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {proposed.length > 0 ? (
                  <div className="grid gap-2 text-sm">
                    <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t.proposals} ({proposed.length})</div>
                    {proposed.map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--sys-line)] px-2 py-1 text-xs">
                        <span>{a.buyNumber} · {sayMoney(a.cents)}</span>
                        <div className="flex gap-1">
                          <Button size="sm" disabled={busy} onClick={() => void send({ action: 'decide_adjustment', shipmentId: s.id, adjustmentId: a.id, approve: true })}>{t.approve}</Button>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void send({ action: 'decide_adjustment', shipmentId: s.id, adjustmentId: a.id, approve: false, why: 'Not applicable' })}>{t.reject}</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
