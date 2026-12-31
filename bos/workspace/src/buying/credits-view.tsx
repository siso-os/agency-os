// Supplier rebates, volume bonuses and credit notes: record, settle against open purchases without moving cash, and undo.
import { useState } from 'react'
import { Check, Plus, RotateCcw, X } from 'lucide-react'
import { Button, Field, Input, SearchSelect, SegmentedControl, useToast } from '@siso-blocks/bos/ui'
import { minorDigits } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Bar } from '../base/page-bar.tsx'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import { finance } from './accounts.ts'
import { activeSettlements, creditApplied, creditRemaining } from './credits.ts'
import { sellersOf } from './find.ts'
import type { SupplierCredit, SupplierCreditKind } from './kinds.ts'
import { day, sum } from './say.ts'

const useText = words({
  title: 'Supplier credits & rebates',
  back: 'Buying',
  forbidden: 'Only finance and owners can manage supplier rebates and credit notes.',
  rebate: 'Rebate',
  volume_bonus: 'Volume bonus',
  credit_note: 'Credit note',
  allowance: 'Allowance',
  return: 'Return credit',
  add: 'Record credit',
  supplier: 'Supplier',
  supplierHint: 'Pick a supplier',
  amount: 'Amount',
  ref: 'Supplier reference',
  note: 'Note',
  save: 'Save credit',
  empty: 'No supplier credits yet',
  emptyWhy: 'Record rebates, volume bonuses or credit notes here, then set them against open purchases without moving cash.',
  remaining: 'Remaining',
  applied: 'Applied',
  voided: 'Cancelled',
  settleOldest: 'Settle oldest open purchases',
  undo: 'Undo',
  void: 'Cancel',
  saved: 'Supplier credit recorded',
  settled: 'Applied to open purchases',
  undone: 'Credit settlement undone',
  cancelled: 'Credit cancelled',
  noCash: 'No cash moves; open purchase balances decrease directly.',
}, {
  title: 'Chiết khấu & ghi có nhà cung cấp',
  back: 'Mua hàng',
  forbidden: 'Chỉ kế toán và chủ cửa hàng quản lý chiết khấu và ghi có nhà cung cấp.',
  rebate: 'Chiết khấu',
  volume_bonus: 'Thưởng',
  credit_note: 'Ghi có',
  allowance: 'Giảm trừ NCC',
  return: 'Ghi có trả hàng',
  add: 'Ghi khoản mới',
  supplier: 'Nhà cung cấp',
  supplierHint: 'Chọn nhà cung cấp',
  amount: 'Số tiền',
  ref: 'Số chứng từ NCC',
  note: 'Ghi chú',
  save: 'Lưu ghi có',
  empty: 'Chưa có khoản chiết khấu hoặc ghi có nào',
  emptyWhy: 'Ghi nhận chiết khấu, thưởng doanh số hoặc ghi có từ nhà cung cấp để cấn trừ vào phiếu mua đang nợ mà không phát sinh tiền mặt.',
  remaining: 'Còn lại',
  applied: 'Đã cấn trừ',
  voided: 'Đã huỷ',
  settleOldest: 'Cấn vào phiếu nợ cũ nhất',
  undo: 'Hoàn tác',
  void: 'Huỷ',
  saved: 'Đã ghi khoản ghi có nhà cung cấp',
  settled: 'Đã cấn trừ vào phiếu mua',
  undone: 'Đã hoàn tác lần cấn trừ',
  cancelled: 'Đã huỷ khoản ghi có',
  noCash: 'Không phát sinh thu chi tiền mặt; công nợ phiếu mua giảm trực tiếp.',
})

