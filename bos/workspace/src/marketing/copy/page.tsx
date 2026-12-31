// origin: a partner's screen, taken over as code and set on the box. Words about products: what has none yet and is written here, what somebody wrote and waits
// for a yes, and the batches an agent writes. The address opens the tab (`check`, `batches`); the one button makes a batch.
import { useMemo, useState } from 'react'
import { SlidersHorizontal, Sparkles } from 'lucide-react'
import { Drawer, MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe } from '../../base/box.ts'
import { isOwner } from '../../base/line.ts'
import { Do } from '../../base/do.tsx'
import { Head } from '../../base/parts.tsx'
import { go, to } from '../../base/words.ts'
import { useGoods, useMayMarket, usePushes, useToday } from '../use.ts'
import { Batches } from './batches.tsx'
import { batchesOf, othersOf, placeOf, toWrite } from './batch.ts'
import { Channels } from './channels-view.tsx'
import { Read } from './read.tsx'
import { Make } from './make.tsx'
import { PolicyForm } from './policy.tsx'
import { useCopyWords } from './said.ts'
import { Write } from './write.tsx'
import '../marketing.css'
import './copy.css'

const TABS = ['todo', 'check', 'channels', 'batches'] as const
type Tab = (typeof TABS)[number]
export default function ProductWords({ path: [at, id] }: { path: string[] }) {
  const t = useCopyWords(), box = useBox(), me = useMe(), may = useMayMarket(), today = useToday(), house = useHouse(), goods = useGoods(), push = usePushes(goods, today), copies = useAll('copy'), rows = useAll('row'), jobs = useAll('job'), agents = useAll('person').filter((one) => one.agent && !one.left)
  const tab: Tab = TABS.find((one) => one === at) ?? 'todo', [making, setMaking] = useState<string[]>(), [policy, setPolicy] = useState(false)
  const todo = useMemo(() => toWrite(box, goods, push.list.map((one) => one.id)), [box, goods, push, copies]), others = useMemo(() => othersOf(box, goods), [box, goods]), batches = useMemo(() => batchesOf(box, others), [box, copies, jobs, rows, others]), asks = useMemo(() => copies.filter((one) => !one.channel && one.state === 'asks' && placeOf(box, one.good)).sort((a, z) => a.at - z.at), [box, copies, rows])
  const turn = (next: string) => go('words', next === 'todo' ? undefined : next), some = goods.some((one) => placeOf(box, one.id)), still = !agents.length || house.still, owner = !!me && isOwner(me)
  const menu = [...(may && some && agents.length ? [{ id: 'make', label: t.make, icon: <Sparkles aria-hidden="true" />, onSelect: () => setMaking([]) }] : []), ...(owner ? [{ id: 'policy', label: t.policyBtn, icon: <SlidersHorizontal aria-hidden="true" />, onSelect: () => setPolicy(true) }] : [])]
  return (
    <div className="ws-sheet ws-mk ws-mk-cw">
      <Head title={t.title}>{tab === 'batches' && may && some && agents.length ? <Do icon={<Sparkles aria-hidden="true" />} label={t.make} onClick={() => setMaking([])} /> : menu.length ? <MoreMenu items={menu} /> : null}</Head>
      <Tabs label={t.title} value={tab} onValueChange={turn} items={[{ value: 'todo', label: t.todo, count: todo.length }, { value: 'check', label: t.check, count: asks.length }, { value: 'channels', label: t.channels }, { value: 'batches', label: t.batches }]}>
        <TabPanel value="todo"><Write todo={todo} some={some || !goods.length} others={others} picked={tab === 'todo' && at === 'todo' ? id : undefined} may={may} {...(may && agents.length ? { onHave: (good: string) => setMaking([good]) } : {})} /></TabPanel>
        <TabPanel value="check"><Read picked={tab === 'check' ? id : undefined} asks={asks} goods={goods} others={others} may={may} /></TabPanel>
        <TabPanel value="channels"><Channels goods={goods} may={may} /></TabPanel>
        <TabPanel value="batches"><div className="ws-mk-batches">{still ? <p className="ws-mk-still"><b>{agents.length ? t.halted : t.noAgent}</b><span>{agents.length ? t.haltedWhy : t.noAgentWhy}</span><a href={to('agents')}>{t.bringAgent}</a></p> : null}<Batches batches={batches} open={tab === 'batches' ? id : undefined} others={others} may={may} /></div></TabPanel>
      </Tabs>
      <Drawer open={!!making} onClose={() => setMaking(undefined)} title={t.make} closeLabel={t.close}>{making ? <Make todo={todo.filter((one) => !one.with || making.includes(one.good.id))} first={making} agents={agents} onDone={(batch) => { setMaking(undefined); go('words', 'batches', batch) }} /> : null}</Drawer>
      <Drawer open={policy} onClose={() => setPolicy(false)} title={t.policyTitle} closeLabel={t.close}>{policy ? <PolicyForm onDone={() => setPolicy(false)} /> : null}</Drawer>
    </div>
  )
}
