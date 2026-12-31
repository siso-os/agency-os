// origin: siso build. What the shelf of trophies knows before it draws.
import { useMemo } from 'react'
import { useAll, useBox } from '../base/box.ts'
import { trophiesOf, type Trophy } from './trophies.ts'
import { plays } from './work.ts'

const MADE_OF = ['row', 'round', 'turn', 'duty', 'thanks', 'order', 'doc', 'leave'] as const
/** Whatever trophies are counted from: the page draws again when one of them does. */
export const useRows = () => MADE_OF.map((one) => useAll(one))
/** How many of those who play have each of them. Counted for one that is out, and never told as names. */
export function useHave(one: Trophy | undefined): { n: number; all: number } | null {
  const box = useBox(), people = useAll('person')
  return useMemo(() => { if (!one) return null; const who = people.filter(plays); return { n: who.filter((each) => trophiesOf(box, each).some((it) => it.id === one.id && it.at)).length, all: who.length } }, [box, people, one?.id])
}
