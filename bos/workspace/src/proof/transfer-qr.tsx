// origin: siso build. Country-neutral transfer QR card for till receipts and invoices.
// Shows only when a regional pack with transfer QR is active; when the pack is off, renders nothing at all.
import { useEffect, useRef, useState } from 'react'
import { Check, QrCode, RotateCcw } from 'lucide-react'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { prepareTransferQr, type TransferQrPrepared } from '../base/country-pack.ts'
import type { Bill, Order, Payment } from '../base/model.ts'
import { words } from '../base/words.ts'
import { code, codePath } from '../doors/qr.ts'
import { minor } from '../money/sums.ts'
import { standingIn, transferOn, type Pot } from '../order-rules/pay.ts'
import './proof.css'

const QR_KEY_PREFIX = 'transfer-qr:'

const useT = words(
  {
    title: 'Transfer QR',
    note: 'QR only helps the customer transfer — confirm only after money arrives.',
    bank: 'Bank',
    account: 'Account',
    holder: 'Holder',
    amount: 'Amount',
    ref: 'Reference',
    txnLabel: 'Bank transaction ID',
    txnPlaceholder: 'e.g. FT26361001',
    arrived: 'Money arrived',
    arrivedDone: 'Transfer received',
    arrivedToast: 'Transfer payment booked',
    duplicateToast: 'Already booked once',
    undo: 'Undo',
    undoReason: 'Reason to undo',
    undoPlaceholder: 'Wrong amount or duplicate',
    undoConfirm: 'Confirm undo',
    cancel: 'Cancel',
    undoWaiting: 'Waiting for another person to approve the undo',
    undoneToast: 'Transfer confirmation undone',
    noBank: 'Add a business bank account to show a transfer QR.',
    unknownBank: 'Unrecognized bank, the QR code will not show',
    qrAlt: 'Bank transfer QR code',
  },
  {
    title: 'Chuyển khoản QR',
    note: 'Mã QR chỉ giúp khách chuyển khoản — chỉ xác nhận khi tiền đã về tài khoản.',
    bank: 'Ngân hàng',
    account: 'Số tài khoản',
    holder: 'Chủ tài khoản',
    amount: 'Số tiền',
    ref: 'Nội dung CK',
    txnLabel: 'Mã giao dịch ngân hàng',
    txnPlaceholder: 'VD: FT26361001',
    arrived: 'Tiền đã về',
    arrivedDone: 'Đã nhận chuyển khoản',
    arrivedToast: 'Đã ghi nhận tiền đã về',
    duplicateToast: 'Khoản này đã được ghi nhận trước đó',
    undo: 'Hoàn tác',
    undoReason: 'Lý do hoàn tác',
    undoPlaceholder: 'Nhầm giao dịch hoặc chưa về tiền',
    undoConfirm: 'Xác nhận hoàn tác',
    cancel: 'Đóng',
    undoWaiting: 'Đang chờ người khác duyệt hoàn tác',
    undoneToast: 'Đã hoàn tác xác nhận chuyển khoản',
    noBank: 'Thêm tài khoản ngân hàng của cửa hàng để hiện mã QR chuyển khoản.',
    unknownBank: 'Không nhận ra ngân hàng, mã QR sẽ không hiện',
    qrAlt: 'Mã QR chuyển khoản',
  },
)

