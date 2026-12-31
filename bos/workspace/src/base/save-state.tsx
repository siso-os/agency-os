// Plain inline save state shown only while saving, waiting to retry, or after a save failure.
import { AlertCircle, CloudOff, RotateCw } from 'lucide-react'
import type { SafeSaveStatus } from './safe-save.ts'
import { words } from './words.ts'
import './save-state.css'

const useT = words(
  { saving: 'Saving…', retrying: 'Not saved yet — trying again', failed: 'Not saved', retry: 'Try again' },
  { saving: 'Đang lưu…', retrying: 'Chưa lưu được — đang thử lại', failed: 'Chưa lưu được', retry: 'Thử lại' },
)

export function SaveState({ status, onRetry }: { status: SafeSaveStatus; onRetry?: () => void }) {
  const t = useT()
  if (status.state === 'saved') return null
  if (status.state === 'dirty' || status.state === 'saving') {
    return <span className="ws-save-state" data-state="saving" role="status">{t.saving}</span>
  }
  const text = status.retrying ? t.retrying : status.why ? `${t.failed}: ${status.why}` : t.failed
  return (
    <span className="ws-save-state" data-state={status.retrying ? 'retrying' : 'failed'} role={status.retrying ? 'status' : 'alert'}>
      {status.retrying ? <CloudOff size={14} aria-hidden="true" /> : <AlertCircle size={14} aria-hidden="true" />}
      <span>{text}</span>
      {status.canRetry && onRetry ? <button type="button" onClick={onRetry}><RotateCw size={12} aria-hidden="true" />{t.retry}</button> : null}
    </span>
  )
}
