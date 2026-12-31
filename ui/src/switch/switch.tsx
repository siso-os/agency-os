// uihub: arc:switch (the track, the thumb and the stretch while pressed; written again on a native checkbox)
// On or off, and it takes effect at once. A real checkbox underneath, so a form, a keyboard and a screen reader need
// nothing more. `why` is one short line under the label; a setting that needs a sentence belongs in help.
import { useId, type ComponentProps, type ReactNode } from 'react'
import './switch.css'

export interface SwitchProps extends Omit<ComponentProps<'input'>, 'type' | 'role' | 'size' | 'checked' | 'defaultChecked'> {
  label: ReactNode
  why?: ReactNode
  /** Keep the label for screen readers only, when the words already stand beside it. */
  hideLabel?: boolean
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (on: boolean) => void
}
// Existing row controls use a button inside a label. Keep the button, its ref
// and its keyboard behaviour while making the same checked value successful in forms.
type RowSwitch = Omit<ComponentProps<'button'>, 'onClick' | 'onChange'> & {
  asButton: true
  label: string
  checked: boolean
  onCheckedChange: (on: boolean) => void
}

export function Switch(props: SwitchProps | RowSwitch) {
  const id = useId()
  const locked = props['aria-readonly'] === true || props['aria-readonly'] === 'true' || ('readOnly' in props && props.readOnly)
  const blocked = locked || props.disabled || props['aria-disabled'] === true || props['aria-disabled'] === 'true'
  const track = <span data-switch-track="" className="kit-switch-track" aria-hidden="true"><i /></span>
  if ('asButton' in props) {
    const { asButton, label, checked, onCheckedChange, name, value, ...button } = props
    return <>
      <button {...button} type="button" role="switch" aria-checked={checked} aria-label={label}
        name={name} value={value} onClick={() => { if (!blocked) onCheckedChange(!checked) }}>{track}</button>
      {name && checked ? <input type="hidden" name={name} value={value ?? 'on'} form={button.form} disabled={button.disabled}/> : null}
    </>
  }
  const { label, why, hideLabel, className, onChange, onCheckedChange, onClick, ...input } = props
  const explanation = why ? id + '-why' : undefined
  return (
    <label className={['kit-switch', className].filter(Boolean).join(' ')} data-slot="switch">
      <input {...input} type="checkbox" role="switch" aria-readonly={locked || undefined}
        aria-labelledby={input['aria-labelledby'] ?? (why && !input['aria-label'] ? id : undefined)}
        aria-describedby={[input['aria-describedby'], explanation].filter(Boolean).join(' ') || undefined}
        onClick={event => { if (blocked) event.preventDefault(); else onClick?.(event) }}
        onChange={event => {
          if (blocked) return
          onChange?.(event)
          onCheckedChange?.(event.target.checked)
        }} />
      {track}
      <span className={hideLabel ? 'sr-only' : 'kit-switch-words'}>
        {why ? <><span id={id}>{label}</span><small id={explanation}>{why}</small></> : label}
      </span>
    </label>
  )
}
