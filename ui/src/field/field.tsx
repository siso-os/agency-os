// uihub: siso:kit-base-ui (Field: a siso build, the label/help/error frame shadcn's field and Arc's inputs share)
// One frame for any input: the label above, the help under it, the error in place of the help (said in words, red
// only as a second signal), a "bắt buộc" mark when required. It wires the ids: pass a render function and spread the
// props onto your control, so screen readers read the label, help and error with it.
import { useId, type ReactNode } from 'react'
import './field.css'
import { useKitT } from '../i18n/kit.ts'


export interface FieldControlProps { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true; 'aria-required'?: true }

export function Field({ label, help, error, required, optional, children, className, aside }: {
  label: ReactNode
  help?: ReactNode
  error?: ReactNode
  required?: boolean
  /** Mark it "không bắt buộc" when most fields around it are required. */
  optional?: boolean
  /** Beside the label: a count, a link ("Xem bảng giá"). */
  aside?: ReactNode
  children: (control: FieldControlProps) => ReactNode
  className?: string
}) {
  const t = useKitT()
  const id = useId()
  const helpId = `${id}-help`
  const errorId = `${id}-error`
  const describedBy = error ? errorId : help ? helpId : undefined
  return (
    <div className={['kit-field', className].filter(Boolean).join(' ')} data-invalid={error ? '' : undefined}>
      <div className="kit-field-head">
        <label htmlFor={id} className="kit-field-label">
          {label}
          {required ? <span className="kit-field-mark">{t('field.required')}</span> : optional ? <span className="kit-field-mark">{t('field.optional')}</span> : null}
        </label>
        {aside}
      </div>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined, 'aria-required': required ? true : undefined })}
      {error ? <p id={errorId} className="kit-field-error" role="alert">{error}</p> :
        help ? <p id={helpId} className="kit-field-help">{help}</p> : null}
    </div>
  )
}
