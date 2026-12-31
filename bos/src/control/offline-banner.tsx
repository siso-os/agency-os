// uihub: siso:bos-offline-banner
// Offline, reconnecting with backoff, or back online with what was sent. Positioned in-flow/sticky below
// safe-area-inset-top + --bos-header-h so it never covers the phone's status bar or work headers.
import { CheckCircle2, CloudOff, Lock, RefreshCw, X } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './control.css'

export type OfflineConnectionState = 'online' | 'offline' | 'reconnecting' | 'back'

export interface OfflineBannerProps extends BosCommon {
  connection: OfflineConnectionState
  /** Changes queued on this device while offline. */
  queuedCount?: number
  /** Changes successfully sent after coming back online. */
  sentCount?: number
  /** Current reconnect attempt number (1-indexed). */
  attempt?: number
  /** Seconds until the next reconnect retry (exponential backoff). */
  retryInSeconds?: number
  /** Optional wake-lock status for phones running live checklists/monitoring. */
  wakeLock?: 'granted' | 'refused' | 'unsupported'
  /** Force a reconnect attempt now. */
  onReconnectNow?: () => void
  /** Dismiss the "back online" notice. */
  onDismiss?: () => void
}

export function OfflineBanner({
  connection, queuedCount = 0, sentCount = 0, attempt, retryInSeconds,
  wakeLock, onReconnectNow, onDismiss, readOnly, status, why, onRetry, className,
}: OfflineBannerProps) {
  const t = useBosT()
  const showWakeNotice = wakeLock === 'refused' || wakeLock === 'unsupported'
  const showBar = connection !== 'online'

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('offline.label')} height={48}>
      {() => {
        if (!showBar && !showWakeNotice) return null
        const Icon = connection === 'back' ? CheckCircle2 : connection === 'reconnecting' ? RefreshCw : CloudOff
        const title =
          connection === 'offline' ? t('offline.offline')
          : connection === 'reconnecting' ? t('offline.reconnecting')
          : t('offline.back')
        const meta =
          connection === 'offline' && queuedCount > 0 ? t('offline.queued', { count: queuedCount })
          : connection === 'reconnecting' && retryInSeconds != null ? t('offline.backoff', { attempt: formatNumber(attempt ?? 1), seconds: formatNumber(Math.max(0, retryInSeconds)) })
          : connection === 'back' ? t('offline.sent', { count: sentCount })
          : ''

        return (
          <div className={['bos bos-offline-wrap', className].filter(Boolean).join(' ')}>
            {showBar ? (
              <div className="bos-offline-bar" data-state={connection} role={connection === 'offline' ? 'alert' : 'status'} aria-live="polite">
                <div className="bos-offline-lead">
                  <Icon size={16} aria-hidden="true" className={connection === 'reconnecting' ? 'bos-offline-spin' : undefined} />
                  <div className="bos-offline-copy">
                    <strong>{title}</strong>
                    {meta ? <span className="bos-offline-meta bos-num">{meta}</span> : null}
                  </div>
                </div>
                {!readOnly ? (
                  <div className="bos-offline-acts">
                    {(connection === 'offline' || connection === 'reconnecting') && onReconnectNow ? (
                      <Button size="sm" variant="outline" onClick={onReconnectNow}>{t('offline.retryNow')}</Button>
                    ) : null}
                    {connection === 'back' && onDismiss ? (
                      <Button size="sm" variant="ghost" onClick={onDismiss} aria-label={t('offline.dismiss')}><X size={14} aria-hidden="true" /></Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
            {showWakeNotice ? (
              <div className="bos-offline-wake" role="status">
                <Lock size={12} aria-hidden="true" />
                <span>{t('offline.wakeLock')}</span>
              </div>
            ) : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
