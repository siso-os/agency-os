// origin: a partner's screens, drawn in our own hand. What goes out: today's parcels by the next thing to do, all of them, the money carriers hold, and the files
// they send. One opens beside its list. The address says where one is: deliver/at/<parcel>, deliver/make/<order>, deliver/money/<parcel>, deliver/files/<file>,
// deliver/fleet/… (fleet-view.tsx).
import { useState } from 'react'
import { FileSpreadsheet, Truck } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { openIn } from './report.ts'
import { Carriers } from './carriers.tsx'
import { Files } from './files.tsx'
import { useAsks } from './fleet-use.ts'
import { FleetDo, FleetPage } from './fleet-view.tsx'
import { HeldOne } from './held-one.tsx'
import { HeldPage } from './held.tsx'
import { ListPage } from './list.tsx'
import { MakeForm } from './make.tsx'
import { ParcelPage } from './one.tsx'
import { ReadForm } from './read.tsx'
import { CodReconcilePage } from './reconcile.tsx'
import { ReportPage } from './report.tsx'
import { fill, useReconcile, useT } from './say.ts'
import { DayPage } from './today.tsx'
import { useDeliveries } from './use.ts'
import '../base/frame.css'
import '../buying/buying.css'
import './deliver.css'

const TABS = ['all', 'money', 'reconcile', 'files', 'fleet'] as const
type Tab = 'today' | (typeof TABS)[number]
export default function Deliver({ path: [at, id, ...rest] }: { path: string[] }) {
  const box = useBox(), t = useT(), rec = useReconcile(), all = useDeliveries(), asks = useAsks(), [from, setFrom] = useState<Tab>('today'), tab: Tab = TABS.find((one) => one === at) ?? (at === 'at' || at === 'make' ? from : at === 'carriers' || at === 'read' ? from : 'today')
  if (tab !== from) setFrom(tab)
  const home = () => (tab === 'today' ? go('deliver') : go('deliver', tab)), opens = at === 'at' || at === 'make' || at === 'carriers' || at === 'read' || ((at === 'money' || at === 'files') && !!id) ? { at, id: id ?? '' } : undefined, [shown, setShown] = useState(opens)
  // The last one stays on the page while the drawer slides out.
  if (opens && (opens.at !== shown?.at || opens.id !== shown.id)) setShown(opens)
  const order = shown?.at === 'make' ? box.one('order', shown.id) : undefined, parcel = shown && shown.at !== 'make' ? box.one('parcel', shown.id) : undefined, report = shown?.at === 'files' ? box.one('report', shown.id) : undefined, waits = box.all('report').reduce((n, one) => n + openIn(one).length, 0)
  const title = shown?.at === 'make' ? fill(t.makeFor, { n: order?.number ?? '' }) : shown?.at === 'carriers' ? t.carriers : shown?.at === 'read' ? t.read : report?.file ?? parcel?.number ?? t.title
  return (
    <div className="ws-sheet ws-work ws-dlv">
      <Head title={t.title}>
        {tab === 'files' ? <Button onClick={() => go('deliver', 'read')}>{t.read}</Button> : null}
        {tab === 'fleet' ? <FleetDo /> : <MoreMenu label={t.more} items={[tab !== 'files' && { id: 'read', label: t.read, icon: <FileSpreadsheet aria-hidden="true" />, onSelect: () => go('deliver', 'read') }, { id: 'carriers', label: t.carriers, icon: <Truck aria-hidden="true" />, onSelect: () => go('deliver', 'carriers') }]} />}
      </Head>
      <Tabs label={t.title} value={tab} onValueChange={(to) => (to === 'today' ? go('deliver') : go('deliver', to))} items={[{ value: 'today', label: t.today, count: all.tasks.filter((one) => !one.ahead).length + all.back.length || undefined }, { value: 'all', label: t.all }, { value: 'money', label: t.money, count: all.held.filter((one) => one.due).length || undefined }, { value: 'reconcile', label: rec.tab, count: all.reconcileOpen || undefined }, { value: 'files', label: t.files, count: waits || undefined }, { value: 'fleet', label: t.fleet, count: asks || undefined }]}>
        <TabPanel value="today"><DayPage all={all} /></TabPanel>
        <TabPanel value="all"><ListPage all={all} /></TabPanel>
        <TabPanel value="money"><HeldPage all={all} /></TabPanel>
        <TabPanel value="reconcile"><CodReconcilePage today={all.today} /></TabPanel>
        <TabPanel value="files"><Files /></TabPanel>
        <TabPanel value="fleet"><FleetPage path={[id, ...rest].filter((one) => one !== undefined)} /></TabPanel>
      </Tabs>
      <Opened open={!!opens} onClose={home} title={title}>
        {!shown ? null : shown.at === 'make' ? <MakeForm key={shown.id} id={shown.id} onDone={(id) => (id ? go('deliver', 'at', id) : home())} /> : shown.at === 'carriers' ? <Carriers /> : shown.at === 'read' ? <ReadForm onDone={(id) => (id ? go('deliver', 'files', id) : home())} /> : shown.at === 'files' ? <ReportPage key={shown.id} id={shown.id} /> : shown.at === 'money' ? <HeldOne key={shown.id} held={all.held.find((one) => one.parcel.id === shown.id)} onDone={home} /> : <ParcelPage key={shown.id} id={shown.id} onDone={home} />}
      </Opened>
    </div>
  )
}