export function TransferQr({
  kind,
  order,
  bill,
  pot,
}: {
  kind: 'receipt' | 'invoice'
  order?: Order
  bill?: Bill
  pot: Pot
}) {
  const box = useBox()
  const house = useHouse()
  const deeds = useAll('deed')
  const t = useT()
  const { toast } = useToast()
  const api = box.pack?.transferQr ? box.source.pack?.transferQr : undefined
  const local = box.localPack?.transferQr
  const [remote, setPrepared] = useState<TransferQrPrepared | null>(null)
  const [txnId, setTxnId] = useState('')
  const [busy, setBusy] = useState(false)
  const [undoId, setUndoId] = useState<string | null>(null)
  const [undoReason, setUndoReason] = useState('')
  const inFlight = useRef(false)

  const paper = kind === 'invoice' ? bill : undefined
  // What came for another invoice of the order stands on that one.
  const arrivedPayments: Payment[] = standingIn(pot.entries).filter(
    (one) => one.dir === 'in' && one.key?.startsWith(QR_KEY_PREFIX) && (!paper || !one.bill || one.bill === paper.id),
  )
  const paytoKey = house.payto && house.payto !== 'cash' ? `${house.payto.bank ?? ''}:${house.payto.number}` : 'none'
  const orderId = order?.id
  const billId = bill?.id
  const { owes, number } = transferOn(pot, paper)

  useEffect(() => {
    if (!api || owes <= 0) {
      setPrepared(null)
      return
    }
    let alive = true
    void api
      .build({ kind, ...(orderId ? { order: orderId } : {}), ...(billId ? { bill: billId } : {}) })
      .then((res) => { if (alive) setPrepared(res) })
      .catch(() => { if (alive) setPrepared(null) })
    return () => { alive = false }
  }, [api, kind, orderId, billId, owes, paytoKey])

  // Pack off: render literally nothing so existing screens do not change.
  if (!api && !local) return null
  const prepared = local ? prepareTransferQr(local, house, kind, number ?? 'DOC', owes, pot.currency) : remote
  if (kind === 'invoice' && bill && (bill.way !== 'in' || bill.state === 'draft' || bill.state === 'void')) return null
  if (owes <= 0 && !arrivedPayments.length) return null

  const confirm = async () => {
    const clean = txnId.trim()
    if (!api || !clean || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      const res = await api.arrive({
        kind,
        ...(orderId ? { order: orderId } : {}),
        ...(billId ? { bill: billId } : {}),
        bankTxnId: clean,
      })
      setTxnId('')
      toast({ type: 'success', title: res.duplicate ? t.duplicateToast : t.arrivedToast })
    } catch (error) {
      toast({ type: 'error', title: error instanceof Error ? error.message : String(error) })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const reverse = async (paymentId: string) => {
    const clean = undoReason.trim()
    if (!api || !clean || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      const result = await api.undo({ paymentId, reason: clean })
      setUndoId(null)
      setUndoReason('')
      toast('asked' in result ? { type: 'info', title: t.undoWaiting } : { type: 'success', title: t.undoneToast })
    } catch (error) {
      toast({ type: 'error', title: error instanceof Error ? error.message : String(error) })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const grid = prepared?.ready ? code(prepared.payload) : null
  const size = grid ? grid.length + 8 : 0

  return (
    <section className="ws-proof-qr" aria-label={t.title} data-pack-qr={kind}>
      <header className="ws-proof-qr-head">
        <QrCode aria-hidden="true" />
        <b>{t.title}</b>
      </header>
      {owes > 0 && prepared && !prepared.ready && prepared.reason === 'no_bank_account' ? (
        <p className="ws-proof-qr-note">{t.noBank}</p>
      ) : null}
      {owes > 0 && prepared && !prepared.ready && prepared.reason === 'unknown_bank' ? (
        <p className="ws-proof-qr-note" role="status">{t.unknownBank}</p>
      ) : null}
      {owes > 0 && prepared?.ready && grid ? (
        <div className="ws-proof-qr-body">
          <div className="ws-proof-qr-code">
            <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={t.qrAlt}>
              <rect width={size} height={size} fill="#fff" />
              <path d={codePath(grid)} fill="#000" />
            </svg>
          </div>
          <div className="ws-proof-qr-meta">
            <dl className="ws-proof-qr-dl">
              <div><dt>{t.bank}</dt><dd>{prepared.bankName}</dd></div>
              <div><dt>{t.account}</dt><dd className="tabular-nums">{prepared.account}</dd></div>
              <div><dt>{t.holder}</dt><dd>{prepared.holder}</dd></div>
              <div><dt>{t.amount}</dt><dd className="tabular-nums"><b>{minor(prepared.amountMinor, prepared.currency, undefined, true)}</b></dd></div>
              <div><dt>{t.ref}</dt><dd><code>{prepared.reference}</code></dd></div>
            </dl>
            <p className="ws-proof-qr-note">{t.note}</p>
            {api && <form
              className="ws-proof-qr-form"
              onSubmit={(event) => {
                event.preventDefault()
                void confirm()
              }}
            >
              <label className="ws-proof-qr-field">
                <span>{t.txnLabel}</span>
                <Input
                  value={txnId}
                  placeholder={t.txnPlaceholder}
                  autoComplete="off"
                  onChange={(event) => setTxnId(event.target.value)}
                />
              </label>
              <Button type="submit" disabled={busy || !txnId.trim()}>
                <Check aria-hidden="true" />
                <span>{t.arrived}</span>
              </Button>
            </form>}
          </div>
        </div>
      ) : null}
      {arrivedPayments.length ? (
        <ul className="ws-proof-qr-done">
          {arrivedPayments.map((payment) => {
            const ref = payment.key?.slice(QR_KEY_PREFIX.length) ?? ''
            const waiting = deeds.some(deed => deed.state === 'asks' && deed.gates && deed.changes.some(
              change => change.of === 'payment' && (change.now as Payment | null)?.turns === payment.id,
            ))
            const openUndo = !waiting && undoId === payment.id
            return (
              <li key={payment.id}>
                <div className="ws-proof-qr-row">
                  <span>
                    <Check aria-hidden="true" />
                    <b>{t.arrivedDone}</b>
                    <small className="tabular-nums">
                      {minor(payment.amount, payment.currency, undefined, true)}
                      {ref ? ` · ${ref}` : ''}
                    </small>
                  </span>
                  {!api || waiting || openUndo ? null : (
                    <Button type="button" variant="outline" size="sm" onClick={() => setUndoId(payment.id)}>
                      <RotateCcw aria-hidden="true" />
                      <span>{t.undo}</span>
                    </Button>
                  )}
                </div>
                {waiting ? <small role="status">{t.undoWaiting}</small> : null}
                {api && openUndo ? (
                  <form
                    className="ws-proof-qr-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void reverse(payment.id)
                    }}
                  >
                    <label className="ws-proof-qr-field">
                      <span>{t.undoReason}</span>
                      <Input
                        value={undoReason}
                        placeholder={t.undoPlaceholder}
                        autoComplete="off"
                        onChange={(event) => setUndoReason(event.target.value)}
                      />
                    </label>
                    <div className="ws-proof-qr-acts">
                      <Button type="submit" disabled={busy || !undoReason.trim()}>
                        {t.undoConfirm}
                      </Button>
                      <Button type="button" variant="ghost" onClick={() => { setUndoId(null); setUndoReason('') }}>
                        {t.cancel}
                      </Button>
                    </div>
                  </form>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
