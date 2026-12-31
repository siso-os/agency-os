// Track unpaid balances, check money in transit, and follow up on overdue invoices.
import { useState } from 'react'
import { History, Truck } from 'lucide-react'
import { Drawer, MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { UnevenNote } from '../buying/door.tsx'
import { Ages } from './ages.tsx'
import { Chase } from './chase.tsx'
import { List } from './list.tsx'
import { One } from './one.tsx'
import { useT } from './say.ts'
import { openTabs } from '../base/reading.ts'
import { ClosedTop } from '../base/reading.tsx'
import { useClosed } from '../roles/sees.ts'
import { useDebts, useDebtorsClosed, useOwedClosed } from './use.ts'
import { OnTheWay, OneWay, WayGone } from './coming.tsx'
import { Holds, Old } from './write.tsx'
import '../base/frame.css'
import '../buying/buying.css'
import './debts.css'

export default function Debts({ path }: { path: string[] }) {
  const t = useT(), { all, way, uneven, today, week, away } = useDebts()
  const closed = useDebtorsClosed(), partial = !!useOwedClosed(), noBills = !!useClosed(['bill'], true)
  const [writes, setWrites] = useState<'old' | 'holds' | null>(null)
  const [root, child] = path
  const tab = root === 'way' || root === 'chase' || root === 'ages' ? root : 'list'
  const key = tab === 'list' ? root : child
  const navigate = (page: string, id?: string) => go('debts', ...page === 'list' ? [] : [page], ...id ? [id] : [])
  const close = () => navigate(tab), selection = { open: key ?? null, onOpen: (id: string) => navigate(tab, id) }
  const customer = !closed && all.find(row => row.to === key || row.id === key)
  const transfer = way.find(row => row.transit.id === key)
  const title = tab === 'way' ? transfer?.number : customer ? customer.name : undefined
  const tabs = openTabs([
    { label: t.list, value: 'list' }, { label: t.way, value: 'way', count: partial ? undefined : way.length || undefined },
    { label: t.ages, value: 'ages' }, { label: t.auto, value: 'chase' },
  ], tab, { way: partial && !way.length, ages: !!closed && noBills, chase: !!closed })
  function detail() {
    if (!key) return null
    if (tab === 'way') return transfer ? <OneWay onDone={close} key={transfer.transit.id} way={transfer} /> : <WayGone onBack={close} />
    if (!customer) return <NotHere title={t.gone} bare onBack={close} backLabel={t.title} />
    return <One uneven={uneven.filter(issue => issue.to === customer.to)} one={customer} key={customer.id} />
  }
  return <div className="ws-sheet ws-work">
    <Head title={t.title}><MoreMenu label={t.more} items={[
      { id: 'old', icon: <History aria-hidden="true" />, label: t.old, onSelect: () => setWrites('old') },
      { id: 'holds', icon: <Truck aria-hidden="true" />, label: t.carrier, onSelect: () => setWrites('holds') },
    ]} /></Head>
    <Tabs items={tabs} label={t.title} onValueChange={page => navigate(page)} value={tab}>
      <TabPanel value="list">{closed ? <ClosedTop of={closed} says={t.byAll} /> : <>
        <UnevenNote all={uneven} /><List {...selection} all={all} today={today} week={week} away={away} />
      </>}</TabPanel>
      <TabPanel value="way"><OnTheWay {...selection} ways={way} /></TabPanel>
      <TabPanel value="ages"><Ages {...selection} today={today} all={closed ? [] : all} /></TabPanel>
      <TabPanel value="chase"><Chase /></TabPanel>
    </Tabs>
    <Opened title={title ?? ''} open={!!key} onClose={close}>{detail()}</Opened>
    <Drawer closeLabel={t.close} title={writes === 'holds' ? t.wayTitle : t.oldTitle} onClose={() => setWrites(null)} open={!!writes}>
      {writes === 'old' && <Old onClose={() => setWrites(null)} />}
      {writes === 'holds' && <Holds onClose={() => setWrites(null)} all={all} />}
    </Drawer>
  </div>
}
