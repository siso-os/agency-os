// origin: siso build. Two things a space does by itself: a statement that was opened counts as seen, and an edit that did not arrive is said.
import { useEffect } from 'react'
import { useToast } from '@siso-blocks/ui'
import { useBox, useSaving } from '../base/box.ts'
import type { TStatement } from '../base/model.ts'
import { stepOn } from './acts.ts'
import { mayStep } from './shares.ts'

export function useSeen(one: TStatement | undefined, on: boolean) {
  const box = useBox(), fresh = on && !!one && mayStep(one, 'seen', 'them')
  useEffect(() => { if (fresh && one) stepOn(box, one, 'seen') }, [box, fresh, one])
}
export function useRefused() {
  const saving = useSaving(), { toast } = useToast(), why = saving.state === 'refused' ? saving.why : ''
  useEffect(() => { if (why) toast({ type: 'error', title: why }) }, [why, toast])
}
