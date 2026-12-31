// Where a popup stands when the press that opens it also closes the sheet it was pressed in. A sheet is only known to be leaving once that press has been
// drawn, and by then the popup has chosen its home inside it and would go out with it. Until the sheet is gone the page under it takes no cursor either.
// So a popup that has just come ends the leaving of any sheet, and makes its home again without it.
import { useEffect, useReducer, useState } from 'react'
import { hostDialog } from './top-layer.ts'

/** Shuts what is on its way out now, and not when its way out is over. Says whether anything was. */
function endLeaving(): boolean {
  const going = document.querySelectorAll<HTMLDialogElement>('dialog[open][data-leaving]')
  for (const one of going) if (one.close) one.close(); else one.open = false
  return going.length > 0
}

/** `home` is the container of the popup's portal, `came` the ref of the popup itself. */
export function useHost(): { home: HTMLDialogElement | undefined; came: (popup: HTMLElement | null) => void } {
  const [popup, came] = useState<HTMLElement | null>(null), [, again] = useReducer((n: number) => n + 1, 0)
  // The popup is kept as state, so this runs a drawing later: every sheet has said by then whether it is leaving.
  useEffect(() => { if (popup && endLeaving()) again() }, [popup])
  return { home: hostDialog() ?? undefined, came }
}
