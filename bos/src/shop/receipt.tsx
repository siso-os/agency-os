// uihub: siso:bos-receipt
// Printable receipt & tax invoice for 58 mm, 80 mm thermal rolls and A4 sheets, with real Code 128 / EAN-13 bars and
// spelled-out legal totals (VI / TH / EN) on A4. Country-neutral: tax names, rates, paper labels and currency come in.
import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Button, formatMoney, formatNumber, getLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { BarcodeSvg } from './barcode-svg.tsx'
import { addTax, lineMinor, splitTax, sumMinor } from './money.ts'
import { amountInWords, printOn, type PaperSize } from './print.ts'
import './shop.css'

export interface ReceiptParty { name: string; address?: string; taxId?: string; phone?: string }
export interface ReceiptLine { name: string; sku?: string; unit: string; qty: number; price: number }

export interface ReceiptData {
  kind: 'receipt' | 'tax' | 'credit'
  number: string
  issuedAt: string
  seller: ReceiptParty
  buyer?: ReceiptParty
  lines: readonly ReceiptLine[]
  /** Host-supplied tax name and percent rate (e.g. 'VAT', 'GST', 'Thuế GTGT'). */
  taxLabel?: string
  taxRatePct?: number
  pricesIncludeTax?: boolean
  paid?: { method: string; amount: number; change?: number }
  barcode?: string
  note?: string
  draft?: boolean
}

export interface ReceiptViewProps extends BosCommon {
  doc: ReceiptData
  /** Starting paper preset (default '80mm'). */
  paper?: PaperSize
  /** Optional host-supplied display names for paper presets. */
  paperNames?: Partial<Record<PaperSize, string>>
  /** Currency settings used for A4 spelled-out legal totals. */
  currency?: string
  minorDigits?: number
  wordsLang?: 'vi' | 'en' | 'th'
  wordsUnits?: readonly [string, string]
  money?: (minor: number) => string
}

const PAPERS: readonly PaperSize[] = ['58mm', '80mm', 'A4']

