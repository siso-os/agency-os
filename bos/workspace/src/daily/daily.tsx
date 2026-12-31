// origin: a partner's day report, drawn anew. Your own day with two lines to add, and for whoever leads what everybody sent. The address says where one is:
// daily/2026-11-05, daily/all/2026-11-05, daily/2026-11-05/<who>.
import { useState } from 'react'
import { SlidersHorizontal, Sunrise } from 'lucide-react'
import { Button, StateNotice } from '@siso-blocks/bos/ui'
import { Drawer, MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useAll, useMe, useOne } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { isOwner } from '../base/line.ts'
import { Mine } from './mine.tsx'
import { MorningSet, useMorningT } from './morning-set.tsx'
import { Rule } from './rule.tsx'
import { useT } from './say.ts'
import { One, Team } from './team.tsx'
import { useBelow, useClock } from './use.ts'
import '../base/frame.css'
import '../buying/buying.css'
import './daily.css'

const DAY = /^\d{4}-\d{2}-\d{2}$/
export default function Daily({ path: [at, more] }: { path: string[] }) {
  const t = useT(), me = useMe(), below = useBelow(), { rule, today } = useClock(), own = isOwner(me), sent = useAll('daily'), mine = !own || !!rule?.who.includes(me.id) || sent.some((one) => one.who === me.id), all = below.size > 0
  const who = at !== 'all' && more && more !== me.id ? more : undefined, said = at === 'all' ? more : at, day = said && DAY.test(said) ? said : undefined, tab = all && (at === 'all' || who || !mine) ? 'all' : 'mine'
  const [shown, setShown] = useState({ who, day }), [sets, setSets] = useState<'rule' | 'morning' | false>(false); if (who && (who !== shown.who || day !== shown.day)) setShown({ who, day })
  const person = useOne('person', shown.who), m = useMorningT(), form = own ? <Drawer open={!!sets} onClose={() => setSets(false)} title={sets === 'morning' ? m.title : t.rule} closeLabel={t.close}>{sets === 'morning' ? <MorningSet onDone={() => setSets(false)} /> : sets ? <Rule onDone={() => setSets(false)} /> : null}</Drawer> : null
  if (!rule && !sent.length) return <div className="ws-sheet ws-work dy-page"><Head title={t.title} /><Nothing card="folded-sunrise" under scene="road-map" picture="calendar" title={t.none} line={own ? t.noneLine : `${t.noneLine} ${t.noneOther}`}>{own ? <><Button size="sm" onClick={() => setSets('rule')}>{t.start}</Button><Button size="sm" variant="outline" onClick={() => setSets('morning')}>{m.title}</Button></> : null}</Nothing>{form}</div>
  const team = <Team day={day} among={below} />, own_ = <Mine key={day ?? today} day={day ?? today} />
  return (
    <div className="ws-sheet ws-work dy-page">
      <Head title={t.title}>{own ? <MoreMenu label={t.more} items={[{ id: 'rule', label: t.rule, icon: <SlidersHorizontal aria-hidden="true" />, onSelect: () => setSets('rule') }, { id: 'morning', label: m.title, icon: <Sunrise aria-hidden="true" />, onSelect: () => setSets('morning') }]} /> : null}</Head>
      {all && mine ? <Tabs label={t.title} value={tab} onValueChange={(to) => (to === 'all' ? go('daily', 'all') : go('daily'))} items={[{ value: 'mine', label: t.mine }, { value: 'all', label: t.team }]}>
        <TabPanel value="mine">{tab === 'mine' ? own_ : null}</TabPanel><TabPanel value="all">{tab === 'all' ? team : null}</TabPanel>
      </Tabs> : all ? team : own_}
      <Opened open={!!who} onClose={() => (day ? go('daily', 'all', day) : go('daily', 'all'))} title={person?.name ?? ''}>{!shown.who || !shown.day ? null : person ? <One key={`${shown.who} ${shown.day}`} who={shown.who} day={shown.day} /> : <StateNotice kind="empty" title={t.nobody} />}</Opened>
      {form}
    </div>
  )
}
