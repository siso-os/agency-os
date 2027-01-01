// origin: siso build. A purchase that would bring a thing in at a cost far from the one in use: said in words before anybody presses. It holds nothing
// back. Whether a second person is asked is for the yes alone (`yes/gate.ts`), and both look with the same eyes (`prices/swing.ts`).
import { rowName } from '../base/links.ts'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import type { Buy } from '../base/model.ts'
import { words } from '../base/words.ts'
import { swingsIn } from '../prices/door.ts'
import { fill, sum } from './say.ts'

const useJ = words({ one: 'The cost of {n} goes from {a} to {b}.', more: 'And {k} more.', check: 'Check it before you take it in.' }, { one: 'Giá vốn của {n} đổi từ {a} thành {b}.', more: 'Và {k} món khác.', check: 'Kiểm tra lại trước khi nhập.' })

/** What a purchase would do to the costs, as if it came in now. Nothing where no cost moves far. */
export const jumpsIn = (here: World, me: string, buy: Buy) => swingsIn(here, [{ of: 'buy', item: buy.id, was: null, now: { ...buy, state: 'in' } }], me)
export function useJump(): (here: Box, me: string, buy: Buy) => { says: string; check: string } | undefined {
  const j = useJ()
  return (here, me, buy) => {
    const all = jumpsIn(here, me, buy), first = all[0]; if (!first) return
    const say = (cents: number) => sum(cents, buy.currency, true)
    return { says: [fill(j.one, { n: rowName(here, first.row), a: say(first.was), b: say(first.now) }), all.length > 1 ? fill(j.more, { k: all.length - 1 }) : ''].filter(Boolean).join(' '), check: j.check }
  }
}
