// origin: a partner's screen, taken over as code and set on the box. Adverts: what to do about them today, each thing with its reason and what it is worth a
// day. What it does for each product, what came back, why, and the files behind it stand on tabs of their own. The address opens a tab, or one advert.
import { useMemo, useState } from 'react'
import { FileUp } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, type Box } from '../../base/box.ts'
import { levelOf, stockOf } from '../../stock/stock.ts'
import { DoFiles } from '../../base/do.tsx'
import { NotHere, Nothing } from '../../base/nothing.tsx'
import { openTabs } from '../../base/reading.ts'
import { Head } from '../../base/parts.tsx'
import type { Advert } from '../../base/model.ts'
import { go } from '../../base/words.ts'
import { Opened } from '../../base/opened.tsx'
import { mayImport } from './access.ts'
import { useGoods, useMayMarket } from '../use.ts'
import { Data, Said } from './data.tsx'
import { Now } from './now.tsx'
import { OneAdvert } from './one.tsx'
import { Products, Results } from './results.tsx'
import { useAdvertWords } from './said.ts'
import { Study } from './study.tsx'
import { BroughtTab, useBroughtClosed } from '../../came/brought-tab.tsx'
import { LeadAttributionSla } from '../../ad-attribution/door.tsx'
import { useCameWords } from '../../came/words.ts'
import { useReports } from './use-reports.ts'
import { useWork } from './use-work.ts'
import { backOf } from './weeks.ts'
import '../marketing.css'
import './adverts.css'

const TABS = ['today', 'brought', 'leads', 'products', 'results', 'study', 'data'] as const
type Tab = (typeof TABS)[number]
/** The house's own money, or what most adverts are paid in. */
function moneyOf(adverts: Advert[], own: string): string { const count = new Map<string, number>(); for (const one of adverts) if (!one.off) count.set(one.currency, (count.get(one.currency) ?? 0) + 1); return count.has(own) || !count.size ? own : [...count].sort((a, b) => b[1] - a[1])[0]![0] }
/** How many there are of every product an advert is for, where that is counted. */
function leftOfAll(box: Box, adverts: Advert[]): Map<string, number> { const left = new Map<string, number>(); for (const id of new Set(adverts.flatMap((one) => one.good ?? []))) { const row = box.one('row', id), table = row && box.one('table', row.table); const level = row && table && stockOf(table) ? levelOf(box, table, row) : undefined; if (level !== undefined) left.set(id, level) } return left }
export default function Adverts({ path: [at, id] }: { path: string[] }) {
  const t = useAdvertWords(), c = useCameWords(), house = useHouse(), noSales = !!useBroughtClosed(), may = useMayMarket(), adverts = useAll('advert'), [was, setWas] = useState<Tab>('today'), asked = TABS.find((one) => one === at), tab = asked ?? was; if (asked && asked !== was) setWas(asked)
  const currency = useMemo(() => moneyOf(adverts, house.currency), [adverts, house.currency]), work = useWork(adverts, currency), goods = useGoods(tab === 'today' || tab === 'products' || at === 'at'), reports = useReports(), back = useMemo(() => backOf(adverts.filter((one) => one.currency === currency)), [adverts, currency]), box = useBox(), rows = useAll('row'), stock = useMemo(() => (tab === 'products' ? leftOfAll(box, adverts) : new Map<string, number>()), [box, adverts, rows, tab]), others = adverts.filter((one) => one.currency !== currency && !one.off).length
  const canImport = may && mayImport(box, box.one('person', box.me))
  const open = (which: string) => go('adverts', 'at', which), picked = at === 'at' ? adverts.find((one) => one.id === id) : undefined, any = adverts.some((one) => one.days.length), show = (next: Tab) => go('adverts', next === 'today' ? undefined : next)
  const bring = async (files: FileList | null | undefined) => { if (files?.length) { show('data'); await reports.take([...files]) } }
  const none = <Nothing scene="studio-set" under title={t.noneYet} line={t.noneYetWhy}>{canImport ? <Button variant="outline" onClick={() => show('data')}>{t.howTo}</Button> : null}</Nothing>
  return (
    <div className="ws-sheet ws-mk ws-mk-ads" onDragOver={canImport ? (event) => event.preventDefault() : undefined} onDrop={canImport ? (event) => { event.preventDefault(); void bring(event.dataTransfer.files) } : undefined}>
      <Head title={t.title}>{canImport ? <DoFiles icon={<FileUp aria-hidden="true" />} label={t.bring} multiple accept=".csv,.tsv,.txt,.xlsx" onFiles={(files) => { void bring(files) }} /> : null}</Head>
      <Tabs label={t.title} value={tab} onValueChange={(value) => { setWas(value as Tab); show(value as Tab) }} items={openTabs(TABS.map((value) => ({ value, label: value === 'brought' ? c.brought : t[value] })), tab, { brought: noSales })}>
        <TabPanel value="today">{!any ? none : <Now back={back} work={work} adverts={adverts} goods={goods} currency={currency} others={others} onOpen={(one) => (one.is === 'ahead' ? go('adverts', 'study', 'ahead') : open(one.is === 'odd' ? one.odd.id : one.move.from))} onMore={() => show('study')} />}</TabPanel>
        <TabPanel value="brought">{tab === 'brought' ? <BroughtTab onOpen={open} /> : null}</TabPanel>
        <TabPanel value="leads">{tab === 'leads' ? <LeadAttributionSla /> : null}</TabPanel>
        <TabPanel value="products">{any ? <Products adverts={adverts} goods={goods} stock={stock} currency={currency} onOpen={open} /> : none}</TabPanel>
        <TabPanel value="results">{any ? <Results adverts={adverts} currency={currency} onOpen={open} /> : none}</TabPanel>
        <TabPanel value="study">{!any ? none : work ? <Study work={work} currency={currency} part={at === 'study' ? id : undefined} onPart={(part) => go('adverts', 'study', part)} onOpen={open} /> : <p className="ws-mk-small" role="status">{t.reading}</p>}</TabPanel>
        <TabPanel value="data"><Said news={reports.news} /><Data adverts={adverts} may={canImport} onUndo={reports.undo} busy={reports.busy} onFiles={bring} onOpen={open} /></TabPanel>
      </Tabs>
      <Opened open={at === 'at'} onClose={() => show(tab)} title={picked?.name ?? t.advert}>{at !== 'at' ? null : picked ? <OneAdvert key={picked.id} one={picked} work={work} goods={goods} may={may} onGone={() => show(tab)} /> : <NotHere bare title={t.gone} onBack={() => show(tab)} backLabel={t.title} />}</Opened>
    </div>
  )
}
