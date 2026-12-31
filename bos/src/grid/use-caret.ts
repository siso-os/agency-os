// origin: siso build. A cell opened to be edited takes the focus: all of it chosen, or the caret after the letter that opened it.
import { useEffect, type RefObject } from 'react'

export function useCaret(field: RefObject<HTMLInputElement | HTMLTextAreaElement | null>, replace: boolean | undefined) {
  useEffect(() => {
    const at = field.current
    if (!at) return
    at.focus()
    if (!(at instanceof HTMLInputElement) || at.type === 'date') return
    if (replace) at.setSelectionRange(at.value.length, at.value.length)
    else at.select()
  }, [field, replace])
}
