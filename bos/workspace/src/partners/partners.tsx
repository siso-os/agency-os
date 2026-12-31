// origin: siso build. The partners: people who send customers and are paid for it. The address says where one is: partners, partners/shelf, partners/join,
// partners/list, partners/terms, partners/<who>, and partners/<who>/page for their own page as they see it.
import { useState } from 'react'
import { Banknote, Check, ClipboardCopy, Link2, Plus } from 'lucide-react'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { PageTabs } from '../base/list.tsx'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { Desk } from './desk.tsx'
import { deskSummary, planPayRun } from './engine.ts'
import { One } from './one.tsx'
import { PayRun } from './small.tsx'
import { JoinPage, joinLink, MonthList, Shelf, Terms } from './tabs.tsx'
import { useCopied } from './use-copied.ts'
import { fill, useT } from './words.ts'
import './partners.css'

const TABS = ['desk', 'shelf', 'join', 'list', 'terms'] as const
type Tab = (typeof TABS)[number]
export default function PartnersPage({ path: [at, sub] }: { path: string[] }) {
  const box = useBox(), t = useT(), house = useHouse(), owner = isOwner(useMe()), [paying, setPaying] = useState(false), [adding, setAdding] = useState(false), [copied, copy] = useCopied()
  useAll('buyer'); useAll('order'); useAll('payment'); useAll('bill'); useAll('route'); useAll('known'); useAll('query'); useAll('row')
  const isTab = !at || TABS.includes(at as Tab), [from, setFrom] = useState<Tab>('desk'), tab = isTab ? ((at as Tab | undefined) ?? 'desk') : from; if (tab !== from) setFrom(tab)
  const summary = deskSummary(box), row = isTab ? undefined : summary.rows.find((one) => one.id === at), ready = tab === 'desk' ? planPayRun(box, dayKey(Date.now()).slice(0, 7)).eligibleCount : 0, open = !!house.partners?.apply?.open
  if (!isTab && !row) return <NotHere title={t.gone} back={['partners']} backLabel={t.title} />
  const share = <Do icon={copied ? <Check aria-hidden="true" /> : tab === 'join' ? <ClipboardCopy aria-hidden="true" /> : <Link2 aria-hidden="true" />} label={copied ? t.copied : tab === 'join' ? t.joinCopy : t.invite} onClick={() => copy('join', joinLink())} />
  return (
    <div className="ws-sheet ws-work ws-pr">
      <Head title={t.title}>{tab === 'desk' ? (ready ? <Do icon={<Banknote aria-hidden="true" />} label={ready === 1 ? t.payDoOne : fill(t.payDo, { n: ready })} onClick={() => setPaying(true)} /> : open && summary.rows.length ? share : null) : tab === 'shelf' && owner ? <Do icon={<Plus aria-hidden="true" />} label={t.addPiece} onClick={() => setAdding(true)} /> : tab === 'join' && open ? share : null}</Head>
      <PageTabs label={t.title} at={tab} all={[{ id: 'desk', label: t.tabDesk, href: to('partners') }, { id: 'shelf', label: t.tabShelf, href: to('partners', 'shelf') }, { id: 'join', label: t.tabJoin, href: to('partners', 'join') }, { id: 'list', label: t.tabList, href: to('partners', 'list') }, { id: 'terms', label: t.tabTerms, href: to('partners', 'terms') }]} />
      {tab === 'desk' ? <Desk summary={summary} free={isTab && !paying} /> : tab === 'shelf' ? <Shelf adding={adding} onAdded={() => setAdding(false)} /> : tab === 'join' ? <JoinPage /> : tab === 'list' ? <MonthList /> : <Terms />}
      <PayRun open={paying} onDone={() => setPaying(false)} />
      <One row={row} seeing={sub === 'page'} onClose={() => (sub === 'page' && at ? go('partners', at) : tab === 'desk' ? go('partners') : go('partners', tab))} />
    </div>
  )
}
