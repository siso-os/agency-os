// origin: siso build. The frame an app behind stands in (hold.ts), as its page draws it.
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { hold } from './hold.ts'
import type { Claims } from './where.ts'

/** What stands in the frame just now: nothing yet, its page, or why there is none. */
export function useHold(frame: RefObject<HTMLIFrameElement | null>, { id, person, away, places, onTitle }: { id: string; person: string; away?: string; places: Claims[]; onTitle: (name: string) => void }): { stands: boolean; why?: string; again: () => void } {
  const [said, setSaid] = useState<{ stands: boolean; why?: string }>({ stands: false }), last = useRef({ away, places, onTitle }), held = useRef<ReturnType<typeof hold> | null>(null)
  useLayoutEffect(() => { last.current = { away, places, onTitle } })
  useLayoutEffect(() => {
    const one = held.current = hold(frame.current!, id, person, () => last.current.away, () => last.current.places, { title: (name) => last.current.onTitle(name), came: (why) => setSaid({ stands: !why, ...(why ? { why } : {}) }) })
    return one.stop
  }, [frame, id, person])
  useLayoutEffect(() => { held.current?.dress() }, [away])
  return { ...said, again: () => { setSaid({ stands: false }); frame.current?.contentWindow?.location.reload() } }
}
