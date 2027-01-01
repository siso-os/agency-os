// Owner/approver queue for supplier retail prices waiting for a yes, plus per-category minimum margin settings.
import { useState } from 'react'
import { Check, RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import { Button, Input, StatusBadge, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Fold } from '@siso-blocks/bos/desk'
import { minorDigits } from '@siso-blocks/bos'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { Bar } from '../base/page-bar.tsx'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import { money as formatMoney } from '../fields/values.ts'
import { canApprovePrices, categoryFloors, waitingPrices, type WaitingPriceItem } from './price-wait.ts'

const useText = words({
  title: 'Supplier prices to approve',
  back: 'Products',
  empty: 'No supplier retail prices waiting for approval',
  emptyWhy: 'When a supplier sheet carries a suggested retail price, it waits here until you approve it.',
  forbidden: 'Only owners and authorized approvers can review supplier retail prices.',
  overdue: 'Overdue',
  supplierRetail: 'Supplier retail',
  current: 'Current price',
  cost: 'Cost',
  provisional: 'Suggested ({pct}% floor)',
  belowCost: 'Below cost',
  lowMargin: 'Low margin (<{pct}%)',
  noCost: 'No cost on file',
  modelDiffers: 'Model differs',
  approve: 'Approve',
  keepCurrent: 'Keep ours',
  undo: 'Undo last approval',
  settings: 'Category margin floors',
  defaultFloor: 'Default minimum markup (%)',
  overdueDays: 'Flag overdue after (days)',
  warns: 'Only warn, never stop a price below it',
  saveSettings: 'Save floors',
  savedSettings: 'Margin floors saved',
  approved: 'Approved selling price',
  dismissed: 'Kept current selling price',
  undone: 'Reverted approved prices',
  reason: 'Reason for low-margin approval',
}, {
  title: 'Giá bán lẻ từ NCC chờ duyệt',
  back: 'Sản phẩm',
  empty: 'Không có giá bán lẻ nhà cung cấp nào đang chờ duyệt',
  emptyWhy: 'Khi bảng nhà cung cấp có giá bán lẻ gợi ý, giá sẽ chờ tại đây cho đến khi bạn duyệt.',
  forbidden: 'Chỉ chủ cửa hàng hoặc người được uỷ quyền mới duyệt giá bán lẻ từ nhà cung cấp.',
  overdue: 'Quá hạn',
  supplierRetail: 'Giá lẻ NCC gợi ý',
  current: 'Giá hiện tại',
  cost: 'Giá nhập',
  provisional: 'Đề xuất (sàn {pct}%)',
  belowCost: 'Bán lỗ',
  lowMargin: 'Lãi thấp (dưới {pct}%)',
  noCost: 'Chưa có giá nhập',
  modelDiffers: 'Lệch mã model',
  approve: 'Duyệt giá',
  keepCurrent: 'Giữ giá cũ',
  undo: 'Hoàn tác đợt duyệt vừa rồi',
  settings: 'Sàn lãi tối thiểu theo danh mục',
  defaultFloor: 'Sàn lãi mặc định (% trên giá nhập)',
  overdueDays: 'Báo quá hạn sau (ngày)',
  warns: 'Chỉ cảnh báo, không chặn giá thấp hơn',
  saveSettings: 'Lưu sàn lãi',
  savedSettings: 'Đã lưu sàn lãi theo danh mục',
  approved: 'Đã duyệt giá bán',
  dismissed: 'Đã giữ giá hiện tại',
  undone: 'Đã hoàn tác đợt duyệt giá',
  reason: 'Lý do duyệt giá lãi thấp',
})

const fill = (s: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), s)

