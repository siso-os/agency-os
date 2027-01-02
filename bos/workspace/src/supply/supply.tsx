// origin: a partner's screen, taken over as code and set on the box. What the suppliers have, beside ours. Three tabs: what there is and what it costs, the
// codes somebody has to say something about, and the lists all of it comes from. The address says where one is: supply/at/<thing>, supply/codes,
// supply/codes/<heap>, supply/sources, supply/sources/<supplier>, and supply/sources/new or /renew/<list> for one that comes in.
import { useCallback, useMemo, useState } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { Drawer, TabPanel, Tabs, useMedia } from '@siso-blocks/bos/desk'
import { useAll, useBox } from '../base/box.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { Board } from './board.tsx'
import { Bring, leaveBring } from './bring.tsx'
import { Codes, heapOf, waiting } from './codes.tsx'
import { GoodSheet } from './good.tsx'
import { useT } from './say.ts'
import { SourceSheet } from './source.tsx'
import { Sources, SyncNotice, type ToCodes } from './sources.tsx'
import { StarQueueView } from './star-queue-view.tsx'
import { sourcesOf } from './state.ts'
import { useStarCount } from './use-star-queue.ts'
import { useMaySupply, useWork } from './use.ts'
import { goodsOf } from './work.ts'
import '../base/frame.css'
import './supply.css'

const TABS = ['board', 'codes', 'star', 'sources'] as const
type Tab = (typeof TABS)[number]
export default function Supply({ path: [at, more, last] }: { path: string[] }) {
  const box = useBox(), t = useT(), /* On a phone what is done here stands at the foot. */ wide = useMedia('(min-width: 768px)'), work = useWork(), may = useMaySupply(), lists = useAll('supply'), starCount = useStarCount(), tab: Tab = at === 'codes' || at === 'star' || at === 'sources' ? at : 'board', open = tab === 'board' && at === 'at' ? more ?? null : null, openGood = useCallback((id: string) => go('supply', 'at', id), [])
  const goods = useMemo(() => goodsOf(box, work), [box, work]), good = open ? goods.find((one) => one.id === open) : undefined, [shown, setShown] = useState(good), [head, setHead] = useState<HTMLElement | null>(null), waits = waiting(work), heap = heapOf(more), [whose, setWhose] = useState(''), toCodes: ToCodes = (to, who) => { setWhose(who); go('supply', 'codes', to) }
  const sources = useMemo(() => sourcesOf(work, lists, work.now), [work, lists]), brings = may.write && at === 'sources' && (more === 'new' || (more === 'renew' && lists.some((one) => one.id === last))), source = tab === 'sources' && more && !brings ? sources.find((one) => one.id === more) : undefined, [seen, setSeen] = useState(source), [form, setForm] = useState<{ key: string; list?: string; seller?: string } | null>(null), key = `${more}/${last ?? ''}`
  // It stays in the drawer while that slides out, also after its line became one of ours.
  if (good && good !== shown) setShown(good)
  if (source && source !== seen) setSeen(source)
  if (brings && form?.key !== key) setForm({ key, ...(more === 'renew' ? { list: last } : last ? { seller: last } : {}) })
  if ((open && !good) || (tab === 'sources' && more && !brings && !source)) return <NotHere title={t.gone} back={tab === 'sources' ? ['supply', 'sources'] : ['supply']} backLabel={t.back} />
  return (
    <div className="ws-sheet ws-work">
      <Head title={t.title}>{wide ? <span className="contents" ref={setHead} /> : null}</Head>
      {lists.length ? (
        <Tabs label={t.title} value={tab} onValueChange={(to) => (to === 'board' ? go('supply') : go('supply', to))} items={[{ value: 'board', label: t.board }, { value: 'codes', label: t.codes, count: waits || undefined }, { value: 'star', label: t.star, count: starCount || undefined }, { value: 'sources', label: t.sources }]}>
          <TabPanel value="board"><Board goods={goods} work={work} may={may} open={open} onOpen={openGood} /></TabPanel>
          <TabPanel value="codes"><Codes work={work} may={may} heap={heap} head={head} seller={whose} setSeller={setWhose} open={tab === 'codes' ? last : undefined} onOpen={(key) => go('supply', 'codes', heap, key)} onClose={() => go('supply', 'codes', heap)} /></TabPanel>
          <TabPanel value="star"><StarQueueView initialSeller={tab === 'star' ? (more ?? '') : ''} /></TabPanel>
          <TabPanel value="sources"><Sources work={work} all={sources} now={work.now} may={may} head={head} open={source?.id ?? null} toCodes={toCodes} /></TabPanel>
        </Tabs>
      ) : <><Nothing under scene="goods-arriving" title={t.none} line={may.write ? t.noneWhy : t.noneRead}>{may.write ? <Button onClick={() => go('supply', 'sources', 'new')}>{t.addSource}</Button> : null}</Nothing><SyncNotice /></>}
      <Opened open={!!good} onClose={() => go('supply')} title={shown ? (shown.row ? shown.name : t.same) : ''} description={shown ? (shown.row ? shown.code || undefined : `${shown.code} · ${shown.theirs[0]?.who ?? ''}`) : undefined}>{shown ? <GoodSheet key={shown.id} good={shown} work={work} may={may} onDone={() => go('supply')} /> : null}</Opened>
      <Opened open={!!source} onClose={() => go('supply', 'sources')} title={seen?.name ?? ''}>{seen ? <SourceSheet key={seen.id} one={seen} work={work} now={work.now} may={may} toCodes={toCodes} /> : null}</Opened>
      <Drawer open={!!brings} onClose={() => leaveBring(form?.seller)} title={form?.list ? t.newFile : t.addSource} closeLabel={t.close}>{form ? <Bring key={form.key} one={form.list ? lists.find((one) => one.id === form.list) : undefined} seller={form.seller} money={may.money} onClose={leaveBring} /> : null}</Drawer>
    </div>
  )
}
