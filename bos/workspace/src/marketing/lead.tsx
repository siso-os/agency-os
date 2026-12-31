// origin: siso build, on a partner's rules. Marketing: the one thing to push today, then the next ones beside what waits; and the team's week against its
// target. The address opens the tab: `team`. What is written down opens in a drawer from the page's head.
import { useState } from 'react'
import { SquarePen } from 'lucide-react'
import { Drawer, MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { Do } from '../base/do.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { useLeadWords } from './lead-said.ts'
import { Waits } from './next.tsx'
import { First, Then } from './push.tsx'
import { Log } from './log.tsx'
import { Team } from './team.tsx'
import { useGoods, useMayMarket, usePushes, useToday } from './use.ts'
import '../goods/goods.css'
import './marketing.css'
import './lead.css'

export default function Lead({ path: [at] }: { path: string[] }) {
  const t = useLeadWords(), may = useMayMarket(), today = useToday(), tab = at === 'team' ? 'team' : 'todo', [logs, setLogs] = useState(false), goods = useGoods(tab === 'todo' || logs), push = usePushes(goods, today), log = () => setLogs(true)
  return (
    <div className="ws-sheet ws-mk">
      <Head title={t.title}>{!may ? null : tab === 'team' ? <Do icon={<SquarePen aria-hidden="true" />} label={t.log} onClick={log} /> : <MoreMenu label={t.log} items={[{ id: 'log', label: t.log, icon: <SquarePen aria-hidden="true" />, onSelect: log }]} />}</Head>
      <Tabs label={t.title} value={tab} onValueChange={(value) => go('marketing', value === 'team' ? 'team' : undefined)} items={[{ value: 'todo', label: t.todo }, { value: 'team', label: t.team }]}>
        <TabPanel value="todo"><First push={push} goods={goods} may={may} />{goods.length ? <div className="ws-mk-board"><Then push={push} goods={goods} may={may} /><Waits goods={goods} /></div> : null}</TabPanel>
        <TabPanel value="team"><Team today={today} goods={goods} may={may} /></TabPanel>
      </Tabs>
      <Drawer open={logs} onClose={() => setLogs(false)} title={t.log} closeLabel={t.close}>{logs ? <Log goods={goods} onDone={() => setLogs(false)} /> : null}</Drawer>
    </div>
  )
}
