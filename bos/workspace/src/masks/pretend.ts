// origin: siso build. What the agents' page of a made-up business says of the door before every model: how much was hidden, and each switch does what it would.
// Fetched when it is asked for, never with the first page.
import type { Box } from '../base/box.ts'
import type { Source } from '../base/model.ts'
import { added, HIDES, type Hidden, type Hides, type Many } from './names.ts'

export function pretendMasks(box: Box): Required<Pick<Source, 'masks'>> {
  let open: Hides[] = [], answers = true
  const MINUTE = 60_000, start = Date.now(), some: Many[] = [{ name: 1284, phone: 412, email: 206, place: 188, number: 37 }, { name: 655, phone: 141, email: 98, number: 12 }, { name: 210, phone: 35, place: 61 }]
  const by: Hidden[] = [...box.all('person').filter((one) => one.agent).slice(0, 3).map((one, n): Hidden => ({ who: one.id, many: some[n]!, at: start - (n + 1) * 7 * MINUTE })), { who: 'stranger', many: { name: 19, phone: 4 }, at: start - 41 * MINUTE }, { who: 'asked', many: { name: 46, phone: 9, email: 5 }, at: start - 190 * MINUTE }]
  const said = () => ({ open, answers, can: true, by, all: by.reduce<Many>((sum, one) => added(sum, one.many), {}) })
  return { masks: { look: async () => said(), set: async (given) => { if (given.open) open = HIDES.filter((one) => given.open!.includes(one)); if (given.answers !== undefined) answers = given.answers; return said() } } }
}