export function ReceiptView({
  doc, paper: startPaper = '80mm', paperNames, currency = 'VND', minorDigits, wordsLang, wordsUnits,
  money = formatMoney, status, why, onRetry, readOnly, className,
}: ReceiptViewProps) {
  const t = useBosT()
  const [paper, setPaper] = useState<PaperSize>(startPaper)
  const lineAmounts = doc.lines.map((l) => (l.qty * l.price < 0 ? -1 : 1) * lineMinor(Math.abs(l.qty), Math.abs(l.price)))
  const rawTotal = sumMinor(lineAmounts)
  const rate = doc.taxRatePct ?? 0
  const incl = doc.pricesIncludeTax ?? true
  const taxName = doc.taxLabel ?? 'Tax'
  const { net, tax } = rate > 0 ? (incl ? splitTax(rawTotal, rate) : addTax(rawTotal, rate)) : { net: rawTotal, tax: 0 }
  const grandTotal = incl ? rawTotal : net + tax
  const isA4 = paper === 'A4'
  const langForWords = wordsLang ?? (getLocale() === 'en' ? 'en' : 'vi')
  const digits = minorDigits ?? (currency === 'VND' || currency === 'JPY' || currency === 'KRW' ? 0 : 2)
  const majorAmount = digits === 0 ? grandTotal : grandTotal / 10 ** digits
  const barCodeValue = doc.barcode ?? doc.number

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('rcpt.label')} height={340}>{() => (
      <div className={['bos bos-paper-wrap', className].filter(Boolean).join(' ')}>
        <div className="bos-paper-bar bos-no-print">
          <div className="bos-shop-pills" role="group" aria-label={t('rcpt.label')}>
            {PAPERS.map((p) => (
              <button key={p} type="button" className="bos-shop-pill" aria-pressed={paper === p} onClick={() => setPaper(p)}>
                {paperNames?.[p] ?? p}
              </button>
            ))}
          </div>
          {!readOnly ? (
            <Button size="sm" variant="outline" onClick={() => printOn(paper)}>
              <Printer size={14} aria-hidden="true" />{t('rcpt.print')} ({paperNames?.[paper] ?? paper})
            </Button>
          ) : null}
        </div>

        <article className="bos-paper-doc" data-paper={paper} aria-label={t(`rcpt.kind_${doc.kind}`)}>
          <header className="bos-paper-head">
            <div className="bos-paper-brand">{doc.seller.name}</div>
            {doc.seller.address ? <div className="bos-paper-sub">{doc.seller.address}</div> : null}
            {doc.seller.taxId ? <div className="bos-paper-sub">{t('rcpt.taxId')}: {doc.seller.taxId}</div> : null}
            {doc.seller.phone ? <div className="bos-paper-sub">{doc.seller.phone}</div> : null}
            <div className="bos-paper-title">{t(`rcpt.kind_${doc.kind}`)}</div>
            <div className="bos-paper-sub bos-shop-mono">{t('rcpt.number')}: {doc.number} · {doc.issuedAt}</div>
          </header>

          {doc.draft ? <div className="bos-paper-draft" role="note">{t('rcpt.draft')}</div> : null}

          {doc.buyer ? (
            <div className="bos-paper-block">
              <div><b>{t('rcpt.buyer')}:</b> {doc.buyer.name}</div>
              {doc.buyer.address ? <div>{t('rcpt.address')}: {doc.buyer.address}</div> : null}
              {doc.buyer.taxId ? <div>{t('rcpt.taxId')}: {doc.buyer.taxId}</div> : null}
            </div>
          ) : null}

          <table className="bos-paper-table">
            <thead>
              <tr>
                {isA4 ? <th className="c">{t('rcpt.no')}</th> : null}
                <th>{t('rcpt.item')}</th>
                {isA4 ? <th className="c">{t('rcpt.unit')}</th> : null}
                <th className="n">{t('rcpt.qty')}</th>
                {isA4 ? <th className="n">{t('rcpt.price')}</th> : null}
                <th className="n">{t('rcpt.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {doc.lines.map((l, i) => (
                <tr key={`${l.name}-${i}`}>
                  {isA4 ? <td className="c">{i + 1}</td> : null}
                  <td>
                    <div>{l.name}</div>
                    {!isA4 ? <div className="bos-paper-sub bos-num">{formatNumber(l.qty)} {l.unit} × {money(l.price)}</div> : l.sku ? <div className="bos-paper-sub bos-shop-mono">{l.sku}</div> : null}
                  </td>
                  {isA4 ? <td className="c">{l.unit}</td> : null}
                  <td className="n">{formatNumber(l.qty)}</td>
                  {isA4 ? <td className="n">{money(l.price)}</td> : null}
                  <td className="n">{money(lineAmounts[i]!)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="bos-paper-block">
            {rate > 0 ? (
              <>
                <div className="bos-paper-row"><span>{t('rcpt.subtotal', { tax: taxName })}</span><span className="n">{money(net)}</span></div>
                <div className="bos-paper-row"><span>{t('rcpt.taxLine', { tax: taxName, rate: String(rate) })}</span><span className="n">{money(tax)}</span></div>
              </>
            ) : null}
            <div className="bos-paper-row tot"><span>{t('rcpt.total')}</span><span className="n">{money(grandTotal)}</span></div>
            {rate > 0 && incl ? <div className="bos-paper-sub">{t('rcpt.taxIncluded', { tax: taxName })}</div> : null}
            {isA4 ? (
              <p className="bos-paper-words">
                <b>{t('rcpt.inWords')}:</b> {amountInWords(majorAmount, { lang: langForWords, currency, minorDigits: digits, units: wordsUnits, even: langForWords === 'vi' })}.
              </p>
            ) : null}
          </div>

          {doc.paid ? (
            <div className="bos-paper-block">
              <div className="bos-paper-row"><span>{t('rcpt.paid')} · {doc.paid.method}</span><span className="n">{money(doc.paid.amount)}</span></div>
              {doc.paid.change !== undefined ? <div className="bos-paper-row"><span>{t('rcpt.change')}</span><span className="n">{money(doc.paid.change)}</span></div> : null}
            </div>
          ) : null}

          {barCodeValue ? (
            <div className="bos-paper-barcode">
              <BarcodeSvg code={barCodeValue} barHeight={isA4 ? 36 : 32} />
            </div>
          ) : null}

          {isA4 ? (
            <div className="bos-paper-signs">
              <div><b>{t('rcpt.signSeller')}</b><i>{t('rcpt.signHint')}</i><span className="sig-line">{doc.seller.name}</span></div>
              <div><b>{t('rcpt.signBuyer')}</b><i>{t('rcpt.signHint')}</i><span className="sig-line">{doc.buyer?.name ?? ''}</span></div>
            </div>
          ) : null}

          <footer className="bos-paper-foot">
            {doc.note ? <div>{doc.note}</div> : null}
            <div>{t('rcpt.thanks')}</div>
          </footer>
        </article>
      </div>
    )}</BosFrame>
  )
}
