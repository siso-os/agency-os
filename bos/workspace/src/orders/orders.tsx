// origin: siso build. The orders module: what has to happen next, every bill, and the quotes. An order is a page of its own; a bill, a return and a quote
// open beside their list.
import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useAll, useBox, useOne } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { late } from '../base/late.ts'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import '../base/frame.css'
import { Bills } from './bills.tsx'
import { useDesk } from './desk-words.ts'
import { List } from './list.tsx'
import { newOrder, useMayOrder } from '../order-rules/door.ts'
import { isAsked } from '../order-rules/api.ts'
import { One } from './one.tsx'
import { Quotes } from './quotes.tsx'
import { useT } from './said.ts'
import './desk.css'
import './orders.css'

const ChatOrder = late(() => import('../chatorder/chatorder.tsx'))
const EndOfDay = late(() => import('./eod-report-view.tsx'))
const BuyForSale = late(() => import('./buy-for-sale-view.tsx'))
const Live = late(() => import('../evening/live.tsx'))
type Way = { at?: string; more?: string; which?: string }
/** The pages of their own under Orders. `proposal`: where the trail of a proposed product leads (`said-kind.ts`). */
const PAGES: Record<string, (way: Way) => ReactNode> = {
  chat: ({ at }) => <ChatOrder key={at ?? ''} {...(at ? { thread: at } : {})} />,
  day: () => <EndOfDay />,
  supplier: ({ at }) => <BuyForSale key={at} orderId={at} />,
  proposal: () => <BuyForSale />,
  live: ({ at, more, which }) => <Live {...(at ? { id: at } : {})} {...(more ? { tab: more } : {})} {...(which ? { which } : {})} />,
}
export default function Orders({ path: [id, at, more, which] }: { path: string[] }) {
  const page = id ? PAGES[id] : undefined
  if (page) return page({ ...(at ? { at } : {}), ...(more ? { more } : {}), ...(which ? { which } : {}) })
  return !id || id === 'bills' || id === 'quotes' ? <Desk tab={id ?? 'orders'} {...(at ? { id: at } : {})} slip={more === 'return'} /> : <Listed id={id} at={at} />
}
function Desk({ tab, id, slip }: { tab: string; id?: string; slip: boolean }) {
  const box = useBox(), t = useDesk(), may = useMayOrder(), asked = useAll('order').filter(isAsked).length
  return (
    <div translate="no" className="ws-sheet ws-sale notranslate">
      <Head title={tab === 'bills' ? t.bills : tab === 'quotes' ? t.quotes : t.orders}>{may ? <Do icon={<Plus aria-hidden="true" />} label={tab === 'quotes' ? t.newQuote : t.new} onClick={() => go('orders', 'chat')} /> : null}<span className="ws-sale-dots"><MoreMenu label={t.more} items={[...(may ? [{ id: 'blank', label: t.blank, onSelect: () => go('orders', box.put('order', newOrder(box)).id) }, { id: 'supplier', label: t.fromSupplier, onSelect: () => go('orders', 'supplier') }] : []), { id: 'live', label: t.live, onSelect: () => go('orders', 'live') }, { id: 'day', label: t.endOfDay, onSelect: () => go('orders', 'day') }]} /></span></Head>
      <Tabs label={t.parts} value={tab} onValueChange={(next) => (next === 'orders' ? go('orders') : go('orders', next))} items={[{ value: 'orders', label: t.orders }, { value: 'bills', label: t.bills }, { value: 'quotes', label: t.quotes, count: asked || undefined }]}>
        <TabPanel value="orders">{tab === 'orders' ? <List /> : null}</TabPanel>
        <TabPanel value="bills">{tab === 'bills' ? <Bills {...(id ? { id } : {})} slip={slip} /> : null}</TabPanel>
        <TabPanel value="quotes">{tab === 'quotes' ? <Quotes {...(id ? { id } : {})} /> : null}</TabPanel>
      </Tabs>
    </div>
  )
}
function Listed({ id, at }: { id: string; at?: string }) {
  const t = useT(), order = useOne('order', id)
  if (!order) return <NotHere title={t.gone} back={['orders']} backLabel={t.back} />
  return <One key={order.id} order={order} {...(at === 'pay' || at === 'give' || at === 'return' ? { at } : {})} />
}
