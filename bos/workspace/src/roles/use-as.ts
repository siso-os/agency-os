// origin: siso build. The way into somebody else's eyes, from wherever it is pressed: when the server cannot write it down, it says so.
import { useToast } from '@siso-blocks/ui'
import { useBox } from '../base/box.ts'
import { seeAs } from './as.ts'

export function useSeeAs(): (whose: { role: string } | { person: string }) => Promise<void> {
  const box = useBox(), { toast } = useToast()
  return (whose) => seeAs(box, whose).catch((error: Error) => { toast({ type: 'error', title: error.message }) })
}
