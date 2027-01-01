// origin: siso build. The customers: what they owe, who needs somebody now and everybody, and beside it who is asking to buy and how it was. A tap on one
// anywhere opens their page.
import { Suspense } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Drawer, MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { Do } from '../base/do.tsx'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { canImport } from './intake.ts'
import ImportBook, { useImportWords } from './import.tsx'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { stepOf } from '../order-rules/quotes.ts'
import { Doubles, useAccountWords } from './accounts.tsx'
import { Add } from './add.tsx'
import { Asks, useAsks } from './asks.tsx'
import { How, useUnheard } from './how.tsx'
import { All } from './list.tsx'
import { One } from './one.tsx'
import { late } from '../base/late.ts'
import { useT as useTrade } from '../trade/say.ts'
import { Silent, useSilent } from './silent.tsx'
import { Tiers, useTierWords } from './tiers.tsx'
import { Plan } from './plan.tsx'
import { useT } from './said.ts'
import { useHas } from '../modules.tsx'
import { useCustomers, useMay } from './use.ts'
import './customers.css'

const Groups = late(() => import('../trade/groups.tsx'))

export default function Customers({ path: [at, more, compare] }: { path: string[] }) {
  const upload = useImportWords(), allow = canImport(useBox(), useMe()), has = useHas()
  const t = useT(), silent = useSilent(), a = useAccountWords(), tiers = useTierWords(), trade = useTrade(), { list, tables, today } = useCustomers(), may = useMay(tables[0]), owner = isOwner(useMe()), waiting = useAsks().filter((one) => ['new', 'talk', 'sent'].includes(stepOf(one))).length, tab = at === 'asks' || at === 'how' ? at : 'all', unhappy = useUnheard().length, asking = !!useHouse().asks
  if (at && !['all', 'asks', 'doubles', 'import', 'add', 'today', 'points', 'tiers', 'terms', 'how', 'silent'].includes(at)) { const one = list.find((each) => each.id === at); return one ? <One one={one} compare={compare} {...(more ? { at: more } : {})} today={today} /> : <NotHere title={t.gone} back={['customers']} backLabel={t.back} /> }
  if (!tables.length) return <div className="ws-sheet ws-cust"><Head title={t.title} /><Nothing card="fox-calling-cards" under scene="team-table" title={t.noTable} line={t.noTableWhy}><Button onClick={() => go('tables')}>{t.openTables}</Button></Nothing></div>
  return (
    <div className="ws-sheet ws-cust">
      <Head title={t.title}>{may.write && tab === 'all' ? <Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('customers', 'add')} /> : null}{may.sell && tab === 'asks' ? <Do icon={<Plus aria-hidden="true" />} label={t.addAsk} onClick={() => go('customers', 'asks', 'new')} /> : null}<span className="ws-cust-dots"><MoreMenu label={t.more} items={[allow && { id: 'import', label: upload.title, onSelect: () => go('customers', 'import') }, may.join && { id: 'doubles', label: a.doubles, onSelect: () => go('customers', 'doubles') }, may.sell && has('orders') && { id: 'chat', label: t.chatOrder, onSelect: () => go('orders', 'chat') }, owner && { id: 'terms', separated: true, label: trade.groups, onSelect: () => go('customers', 'terms') }, owner && { id: 'tiers', label: tiers.title, onSelect: () => go('customers', 'tiers') }, owner && { id: 'points', label: t.points, onSelect: () => go('customers', 'points') }, owner && { id: 'how', label: t.howAsk, onSelect: () => go('customers', 'how', 'set') }, has('tables') && { id: 'table', separated: true, label: t.table, onSelect: () => go('tables', tables[0]!.id) }]} /></span></Head>
      <Tabs label={t.title} value={tab} onValueChange={(next) => (next === 'all' ? go('customers') : go('customers', next))} items={[{ value: 'all', label: t.all }, { value: 'asks', label: t.asks, count: waiting || undefined }, ...(asking || unhappy || tab === 'how' ? [{ value: 'how', label: t.howWas, count: unhappy || undefined }] : [])]}>
        <TabPanel value="all">{tab === 'all' ? <All key={more ?? ''} list={list} sell={may.take} today={today} {...(more ? { whose: more } : {})} /> : null}</TabPanel>
        <TabPanel value="asks">{tab === 'asks' ? <Asks {...(more ? { id: more } : {})} sell={may.sell} /> : null}</TabPanel>
        <TabPanel value="how">{tab === 'how' ? <How {...(more ? { at: more } : {})} sell={may.speak} /> : null}</TabPanel>
      </Tabs>
      <Drawer open={at === 'import' && allow} onClose={() => go('customers')} title={upload.title} closeLabel={t.close}>{at === 'import' && allow ? <ImportBook done={() => go('customers')} /> : null}</Drawer>
      <Drawer open={at === 'doubles' && may.join} onClose={() => go('customers')} title={a.doubles} closeLabel={t.close}>{at === 'doubles' && may.join ? <Doubles list={list} /> : null}</Drawer>
      <Drawer open={at === 'terms' && owner} onClose={() => go('customers')} title={trade.groups} closeLabel={t.close}>{at === 'terms' ? <Suspense fallback={null}><Groups onDone={() => go('customers')} /></Suspense> : null}</Drawer>
      <Drawer open={at === 'tiers' && owner} onClose={() => go('customers')} title={tiers.title} closeLabel={t.close}>{at === 'tiers' && owner ? <Tiers done={() => go('customers')} /> : null}</Drawer>
      <Drawer open={at === 'points' && owner} onClose={() => go('customers')} title={t.points} closeLabel={t.close}>{at === 'points' ? <Plan onDone={() => go('customers')} /> : null}</Drawer>
      <Drawer open={at === 'silent'} onClose={() => go('customers')} title={silent.title} closeLabel={t.close}>{at === 'silent' ? <Silent /> : null}</Drawer>
      <Drawer open={at === 'add' && may.write} onClose={() => go('customers')} title={t.addTitle} closeLabel={t.close}>{at === 'add' ? <Add first={!list.length} onDone={(row) => go('customers', row)} /> : null}</Drawer>
    </div>
  )
}
