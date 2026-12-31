// uihub: arc:toast
// The one save bar for a form with unsaved changes (settings, a price sheet, a supplier card): it rises from the
// bottom when something changed, says so, and holds Hoàn tác and Lưu; while saving the button turns, then it says
// "Đã lưu" for a moment and goes, or says why it failed and keeps the changes. Inspired by 21st:yadwinder__toast-save.
// The slot's
// pick is Arc's toast, so it is rebuilt on the --sys roles and the kit's motion rules, never pasted. One per screen.
// Use a toast (useToast) for "it worked" after a single action; use this while edits are waiting.
import { useEffect, useState } from 'react'
import { kitT, useKitT } from '../i18n/kit.ts'
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react'
import './save-bar.css'

export type SaveBarState = 'idle' | 'saving' | 'saved' | 'error'

export interface SaveBarProps {
  /** Something changed and is not saved. */
  dirty: boolean
  state?: SaveBarState
  onSave: () => void
  /** Put the form back as it was. Omit to hide Hoàn tác. */
  onReset?: () => void
  message?: string
  savedText?: string
  /** Why the save failed, in the server's words. */
  error?: string
  /** fixed (default): over the page, bottom centre. inline: in the flow (the kit's demos). */
  placement?: 'fixed' | 'inline'
  saveLabel?: string
  resetLabel?: string
  className?: string
}

const SAVED_MS = 2200

export function SaveBar({
  dirty, state = 'idle', onSave, onReset, message = kitT('save.dirty'), savedText = kitT('save.saved'), error,
  placement = 'fixed', saveLabel = kitT('save.save'), resetLabel = kitT('save.undo'), className,
}: SaveBarProps) {
  const t = useKitT()
  const [showSaved, setShowSaved] = useState(false)
  useEffect(() => {
    if (state !== 'saved') return
    setShowSaved(true)
    const timer = window.setTimeout(() => setShowSaved(false), SAVED_MS)
    return () => window.clearTimeout(timer)
  }, [state])

  const saved = state === 'saved' && showSaved && !dirty
  const visible = dirty || state === 'saving' || state === 'error' || saved
  if (!visible) return null

  return (
    <div className={['svb', className].filter(Boolean).join(' ')} data-placement={placement} data-state={saved ? 'saved' : state} role="status" aria-live="polite">
      <span className="svb-say">
        {saved ? <CircleCheck size={16} strokeWidth={1.75} aria-hidden="true" />
          : state === 'error' ? <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
          : <span className="svb-dot" aria-hidden="true" />}
        <span className="svb-text">{saved ? savedText : state === 'error' ? `${t('save.failed')}${error ? `: ${error}` : ''}` : message}</span>
      </span>
      {!saved ? (
        <span className="svb-actions">
          {onReset ? <button type="button" className="svb-reset" onClick={onReset} disabled={state === 'saving'}>{resetLabel}</button> : null}
          <button type="button" className="svb-save" onClick={onSave} disabled={state === 'saving'} aria-busy={state === 'saving' || undefined}>
            {state === 'saving' ? <LoaderCircle size={15} strokeWidth={2} className="svb-turn" aria-hidden="true" /> : null}
            {state === 'saving' ? t('save.busy') : state === 'error' ? t('save.retry') : saveLabel}
          </button>
        </span>
      ) : null}
    </div>
  )
}
