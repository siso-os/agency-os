// uihub: siso:kit-base-ui (ConfirmDialog: a siso build on ./dialog, shadcn's Base UI dialog as the source kit ships it)
// Ask before a step that cannot be taken back: cancel an invoice, void a cash slip, pay a supplier, write off stock.
// Three kinds: default (a plain yes/no), danger (red action; can require a reason and typing the code), money (the
// amount is the headline, so nobody pays 1.500.000 thinking it was 150.000). A reason is sent with the decision (the
// approval book and the audit log keep it). The back button says "Quay lại", never "Huỷ": in the kit "huỷ" is the
// dangerous action itself. onConfirm may return a promise: the button waits, and a failure is shown in place.
import { useEffect, useId, useState, type ReactNode } from 'react'
import { LoaderCircle, TriangleAlert } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../dialog/dialog.tsx'
import { Button } from '../button/button.tsx'
import { Textarea } from '../textarea/textarea.tsx'
import { Input } from '../input/input.tsx'
import { formatDong } from '../format/format.ts'
import './confirm.css'
import { kitT, useKitT } from '../i18n/kit.ts'

export type ConfirmVariant = 'default' | 'danger' | 'money'

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  variant?: ConfirmVariant
  /** money: the amount in đồng, drawn large. */
  amount?: number
  /** money: what the amount is ("Trả nhà cung cấp", "Hoàn tiền khách"). */
  amountLabel?: ReactNode
  /** Ask for a reason: required blocks the action until one is written. */
  reason?: 'required' | 'optional'
  reasonLabel?: string
  /** danger: the person must type this (an invoice code) before the action unlocks. */
  typeToConfirm?: string
  confirmLabel: string
  cancelLabel?: string
  /** Runs on confirm; reject or throw to keep the dialog open with the message. */
  onConfirm: (reason: string) => void | Promise<void>
  /** What changes, listed under the description (rows of label and value). */
  children?: ReactNode
}

export function ConfirmDialog({
  open, onOpenChange, title, description, variant = 'default', amount, amountLabel, reason, reasonLabel = kitT('confirm.reason'),
  typeToConfirm, confirmLabel, cancelLabel = kitT('confirm.back'), onConfirm, children,
}: ConfirmDialogProps) {
  const t = useKitT()
  const [text, setText] = useState('')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const reasonId = useId()
  const typeId = useId()

  useEffect(() => {
    if (open) { setText(''); setTyped(''); setFailure(null); setBusy(false) }
  }, [open])

  const reasonMissing = reason === 'required' && text.trim().length < 3
  const typeMissing = Boolean(typeToConfirm) && typed.trim() !== typeToConfirm
  const blocked = reasonMissing || typeMissing || busy

  const run = async () => {
    if (blocked) return
    setBusy(true)
    setFailure(null)
    try {
      await onConfirm(text.trim())
      onOpenChange(false)
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next) }}>
      <DialogContent className="kit-confirm sm:max-w-md" data-variant={variant} showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle className="kit-confirm-title">
            {variant === 'danger' ? <TriangleAlert className="kit-confirm-icon" aria-hidden="true" /> : null}
            {title}
          </DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {variant === 'money' && amount != null ? (
          <div className="kit-confirm-amount">
            {amountLabel ? <span className="kit-confirm-amount-label">{amountLabel}</span> : null}
            <strong>{formatDong(amount)}</strong>
          </div>
        ) : null}
        {children ? <div className="kit-confirm-body">{children}</div> : null}
        {reason ? (
          <div className="kit-confirm-field">
            <label htmlFor={reasonId}>{reasonLabel}{reason === 'required' ? <span className="kit-confirm-req">{t('confirm.required')}</span> : null}</label>
            <Textarea id={reasonId} value={text} onChange={(event) => setText(event.target.value)} rows={3} placeholder={t('confirm.reasonPlaceholder')} aria-required={reason === 'required' || undefined} />
          </div>
        ) : null}
        {typeToConfirm ? (
          <div className="kit-confirm-field">
            <label htmlFor={typeId}>{t('confirm.typeBefore')} <code>{typeToConfirm}</code> {t('confirm.typeAfter')}</label>
            <Input id={typeId} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} />
          </div>
        ) : null}
        {failure ? <p className="kit-confirm-failure" role="alert">{failure}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>{cancelLabel}</Button>
          <Button
            variant={variant === 'danger' ? 'destructive' : 'default'}
            className={variant === 'danger' ? 'bg-crit text-primary-foreground hover:bg-crit/85' : undefined}
            onClick={run}
            disabled={blocked}
            aria-busy={busy || undefined}
          >
            {busy ? <LoaderCircle className="kit-confirm-spin" aria-hidden="true" /> : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
