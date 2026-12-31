// origin: siso build. Asking the book for something about an old one, from the order's page and from the till's settings.
import { useBox, useHouse } from '../base/box.ts'
import { useDoor } from '../base/use-door.ts'
import { sayOld } from './old-one.ts'
import { tradeWords } from './trade-in-say.ts'

export function useOld() {
  const box = useBox(), { ask, ...door } = useDoor(tradeWords(useHouse().lang))
  return { ...door, say: (body: Record<string, unknown>, done: string) => ask(() => sayOld(box, body), done) }
}
