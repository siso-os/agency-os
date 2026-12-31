// uihub: siso:bos-billing-page
// Next payment, failed-payment recovery notice with deadline, how you pay (drawn card + bank transfer with an injected QR node),
// who receives invoices, and past invoices with state and download. Card numbers and references are always masked/made-up.
import { useState, type ReactNode } from 'react'
import { useBrief } from '../hooks/time.ts'
import { Check, Copy, CreditCard, Download, Landmark, Mail, Plus, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { Button, Input, StatusBadge } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import type { AiFundingView, AiReceiptView, AiRefusal } from '../core/ai-funding.ts'
import { AiPayment } from './ai-payment.tsx'
import { copyToClipboard, formatAcctDate, formatAcctMoney } from './shared.tsx'
import './account.css'

export interface FailedPaymentNotice {
  amount: number
  /** Plain explanation of what to do next. */
  whatToDo: string
  /** Grace deadline (ISO yyyy-mm-dd). */
  fixBy: string
}

export interface PaymentCard {
  id: string
  /** Brand word, e.g. "Card", "Visa", "Mastercard". */
  brand: string
  /** Masked last four digits only, e.g. "4242". */
  last4: string
  /** MM/YY */
  expiry: string
  holder: string
  isDefault?: boolean
}

export interface BankTransferDetails {
  bankName: string
  accountNumber: string
  accountHolder: string
  reference: string
  /** QR code node passed in by the host app (no QR library bundled here). */
  qr?: ReactNode
}

export type InvoiceState = 'paid' | 'open' | 'failed' | 'refunded'

export interface BillingInvoice {
  id: string
  number: string
  date: string
  amount: number
  state: InvoiceState
  downloadHref?: string
}

export interface BillingPageProps extends BosCommon {
  nextPayment?: {
    amount: number
    date: string
    autoPay?: boolean
  } | null
  failedPayment?: FailedPaymentNotice | null
  /** Payment parts are optional together: given none of them, the page shows only how the AI is paid for, and its host brings the heading. */
  cards?: readonly PaymentCard[]
  bankTransfer?: BankTransferDetails | null
  recipients?: readonly string[]
  invoices?: readonly BillingInvoice[]
  /** How the AI is paid for, worked out from live figures by the host. */
  aiFunding?: AiFundingView | null
  aiReceipt?: AiReceiptView | null
  /** The way out of a refused call: top up, raise the cap, connect a key. */
  onFixAi?: (why: AiRefusal) => void
  currency?: string
  currencyDigits?: number
  onRetryPayment?: () => void
  onUpdateMethod?: () => void
  onMakeDefaultCard?: (id: string) => void
  onAddRecipient?: (email: string) => void
  onRemoveRecipient?: (email: string) => void
  onDownloadInvoice?: (invoice: BillingInvoice) => void
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const NONE: readonly never[] = []

export function BillingPage({
  nextPayment,
  failedPayment,
  cards: givenCards,
  bankTransfer,
  recipients: givenRecipients,
  invoices: givenInvoices,
  aiFunding,
  aiReceipt,
  onFixAi,
  currency,
  currencyDigits = 0,
  onRetryPayment,
  onUpdateMethod,
  onMakeDefaultCard,
  onAddRecipient,
  onRemoveRecipient,
  onDownloadInvoice,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: BillingPageProps) {
  const t = useBosT()
  const cards = givenCards ?? NONE, recipients = givenRecipients ?? NONE, invoices = givenInvoices ?? NONE
  const pays = !aiFunding || [nextPayment, failedPayment, givenCards, bankTransfer, givenRecipients, givenInvoices].some((one) => one !== undefined)
  const [newEmail, setNewEmail] = useState('')
  const [emailErr, setEmailErr] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useBrief<string | null>(null, 1800)
  const invWin = useWindow(invoices, 10)
  const money = (v: number) => formatAcctMoney(v, currency, currencyDigits)

  const effectiveStatus = status && status !== 'ready' ? status : 'ready'

  const copy = async (key: string, value: string) => {
    const ok = await copyToClipboard(value)
    if (ok) {
      setCopiedKey(key)
    }
  }

  const addRecipient = () => {
    const email = newEmail.trim()
    if (!EMAIL_RE.test(email)) {
      setEmailErr(t('acctBill.badEmail'))
      return
    }
    setEmailErr(null)
    onAddRecipient?.(email)
    setNewEmail('')
  }

  const stateTone = (state: InvoiceState) => state === 'paid' ? 'ok' : state === 'failed' ? 'crit' : state === 'open' ? 'warn' : 'quiet'
  const stateWord = (state: InvoiceState) => state === 'paid' ? t('acctBill.statePaid') : state === 'failed' ? t('acctBill.stateFailed') : state === 'open' ? t('acctBill.stateOpen') : t('acctBill.stateRefunded')

  return (
    <BosFrame status={effectiveStatus} why={why} onRetry={onRetry} label={t('acctBill.label')} height={520}>
      {() => (
        <div className={['bos bos-acct-page bos-bill', pays ? '' : 'bos-bill-inner', className].filter(Boolean).join(' ')}>
          {pays ? <header className="bos-acct-page-head">
            <h1 className="bos-acct-h1">{t('acctBill.title')}</h1>
          </header> : null}

          {aiFunding ? <AiPayment funding={aiFunding} receipt={aiReceipt} readOnly={readOnly} onFix={onFixAi} inner={!pays} /> : null}

          {failedPayment ? (
            <div className="bos-bill-alert" role="alert">
              <TriangleAlert size={20} aria-hidden="true" />
              <div className="bos-bill-alert-body">
                <b>{t('acctBill.failedTitle', { amount: money(failedPayment.amount) })}</b>
                <p>{failedPayment.whatToDo} · {t('acctBill.failedBy', { date: formatAcctDate(failedPayment.fixBy) })}</p>
              </div>
              {!readOnly ? (
                <div className="bos-bill-alert-actions">
                  {onUpdateMethod ? <Button variant="outline" size="sm" onClick={onUpdateMethod}>{t('acctBill.updateMethod')}</Button> : null}
                  {onRetryPayment ? (
                    <Button size="sm" onClick={onRetryPayment}>
                      <RotateCcw size={14} aria-hidden="true" />
                      {t('acctBill.failedAction')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {pays ? <>
          <section className="bos-bill-next" aria-label={t('acctBill.nextPayment')}>
            <div>
              <span className="bos-muted">{t('acctBill.nextPayment')}</span>
              <div className="bos-bill-next-amount bos-num">
                {nextPayment ? money(nextPayment.amount) : '—'}
              </div>
            </div>
            <div className="bos-bill-next-meta">
              {nextPayment ? (
                <>
                  <span>{t('acctBill.dueOn', { date: formatAcctDate(nextPayment.date) })}</span>
                  <span className="bos-chip" data-tone={nextPayment.autoPay ? 'ok' : 'quiet'}>
                    {nextPayment.autoPay ? t('acctBill.autoPay') : t('acctBill.manualPay')}
                  </span>
                </>
              ) : (
                <span className="bos-muted">{t('acctBill.noUpcoming')}</span>
              )}
            </div>
          </section>

          <section className="bos-acct-section" aria-labelledby="bos-bill-methods-h">
            <h2 id="bos-bill-methods-h" className="bos-acct-h2">{t('acctBill.methods')}</h2>
            <div className="bos-bill-methods">
              {cards.map((card) => (
                <div key={card.id} className="bos-bill-card-wrap">
                  <div className="bos-bill-card" aria-label={`${card.brand} •••• ${card.last4}`}>
                    <div className="bos-bill-card-top">
                      <span className="bos-bill-chip" aria-hidden="true" />
                      <span className="bos-bill-brand">{card.brand}</span>
                    </div>
                    <div className="bos-bill-card-num bos-acct-pill-mono">•••• •••• •••• {card.last4}</div>
                    <div className="bos-bill-card-foot">
                      <span className="bos-bill-holder"><Trunc>{card.holder}</Trunc></span>
                      <span className="bos-num">{card.expiry}</span>
                    </div>
                  </div>
                  <div className="bos-bill-card-meta">
                    <span className="bos-muted">
                      <CreditCard size={14} aria-hidden="true" />
                      {t('acctBill.expires', { exp: card.expiry })}
                    </span>
                    {card.isDefault ? (
                      <span className="bos-chip" data-tone="ok">{t('acctBill.default')}</span>
                    ) : !readOnly && onMakeDefaultCard ? (
                      <Button size="xs" variant="ghost" onClick={() => onMakeDefaultCard(card.id)}>{t('acctBill.makeDefault')}</Button>
                    ) : null}
                  </div>
                </div>
              ))}

              {bankTransfer ? (
                <div className="bos-bill-bank">
                  <div className="bos-bill-bank-head">
                    <Landmark size={16} aria-hidden="true" />
                    <h3 className="bos-acct-h3">{t('acctBill.bankTransfer')}</h3>
                  </div>
                  <div className="bos-bill-bank-grid">
                    {bankTransfer.qr ? <div className="bos-bill-qr">{bankTransfer.qr}</div> : null}
                    <dl className="bos-bill-dl">
                      <div>
                        <dt>{t('acctBill.bankName')}</dt>
                        <dd>{bankTransfer.bankName}</dd>
                      </div>
                      <div>
                        <dt>{t('acctBill.accountNo')}</dt>
                        <dd className="bos-bill-copy-val">
                          <span className="bos-acct-pill-mono">{bankTransfer.accountNumber}</span>
                          <button type="button" className="bos-bill-copy" onClick={() => void copy('acct', bankTransfer.accountNumber)} aria-label={t('acctBill.copy')}>
                            {copiedKey === 'acct' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                          </button>
                        </dd>
                      </div>
                      <div>
                        <dt>{t('acctBill.accountHolder')}</dt>
                        <dd>{bankTransfer.accountHolder}</dd>
                      </div>
                      <div>
                        <dt>{t('acctBill.reference')}</dt>
                        <dd className="bos-bill-copy-val">
                          <span className="bos-acct-pill-mono">{bankTransfer.reference}</span>
                          <button type="button" className="bos-bill-copy" onClick={() => void copy('ref', bankTransfer.reference)} aria-label={t('acctBill.copy')}>
                            {copiedKey === 'ref' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                          </button>
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          <section className="bos-acct-section" aria-labelledby="bos-bill-rec-h">
            <h2 id="bos-bill-rec-h" className="bos-acct-h2">{t('acctBill.recipients')}</h2>
            <div className="bos-bill-recipients">
              <ul>
                {recipients.map((email) => (
                  <li key={email}>
                    <Mail size={14} aria-hidden="true" />
                    <span className="bos-bill-email"><Trunc>{email}</Trunc></span>
                    {!readOnly && onRemoveRecipient ? (
                      <button type="button" className="bos-bill-rm" onClick={() => onRemoveRecipient(email)} aria-label={t('acctBill.removeRecipient', { email })}>
                        <X size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
              {!readOnly ? (
                <div className="bos-bill-add">
                  <Input
                    type="email"
                    value={newEmail}
                    placeholder={t('acctBill.addEmail')}
                    aria-label={t('acctBill.addEmail')}
                    aria-invalid={emailErr ? true : undefined}
                    onChange={(e) => { setNewEmail(e.target.value); if (emailErr) setEmailErr(null) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addRecipient() } }}
                  />
                  <Button variant="outline" onClick={addRecipient}>
                    <Plus size={14} aria-hidden="true" />
                    {t('acctBill.add')}
                  </Button>
                </div>
              ) : null}
              {emailErr ? <p className="bos-bill-err" role="alert">{emailErr}</p> : null}
            </div>
          </section>

          <section className="bos-acct-section" aria-labelledby="bos-bill-inv-h">
            <h2 id="bos-bill-inv-h" className="bos-acct-h2">{t('acctBill.invoices')}</h2>
            {invoices.length ? (
              <>
                <div className="bos-bill-table-wrap">
                  <table className="bos-table">
                    <thead>
                      <tr>
                        <th scope="col">{t('acctBill.invNumber')}</th>
                        <th scope="col">{t('acctBill.invDate')}</th>
                        <th scope="col">{t('acctBill.invState')}</th>
                        <th scope="col" data-num="">{t('acctBill.invAmount')}</th>
                        <th scope="col" data-num=""><span className="bos-acct-sr">{t('acctBill.invDownload')}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {invWin.shown.map((inv) => (
                        <tr key={inv.id}>
                          <th scope="row" className="bos-acct-pill-mono">{inv.number}</th>
                          <td className="bos-num bos-muted">{formatAcctDate(inv.date)}</td>
                          <td><StatusBadge tone={stateTone(inv.state)}>{stateWord(inv.state)}</StatusBadge></td>
                          <td data-num="">{money(inv.amount)}</td>
                          <td data-num="">
                            {inv.downloadHref ? (
                              <a className="bos-bill-dl-link" href={inv.downloadHref}>
                                <Download size={14} aria-hidden="true" />
                                <span>{t('acctBill.invDownload')}</span>
                              </a>
                            ) : (
                              <Button size="xs" variant="ghost" onClick={() => onDownloadInvoice?.(inv)}>
                                <Download size={14} aria-hidden="true" />
                                <span>{t('acctBill.invDownload')}</span>
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {invWin.hasMore ? <MoreRow shown={invWin.shown.length} total={invWin.total} step={invWin.step} onMore={invWin.showMore} /> : null}
              </>
            ) : (
              <p className="bos-acct-empty">{t('acctBill.noInvoices')}</p>
            )}
          </section>
          </> : null}
        </div>
      )}
    </BosFrame>
  )
}
