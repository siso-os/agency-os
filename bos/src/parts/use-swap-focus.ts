// origin: siso build. A value that turns into a field where it stands: the field takes the focus, and the value has it back after.
import { useEffect, type RefObject } from 'react'

/** `back` says whether the person left by the keyboard, so the value should have the focus again. */
export function useSwapFocus(editing: boolean, field: RefObject<HTMLInputElement | null>, view: RefObject<HTMLElement | null>, back: RefObject<boolean>) {
  useEffect(() => {
    if (editing) { field.current?.focus(); field.current?.select() } else if (back.current) { back.current = false; view.current?.focus() }
  }, [editing, field, view, back])
}
