// origin: siso build. The till: which of its pages stands on the glass, and what lies over the counter. It can be looked at and filled before the
// drawer is opened; the first money of the day opens it.
import { useState, type ReactNode } from 'react'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useMe, useOne } from '../base/box.ts'
import { go } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { Return } from './back.tsx'
import { Count, Day, Open } from './drawer.tsx'
import { sells } from './goods.ts'
import { Held, Who } from './panels.tsx'
import { Pay } from './pay.tsx'
import { usePos } from './pos-words.ts'
import { Receipt } from './receipt.tsx'
import { Sales } from './sales.tsx'
import { Sell } from './sell.tsx'
import { NotReady, SetUp } from './setup.tsx'
import { Screen, useScreenWords } from './screen.tsx'
import { useShown } from './show.ts'
import { useCounter, useDrawer } from './use.ts'
import './till.css'

export default function Till({ path: [at, id] }: { path: string[] }) {
  const p = usePos(), me = useMe(), owner = isOwner(me), here = useDrawer(), deeds = useAll('deed'), ready = useAll('table').some(sells), asked = useOne('drawer', at === 'drawer' || at === 'sales' ? id : undefined), [{ basket }] = useCounter(), s = useScreenWords()
  // Paying and a sale just made say it themselves: they know how it is paid.
  useShown((at === 'pay' && here) || at === 'done' || at === 'screen' ? undefined : { stage: basket.lines.length ? 'cart' : 'idle', basket: { lines: basket.lines, ...(basket.off ? { off: basket.off } : {}), ...(basket.taxIn ? { taxIn: true } : {}) } })
  if (at === 'setup' && owner) return <SetUp />
  if (at === 'sale' && id) return <Receipt key={id} id={id} />
  if (at === 'sales') return <Sales drawer={asked ?? here} />
  if (at === 'drawer' && id && id !== 'count') return <Day key={id} drawer={asked} />
  if (!here && !ready) return owner ? <SetUp /> : <NotReady />
  if (at === 'drawer' && here) return id === 'count' && (owner || here.by === me.id) ? <Count drawer={here} /> : <Day drawer={here} />
  if (at === 'back' && id && here) return <Return key={id} id={id} drawer={here} />
  // On a phone the basket stands under what was opened from it.
  const home = () => go('till', ...(basket.lines.length && at !== 'held' ? ['basket'] : []))
  const over: Over | undefined = at === 'done' && id ? { title: deeds.some((one) => one.state === 'asks' && !!one.gates && one.changes.some((each) => each.of === 'order' && each.item === id)) ? p.asked : p.done, body: <Receipt key={id} id={id} just />, close: () => go('till') }
    : at === 'who' ? { title: p.who, body: <Who onDone={home} />, close: home }
      : at === 'held' ? { title: p.held, body: <Held />, close: home }
      : at === 'screen' ? { title: s.screen, body: <Screen />, close: home }
        : at === 'open' || (!here && (at === 'pay' || at === 'drawer' || at === 'back')) ? { title: p.opening, body: <Open then={id === 'pay' || at === 'pay' ? 'pay' : undefined} />, close: home }
          : at === 'pay' && here ? { title: p.payTitle, body: <Pay key={id ?? ''} drawer={here} order={id} />, close: id ? () => go('till', 'sale', id) : home } : undefined
  return <><Sell drawer={here} see={at === 'basket' || at === 'pay' || at === 'who' || at === 'open' ? 'basket' : 'goods'} busy={!!over} /><Side over={over} /></>
}

interface Over { title: string; body: ReactNode; close: () => void }
/** The sheet keeps what it showed while it slides out. */
function Side({ over }: { over?: Over }) {
  const p = usePos(), [last, setLast] = useState(over)
  if (over && over !== last && (over.title !== last?.title || (over.body as { key?: unknown }).key !== (last.body as { key?: unknown }).key)) setLast(over)
  const now = over ?? last
  return <Drawer open={!!over} onClose={now?.close ?? (() => go('till'))} title={now?.title ?? ''} closeLabel={p.close}>{now?.body}</Drawer>
}
