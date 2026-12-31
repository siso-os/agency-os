// origin: siso build. A box to tick: one thing agreed to, or some out of many. The browser's own box underneath, so a form,
// a keyboard and a screen reader need nothing more; the drawing is css/material.css, which every plain box on a page wears
// too. On or off at once is a Switch. `some` is the box over a list of which a part is chosen: HTML has no
// attribute for it, and a press clears it, so it is set again on every draw.
import { type ComponentProps, type ReactNode } from 'react'
import './checkbox.css'

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'role' | 'size' | 'ref'> {
  label: ReactNode
  why?: ReactNode
  /** Keep the label for screen readers only, when the words already stand beside it. */
  hideLabel?: boolean
  some?: boolean
  onCheckedChange?: (on: boolean) => void
}
export function Checkbox({ label, why, hideLabel, some = false, className, onChange, onCheckedChange, ...props }: CheckboxProps) {
  return (
    <label className={['kit-check', className].filter(Boolean).join(' ')} data-slot="checkbox">
      <input {...props} ref={(box) => { if (box) box.indeterminate = some }} type="checkbox" onChange={(event) => { onChange?.(event); onCheckedChange?.(event.target.checked) }} />
      <span className={hideLabel ? 'sr-only' : 'kit-check-words'}>{label}{why ? <small>{why}</small> : null}</span>
    </label>
  )
}
