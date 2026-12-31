// uihub: siso:bos-permission-denied
// "You cannot do this yet" as one honest line: what you tried, the right it needs, who grants it, and one button to ask
// (it then says the request is waiting). Not a tall card, not a blank page.
import { Lock, Send } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './people.css'

export interface PermissionDeniedProps extends BosCommon {
  /** What the person tried, as a verb phrase: "xem giá vốn", "duyệt phiếu chi". */
  what: string
  /** The right it needs, in words: "Xem giá vốn". */
  right?: string
  /** Who can grant it: a name or a role. */
  owner?: string
  /** Asks for the right; leave out to hide the button. */
  onRequest?: () => void
  /** The request was sent and waits. */
  requested?: boolean
}

export function PermissionDenied({ what, right, owner, onRequest, requested, status, why, onRetry, readOnly, className }: PermissionDeniedProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('perm.label')} height={56}>
      {() => (
        <div className={['bos bos-perm', className].filter(Boolean).join(' ')} role="status">
          <Lock className="bos-perm-icon" size={18} aria-hidden="true" />
          <p className="bos-perm-text">
            <strong dir="auto">{t('perm.title', { what })}</strong>{' '}
            {right ? <span dir="auto">{t('perm.need', { right })} </span> : null}
            <span dir="auto">{owner ? t('perm.owner', { owner }) : t('perm.ask')}</span>
            {why ? <span dir="auto"> {why}</span> : null}
          </p>
          {requested ? (
            <span className="bos-chip" data-tone="info">{owner ? t('perm.requested', { owner }) : t('perm.requestedNoOwner')}</span>
          ) : onRequest && !readOnly ? (
            <Button size="sm" variant="outline" onClick={onRequest}><Send aria-hidden="true" />{t('perm.request')}</Button>
          ) : null}
        </div>
      )}
    </BosFrame>
  )
}