export function CreditsView() {
  const box = useBox(), house = useHouse(), t = useText(), { toast } = useToast()
  const me = box.one('person', box.me), allowed = finance(box, me)
  const credits = [...useAll('supplierCredit')].sort((a, z) => z.at - a.at)
  const sellers = sellersOf(box)
  const [kind, setKind] = useState<SupplierCreditKind>('rebate')
  const [from, setFrom] = useState<string | null>(null)
  const [whoText, setWhoText] = useState('')
  const [amount, setAmount] = useState('')
  const [ref, setRef] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const sayMoney = (cents: number, currency: string) => sum(cents, currency, currency === house.currency)

  if (!allowed) {
    return (
      <div className="ws-sheet ws-work">
        <Bar title={t.title} say="" back={{ at: ['buying'], label: t.back }} />
        <p className="text-sm text-muted-foreground">{t.forbidden}</p>
      </div>
    )
  }

  const send = async (body: object) => {
    if (!box.source.supplierCredits) return null
    setBusy(true)
    try {
      const res = await box.source.supplierCredits(body)
      return res.ok ? res.json() : null
    } finally { setBusy(false) }
  }

  const create = async () => {
    const cents = Math.round(Number(amount) * 10 ** minorDigits(house.currency))
    const picked = sellers.find((s) => s.id === from)
    const who = picked?.name || whoText.trim()
    if (!who || !Number.isSafeInteger(cents) || cents <= 0) return
    const res = await send({ action: 'create', kind, ...(picked ? { from: picked.id } : {}), who, currency: house.currency, cents, ref, note })
    if (res) {
      setAmount(''); setRef(''); setNote('')
      toast({ type: 'success', title: t.saved })
    }
  }

  const settle = async (credit: SupplierCredit) => {
    const res = await send({ action: 'settle', creditId: credit.id })
    if (res) toast({ type: 'success', title: t.settled })
  }

  const undoSettlement = async (credit: SupplierCredit, settlementId: string) => {
    const res = await send({ action: 'undo', creditId: credit.id, settlementIds: [settlementId] })
    if (res) toast({ type: 'success', title: t.undone })
  }

  const voidCredit = async (credit: SupplierCredit) => {
    const res = await send({ action: 'void', creditId: credit.id })
    if (res) toast({ type: 'success', title: t.cancelled })
  }

  return (
    <div className="ws-sheet ws-work grid gap-4">
      <Bar title={t.title} say="" back={{ at: ['buying'], label: t.back }} />
      <p className="text-xs text-muted-foreground">{t.noCash}</p>

      <section className="grid gap-3 rounded-md border border-[var(--sys-line)] p-3">
        <h3 className="text-sm font-medium">{t.add}</h3>
        <SegmentedControl
          label={t.add}
          value={kind}
          onValueChange={(v) => setKind(v as SupplierCreditKind)}
          options={[
            { value: 'rebate', label: t.rebate },
            { value: 'volume_bonus', label: t.volume_bonus },
            { value: 'credit_note', label: t.credit_note },
          ]}
        />
        <div className="grid gap-2 sm:grid-cols-2">
          {sellers.length ? (
            <SearchSelect label={t.supplier} placeholder={t.supplierHint} emptyMessage={t.supplierHint} value={from} onValueChange={setFrom} options={sellers.map((s) => ({ value: s.id, label: s.name }))} />
          ) : (
            <Field label={t.supplier}>{(props) => <Input {...props} value={whoText} onChange={(e) => setWhoText(e.target.value)} />}</Field>
          )}
          <Field label={t.amount}>{(props) => <Input {...props} type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
          <Field label={t.ref}>{(props) => <Input {...props} value={ref} onChange={(e) => setRef(e.target.value)} />}</Field>
          <Field label={t.note}>{(props) => <Input {...props} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        </div>
        <div>
          <Button size="sm" disabled={busy} onClick={() => void create()}>
            <Plus className="size-3.5" aria-hidden="true" />
            {t.save}
          </Button>
        </div>
      </section>

      {credits.length === 0 ? (
        <Nothing scene="all-done" title={t.empty} line={t.emptyWhy} />
      ) : (
        <ul className="grid gap-2">
          {credits.map((credit) => {
            const rem = creditRemaining(credit), app = creditApplied(credit), active = activeSettlements(credit)
            return (
              <li key={credit.id} className="grid gap-2 rounded-md border border-[var(--sys-line)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium"><span translate="no" className="notranslate">{credit.number}</span> · {credit.who} · {t[credit.kind]}</div>
                    <div className="text-xs text-muted-foreground">{[day(credit.day), credit.ref, credit.note].filter(Boolean).join(' · ')}</div>
                  </div>
                  <div className="text-right text-sm">
                    <strong>{sayMoney(credit.cents, credit.currency)}</strong>
                    <div className="text-xs text-muted-foreground">
                      {credit.voided ? t.voided : `${t.remaining}: ${sayMoney(rem, credit.currency)} · ${t.applied}: ${sayMoney(app, credit.currency)}`}
                    </div>
                  </div>
                </div>
                {active.length > 0 ? (
                  <div className="grid gap-1 text-xs">
                    {active.map((s) => (
                      <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-[var(--sys-surface-2,transparent)] px-2 py-1">
                        <span>{s.buyNumber} · {sayMoney(s.cents, credit.currency)} · {day(s.day)}</span>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void undoSettlement(credit, s.id)}>
                          <RotateCcw className="size-3" aria-hidden="true" />
                          {t.undo}
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}
                {!credit.voided ? (
                  <div className="flex flex-wrap gap-2">
                    {rem > 0 ? (
                      <Button size="sm" disabled={busy} onClick={() => void settle(credit)}>
                        <Check className="size-3.5" aria-hidden="true" />
                        {t.settleOldest}
                      </Button>
                    ) : null}
                    {app === 0 ? (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void voidCredit(credit)}>
                        <X className="size-3.5" aria-hidden="true" />
                        {t.void}
                      </Button>
                    ) : null}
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
