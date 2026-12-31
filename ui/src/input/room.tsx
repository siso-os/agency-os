// uihub: siso:room-left
// How much room is left in a field with a limit, said only when the end is near: the last fifth of it, and never later than
// ten characters before it. One small label at the field's top right corner, anchored to the field, so no form moves for it.
// Native maxlength counts UTF-16 units; so does this, for a pasted value too.
// Nothing is cut without a word. A field that keeps everything says how many are too many (GOV.UK's character count); one
// that stops at its limit says how much of a pasted text did not fit.
import { useId, useRef, useState, type ClipboardEvent, type FocusEvent, type InputEventHandler, type ReactNode } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import { formatNumber } from '../format/format.ts'
import { useKitT } from '../i18n/kit.ts'
import { popupHome } from '../top-layer.ts'
import '../tooltip/tooltip.css'
import './room.css'

type Box = HTMLInputElement | HTMLTextAreaElement
interface Field<E extends Box> {
  value?: string | number | readonly string[] | undefined
  disabled?: boolean | undefined
  readOnly?: boolean | undefined
  'aria-describedby'?: string | undefined
  onFocus?: ((event: FocusEvent<E>) => void) | undefined
  onBlur?: ((event: FocusEvent<E>) => void) | undefined
  onInput?: InputEventHandler<E> | undefined
  onPaste?: ((event: ClipboardEvent<E>) => void) | undefined
}

/** How much of a pasted text a field with a limit has no room for. A field that hides where its cursor is cannot tell. */
export function unfit({ value, selectionStart: from, selectionEnd: to, tagName }: Pick<Box, 'value' | 'selectionStart' | 'selectionEnd' | 'tagName'>, words: string, most: number) {
  if (from == null || to == null) return 0
  const all = tagName === 'INPUT' ? words.replace(/[\r\n]/g, '') : words.replace(/\r\n?/g, '\n')
  return Math.max(0, all.length - Math.max(0, most - value.length + to - from))
}

/** What the field gets, the label to draw beside it, and what to say when there are too many characters. */
export function useRoom<E extends Box>(field: Field<E>, most: number): [Required<Pick<Field<E>, 'onFocus' | 'onBlur' | 'onInput' | 'onPaste'>> & { 'aria-describedby': string | undefined }, ReactNode, string] {
  const id = useId(), t = useKitT()
  const [at, focus] = useState<E | null>(null), [typed, count] = useState(0), [lost, lose] = useState(0), pasting = useRef(false)
  const used = field.value == null ? typed : String(field.value).length, left = Math.max(0, most - used), over = Math.max(0, used - most)
  const near = !!at && (lost > 0 || (used > 0 && left <= Math.max(10, most / 5))) && !field.disabled && !field.readOnly
  const wrong = over ? t('room.over', { n: over, many: formatNumber(over) }) : lost ? t('room.lost', { n: lost, many: formatNumber(lost) }) : ''
  return [{
    'aria-describedby': [field['aria-describedby'], near ? id : null].filter(Boolean).join(' ') || undefined,
    onFocus: (event) => { count(event.currentTarget.value.length); focus(event.currentTarget); field.onFocus?.(event) },
    onInput: (event) => { count(event.currentTarget.value.length); if (!pasting.current) lose(0); pasting.current = false; field.onInput?.(event) },
    onPaste: (event) => {
      field.onPaste?.(event)
      const el = event.currentTarget
      if (event.defaultPrevented || el.maxLength < 0) return
      const more = unfit(el, event.clipboardData.getData('text'), most)
      pasting.current = more > 0; lose(more)
    },
    onBlur: (event) => { focus(null); lose(0); pasting.current = false; field.onBlur?.(event) },
  }, near ? (
    <Tooltip.Root open disableHoverablePopup>
      <Tooltip.Portal container={popupHome}>
        <Tooltip.Positioner anchor={at} side="top" align="end" sideOffset={4} className="pointer-events-none z-50">
          <Tooltip.Popup className="kit-tooltip pointer-events-none" data-over={wrong ? '' : undefined}>
            <span id={id} data-input-count="" className="tabular-nums">
              <span aria-hidden="true">{wrong || `${formatNumber(used)} / ${formatNumber(most)}`}</span>
              <span className="sr-only" aria-live="polite">{wrong || t('room.left', { n: left })}</span>
            </span>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  ) : null, over ? wrong : '']
}
