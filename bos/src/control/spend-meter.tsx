// uihub: siso:bos-spend-meter
// Money or credits used against a cap, with a plain line stating what happens at the cap.
// A cap of 0 immediately shows blocked; checks run BEFORE calling any host/model turn.
import { CircleSlash, TriangleAlert } from 'lucide-react'
import { formatMoney, formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import { formatMicroUsd, type AiFundingView } from '../core/ai-funding.ts'
import type { BosCommon } from '../core/types.ts'
import { checkSpendCap } from './control-core.ts'
import './control.css'

export interface SpendMeterProps extends BosCommon {
  /** What is being metered (e.g. "AI turns this month", "SMS credits"). */
  title: string
  /** Spent so far (integer minor units when unit="money", or integer count). */
  spent?: number
  /** Cap (integer minor units or integer count). 0, or none given, blocks immediately. */
  cap?: number
  /** Plain sentence explaining what happens at the cap (e.g. "Stops before the next turn"). */
  atCapAction: string
  /** Display as money (default) or credits/count. */
  unit?: 'money' | 'credits'
  /** Warning threshold share (default 0.8 = 80%). */
  warnAt?: number
  /** The live funding of the AI, exact to a millionth of a dollar. Stands in for spent, cap, unit and warnAt. */
  funding?: AiFundingView
}

type Figures = { tone: 'ok' | 'warn' | 'crit'; blocked: boolean; pct: number | null; used: string; cap: string | null; foot: string; now: number; max: number }

export function SpendMeter({
  title, spent = 0, cap = 0, atCapAction, unit = 'money', warnAt = 0.8, funding,
  status, why, onRetry, className,
}: SpendMeterProps) {
  const t = useBosT()
  const counted = (): Figures => {
    const decision = checkSpendCap({ spent, cap, estimate: 0 })
    const safeCap = Math.max(0, cap), safeSpent = Math.max(0, spent)
    const over = safeCap > 0 && safeSpent > safeCap ? safeSpent - safeCap : 0
    const blocked = safeCap === 0 || safeSpent >= safeCap
    const showText = (v: number) => unit === 'money' ? formatMoney(v) : formatNumber(v)
    return {
      blocked, now: safeSpent, max: safeCap,
      tone: blocked ? 'crit' : safeSpent / safeCap >= warnAt ? 'warn' : 'ok',
      pct: safeCap === 0 ? 100 : Math.min(100, Math.round((safeSpent / safeCap) * 100)),
      used: showText(safeSpent), cap: showText(safeCap),
      foot: safeCap === 0 ? t('spend.capZero') : over > 0 ? t('spend.over', { amount: showText(over) }) : t('spend.remaining', { amount: showText(decision.remaining) }),
    }
  }
  const funded = (of: AiFundingView): Figures => {
    const { usedMicroUsd: used, capMicroUsd: most, remainingMicroUsd: left } = of, blocked = of.httpStatus === 402
    return {
      blocked, now: Number(used) / 1e6, max: Number(most ?? used) / 1e6,
      tone: blocked ? 'crit' : of.near ? 'warn' : 'ok',
      pct: of.usedBps === null ? null : Math.round(of.usedBps / 100),
      used: of.costUnknown ? t('spend.atLeast', { amount: formatMicroUsd(used) }) : formatMicroUsd(used), cap: most === null ? null : formatMicroUsd(most),
      foot: most === null ? t('spend.noCap') : most === 0n ? t('spend.capZero') : used > most ? t('spend.over', { amount: formatMicroUsd(used - most) }) : t('spend.remaining', { amount: formatMicroUsd(left ?? 0n) }),
    }
  }
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('spend.label')} height={124}>
      {() => {
        const is = funding ? funded(funding) : counted()

        return (
          <section className={['bos bos-spend', className].filter(Boolean).join(' ')} aria-label={title} data-tone={is.tone} data-blocked={is.blocked ? 'true' : 'false'}>
            <div className="bos-spend-hd">
              <span className="bos-spend-title"><Trunc>{title}</Trunc></span>
              {is.tone === 'crit' ? (
                <span className="bos-chip" data-tone="crit"><CircleSlash size={12} aria-hidden="true" /><span>{t(funding?.refusal === 'PAYMENT_REQUIRED_BYOK_KEY_MISSING' ? 'spend.noKey' : 'spend.reached')}</span></span>
              ) : is.tone === 'warn' ? (
                <span className="bos-chip" data-tone="warn"><TriangleAlert size={12} aria-hidden="true" /><span>{t('spend.nearCap')}</span></span>
              ) : is.pct === null ? null : (
                <span className="bos-sub bos-num">{t('spend.usedPct', { pct: formatNumber(is.pct) })}</span>
              )}
            </div>

            <div className="bos-spend-figures">
              <span className="bos-spend-used">{is.used}</span>
              {is.cap === null ? null : <span className="bos-spend-cap">{t('spend.ofCap', { cap: is.cap })}</span>}
            </div>

            {is.pct === null ? null : (
              <div className="bos-spend-track" role="meter" aria-valuenow={is.now} aria-valuemin={0} aria-valuemax={is.max} aria-label={title}>
                <span className="bos-spend-fill" data-tone={is.tone} style={{ inlineSize: `${is.pct}%` }} />
              </div>
            )}

            <div className="bos-spend-foot">
              <span className="bos-num">{is.foot}</span>
              {is.cap === null ? null : <span className="bos-spend-policy">{t('spend.atCap', { what: atCapAction })}</span>}
            </div>
          </section>
        )
      }}
    </BosFrame>
  )
}
