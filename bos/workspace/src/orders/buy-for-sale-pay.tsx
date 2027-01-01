// origin: siso build. Presentational deposit/full-payment, VietQR preview and invoice toggle for "Mua để bán".
import { Plus, X } from 'lucide-react'
import { Button, Card, CardContent, Select } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { PayWay } from '../base/model.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { fill } from '../base/money-say.ts'
import { words } from '../base/words.ts'
import { qrGrid, codePath } from '../print/door.ts'
import { exact } from '../till/said.ts'
import { formatPayDraftAmount, parseBuyForSaleDrafts, transferQrPreview, type BuyForSalePayDraft } from './buy-for-sale.ts'

export type PayDraft = BuyForSalePayDraft
export const parsedPayments = parseBuyForSaleDrafts

const WAYS: readonly PayWay[] = ['cash', 'transfer', 'card']
const PCTS = [30, 50, 100] as const

const usePayT = words({
  title: 'Payment & invoice',
  makeBill: 'Create invoice right now',
  quick: 'Deposit / quick fill',
  debtOnly: 'Pay later',
  way: 'Payment method',
  cash: 'Cash',
  transfer: 'Bank transfer',
  card: 'Card',
  amount: 'Amount',
  addWay: 'Add payment method',
  remove: 'Remove',
  total: 'Order total',
  paidNow: 'Paid now',
  owed: 'Remaining balance',
  over: 'Paid amount exceeds the amount still owed.',
  qrFor: 'Scan to transfer {sum}',
}, {
  title: 'Thanh toán & hoá đơn',
  makeBill: 'Tạo hoá đơn luôn',
  quick: 'Khách trả trước',
  debtOnly: 'Ghi nợ',
  way: 'Cách thanh toán',
  cash: 'Tiền mặt',
  transfer: 'Chuyển khoản',
  card: 'Thẻ',
  amount: 'Số tiền',
  addWay: 'Thêm cách trả',
  remove: 'Bỏ',
  total: 'Tổng đơn',
  paidNow: 'Khách trả trước',
  owed: 'Còn nợ',
  over: 'Số tiền trả trước lớn hơn số còn phải trả.',
  qrFor: 'Quét để chuyển {sum}',
})

export function SalePaySection({
  total, owed, currency, customer, hasBill, canMakeBill = true, makeBill, onMakeBill, rows, onRows, disabled,
}: {
  total: number; owed: number; currency: string; customer: string; hasBill?: boolean; canMakeBill?: boolean
  makeBill: boolean; onMakeBill: (next: boolean) => void
  rows: PayDraft[]; onRows: (next: PayDraft[]) => void; disabled?: boolean
}) {
  const box = useBox(), house = useHouse(), t = usePayT()
  const { sum: paidNow, bad, transferSum } = parseBuyForSaleDrafts(rows, currency)
  const over = paidNow > owed, remaining = Math.max(0, owed - paidNow)
  const wayLabel: Record<PayWay, string> = { cash: t.cash, transfer: t.transfer, card: t.card, other: t.cash }
  const qr = !over ? transferQrPreview(box, house, customer, transferSum, currency) : null
  const grid = qr ? qrGrid(qr.payload) : null, side = grid ? grid.length + 8 : 0
  const setRow = (index: number, part: Partial<PayDraft>) => onRows(rows.map((r, i) => (i === index ? { ...r, ...part } : r)))
  const setQuick = (cents: number) => onRows([{ way: rows[0]?.way ?? 'transfer', amount: cents > 0 ? formatPayDraftAmount(cents, currency) : '' }])

  return (
    <Card size="sm">
      <CardContent className="ws-ord-bfs">
        <strong>{t.title}</strong>
        {!hasBill && canMakeBill ? (
          <label className="ws-ord-tick">
            <input type="checkbox" checked={makeBill} disabled={disabled} onChange={(e) => onMakeBill(e.target.checked)} />
            <span>{t.makeBill}</span>
          </label>
        ) : null}
        <div className="ws-ord-bfs-actions ws-ord-bfs-quick" role="group" aria-label={t.quick}>
          <span className="ws-ord-bfs-empty">{t.quick}</span>
          <Button type="button" size="sm" variant="outline" disabled={disabled || owed <= 0} onClick={() => setQuick(0)}>{t.debtOnly}</Button>
          {PCTS.map((pct) => (
            <Button key={pct} type="button" size="sm" variant="outline" disabled={disabled || owed <= 0} onClick={() => setQuick(Math.round((owed * pct) / 100))}>
              {pct}%
            </Button>
          ))}
        </div>
        {rows.map((row, index) => (
          <div key={index} className="ws-ord-bfs-nums">
            <label className="ws-ord-bfs-select">
              <span>{t.way}</span>
              <Select className="ws-box" aria-label={t.way} value={row.way} disabled={disabled} onChange={(e) => setRow(index, { way: e.target.value as PayWay })}>
                {WAYS.map((w) => <option key={w} value={w}>{wayLabel[w]}</option>)}
              </Select>
            </label>
            <div className="ws-ord-bfs-payrow">
              <MoneyBox label={t.amount} currency={currency} value={row.amount} onValueChange={(amount) => setRow(index, { amount })} />
              {index > 0 ? (
                <Button type="button" size="sm" variant="ghost" disabled={disabled} aria-label={t.remove} onClick={() => onRows(rows.filter((_, i) => i !== index))}>
                  <X aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          </div>
        ))}
        {rows.length < 3 ? (
          <div>
            <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => onRows([...rows, { way: 'cash', amount: '' }])}>
              <Plus aria-hidden="true" />{t.addWay}
            </Button>
          </div>
        ) : null}
        {grid && qr ? (
          <div className="ws-ord-bfs-qr">
            <p className="ws-ord-bfs-empty">{fill(t.qrFor, { sum: exact(transferSum, currency) })} · {qr.holder}</p>
            <svg viewBox={`0 0 ${side} ${side}`} width={144} height={144} role="img" aria-label="VietQR" shapeRendering="crispEdges">
              <rect width={side} height={side} fill="#fff" />
              <path d={codePath(grid, 4)} fill="#000" />
            </svg>
          </div>
        ) : null}
        <div className="ws-ord-bfs-summary">
          <div><span>{t.total}</span><b>{exact(total, currency)}</b></div>
          <div><span>{t.paidNow}</span><b>{exact(paidNow, currency)}</b></div>
          <div><span>{t.owed}</span><b>{exact(remaining, currency)}</b></div>
        </div>
        {over || bad ? <p role="alert" className="ws-ord-after" data-wrong="">{t.over}</p> : null}
      </CardContent>
    </Card>
  )
}
