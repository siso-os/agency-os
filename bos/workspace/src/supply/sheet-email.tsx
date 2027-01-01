// origin: siso build. Read-only display of the shop's Google service account email (never any key material)
// so authorized staff can tell suppliers who to share Google Sheets with.
import { Check, ClipboardCopy } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { to } from '../base/words.ts'
import { useT } from './say.ts'
import { useMaySupply } from './use.ts'
import { useCopied, useSheetSync, type ServiceEmailState, type SheetSyncState } from './use-sheet-sync.ts'

export { useSheetSync }
export type { ServiceEmailState, SheetSyncState, SyncOffReason } from './use-sheet-sync.ts'

/** Copies plain text with a graceful fallback if clipboard permission is unavailable. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to execCommand fallback below.
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

/** Shows the connected Google account email with Copy button, or where to connect, or an honest unknown warning. */
export function SheetEmailNotice({ sync, compact = false }: { sync?: SheetSyncState | null; compact?: boolean }) {
  const may = useMaySupply()
  const t = useT()
  const loaded = useSheetSync(sync !== undefined || !may.write)
  const current = sync === undefined ? loaded : sync
  const [copied, setCopied] = useCopied()

  // Only users who may add a supplier source see the Google service account email or setup instructions.
  if (!may.write || !current) return null
  const emailState: ServiceEmailState | undefined =
    current.serviceEmailState ?? (current.serviceEmail ? 'known' : current.reason === 'no_key' ? 'missing' : current.reason === 'invalid_key' ? 'unknown' : undefined)
  if (!emailState) return null

  if (emailState === 'known' && current.serviceEmail) {
    const email = current.serviceEmail
    return (
      <div className={compact ? 'ws-sup-email ws-sup-email-compact' : 'ws-sup-email'} data-sheet-email="known">
        <span>{t.sheetEmailLabel}</span>
        <div>
          <code>{email}</code>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`${t.sheetEmailCopy}: ${email}`}
            onClick={() => { void copyText(email).then((ok) => { if (ok) setCopied(true) }) }}
          >
            {copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}
            {copied ? t.sheetEmailCopied : t.sheetEmailCopy}
          </Button>
        </div>
      </div>
    )
  }

  if (emailState === 'missing') {
    return (
      <p className={compact ? 'ws-sup-email ws-sup-email-compact' : 'ws-sup-email'} data-sheet-email="missing" role="status">
        {t.sheetEmailMissing}{' '}
        <a href={to('settings', 'services')}>{t.sheetEmailConnect}</a>
        {t.sheetEmailMissingEnd}
      </p>
    )
  }

  return (
    <p className={compact ? 'ws-sup-email ws-sup-email-compact' : 'ws-sup-email'} data-sheet-email="unknown" role="status">
      {t.sheetEmailUnknown}
    </p>
  )
}
