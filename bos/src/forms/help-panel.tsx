// uihub: siso:bos-help-panel
// Contextual help drawer/panel for the current screen. Keeps explanatory prose off working screens and offers
// "Show me" buttons that point at mounted targets via the kit's Tour (driver.js).
import { useState } from 'react'
import { Compass, X } from 'lucide-react'
import { Button, Tour, type TourStep } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export interface HelpTopic {
  id: string
  title: string
  body: string
  /** CSS selector of the control on screen (kept mounted in DOM, hidden with CSS only when folded). */
  selector?: string
  /** Optional safe UI preparation (e.g. switch tab) before highlighting. */
  prepare?: () => void
}

export interface HelpShortcut { keys: string; label: string }

/** Resolve a tour target even when inside a CSS-folded container (unmounted targets return null). */
export function findTourTarget(selector: string, root: ParentNode = document): Element | null {
  try {
    return root.querySelector(selector)
  } catch {
    return null
  }
}

export interface HelpPanelProps extends BosCommon {
  title?: string
  topics: readonly HelpTopic[]
  shortcuts?: readonly HelpShortcut[]
  onClose?: () => void
  onShowMe?: (topic: HelpTopic) => void
}

export function HelpPanel({
  title,
  topics,
  shortcuts = [],
  onClose,
  onShowMe,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: HelpPanelProps) {
  const t = useBosT()
  const [tourSteps, setTourSteps] = useState<TourStep[]>([])
  const [tourOpen, setTourOpen] = useState(false)
  const [missingId, setMissingId] = useState<string | null>(null)

  const pointAt = (topic: HelpTopic) => {
    setMissingId(null)
    if (onShowMe) {
      onShowMe(topic)
      return
    }
    if (!topic.selector) return
    topic.prepare?.()
    if (typeof document !== 'undefined' && !findTourTarget(topic.selector)) {
      setMissingId(topic.id)
      return
    }
    setTourSteps([{ element: topic.selector, title: topic.title, body: topic.body, prepare: topic.prepare }])
    setTourOpen(true)
  }

  const startAll = () => {
    const withSel = topics.filter((x) => !!x.selector)
    if (!withSel.length) return
    setTourSteps(withSel.map((x) => ({ element: x.selector!, title: x.title, body: x.body, prepare: x.prepare })))
    setTourOpen(true)
  }

  const hasTargets = topics.some((x) => !!x.selector)

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('hlp.label')} height={220}>{() => (
      <aside className={['bos bos-hlp', className].filter(Boolean).join(' ')} aria-label={title ?? t('hlp.title')}>
        <div className="bos-hlp-head">
          <h3>{title ?? t('hlp.title')}</h3>
          {onClose ? (
            <Button size="sm" variant="outline" aria-label={t('hlp.close')} onClick={onClose}>
              <X size={15} aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        {!topics.length ? (
          <p style={{ margin: 0, color: 'var(--sys-ink-muted)', fontSize: 13 }}>{t('hlp.empty')}</p>
        ) : (
          <ul className="bos-hlp-list">
            {topics.map((topic) => (
              <li key={topic.id} className="bos-hlp-item">
                <b>{topic.title}</b>
                <p>{topic.body}</p>
                {topic.selector && !readOnly ? (
                  <div>
                    <Button size="sm" variant="outline" onClick={() => pointAt(topic)}>
                      <Compass aria-hidden="true" />{t('hlp.showMe')}
                    </Button>
                  </div>
                ) : null}
                {missingId === topic.id ? <p className="bos-hlp-warn" role="status">{t('hlp.missingTarget')}</p> : null}
              </li>
            ))}
          </ul>
        )}

        {hasTargets && !readOnly ? (
          <Button size="sm" onClick={startAll}>
            <Compass aria-hidden="true" />{t('hlp.tourAll')}
          </Button>
        ) : null}

        {shortcuts.length > 0 ? (
          <div>
            <b style={{ display: 'block', marginBlockEnd: 6, fontSize: 13 }}>{t('hlp.shortcuts')}</b>
            <ul className="bos-hlp-keys">
              {shortcuts.map((s) => (
                <li key={s.keys}><span>{s.label}</span><kbd>{s.keys}</kbd></li>
              ))}
            </ul>
          </div>
        ) : null}

        <Tour open={tourOpen} onOpenChange={setTourOpen} steps={tourSteps} />
      </aside>
    )}</BosFrame>
  )
}
