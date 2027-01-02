// origin: a partner's screen, taken over as code and set on the box. Buying: the purchases, each one read, priced, taken in or cancelled in a drawer over
// the list, and the form that writes one over the whole page. Beside it what has to be ordered, and what is awaited and for whose order. The address says
// where one is: buying/<id>, buying/<id>/edit, buying/new, buying/drafts, buying/order, buying/order/<thing>, buying/papers, buying/papers/<paper>, buying/waiting, buying/rates.
import { useState } from 'react'
import { Coins, Plus, ReceiptText, Ship } from 'lucide-react'
import { MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useBox, useOne } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go, words } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { finance } from './accounts.ts'
import { CreditsView } from './credits-view.tsx'
import { ShipmentsView } from './shipments-view.tsx'
import { Form } from './form.tsx'
import { List } from './list.tsx'
import { Need } from './need.tsx'
import { One } from './one.tsx'
import { ToOrder, toOrder } from './order.tsx'
import { useO } from './order-say.ts'
import { Rates } from './rates.tsx'
import { fill, useT } from './say.ts'
import { useK } from './top-say.ts'
import { PaperOne } from '../buying-papers/paper-one.tsx'
import { Papers, toDo, usePapers } from '../buying-papers/papers-list.tsx'
import { useP } from '../buying-papers/paper-say.ts'
import { useClosed } from '../roles/sees.ts'
import { useBuys, useMayBuy, usePlans } from './use.ts'
import { mayOn } from './may.ts'
import { Waiting, waits } from './waiting.tsx'
import '../base/frame.css'
import './buying.css'

const useCreditsMenuT = words({ credits: 'Supplier credits & rebates', shipments: 'Import shipments' }, { credits: 'Chiết khấu & ghi có NCC', shipments: 'Lô nhập khẩu' })

export default function Buying({ path: [at, more] }: { path: string[] }) {
  const box = useBox(), t = useT(), allSheets = !useClosed(['invoice'], true), cm = useCreditsMenuT(), k = useK(), o = useO(), p = useP(), buys = useBuys(), plans = usePlans(), may = useMayBuy(), wait = at === 'waiting', needs = at === 'order', drafts = at === 'drafts', reads = at === 'papers', worth = at === 'rates', creditsPage = at === 'credits', shipmentsPage = at === 'shipments', id = needs || drafts || reads || worth || creditsPage || shipmentsPage ? undefined : at && !wait && at !== 'new' ? at : wait && more ? more : undefined, thing = needs && more ? more : undefined, sheets = usePapers(may), paper = reads && more ? more : undefined, [lastPaper, setLastPaper] = useState(paper), [asked, setAsked] = useState(thing), [picked, setPicked] = useState<ReadonlyMap<string, number>>(new Map()), buy = useOne('buy', id), [shown, setShown] = useState(id)
  if (id && id !== shown) setShown(id)
  if (thing && thing !== asked) setAsked(thing)
  if (paper && paper !== lastPaper) setLastPaper(paper)
  const last = useOne('buy', shown), home = () => (wait ? go('buying', 'waiting') : go('buying'))
  if (worth) return <Rates />
  if (creditsPage) return <CreditsView />
  if (shipmentsPage) return <ShipmentsView />
  if (at === 'new' && may.write) return <Form key="new" may={may} onClose={home} />
  if (id && !buy) return <NotHere title={t.gone} back={['buying']} backLabel={t.back} />
  if (buy && more === 'edit' && mayOn(may, buy).write) return buy.state !== 'draft' ? <NotHere why="locked" title={fill(t.notDraft, { n: buy.number })} back={['buying', buy.id]} backLabel={t.back} /> : <Form key={buy.id} buy={buy} may={may} onClose={() => go('buying', buy.id)} />
  const need = plans.find((one) => one.row.id === asked), sheet = sheets.find((one) => one.paper.id === lastPaper), waiting = waits(buys.lines), list = <List key={drafts ? 'drafts' : 'list'} {...(drafts ? { start: 'drafts' as const } : {})} {...buys} may={may} open={id ?? null} onOpen={(one) => go('buying', one)} />
  return (
    <div className="ws-sheet ws-work">
      <Head title={t.title}>{may.write ? <Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('buying', 'new')} /> : null}<MoreMenu label={t.more} items={[finance(box, box.one('person', box.me)) && { id: 'shipments', label: cm.shipments, icon: <Ship aria-hidden="true" />, onSelect: () => go('buying', 'shipments') }, finance(box, box.one('person', box.me)) && { id: 'credits', label: cm.credits, icon: <ReceiptText aria-hidden="true" />, onSelect: () => go('buying', 'credits') }, { id: 'rates', label: k.book, icon: <Coins aria-hidden="true" />, onSelect: () => go('buying', 'rates') }]} /></Head>
      <Tabs label={t.title} value={wait ? 'wait' : needs ? 'order' : reads ? 'papers' : 'list'} onValueChange={(to) => (to === 'wait' ? go('buying', 'waiting') : to === 'order' ? go('buying', 'order') : to === 'papers' ? go('buying', 'papers') : go('buying'))} items={[{ value: 'list', label: t.list }, { value: 'order', label: o.tab, count: toOrder(plans).length || undefined }, { value: 'papers', label: p.tab, count: (allSheets && toDo(sheets).length) || undefined }, { value: 'wait', label: t.wait, count: waiting.length || undefined }]}>
        <TabPanel value="list">{list}</TabPanel>
        <TabPanel value="order"><ToOrder plans={plans} may={may} picked={picked} onPicked={setPicked} open={thing} onOpen={(one) => go('buying', 'order', one)} /></TabPanel>
        <TabPanel value="papers"><Papers sheets={sheets} may={may} open={paper} onOpen={(one) => go('buying', 'papers', one)} /></TabPanel>
        <TabPanel value="wait"><Waiting lines={buys.lines} may={may} onOpen={(one) => go('buying', 'waiting', one)} /></TabPanel>
      </Tabs>
      {/* It stays mounted: the last one stays on the page while the drawer slides out. */}
      <Opened open={!!id} onClose={home} title={last ? fill(t.one, { n: last.number }) : ''}>{last ? <One key={last.id} buy={last} uneven={buys.uneven.get(last.id)} asks={buys.asks.get(last.id)} backs={buys.backs.get(last.id)} today={buys.today} may={mayOn(may, last)} /> : null}</Opened>
      <Opened open={!!thing} onClose={() => go('buying', 'order')} title={o.tab}>{need ? <Need key={need.row.id} one={need} may={may} picked={picked.get(need.row.id)} onPick={(n) => { setPicked(new Map([...picked, [need.row.id, n]])); go('buying', 'order') }} /> : asked ? <NotHere bare title={o.gone} back={['buying', 'order']} backLabel={o.tab} /> : null}</Opened>
      <Opened open={!!paper} onClose={() => go('buying', 'papers')} title={p.tab}>{sheet ? <PaperOne key={sheet.paper.id} sheet={sheet} may={may} /> : lastPaper ? <NotHere bare title={p.gone} back={['buying', 'papers']} backLabel={p.tab} /> : null}</Opened>
    </div>
  )
}
