// origin: siso build. The pages of the shop: how many are ready, and the rest with what is wrong and one press to put it right.
import { ListEnd } from '../base/work-ends.tsx'
import { useState } from 'react'
import { ChevronRight, FileText, LayoutGrid, Store } from 'lucide-react'
import { Button, SearchInput, SegmentedControl, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { best } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import type { Tone } from '../base/model.ts'
import { to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { usePictures } from '../orders/things.tsx'
import { numbered } from '../till/said.ts'
import { offerFor } from './mend.ts'
import { isReady, type Page, type Stand, type Wrong } from './pages.ts'
import { kindSays, useT, wrongSays, wrongShort } from './say.ts'
import { putRight, useMayMend, type Shop } from './use-found.ts'

const FEW = 60, TONES: Record<Wrong['is'], Tone> = { out: 'crit', about: 'warn', title: 'warn', words: 'warn', alone: 'info', heavy: 'action' }
/** Can one press do it, without anybody writing a word? */
export const byPress = (stand: Stand, page: Page, one: Wrong) => one.is === 'alone' || one.is === 'heavy' || one.is === 'out' || !!offerFor(stand, page, one)
/** Where somebody writes it. */
export const writeAt = (page: Page) => (page.id.startsWith('p:') ? to('words', 'todo', page.id.slice(2)) : to('found', 'page', page.id))
export function Mark({ page }: { page: Page }) { return page.kind === 'words' ? <FileText aria-hidden="true" /> : page.kind === 'home' ? <Store aria-hidden="true" /> : <LayoutGrid aria-hidden="true" /> }
export function useMend(stand: Stand) {
  const box = useBox(), t = useT(), { toast } = useToast(), may = useMayMend(), [busy, setBusy] = useState('')
  const undo = { label: t.undo, onClick: () => { box.undo() } }
  return { busy, one: async (page: Page, wrong: Wrong) => {
    if (busy) return; if (!byPress(stand, page, wrong)) { location.hash = writeAt(page); return }
    setBusy(`${page.id} ${wrong.is}`); const done = await putRight(box, stand, page, wrong, may).catch(() => false); setBusy('')
    toast(done ? { type: 'success', title: fill(t.mended, { page: page.name }), action: undo } : { type: 'error', title: t.cannot })
  } }
}
export function Pages({ shop: { pages }, stand, may }: { shop: Shop; stand: Stand; may: boolean }) {
  const t = useT(), { lang } = useHouse(), vi = lang === 'vi', pictures = usePictures(), bad = pages.filter((one) => !isReady(one)), mends = useMend(stand), [picked, setShow] = useState<'bad' | 'all'>(), show = picked ?? (bad.length ? 'bad' : 'all'), [only, setOnly] = useState<Wrong['is'] | ''>(''), [q, setQ] = useState(''), [whole, setWhole] = useState(false)
  const kinds = (Object.keys(TONES) as Wrong['is'][]).map((is) => { const n = bad.filter((one) => one.wrong.some((each) => each.is === is)).length; return { id: is, sum: n, shown: numbered(n), says: wrongShort(vi, is, n), tone: TONES[is], go: () => { setShow('bad'); setOnly(only === is ? '' : is) } } })
  const some = (show === 'bad' ? bad : pages).filter((one) => show === 'all' || !only || one.wrong.some((each) => each.is === only)), rows = q.trim() ? best(q.trim(), some, (one) => ({ label: one.name, more: [kindSays(vi, one.kind), ...one.wrong.map((each) => wrongSays(vi, each))] })) : some
  return (
    <div className="ws-fd-part">
      <Top figure={numbered(pages.length - bad.length)} says={fill(t.ready, { n: numbered(pages.length) })} parts={kinds} apart />
      <div className="dk-tools" role="group" aria-label={t.pages}>
        <SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} />
        <SegmentedControl label={t.pages} value={show} onValueChange={(to) => { setShow(to as 'bad'); setOnly('') }} options={[{ value: 'bad', label: `${t.toMend} ${numbered(bad.length)}` }, { value: 'all', label: `${t.all} ${numbered(pages.length)}` }]} />
      </div>
      {rows.length ? <ul className="ws-fd-rows">{(whole ? rows : rows.slice(0, FEW)).map((one) => {
        const first = (only && show === 'bad' && one.wrong.find((each) => each.is === only)) || one.wrong[0], more = one.wrong.length - 1, press = first && byPress(stand, one, first)
        return <li key={one.id}>
          <a href={to('found', 'page', one.id)}><Two {...(one.kind === 'thing' ? { picture: pictures(one.id.slice(2)) ?? '' } : { mark: <Mark page={one} /> })} top={one.name} under={first ? `${wrongSays(vi, first)}${more ? ` +${numbered(more)}` : ''}` : kindSays(vi, one.kind)} /></a>
          {first && may ? <Button variant="outline" size="sm" disabled={!!mends.busy} aria-label={`${press ? t.mend : t.writeIt}: ${one.name}`} onClick={() => void mends.one(one, first)}>{mends.busy === `${one.id} ${first.is}` && first.is === 'heavy' ? t.lighter : press ? t.mend : t.writeIt}</Button> : <ChevronRight aria-hidden="true" />}
        </li>
      })}</ul> : show === 'bad' && !q.trim() && !only ? <ListEnd place="pages" state={may && pages.length && !mends.busy ? 'done' : 'new'} line={pages.length ? t.allReady : t.none} action={<button type="button" onClick={() => setShow('all')}>{t.all}</button>} /> : <StateNotice kind="no-results" title={t.none} action={<Button variant="outline" onClick={() => { setQ(''); setOnly(''); setShow('all') }}>{t.clear}</Button>} />}
      {rows.length > FEW && !whole ? <Button variant="ghost" onClick={() => setWhole(true)}>{`${t.all} ${numbered(rows.length)}`}</Button> : null}
    </div>
  )
}
