// origin: siso build. The next thirteen weeks for whoever looks, live: what they come to, or who has what they are worked out from. The page is `ahead.tsx`.
// On its own, so that a page of the profit without the weeks does not carry them (`weeks.ts`).
import { useMemo } from 'react'
import { useAll, useBox } from '../base/box.ts'
import { useAheadClosed, usePieces, useToday } from './use.ts'
import { aheadOf } from './weeks.ts'

export function useAhead() {
  const box = useBox(), closed = useAheadClosed(), today = useToday(), all = usePieces(), calls = useAll('call'), ways = useAll('transit'), wages = useAll('wage'), duties = useAll('duty')
  return { closed, ahead: useMemo(() => aheadOf(box, all, today), [box, all, today, calls, ways, wages, duties]) }
}
