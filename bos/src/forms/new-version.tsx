// uihub: siso:bos-new-version
// Tells a person once when the app updated while their tab stayed open, and reloads only when they are not mid-typing
// or holding unsaved changes.
import { useState } from 'react'
import { useTypingNow } from '../hooks/page.ts'
import { useAfter } from '../hooks/time.ts'
import { RefreshCw } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { shouldAutoReload } from './version-engine.ts'
import './forms.css'

export interface NewVersionProps extends BosCommon {
  /** True when the server deployed a newer build than this tab loaded. */
  available: boolean
  currentVersion?: string
  nextVersion?: string
  /** True when a form on screen has unsaved changes. */
  dirty?: boolean
  /** Override reload action (defaults to `window.location.reload()`). */
  onReload?: () => void
  /** Auto-reload as soon as focus leaves any editable field and nothing is dirty. */
  autoReloadWhenIdle?: boolean
}

export function NewVersion({
  available,
  currentVersion,
  nextVersion,
  dirty = false,
  onReload,
  autoReloadWhenIdle = false,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: NewVersionProps) {
  const t = useBosT()
  const [dismissed, setDismissed] = useState(false)
  const typing = useTypingNow(), reload = onReload ?? (() => window.location.reload())
  // Runs at once when it is safe, and never while words would be lost.
  useAfter(autoReloadWhenIdle && !dismissed && !readOnly && shouldAutoReload({ hasNewVersion: available, dirty, typing }), 0, reload)

  const triggerReload = () => {
    if (readOnly) return
    if (onReload) onReload()
    else if (typeof window !== 'undefined') window.location.reload()
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ver.label')} height={64}>{() => {
      if (!available || dismissed) return null
      const waiting = typing || dirty
      return (
        <div className={['bos bos-ver', className].filter(Boolean).join(' ')} role="status" aria-live="polite">
          <div className="bos-ver-copy">
            <b>{t('ver.title')}</b>
            <small>
              {waiting ? t('ver.waiting') : t('ver.ready')}
              {currentVersion && nextVersion ? ` · ${t('ver.from', { old: currentVersion, next: nextVersion })}` : ''}
            </small>
          </div>
          {!readOnly ? (
            <div className="bos-ver-btns">
              <Button size="sm" variant="outline" onClick={() => setDismissed(true)}>{t('ver.later')}</Button>
              <Button size="sm" onClick={triggerReload}>
                <RefreshCw size={14} aria-hidden="true" />{t('ver.reload')}
              </Button>
            </div>
          ) : null}
        </div>
      )
    }}</BosFrame>
  )
}