export default function PriceWaitView() {
  const box = useBox(), house = useHouse(), me = useMe(), t = useText(), { toast } = useToast()
  const money = (cents: number, currency: string) => formatMoney(cents / 10 ** minorDigits(currency), currency, currency === house.currency, true)
  const allowed = canApprovePrices(box, me)
  const queue = waitingPrices(box)
  const { floors, categories } = categoryFloors(box)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [lastRun, setLastRun] = useState<string | null>(null)
  const [defaultPct, setDefaultPct] = useState(String(floors.defaultPct))
  const [overdueDays, setOverdueDays] = useState(String(floors.overdueDays))
  const [warns, setWarns] = useState(!!house.marginFloors?.warns)
  const [catPcts, setCatPcts] = useState<Record<string, string>>(() =>
    Object.fromEntries(categories.map((c) => [c.id, String(c.pct)])),
  )

  if (!allowed) {
    return (
      <div className="ws-sheet gd-page">
        <Bar title={t.title} say="" back={{ at: ['goods'], label: t.back }} />
        <p className="text-sm text-muted-foreground">{t.forbidden}</p>
      </div>
    )
  }

  const priceInputOf = (item: WaitingPriceItem) => {
    if (drafts[item.row] !== undefined) return drafts[item.row]!
    const initial = item.provisional && item.warning.kind !== 'ok' ? item.provisional : item.supplierRetail
    return typedOf(initial, item.currency)
  }

  const send = async (body: object) => {
    if (!box.source.priceWait) return null
    const res = await box.source.priceWait(body)
    return res.ok ? res.json() : null
  }

  const approveOne = async (item: WaitingPriceItem) => {
    const parsed = typedCents(priceInputOf(item), item.currency)
    if (parsed === undefined || !Number.isSafeInteger(parsed) || parsed <= 0) return
    const data = await send({
      action: 'approve',
      items: [{ row: item.row, price: parsed, allowLowMargin: true, confirmLarge: true, ...(reason.trim() ? { reason: reason.trim() } : {}) }],
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    }) as { runId?: string; applied?: number } | null
    if (data?.applied) {
      if (data.runId) setLastRun(data.runId)
      toast({ type: 'success', title: t.approved })
    }
  }

  const dismissOne = async (item: WaitingPriceItem) => {
    const data = await send({
      action: 'dismiss',
      items: [{ row: item.row, seller: item.seller, code: item.supplierCode, supplierRetail: item.supplierRetail }],
    }) as { dismissed?: number } | null
    if (data?.dismissed) toast({ type: 'success', title: t.dismissed })
  }

  const undoLast = async () => {
    if (!lastRun) return
    const data = await send({ action: 'undo', runId: lastRun }) as { ok?: boolean } | null
    if (data?.ok) {
      setLastRun(null)
      toast({ type: 'success', title: t.undone })
    }
  }

  const saveFloors = async () => {
    const byCategory: Record<string, number> = {}
    for (const [id, raw] of Object.entries(catPcts)) {
      const n = Number(raw)
      if (Number.isFinite(n) && n >= 0) byCategory[id] = n
    }
    const data = await send({
      action: 'save_settings',
      defaultPct: Number(defaultPct),
      overdueDays: Number(overdueDays),
      byCategory,
      warns,
    }) as { ok?: boolean } | null
    if (data?.ok) toast({ type: 'success', title: t.savedSettings })
  }

  return (
    <div className="ws-sheet gd-page grid gap-4">
      <Bar title={t.title} say="" back={{ at: ['goods'], label: t.back }} />
      {lastRun ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--sys-line)] px-3 py-2 text-sm">
          <span>{t.approved}</span>
          <Button size="sm" variant="outline" onClick={() => void undoLast()}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            {t.undo}
          </Button>
        </div>
      ) : null}

      <Fold title={t.settings} says={`${formatNumber(floors.defaultPct)}%`}>
        <div className="grid gap-3 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span>{t.defaultFloor}</span>
              <Input type="number" min={0} max={500} value={defaultPct} onChange={(e) => setDefaultPct(e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm">
              <span>{t.overdueDays}</span>
              <Input type="number" min={1} max={90} value={overdueDays} onChange={(e) => setOverdueDays(e.target.value)} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={warns} onChange={(e) => setWarns(e.target.checked)} />
            <span>{t.warns}</span>
          </label>
          {categories.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map((cat) => (
                <label key={cat.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">{cat.label} ({formatNumber(cat.products)})</span>
                  <Input
                    className="w-24"
                    type="number"
                    min={0}
                    max={500}
                    value={catPcts[cat.id] ?? String(cat.pct)}
                    onChange={(e) => setCatPcts({ ...catPcts, [cat.id]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          ) : null}
          <div>
            <Button size="sm" onClick={() => void saveFloors()}>
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              {t.saveSettings}
            </Button>
          </div>
        </div>
      </Fold>

      {queue.items.length === 0 ? (
        <Nothing scene="all-done" title={t.empty} line={t.emptyWhy} />
      ) : (
        <div className="grid gap-3">
          <Input aria-label={t.reason} placeholder={t.reason} value={reason} onChange={(e) => setReason(e.target.value)} />
          <ul className="grid gap-2">
            {queue.items.map((item) => (
              <li key={item.row} className="grid gap-2 rounded-md border border-[var(--sys-line)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{item.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {[item.code, item.category, item.supplierCode].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.overdue ? <StatusBadge tone="crit">{t.overdue}</StatusBadge> : null}
                    {item.modelMismatch ? <StatusBadge tone="warn">{t.modelDiffers}</StatusBadge> : null}
                    {item.warning.kind === 'below_cost' ? <StatusBadge tone="crit">{t.belowCost}</StatusBadge> : null}
                    {item.warning.kind === 'low_margin' ? <StatusBadge tone="warn">{fill(t.lowMargin, { pct: item.floorPct })}</StatusBadge> : null}
                    {item.warning.kind === 'no_cost' ? <span className="text-xs text-muted-foreground">{t.noCost}</span> : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <span>{t.supplierRetail}: <strong>{money(item.supplierRetail, item.currency)}</strong></span>
                  {item.currentPrice !== undefined ? <span>{t.current}: {money(item.currentPrice, item.currency)}</span> : null}
                  {item.cost !== undefined ? <span>{t.cost}: {money(item.cost, item.currency)}</span> : null}
                  {item.provisional !== undefined ? <span>{fill(t.provisional, { pct: item.floorPct })}: {money(item.provisional, item.currency)}</span> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MoneyBox
                    className="w-40"
                    hideLabel
                    label={item.name}
                    currency={item.currency}
                    value={priceInputOf(item)}
                    onValueChange={(value) => setDrafts({ ...drafts, [item.row]: value })}
                  />
                  <Button size="sm" onClick={() => void approveOne(item)}>
                    <Check className="size-3.5" aria-hidden="true" />
                    {t.approve}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void dismissOne(item)}>
                    <X className="size-3.5" aria-hidden="true" />
                    {t.keepCurrent}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
