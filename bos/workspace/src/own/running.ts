// origin: siso build. A whole app that runs already, as a place here: `own/shop/block.tsx` is one line, and all of its screens stand in this
// workspace, as they are, under its sign-in (`../server/running.ts` is the other line).
//   export default running((t) => ({ id: 'shop', label: t('Shop', 'Cửa hàng'), icon: <Store /> }))
// One of its screens as a place of its own, still drawn by that app:
//   export default running((t) => ({ id: 'cash', label: t('Cash', 'Sổ quỹ'), icon: <Wallet />, behind: '/m/cash/*' }))
// And once it is built here, a block like any other that says which address it had: `block((t) => ({ …, behind: '/m/cash/*', page }))`.
import { block, now, type Block, type Lang, type MakeBlock } from './block.ts'
import { hereOf, placeOf } from './where.ts'
import { screensOf, type Screen } from './screens.ts'

export interface RunningBlock extends Omit<Block, 'page' | 'runs' | 'away'> {
  /** Screens the search should know before anybody has opened its menu: `[['/boats', 'Boats']]`. */
  screens?: Screen[]
  /** What of its own page is out of sight, as CSS finds it: `['#menu', '.top-bar']`. Its screens then stand in our frame, with our menu. Where that
   *  leaves a hole, the lines of CSS themselves: `'#menu { display: none } body { grid-template: 1fr / 1fr }'`. */
  away?: string[] | string
}
/** Its page is drawn by `stay.tsx`, which outlives the visit: what somebody was typing is still there when they come back. */
const Nothing = () => null
export const running = (make: (t: (en: string, vi: string) => string, lang: Lang) => RunningBlock): MakeBlock => block((t, lang) => {
  const { screens = [], away, behind = '/*', ...one } = make(t, lang), alone = one.ownFrame ? true : one.alone ?? !away
  return {
    bleed: true, deep: () => 0, ...one, alone, whole: one.ownFrame ? () => true : one.whole ?? (() => alone), behind, runs: true, page: Nothing, ...(away ? { away: typeof away === 'string' ? away : `:is(${away.join()}) { display: none !important; }` } : {}),
    pages: (box) => [...new Map([...screens, ...screensOf(box.me)])].flatMap(([at, title]) => (placeOf(new URL(at, 'http://there').pathname, now.all)?.one.id === one.id ? [{ id: at, title, icon: one.icon, href: hereOf(at, now.all)! }] : [])),
  }
})
