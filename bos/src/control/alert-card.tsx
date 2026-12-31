// uihub: siso:bos-alert-card
// One fault sorted into fixes itself, machine, assistant or person; one decisive action; visibly comes back if it returns.
import { BellOff, Bot, Cpu, Repeat, UserRound, Wrench } from 'lucide-react'
import { Button, formatNumber, formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { shouldPageHuman, type AlertOwner, type ControlAlert } from './control-core.ts'
import './control.css'

export interface AlertCardProps extends BosCommon {
  alert: ControlAlert
  /** The single action for this fault. */
  onAction?: (alert: ControlAlert) => void
}

const OWNER_ICON: Record<AlertOwner, typeof Wrench> = {
  self: Wrench,
  machine: Cpu,
  assistant: Bot,
  person: UserRound,
}

const OWNER_TONE: Record<AlertOwner, 'quiet' | 'info' | 'warn' | 'crit'> = {
  self: 'quiet',
  machine: 'info',
  assistant: 'warn',
  person: 'crit',
}

export function AlertCard({ alert, onAction, readOnly, status, why, onRetry, className }: AlertCardProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('alert.label')} height={128}>
      {() => {
        const OwnerIcon = OWNER_ICON[alert.owner]
        const pagesHuman = shouldPageHuman(alert.owner)
        const returnedCount = alert.occurrences && alert.occurrences > 1 ? alert.occurrences : alert.returned ? 2 : 0

        return (
          <article
            className={['bos bos-alert', className].filter(Boolean).join(' ')}
            data-owner={alert.owner}
            data-returned={alert.returned || returnedCount > 1 ? 'true' : undefined}
            data-pages={pagesHuman ? 'true' : 'false'}
          >
            <div className="bos-alert-top">
              <div className="bos-alert-tags">
                <span className="bos-chip" data-tone={OWNER_TONE[alert.owner]}>
                  <OwnerIcon size={12} aria-hidden="true" />
                  <span>{t(`alert.owner.${alert.owner}`)}</span>
                </span>
                {returnedCount > 0 ? (
                  <span className="bos-chip bos-num" data-tone="crit">
                    <Repeat size={12} aria-hidden="true" />
                    <span>{t('alert.returned', { count: returnedCount })}</span>
                  </span>
                ) : null}
                {!pagesHuman ? (
                  <span className="bos-chip" data-tone="quiet">
                    <BellOff size={12} aria-hidden="true" />
                    <span>{t('alert.noPage')}</span>
                  </span>
                ) : null}
              </div>
              {alert.lastSeenAt ? (
                <span className="bos-sub bos-num">{t('alert.seenAt', { at: formatVnDateTime(alert.lastSeenAt) })}</span>
              ) : null}
            </div>

            <h3 className="bos-alert-title"><Trunc lines={2}>{alert.title}</Trunc></h3>
            {alert.detail ? <p className="bos-alert-detail">{alert.detail}</p> : null}

            <div className="bos-alert-foot">
              <div className="bos-alert-meta">
                {alert.occurrences && alert.occurrences > 0 ? <span className="bos-num">×{formatNumber(alert.occurrences)}</span> : null}
              </div>
              {onAction && !readOnly ? (
                <Button size="sm" variant={alert.owner === 'person' ? 'default' : 'outline'} onClick={() => onAction(alert)}>
                  {alert.actionLabel ?? t('alert.act')}
                </Button>
              ) : null}
            </div>
          </article>
        )
      }}
    </BosFrame>
  )
}
