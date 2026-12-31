// uihub: siso:bos-danger-zone
// Leave, hand over ownership, or close the business. Each action is stated plainly with its real consequence and requires
// typing the business name in ConfirmDialog before anything irreversible can run.
import { useState } from 'react'
import { ArrowRight, LogOut, Trash2 } from 'lucide-react'
import { Button, ConfirmDialog } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './account.css'

export interface HandoverCandidate {
  id: string
  name: string
  email: string
}

export interface DangerZoneProps extends BosCommon {
  businessName: string
  /** Days data stays recoverable after closing. */
  retentionDays?: number
  /** Current user is the owner (unlocks handover and close). */
  isOwner?: boolean
  candidates?: readonly HandoverCandidate[]
  onLeave?: () => void | Promise<void>
  onHandover?: (newOwnerId: string) => void | Promise<void>
  onClose?: () => void | Promise<void>
}

type ActionKind = 'leave' | 'handover' | 'close' | null

export function DangerZone({
  businessName,
  retentionDays = 30,
  isOwner = true,
  candidates = [],
  onLeave,
  onHandover,
  onClose,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: DangerZoneProps) {
  const t = useBosT()
  const [openKind, setOpenKind] = useState<ActionKind>(null)
  const [nextOwnerId, setNextOwnerId] = useState(candidates[0]?.id ?? '')
  const [doneMsg, setDoneMsg] = useState<string | null>(null)

  const runConfirm = async () => {
    if (openKind === 'leave') await onLeave?.()
    else if (openKind === 'handover' && nextOwnerId) await onHandover?.(nextOwnerId)
    else if (openKind === 'close') await onClose?.()
    setDoneMsg(t('acctDz.done'))
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('acctDz.label')} height={260}>
      {() => (
        <div className={['bos bos-dz', className].filter(Boolean).join(' ')}>
          <header className="bos-dz-head">
            <h2 className="bos-acct-h2">{t('acctDz.title')}</h2>
            {doneMsg ? <span className="bos-chip" data-tone="ok" role="status">{doneMsg}</span> : null}
          </header>

          <ul className="bos-dz-list">
            <li>
              <div className="bos-dz-info">
                <b>{t('acctDz.leaveTitle')}</b>
                <p>{t('acctDz.leaveDesc')}</p>
              </div>
              {!readOnly ? (
                <Button variant="outline" onClick={() => { setDoneMsg(null); setOpenKind('leave') }}>
                  <LogOut size={14} aria-hidden="true" />
                  {t('acctDz.leaveBtn')}
                </Button>
              ) : null}
            </li>

            <li>
              <div className="bos-dz-info">
                <b>{t('acctDz.handoverTitle')}</b>
                <p>{isOwner ? t('acctDz.handoverDesc') : t('acctDz.disabledWhy')}</p>
              </div>
              {!readOnly ? (
                <Button
                  variant="outline"
                  disabled={!isOwner || !candidates.length}
                  onClick={() => { setDoneMsg(null); setNextOwnerId(candidates[0]?.id ?? ''); setOpenKind('handover') }}
                >
                  <ArrowRight size={14} aria-hidden="true" />
                  {t('acctDz.handoverBtn')}
                </Button>
              ) : null}
            </li>

            <li data-close="">
              <div className="bos-dz-info">
                <b>{t('acctDz.closeTitle')}</b>
                <p>{isOwner ? t('acctDz.closeDesc', { days: retentionDays }) : t('acctDz.disabledWhy')}</p>
              </div>
              {!readOnly ? (
                <Button
                  variant="destructive"
                  disabled={!isOwner}
                  onClick={() => { setDoneMsg(null); setOpenKind('close') }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  {t('acctDz.closeBtn')}
                </Button>
              ) : null}
            </li>
          </ul>

          <ConfirmDialog
            open={openKind !== null}
            onOpenChange={(open) => { if (!open) setOpenKind(null) }}
            variant="danger"
            typeToConfirm={businessName}
            title={openKind === 'leave' ? t('acctDz.leaveTitle') : openKind === 'handover' ? t('acctDz.handoverTitle') : t('acctDz.closeTitle')}
            description={openKind === 'leave' ? t('acctDz.leaveDesc') : openKind === 'handover' ? t('acctDz.handoverDesc') : t('acctDz.closeDesc', { days: retentionDays })}
            confirmLabel={openKind === 'leave' ? t('acctDz.leaveBtn') : openKind === 'handover' ? t('acctDz.handoverBtn') : t('acctDz.closeBtn')}
            onConfirm={runConfirm}
          >
            {openKind === 'handover' && candidates.length ? (
              <label className="bos-dz-pick">
                <span>{t('acctDz.handoverPick')}</span>
                <select className="bos-acct-select" value={nextOwnerId} onChange={(e) => setNextOwnerId(e.target.value)}>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.email})</option>
                  ))}
                </select>
              </label>
            ) : null}
          </ConfirmDialog>
        </div>
      )}
    </BosFrame>
  )
}
