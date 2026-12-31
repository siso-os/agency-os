// origin: siso build. What the set-off between three asks the book: who stands open now, and to write one down, agree to it or take it back.
import { useEffect, useState } from 'react'
import { whyNot } from '../base/ask-door.ts'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { useDoor } from '../base/use-door.ts'
import { readThree, sayThree } from './tri-offset-ask.ts'
import type { ThreeRead } from './tri-offset-read.ts'
import { threeWords } from './tri-offset-say.ts'

export function useThree() {
  const box = useBox(), { ask, ...door } = useDoor(threeWords(useHouse().lang))
  return { ...door, say: (body: Record<string, unknown>, done: string) => ask(() => sayThree(box, body), done) }
}
/** Read when it opens, when it is asked for again, and when somebody paid in the meantime. */
export function useThreeRead(): { read?: ThreeRead | undefined; lost: string; again: () => void } {
  const box = useBox(), { currency, lang } = useHouse(), [read, setRead] = useState<ThreeRead>(), [lost, setLost] = useState(''), [turn, setTurn] = useState(0), bills = useAll('bill'), pays = useAll('payment')
  useEffect(() => {
    let on = true
    void readThree(box, currency).then((said) => {
      if (!on) return
      if (said.ok && said.value) { setLost(''); setRead(said.value) } else setLost(said.ok ? threeWords(lang).other : whyNot(said, threeWords(lang)))
    })
    return () => { on = false }
  }, [box, currency, lang, turn, bills, pays])
  return { read, lost, again: () => setTurn((was) => was + 1) }
}
