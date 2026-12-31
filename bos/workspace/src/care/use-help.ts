// origin: siso build. The call this person has open, how it stands by the minute, and whether it got through. Nobody has seen it for two minutes: the others are called.
import { useEffect } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useSaving } from '../base/box.ts'
import { LONG, callRest, openFor, stateOf } from './acts.ts'

export function useHelp(drill = false) {
  const box = useBox(), all = useAll('incident'), now = useNow(5_000), saving = useSaving(), one = openFor({ all: () => all } as unknown as Parameters<typeof openFor>[0], box.me, drill), silent = !!one && !drill && stateOf(one).is === 'calling' && now - one.at > LONG
  useEffect(() => { if (silent && one) callRest(box, one) }, [silent])
  return { one, now, /** It waits for a line, or was not taken. */ lost: saving.state === 'waiting' ? ('line' as const) : saving.state === 'refused' && !saving.deed ? saving.why : undefined }
}
