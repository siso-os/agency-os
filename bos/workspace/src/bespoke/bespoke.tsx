// origin: siso build. Things made to order for one customer, from the wish to the hand-over. The address says where one is: bespoke, bespoke/mine/<who>,
// bespoke/done, bespoke/prices, bespoke/new, bespoke/<piece>.
import { useState } from 'react'
import { FileDown, Plus, Tag } from 'lucide-react'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { SearchInput } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { PageTabs, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { day } from '../deliver/say.ts'
import { major } from '../money/sums.ts'
import { finished, seen, sorted, tableFile, type Look } from './board.ts'
import { Board } from './board.tsx'
import { Mine } from './mine.tsx'
import { NewWish } from './new.tsx'
import { faceOf, State, useNames } from './parts.tsx'
import { isOpen } from './piece.ts'
import { PiecePage } from './piece.tsx'
import { Prices } from './prices.tsx'
import { stateSays, useT } from './say.ts'
import { usePieces } from './use.ts'
import '../buying/buying.css'
import '../deliver/deliver.css'
import './bespoke.css'

type Tab = 'board' | 'mine' | 'done'
export default function Bespoke({ path: [at, who] }: { path: string[] }) {
  const box = useBox(), t = useT(), me = useMe(), { lang, currency, name: called } = useHouse(), names = useNames(), pieces = usePieces(), [look, setLook] = useState<Look>({}), [from, setFrom] = useState<Tab>('board'), tab: Tab = at === 'mine' || at === 'done' ? at : at ? from : 'board'
  if (tab !== from) setFrom(tab)
  const opens = at && at !== 'mine' && at !== 'done' ? at : undefined, [shown, setShown] = useState(opens), home = () => (tab === 'board' ? go('bespoke') : go('bespoke', tab)); if (opens && opens !== shown) setShown(opens)
  const one = box.one('commission', shown), title = shown === 'new' ? t.newWish : shown === 'prices' ? t.prices : one?.title ?? t.title, past = finished(pieces.all, look)
  /** Exactly what is on the screen, in the same order. */
  const save = async () => {
    const some = tab === 'done' ? past : tab === 'mine' ? sorted(pieces.all.filter((each) => each.maker === (who ?? me.id) && isOpen(each))) : sorted(seen(pieces.all, look).filter(isOpen)), rows = some.map((each) => { const money = pieces.money.get(each.id), known = money?.is === 'known' ? money : undefined; return [each.number, each.title, each.who, stateSays(lang, each.state).label, names(each.maker), each.day ?? '', known ? major(known.worth, known.pot.currency) : '', known ? major(known.paid, known.pot.currency) : '', known?.pot.currency ?? currency, each.words] })
    ;(await import('../print/here.ts')).saveAs(new TextEncoder().encode(tableFile([[t.c_number, t.what, t.who, t.c_state, t.maker, t.day, t.c_price, t.c_paid, '', t.words], ...rows])), `${called} ${t.title} ${pieces.today}.csv`, 'text/csv;charset=utf-8')
  }
  return (
    <div className="ws-sheet ws-work ws-bsp">
      <Head title={t.title}>
        <Do icon={<Plus aria-hidden="true" />} label={t.newWish} onClick={() => go('bespoke', 'new')} />
        <MoreMenu label={t.more} items={[{ id: 'prices', label: t.prices, icon: <Tag aria-hidden="true" />, onSelect: () => go('bespoke', 'prices') }, pieces.all.length > 0 && { id: 'file', label: t.file, icon: <FileDown aria-hidden="true" />, onSelect: () => void save() }]} />
      </Head>
      <PageTabs label={t.title} at={tab} all={[{ id: 'board', label: t.board, href: to('bespoke') }, { id: 'mine', label: t.mine, href: to('bespoke', 'mine') }, { id: 'done', label: t.done, href: to('bespoke', 'done') }]} />
      {tab === 'board' ? <Board pieces={pieces} look={look} setLook={setLook} /> : tab === 'mine' ? <Mine who={at === 'mine' && who ? who : me.id} pieces={pieces} />
        : !pieces.all.some((each) => !isOpen(each)) ? <Nothing under scene="workshop-bench" title={t.noDone} line={t.noDoneLine} /> : <div className="ws-bsp-page">
          <SearchInput value={look.words ?? ''} onValueChange={(words) => setLook({ ...look, words })} label={t.find} placeholder={t.find} />
          {past.length ? <ul className="ws-bsp-list">{past.map((each) => { const face = faceOf(each); return <li key={each.id}><a href={to('bespoke', each.id)}><Two picture={face && 'src' in face ? face.src : ''} top={each.title} under={[each.who, names(each.maker), day(dayIn(each.steps.at(-1)!.at, zoneOf(box)))].filter(Boolean).join(' · ')} /><State state={each.state} /></a></li> })}</ul> : <p className="ws-none">{t.none}</p>}
        </div>}
      <Opened open={!!opens} onClose={home} title={title} wide={!!one}>
        {!shown ? null : shown === 'new' ? <NewWish onDone={(id) => go('bespoke', id)} /> : shown === 'prices' ? <Prices /> : <PiecePage key={shown} id={shown} today={pieces.today} onDone={home} />}
      </Opened>
    </div>
  )
}
