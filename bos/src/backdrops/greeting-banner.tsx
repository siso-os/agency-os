// uihub: siso:bos-greeting-banner
// Wide cover band for the top of a home page or profile: a backdrop, one line of words, the person's picture if set,
// and an optional action. Folds to a slim horizontal line on a phone.
import { portraitOf } from '@siso-blocks/ui'
import type { ReactElement, ReactNode } from 'react'
import { Palette } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage, Button } from '@siso-blocks/ui'
import { Face } from '../art/index.ts'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Backdrop } from './backdrop.tsx'
import type { BackdropValue } from './types.ts'
import './backdrops.css'

export interface GreetingBannerProps extends BosCommon {
  /** One short line, e.g. "Good morning, An" or a profile name. */
  line: string
  /** Optional short secondary note (date, role, or single state). */
  note?: string
  /** Person's name for a portrait and fallback colour. */
  person?: string
  /** Person's portrait URL when they set one. */
  avatarUrl?: string
  /** Backdrop behind the band. */
  backdrop: BackdropValue
  /** Optional action rendered at the trailing edge. */
  action?: ReactNode
  /** Opens the backdrop customiser when provided. */
  onCustomize?: () => void
}

export function GreetingBanner({
  line,
  note,
  person,
  avatarUrl,
  backdrop,
  action,
  onCustomize,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: GreetingBannerProps): ReactElement {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('banner.label')} height={148}>
      {() => (
        <div className={['bos bos-banner-wrap', className].filter(Boolean).join(' ')}>
          <Backdrop value={backdrop} quiet="start" preview className="bos-banner">
            <div className="bos-banner-inner">
              {avatarUrl ? (
                <Avatar className="bos-banner-avatar">
                  <AvatarImage src={avatarUrl} alt={person ?? line} />
                  <AvatarFallback><img src={portraitOf(person ?? line)} alt="" /></AvatarFallback>
                </Avatar>
              ) : person ? (
                <Face name={person} size={52} className="bos-banner-face" />
              ) : null}

              <div className="bos-banner-copy">
                <h2 className="bos-banner-line"><Trunc lines={2}>{line}</Trunc></h2>
                {note ? <p className="bos-banner-note"><Trunc>{note}</Trunc></p> : null}
              </div>

              <div className="bos-banner-end">
                {action && !readOnly ? <div className="bos-banner-act">{action}</div> : null}
                {onCustomize && !readOnly ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="bos-banner-cust"
                    onClick={onCustomize}
                    aria-label={t('banner.customize')}
                  >
                    <Palette size={14} aria-hidden="true" />
                    <span>{t('banner.customize')}</span>
                  </Button>
                ) : null}
              </div>
            </div>
          </Backdrop>
        </div>
      )}
    </BosFrame>
  )
}
