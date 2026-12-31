// uihub: siso:bos-loyalty-card
// Loyalty member card: points balance, rewards catalog, single-use coupons with snapshotted terms, version-checked
// redemptions (with conflict reload), and optional staff PIN gate for manual point adjustments.
import { useState } from 'react'
import { Gift, Lock, Ticket, TriangleAlert } from 'lucide-react'
import { Button, StatusBadge, formatNumber } from '@siso-blocks/ui'
import { Face } from '../art/index.ts'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import type { LoyaltyAccount, LoyaltyCoupon } from './rules.ts'
import './shop.css'

export interface LoyaltyReward {
  id: string
  title: string
  pointsCost: number
  terms: string
}

export interface LoyaltyCardProps extends BosCommon {
  account: LoyaltyAccount
  rewards: readonly LoyaltyReward[]
  /** Set when a concurrent redemption changed the balance elsewhere. */
  conflict?: boolean
  onRefresh?: () => void
  /** Passes expectedVersion so the host enforces atomic/unique point spend. */
  onRedeemReward?: (rewardId: string, expectedVersion: number) => void
  onUseCoupon?: (coupon: LoyaltyCoupon) => void
  /** Optional host-verified manager PIN check for manual point adjustments. */
  onAdjustPoints?: (delta: number, pin: string, expectedVersion: number) => boolean | void
}

export function LoyaltyCard({
  account, rewards, conflict = false, onRefresh, onRedeemReward, onUseCoupon, onAdjustPoints,
  status, why, onRetry, readOnly, className,
}: LoyaltyCardProps) {
  const t = useBosT()
  const [pinOpen, setPinOpen] = useState(false)
  const [pin, setPin] = useState('')
  const [delta, setDelta] = useState('0')
  const [pinError, setPinError] = useState(false)

  const submitAdjust = () => {
    const n = Math.trunc(Number(delta) || 0)
    if (!n || !onAdjustPoints) return
    const res = onAdjustPoints(n, pin, account.version)
    if (res === false) { setPinError(true); return }
    setPinError(false)
    setPin('')
    setDelta('0')
    setPinOpen(false)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('loy.label')} height={320}>{() => (
      <div className={['bos bos-loy', className].filter(Boolean).join(' ')}>
        <div className="bos-loy-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <Face name={account.name} size={46} />
            <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
              <Trunc className="bos-title">{account.name}</Trunc>
              <span className="bos-muted bos-shop-mono" style={{ fontSize: 12 }}>
                {t('loy.member')}: {account.memberId}{account.tier ? ` · ${account.tier}` : ''}
              </span>
            </div>
          </div>
          <div style={{ textAlign: 'end' }}>
            <b className="bos-loy-pts">{formatNumber(account.points)}</b>
            <div className="bos-muted" style={{ fontSize: 11 }}>{t('loy.ptsUnit')}</div>
          </div>
        </div>

        {conflict ? (
          <div className="bos-shop-banner" data-tone="warn" role="alert">
            <span className="bos-shop-banner-msg"><TriangleAlert aria-hidden="true" />{t('loy.conflict')}</span>
            {onRefresh ? <Button size="sm" variant="outline" onClick={onRefresh}>{t('loy.refresh')}</Button> : null}
          </div>
        ) : null}

        <div style={{ display: 'grid', gap: 8 }}>
          <b style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <Gift size={14} aria-hidden="true" />{t('loy.rewards')}
          </b>
          <ul className="bos-loy-list">
            {rewards.map((rw) => {
              const canAfford = account.points >= rw.pointsCost && !conflict
              return (
                <li key={rw.id} className="bos-loy-item">
                  <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                    <Trunc className="bos-sell-name">{rw.title}</Trunc>
                    <span className="bos-muted" style={{ fontSize: 12 }}>{t('loy.needPts', { count: formatNumber(rw.pointsCost) })}</span>
                  </div>
                  {!readOnly ? (
                    <Button size="sm" variant={canAfford ? 'default' : 'outline'} disabled={!canAfford} onClick={() => onRedeemReward?.(rw.id, account.version)}>
                      {t('loy.redeem')}
                    </Button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>

        <div style={{ display: 'grid', gap: 8 }}>
          <b style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <Ticket size={14} aria-hidden="true" />{t('loy.coupons')}
          </b>
          {account.coupons.length === 0 ? (
            <span className="bos-muted" style={{ fontSize: 12 }}>{t('loy.noCoupons')}</span>
          ) : (
            <ul className="bos-loy-list">
              {account.coupons.map((c) => (
                <li key={c.id} className="bos-loy-item" data-used={c.status !== 'available' || undefined}>
                  <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                    <Trunc className="bos-sell-name">{c.title}</Trunc>
                    <span className="bos-muted bos-shop-mono" style={{ fontSize: 11 }}>{c.code} · {t('loy.terms', { terms: c.termsSnapshot })}</span>
                  </div>
                  {c.status === 'used' ? (
                    <StatusBadge tone="quiet">{t('loy.used')}</StatusBadge>
                  ) : c.status === 'expired' ? (
                    <StatusBadge tone="crit">{t('loy.expired')}</StatusBadge>
                  ) : !readOnly ? (
                    <Button size="sm" variant="outline" disabled={conflict} onClick={() => onUseCoupon?.(c)}>
                      {t('loy.useCoupon')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {!readOnly && onAdjustPoints ? (
          <div style={{ display: 'grid', gap: 8 }}>
            {!pinOpen ? (
              <Button size="sm" variant="ghost" style={{ justifySelf: 'start' }} onClick={() => setPinOpen(true)}>
                <Lock size={14} aria-hidden="true" />{t('loy.adjust')}
              </Button>
            ) : (
              <div className="bos-loy-pin">
                <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                  <span className="bos-muted">+/−</span>
                  <input type="number" className="bos-shop-num-input" value={delta} onChange={(e) => setDelta(e.target.value)} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, flex: '1 1 110px' }}>
                  <span className="bos-muted">{t('loy.pinPrompt')}</span>
                  <input type="password" inputMode="numeric" autoComplete="off" className="bos-shop-input" style={{ minBlockSize: 36 }} value={pin} onChange={(e) => { setPin(e.target.value); setPinError(false) }} />
                </label>
                <Button size="sm" onClick={submitAdjust}>{t('loy.pinApply')}</Button>
                {pinError ? <span style={{ color: 'var(--sys-crit-ink)', fontSize: 12, inlineSize: '100%' }}>{t('loy.pinWrong')}</span> : null}
              </div>
            )}
          </div>
        ) : null}
      </div>
    )}</BosFrame>
  )
}
