// uihub: siso:room-left
// How much room is left in a field with a limit, said only when the end is near: the last fifth of it, and never later than
// ten characters before it. One small label at the field's top right corner, anchored to the field, so no form moves for it.
// Native maxlength counts UTF-16 units; so does this, for a pasted value too.
import { useId, useState, type FocusEvent, type InputEventHandler, type ReactNode } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import { useKitT } from '../i18n/kit.ts'
import { popupHome } from '../top-layer.ts'
import '../tooltip/tooltip.css'

type Box = HTMLInputElement | HTMLTextAreaElement
interface Field<E extends Box> {
  value?: string | number | readonly string[] | undefined
  disabled?: boolean | undefined
  readOnly?: boolean | undefined
  'aria-describedby'?: string | undefined
  onFocus?: ((event: FocusEvent<E>) => void) | undefined
  onBlur?: ((event: FocusEvent<E>) => void) | undefined
  onInput?: InputEventHandler<E> | undefined
}

/** What the field gets, and the label to draw beside it. */
export function useRoom<E extends Box>(field: Field<E>, most: number): [Required<Pick<Field<E>, 'onFocus' | 'onBlur' | 'onInput'>> & { 'aria-describedby': string | undefined }, ReactNode] {
  const id = useId(), t = useKitT()
  const [at, focus] = useState<E | null>(null), [typed, count] = useState(0)
  const used = field.value == null ? typed : String(field.value).length, left = Math.max(0, most - used)
  const near = !!at && used > 0 && left <= Math.max(10, most / 5) && !field.disabled && !field.readOnly
  const hint = t('room.left', { n: left })
  return [{
    'aria-describedby': [field['aria-describedby'], near ? id : null].filter(Boolean).join(' ') || undefined,
    onFocus: (event) => { count(event.currentTarget.value.length); focus(event.currentTarget); field.onFocus?.(event) },
    onInput: (event) => { count(event.currentTarget.value.length); field.onInput?.(event) },
    onBlur: (event) => { focus(null); field.onBlur?.(event) },
  }, near ? (
    <Tooltip.Root open disableHoverablePopup>
      <Tooltip.Portal container={popupHome}>
        <Tooltip.Positioner anchor={at} side="top" align="end" sideOffset={4} className="pointer-events-none z-50">
          <Tooltip.Popup className="kit-tooltip pointer-events-none">
            <span id={id} data-input-count="" className="tabular-nums">
              <span aria-hidden="true">{used} / {most}</span>
              <span className="sr-only" aria-live="polite">{hint}</span>
            </span>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  ) : null]
}
