// origin: a partner's screen, taken over as code and set on the box. A thing that was just picked: its amount is where the cursor goes, once its line is drawn.
import { useEffect, useState, type RefObject } from 'react'

/** Call it with the thing in the same breath as the line is added. */
export function useLineFocus(list: RefObject<HTMLElement | null>): (stock: string) => void {
  const [want, setWant] = useState<{ stock: string }>()
  useEffect(() => { if (!want) return; const at = list.current?.querySelector<HTMLInputElement>(`[data-line="${CSS.escape(want.stock)}"] input`); at?.focus(); at?.select() }, [want, list])
  return (stock) => { setWant({ stock }) }
}
