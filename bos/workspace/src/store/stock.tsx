// origin: a partner's screen, taken over as code and set on the box.
// The stock, as whoever stands in the store uses it: what is there, goods out, counts and moves. What is set once stands behind "…". The tab is in the
// address, and so is a product (stock/thing/…) and a slip (stock/slip/…): the history of a product links to it.
import { Suspense, useState } from 'react'
import { Hourglass, MapPin, Plus, Tags, Warehouse } from 'lucide-react'
import { TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useBox, useOne } from '../base/box.ts'
import { late } from '../base/late.ts'
import { NotHere } from '../base/nothing.tsx'
import { go, words } from '../base/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { BinsDrawer } from './bins-drawer.tsx'
import { StockCard } from './card.tsx'
import { START, StockList } from './list.tsx'
import { Papers } from './papers.tsx'
import { homeOf } from '../stock/stock.ts'
import { Places } from './places.tsx'
import { useStock } from './use.ts'
import { useStillT } from './still-words.ts'
import { useT } from './words.ts'
import '../goods/goods.css'
import './store.css'

const StillPage = late(() => import('./still.tsx'))
const TABS = ['stock', 'out', 'count', 'carry'] as const, NEW = { out: 'newOut', count: 'newCount', carry: 'newCarry' } as const
type Tab = (typeof TABS)[number]
const useBinsMenuT = words({ bins: 'Shelf places' }, { bins: 'Vị trí kệ kho' })
export default function StockPage({ path: [first, id] }: { path: string[] }) {
  const t = useT(), bm = useBinsMenuT(), x = useStillT(), stock = useStock(), box = useBox(), shown = first === 'thing' && id ? homeOf(box, id) : undefined, slip = useOne('slip', first === 'slip' ? id : undefined), [kept, setKept] = useState(START), [making, setMaking] = useState(0)
  const tab: Tab = slip?.do ?? TABS.find((one) => one === first) ?? 'stock', makes = tab !== 'stock' && stock.may && (tab !== 'carry' || stock.stores.filter((one) => !one.off).length > 1)
  if ((first === 'thing' && id && (!shown || !stock.all.some((one) => one.thing.row.id === shown))) || (first === 'slip' && id && !slip)) return <NotHere title={t.gone} back={['stock']} backLabel={t.title} />
  return (
    <div className="ws-sheet gd-page so-page">
      <Bar title={t.title} say={t.more} act={makes ? { label: t[NEW[tab as 'out']], icon: <Plus aria-hidden="true" />, run: () => setMaking((n) => n + 1) } : undefined}
        more={[{ id: 'bins', label: bm.bins, icon: <MapPin aria-hidden="true" />, onSelect: () => go('stock', 'bins') }, { id: 'still', label: x.title, icon: <Hourglass aria-hidden="true" />, onSelect: () => go('stock', 'still') }, { id: 'stores', label: t.stores, icon: <Warehouse aria-hidden="true" />, onSelect: () => go('stock', 'stores') }, stock.all.length > 0 && { id: 'labels', label: t.labels, icon: <Tags aria-hidden="true" />, onSelect: () => go('print', 'labels', stock.all[0]!.thing.table.id) }]} />
      <Tabs label={t.views} value={tab} onValueChange={(next) => { setMaking(0); go('stock', next === 'stock' ? undefined : next) }} items={TABS.map((value) => ({ value, label: t[value] }))}>
        <TabPanel value="stock"><StockList stock={stock} kept={kept} setKept={setKept} open={shown} /></TabPanel>
        {(['out', 'count', 'carry'] as const).map((what) => <TabPanel key={what} value={what}>{tab === what ? <Papers what={what} stock={stock} id={slip?.id} making={making} onMade={() => setMaking(0)} /> : null}</TabPanel>)}
      </Tabs>
      <StockCard id={shown} stock={stock} />
      <Suspense fallback={null}><StillPage open={first === 'still'} stock={stock} onClose={() => go('stock')} /></Suspense>
      <Places open={first === 'stores'} stock={stock} onClose={() => go('stock')} />
      <BinsDrawer open={first === 'bins'} stock={stock} onClose={() => go('stock')} />
    </div>
  )
}
