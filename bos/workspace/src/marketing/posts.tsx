// origin: siso build, on a partner's rules. Keep the active tab as the return destination while a post or its editor is open.
import { useMemo, useState } from 'react'
import { ArrowLeft, ChevronRight, Link2, PencilLine } from 'lucide-react'
import { TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { useAll } from '../base/box.ts'
import { DoLink } from '../base/do.tsx'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { formOf } from './acts.ts'
import { List } from './list.tsx'
import { One } from './one.tsx'
import { Pages } from './pages.tsx'
import { Links } from '../came/links.tsx'
import { useCameWords } from '../came/words.ts'
import { STANDS, standOf, type Stand } from './post.ts'
import { fill, usePostWords } from './said.ts'
import { Seen } from './seen.tsx'
import { eveningOf, useGoods, useMayMarket, useNowStamp, useToday, useWriting } from './use.ts'
import { Week } from './week.tsx'
import { Write } from './write.tsx'
import '../goods/goods.css'
import './marketing.css'

const TABS = ['week', 'all', 'numbers', 'links', 'pages'] as const
type Tab = (typeof TABS)[number]
export default function Posts({ path: [at, id] }: { path: string[] }) {
  const t = usePostWords(), c = useCameWords(), may = useMayMarket(), pitches = useAll('pitch'), outlets = useAll('outlet'), today = useToday(), now = useNowStamp(), goods = useGoods(), [under, setUnder] = useState<Tab>('week')
  const asked = TABS.find((one) => one === at), shown = asked ?? (at === 'at' || at === 'new' ? under : 'week'), tab: Tab = shown === 'pages' && !may ? 'week' : shown, writing = useWriting(at === 'new' ? id : undefined), one = at === 'at' ? pitches.find((each) => each.id === id) : undefined
  const pictures = useMemo(() => new Map(goods.map((each) => [each.id, each.picture])), [goods]), pictureOf = (good: string | undefined) => (good ? pictures.get(good) : undefined)
  const home = tab === 'week' ? [] : [tab], turn = (next: Tab) => { setUnder(next); go('posts', next === 'week' ? undefined : next) }, show = tab === 'all' ? (STANDS.find((each) => each === id) ?? '') : '', open = (post: string) => { setUnder(tab); go('posts', 'at', post) }, shut = () => go('posts', ...home)
  const back = <a data-up="" className="ws-quiet ws-mk-back" href={to('posts', ...home)} onClick={() => { if (writing.form.id) writing.stop() }}><ArrowLeft aria-hidden="true" />{t.title}</a>
  if (at === 'new' && may) return <div className="ws-sheet ws-mk ws-mk-page">{back}<Write writing={writing} goods={goods} today={today} onSaved={(post) => go('posts', 'at', post)} /></div>
  if (at === 'at') return one ? <div className="ws-sheet ws-mk ws-mk-page">{back}<One key={one.id} one={one} goods={goods} may={may} onEdit={() => { writing.open(formOf(one)); go('posts', 'new') }} onOpen={open} onGone={shut} /></div> : <NotHere title={t.gone} onBack={shut} backLabel={t.all} />
  const stands = pitches.map((each) => standOf(each, now)), many = (stand: Stand) => stands.filter((each) => each === stand).length, failed = many('failed'), due = many('due'), asks = many('asks')
  const wayTo = (stand: Stand) => { const all = pitches.filter((each) => standOf(each, now) === stand); return all.length === 1 ? to('posts', 'at', all[0]!.id) : to('posts', 'all', stand) }
  return (
    <div className="ws-sheet ws-mk">
      <Head title={t.title}>{!may ? null : tab === 'links' ? <DoLink icon={<Link2 aria-hidden="true" />} label={c.newLink} href={to('posts', 'links', 'new')} /> : <DoLink icon={<PencilLine aria-hidden="true" />} label={t.write} href={to('posts', 'new')} />}</Head>
      <Tabs label={t.title} value={tab} onValueChange={(value) => turn(value as Tab)} items={[{ value: 'week', label: t.calendar }, { value: 'all', label: t.all, ...(asks ? { count: asks } : {}) }, { value: 'numbers', label: t.numbers }, { value: 'links', label: c.links }, ...(may ? [{ value: 'pages', label: t.pages }] : [])]}>
        <TabPanel value="week">
          {failed || due ? <p className="ws-mk-says">{failed ? <a href={wayTo('failed')} data-wrong="">{failed === 1 ? t.failedOne : fill(t.failed, { n: failed })}<ChevronRight aria-hidden="true" /></a> : null}{due ? <a href={wayTo('due')}>{due === 1 ? t.dueOne : fill(t.due, { n: due })}<ChevronRight aria-hidden="true" /></a> : null}</p> : null}
          <Week today={today} pictureOf={pictureOf} onOpen={open} {...(may ? { onDay: (day: string) => { writing.set({ when: eveningOf(day), hidden: false }); go('posts', 'new') } } : {})} />
          {outlets.length > 0 && outlets.every((each) => !each.wire) ? <p className="ws-mk-small">{t.noWire}</p> : null}
        </TabPanel>
        <TabPanel value="all"><List show={show} pictureOf={pictureOf} onShow={(stand) => go('posts', 'all', stand)} onOpen={open} /></TabPanel>
        <TabPanel value="numbers"><Seen pictureOf={pictureOf} onOpen={open} {...(may ? { onWrite: () => go('posts', 'new') } : {})} /></TabPanel>
        <TabPanel value="links"><Links id={at === 'links' ? id : undefined} may={may} /></TabPanel>
        {may ? <TabPanel value="pages"><Pages /></TabPanel> : null}
      </Tabs>
    </div>
  )
}
