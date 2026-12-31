// origin: siso build. One thing asked of a module's door at a time: a second press while it is on its way asks nothing, a no stays beside what was
// pressed, and it is said to be done only once the book took it, or to wait when somebody else has to agree first.
import { useRef, useState } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { whyNot, type DoorSaid } from './ask-door.ts'

export type DoorWords = Record<string, string> & Record<'away' | 'other' | 'wait', string>
/** What stands in one line, without the empty ones. */
export const inLine = (...all: (string | undefined | false)[]): string => all.filter(Boolean).join(' · ')
export function useDoor(words: DoorWords) {
  const { toast } = useToast(), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), going = useRef(false)
  /** True once it is written down or waits for a yes; false when it was refused, or when the first press has not been answered yet. */
  const ask = async <T>(run: () => Promise<DoorSaid<T>>, done: string): Promise<boolean> => {
    if (going.current) return false
    going.current = true; setBusy(true); setWrong('')
    const said = await run().catch((): DoorSaid<T> => ({ ok: false, why: 'away', away: true }))
    going.current = false; setBusy(false)
    if (!said.ok) { setWrong(whyNot(said, words)); return false }
    toast({ type: 'success', title: said.asked ? words.wait.replace('{words}', () => said.asked ?? '') : done }); return true
  }
  return { busy, wrong, setWrong, ask }
}
