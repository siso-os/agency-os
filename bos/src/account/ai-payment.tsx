// origin: siso build. How the AI is paid for, on the billing page: whose key or credit, what is used and left, why the next call is refused, and what the
// month brought. It shows the figures it is given and never works one out.
import { KeyRound, TriangleAlert, Wallet } from 'lucide-react'
import { Button, getLocale, intlLocale, numberFormat } from '@siso-blocks/ui'
import { SpendMeter } from '../control/index.ts'
import { formatMicroUsd, type AiFundingView, type AiReceiptView, type AiRefusal } from '../core/ai-funding.ts'
import { useBosT, type BosKey } from './say.ts'
import './account.css'

const MODE: Record<AiFundingView['mode'], [name: BosKey, line: BosKey, end: BosKey]> = {
  byok: ['acctAi.byok', 'acctAi.byokLine', 'acctAi.byokEnd'],
  prepaid_wallet: ['acctAi.wallet', 'acctAi.walletLine', 'acctAi.walletEnd'],
  managed_cap: ['acctAi.managed', 'acctAi.managedLine', 'acctAi.managedEnd'],
}
const WHY: Record<AiRefusal, [title: BosKey, line: BosKey, act: BosKey]> = {
  PAYMENT_REQUIRED_INSUFFICIENT_FUNDS: ['acctAi.noFunds', 'acctAi.noFundsLine', 'acctAi.topUp'],
  PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED: ['acctAi.atCap', 'acctAi.atCapLine', 'acctAi.raise'],
  PAYMENT_REQUIRED_BYOK_KEY_MISSING: ['acctAi.noKey', 'acctAi.noKeyLine', 'acctAi.connect'],
  PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED: ['acctAi.atAllowance', 'acctAi.atAllowanceLine', 'acctAi.raise'],
}
const KEY = { connected: ['acctAi.keyOn', 'ok'], missing: ['acctAi.keyOff', 'crit'], unknown: ['acctAi.keyUnknown', 'quiet'] } as const

export interface AiPaymentProps { funding: AiFundingView; receipt?: AiReceiptView | null; readOnly?: boolean; onFix?: (why: AiRefusal) => void; /** Its host already says what this is. */ inner?: boolean }

export function AiPayment({ funding, receipt, readOnly, onFix, inner }: AiPaymentProps) {
  const t = useBosT(), [name, line, end] = MODE[funding.mode], why = funding.refusal ? WHY[funding.refusal] : null, Icon = funding.mode === 'byok' ? KeyRound : Wallet
  const key = funding.credential ? KEY[funding.credential] : null, sum = (value: bigint | null) => value === null ? t('acctAi.unknown') : formatMicroUsd(value)
  return (
    <section className="bos-acct-section" aria-label={t('acctAi.title')}>
      {why ? (
        <div className="bos-bill-alert" role="alert" data-http={funding.httpStatus}>
          <TriangleAlert size={20} aria-hidden="true" />
          <div className="bos-bill-alert-body"><b>{t(why[0])}</b><p>{t(why[1])}</p></div>
          {onFix && !readOnly ? <div className="bos-bill-alert-actions"><Button size="sm" onClick={() => onFix(funding.refusal!)}>{t(why[2])}</Button></div> : null}
        </div>
      ) : null}
      {inner ? null : <h2 className="bos-acct-h2">{t('acctAi.title')}</h2>}
      <div className="bos-bill-ai-mode" data-mode={funding.mode}>
        <Icon size={20} aria-hidden="true" />
        <div><b>{t(name)}</b><p>{t(line)}</p></div>
        {key ? <span className="bos-chip" data-tone={key[1]}>{t(key[0])}</span> : null}
      </div>
      <SpendMeter title={t('acctAi.month')} atCapAction={t(end)} funding={funding} />
      {funding.costUnknown ? <p className="bos-acct-lead">{t('acctAi.partly')}</p> : null}
      {funding.topUpMicroUsd === null ? null : <p className="bos-acct-lead">{t('acctAi.suggest', { amount: formatMicroUsd(funding.topUpMicroUsd) })}</p>}
      {receipt ? (
        <div className="bos-bill-ai-receipt">
          <h3 className="bos-acct-h3">{t('acctAi.receipt')}</h3>
          <dl>
            <div><dt>{t('acctAi.cost')}</dt><dd className="bos-num">{formatMicroUsd(receipt.costMicroUsd)}</dd></div>
            <div><dt>{t('acctAi.hours')}</dt><dd className="bos-num">{receipt.hours === null ? t('acctAi.unknown') : numberFormat(intlLocale(getLocale()), { maximumFractionDigits: 1 }).format(receipt.hours)}</dd></div>
            <div><dt>{t('acctAi.worth')}</dt><dd className="bos-num">{sum(receipt.worthMicroUsd)}</dd></div>
            <div><dt>{t('acctAi.found')}</dt><dd className="bos-num">{formatMicroUsd(receipt.foundMicroUsd)}</dd></div>
            <div data-total=""><dt>{t('acctAi.net')}</dt><dd className="bos-num">{sum(receipt.netMicroUsd)}</dd></div>
          </dl>
        </div>
      ) : null}
    </section>
  )
}
