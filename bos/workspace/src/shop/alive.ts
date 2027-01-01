// origin: siso build. The shop's own scripts, for the shop an owner looks at in here. The open shop sends them along as text with each page; in here they
// are a file of their own, loaded inside the frame (`shop-desk/use-view.ts`), where `fetch` is answered by `desk-door.ts`. The page in the frame is drawn again and
// again without being loaded anew: each time `shopStart` is called, and what the time before was listening to is let go.
import { cutLive, cutOut } from './cut-live.ts'
import { gameLive } from './game-live.ts'
import { live } from './live.ts'
import { fitMoneyRow, pictureFileName, pictureLive, placePieces, wrapLines } from './picture.ts'

const heard: (() => void)[] = []
/** Notes down what is listened to from now on, until the way back is called. */
function notes(on: EventTarget): () => void {
  const own = on.addEventListener
  on.addEventListener = function (this: unknown, ...said: Parameters<EventTarget['addEventListener']>) { own.apply(on, said); heard.push(() => on.removeEventListener(said[0], said[1], said[2])) }
  return () => { on.addEventListener = own }
}
function start() {
  for (const quiet of heard.splice(0)) quiet()
  const wide = window.matchMedia, back = [notes(window), notes(document), () => { window.matchMedia = wide }]
  window.matchMedia = (asked) => { const got = wide.call(window, asked); notes(got); return got }
  try { live('/s') } finally { for (const each of back) each() }
}
const page = window as Window & { shopStart?: () => void }, first = !page.shopStart
page.shopStart = start; start()
if (first) { gameLive(); pictureLive(placePieces, wrapLines, fitMoneyRow, pictureFileName); cutLive(cutOut) }
