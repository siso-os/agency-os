// origin: siso build. How the shop is found: which pages are ready and what one press puts right, the words people should find it by, and old addresses that go on working.
// The address says where one is: found, found/page/<page>, found/write, found/words, found/words/<words>, found/words/new, found/words/file, found/old, found/old/<address>, found/old/new, found/old/list.
import { FileUp, Plus, SquarePen } from 'lucide-react'
import { Drawer, MoreMenu, TabPanel, Tabs } from '@siso-blocks/bos/desk'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { useMayMarket, useToday } from '../marketing/use.ts'
import { titleHere } from './mend.ts'
import { NewLeaf } from './leaf.tsx'
import { AddOld, ListOld, OldOne, Olds } from './olds.tsx'
import { PageView } from './page.tsx'
import { Pages } from './list.tsx'
import { isReady } from './pages.ts'
import { useT } from './say.ts'
import { useShop } from './use-found.ts'
import { AddWords, FromFile, Phrases, PhraseView } from './words.tsx'
import './found.css'

type Tab = 'pages' | 'words' | 'old'
const home = (tab: Tab) => (tab === 'pages' ? go('found') : go('found', tab))
export default function Found({ path: [at, id] }: { path: string[] }) {
  const box = useBox(), t = useT(), shop = useShop(), may = useMayMarket(), today = useToday(), { lang } = useHouse(), phrases = useAll('phrase'), olds = useAll('moved'), leaves = useAll('leaf'), tab: Tab = at === 'words' || at === 'old' ? at : 'pages'
  const page = at === 'page' ? id : undefined, one = page ? shop.pages.find((each) => each.id === page) : undefined, leaf = page?.startsWith('r:') ? leaves.find((each) => each.id === page.slice(2)) : undefined, phrase = tab === 'words' && id && id !== 'new' && id !== 'file' ? phrases.find((each) => each.id === id) : undefined, old = tab === 'old' && id && id !== 'new' && id !== 'list' ? olds.find((each) => each.id === id) : undefined
  const opened = at === 'write' ? 'write' : page ? 'page' : phrase ? 'phrase' : '', back = () => home(tab)
  if (!shop.stand) return <div className="ws-sheet"><Head title={t.title} /><Nothing scene="market-stall" title={t.noShop} line={t.noShopLine}><Button onClick={() => go('shop')}>{t.toShop}</Button></Nothing></div>
  const does = !may ? null : tab === 'words' ? <><Do icon={<Plus aria-hidden="true" />} label={t.addWords} onClick={() => go('found', 'words', 'new')} /><MoreMenu label={t.more} items={[{ id: 'file', label: t.bringIn, icon: <FileUp aria-hidden="true" />, onSelect: () => go('found', 'words', 'file') }]} /></> : tab === 'old' ? <><Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('found', 'old', 'new')} /><MoreMenu label={t.more} items={[{ id: 'list', label: t.list, icon: <FileUp aria-hidden="true" />, onSelect: () => go('found', 'old', 'list') }]} /></> : <Do icon={<SquarePen aria-hidden="true" />} label={t.write} onClick={() => go('found', 'write')} />
  return (
    <div className="ws-sheet ws-fd">
      <Head title={t.title}>{does}</Head>
      <Tabs label={t.title} value={tab} onValueChange={(to) => home(to as Tab)} items={[{ value: 'pages', label: t.pages, count: shop.pages.filter((each) => !isReady(each)).length || undefined }, { value: 'words', label: t.phrases }, { value: 'old', label: t.olds }]}>
        <TabPanel value="pages">{tab === 'pages' ? <Pages shop={shop} stand={shop.stand} may={may} /> : null}</TabPanel>
        <TabPanel value="words">{tab === 'words' ? <Phrases shop={shop} today={today} may={may} /> : null}</TabPanel>
        <TabPanel value="old">{tab === 'old' ? <Olds shop={shop} today={today} may={may} /> : null}</TabPanel>
      </Tabs>
      <Opened open={!!opened} onClose={back} title={opened === 'write' ? t.write : opened === 'phrase' ? phrase!.words : one ? titleHere(shop.stand, one, shop.stand.lang) : box.one('doc', leaf?.docs[lang] ?? leaf?.docs.en ?? leaf?.docs.vi)?.title || t.page}>
        {opened === 'write' ? <NewLeaf /> : opened === 'phrase' ? <PhraseView key={phrase!.id} one={phrase!} shop={shop} today={today} may={may} /> : page ? <PageView key={page} id={page} shop={shop} stand={shop.stand} may={may} /> : null}
      </Opened>
      <Drawer open={tab === 'words' && id === 'new' && may} onClose={back} title={t.addWords} closeLabel={t.close}>{tab === 'words' && id === 'new' ? <AddWords shop={shop} onDone={back} /> : null}</Drawer>
      <Drawer open={tab === 'words' && id === 'file' && may} onClose={back} title={t.fileTitle} closeLabel={t.close}>{tab === 'words' && id === 'file' ? <FromFile shop={shop} today={today} onDone={back} /> : null}</Drawer>
      <Drawer open={tab === 'old' && id === 'new' && may} onClose={back} title={t.add} closeLabel={t.close}>{tab === 'old' && id === 'new' ? <AddOld shop={shop} onDone={back} /> : null}</Drawer>
      <Drawer open={tab === 'old' && id === 'list' && may} onClose={back} title={t.list} closeLabel={t.close}>{tab === 'old' && id === 'list' ? <ListOld onDone={back} /> : null}</Drawer>
      <Drawer open={!!old} onClose={back} title={old?.from ?? ''} closeLabel={t.close}>{old ? <OldOne key={old.id} one={old} shop={shop} may={may} onDone={back} /> : null}</Drawer>
    </div>
  )
}
