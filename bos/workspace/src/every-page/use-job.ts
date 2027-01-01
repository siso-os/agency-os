// origin: siso build. A link for one job opens in the eyes of whoever has it. One that names no job of this house opens with the question, as the others do.
import { use, useEffect } from 'react'
import { useBox } from '../base/box.ts'
import { ModulesContext } from '../modules.tsx'
import { useAs, useSeeAs } from '../roles/door.ts'
import { turnRound, type Round } from './ask.ts'
import { hatsOf } from './whose.ts'

export function useJobLink(round: Round) {
  const box = useBox(), modules = use(ModulesContext), as = useAs(), seeAs = useSeeAs()
  // Once, when the page opens: what is pressed after that is for whoever presses it.
  useEffect(() => {
    if (!round.job || as) return
    const hat = hatsOf(box, modules, round).find(({ role }) => role.id === round.job)
    turnRound(hat ? { greet: false, part: hat.role.id, turns: true } : { greet: true, job: undefined }); if (hat) void seeAs(hat.as).finally(() => turnRound({ turns: undefined }))
  }, [])
}
