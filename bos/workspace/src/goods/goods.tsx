// origin: a partner's screen, taken over as code and set on the box.
// The products: everything that is for sale in one list, whichever table of the workspace it stands in, as lines or as pictures. A press opens its page.
import { BatchLink, useBatchWords } from '../prices/batch-link.tsx'
import { SetFloors } from '../prices/floors.tsx'
import { Suspense, useState, type FunctionComponent } from 'react'
import { CalendarClock, GitMerge, Copy, FileSpreadsheet, Globe, ImagePlus, Layers, ListChecks, ListTodo, PackageCheck, PackagePlus, Plus, ScanBarcode, ScanLine, Store, Tag, Tags } from 'lucide-react'
import { Button, StateNotice, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { PickBar, usePhone } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isDeputyOrOwner, isOwner } from '../base/line.ts'
import { late } from '../base/late.ts'
import { isPage, type PageName } from './pages.ts'
import { count, go } from '../base/words.ts'
import { Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { fill } from '../store/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { GOODS_FILTER_KEYS, canSell, columnsOf, inView, inOrder, picked, shopTables, sift, usual, type Need, type Picks, type State, type Thing } from './list.ts'
import { listFor } from './say.ts'
import { SALE, Rows, SaleTools } from './sale.tsx'
import { Goods } from './table.tsx'
import { Tiles } from './tiles.tsx'
import { useThingT } from './thing-words.ts'
import { Chosen, Columns, Filters, Tools } from './tools.tsx'
import { downTo, setLeft, toLabels, useDown, useGoodsUrlFilters, useKeep, useLeft, useMayChange, useThingsSoon } from './use.ts'
import { useSavedColumns, useSavedFilters } from '../yours/table-prefs.ts'
import { useT } from './words.ts'
import { canSetFacts } from './specs.ts'
import { useSpecT } from './spec-words.ts'
import { canApprovePrices } from './price-wait.ts'
import { seesCosts } from '../profit/door.ts'
import { lastCost } from '../buying/api.ts'
import { costOf } from '../stock/door.ts'
import { words } from '../base/words.ts'
import './goods.css'

// Each of these is a page of its own, fetched when somebody opens it.
const ThingPage = late(() => import('./thing.tsx'))
const Gather = late(() => import('./kinds.tsx').then((all) => ({ default: all.Gather })))
const Fresh = late(() => import('../goods-way/same.tsx').then((all) => ({ default: all.Fresh })))
const DealSheet = late(() => import('../goods-prices/deal.tsx').then((all) => ({ default: all.DealSheet })))
const PAGES: Record<PageName, FunctionComponent<{ id?: string; other?: string }>> = { logos: late(() => import('./logos.tsx')), split: late(() => import('./split.tsx')), runs: late(() => import('./runs.tsx')), approve: late(() => import('./price-wait-view.tsx')), batches: late(() => import('../prices/batches.tsx')), review: late(() => import('./matrix.tsx')), sets: late(() => import('./sets.tsx')), prices: late(() => import('../goods-prices/prices.tsx')), others: late(() => import('../goods-stalls/others.tsx')), search: late(() => import('../goods-stalls/door.tsx').then((all) => ({ default: all.SearchBoardPage }))), many: late(() => import('./many.tsx')), file: late(() => import('./file.tsx')), places: late(() => import('../goods-stalls/places.tsx')), scan: late(() => import('../store/against.tsx')), codes: late(() => import('./codes.tsx')), same: late(() => import('../goods-way/same.tsx')), left: late(() => import('./left.tsx')), tags: late(() => import('../goods-prices/tags.tsx')), way: late(() => import('../goods-way/way.tsx')), online: late(() => import('./online.tsx')), stalls: late(() => import('../goods-stalls/stalls.tsx')), family: late(() => import('../making/family.tsx')) }
const useApproveLabel = words({ approve: 'Supplier prices to approve' }, { approve: 'Giá bán lẻ NCC chờ duyệt' })
export default function Products({ path: [first, second, third] }: { path: string[] }) {
  const Page = isPage(first) ? PAGES[first] : undefined, t = useT(), box = useBox()
  if (first && (!Page || (first === 'online' && second))) return <Suspense fallback={null}>{Page ? <ThingPage id={second!} need={third} back={{ at: ['goods', 'online'], label: t.shelf }} /> : <ThingPage id={first} need={second} />}</Suspense>
  // Each of these may read or write any product whole. The list and one product wait for no more than they show.
  if (Page) box.texts()
  return Page ? <Suspense fallback={null}><Page id={second} other={third} /></Suspense> : <All />
}

/** How many can be sold now, and why the others cannot. `In stock` is one count here, on the button beside the search and in the list: what is low is in it, and is said as a part of it. */
function Now({ all, part }: { all: Thing[]; part?: boolean }) {
  const t = useT()
  // As tall as it will be, so no line moves from under a finger when the figures come.
  if (part) return <Top figure="…" says={fill(t.canSell, { n: '…' })} parts={[t.running, t.isOut].map((says) => ({ id: says, tone: 'neutral', sum: 1, shown: '…', says }))} />
  const many = all.filter(canSell).length, here = all.filter((one) => inView(one, 'here')).length, unpriced = all.filter((one) => one.state !== 'out' && one.price === undefined).length, by = (state: State) => all.filter((one) => one.state === state).length, set = (picks: Picks) => () => setLeft({ view: 'all', words: '', picks })
  return <Top figure={formatNumber(many)} says={fill(t.canSell, { n: formatNumber(all.length) })} parts={[{ id: 'fine', tone: 'action', sum: by('fine'), shown: formatNumber(here), says: t.running, go: () => setLeft({ view: 'here', words: '', picks: {} }) }, { id: 'low', tone: 'warn', sum: by('low'), shown: formatNumber(by('low')), says: by('fine') ? t.lowOf : t.runsLow, go: set({ state: ['low'] }) }, { id: 'out', tone: 'crit', sum: by('out'), shown: formatNumber(by('out')), says: t.isOut, go: set({ state: ['out'] }) }, { id: 'blank', tone: 'neutral', sum: by('blank'), shown: formatNumber(by('blank')), says: t.noCount }]}
    line={unpriced ? fill(by('out') ? t.leftOut : t.leftPrice, { n: formatNumber(by('out')), m: formatNumber(unpriced) }) : undefined} />
}
function All() {
  const batch = useBatchWords(), approveLabel = useApproveLabel(), box = useBox(), t = useT(), h = useThingT(), phone = usePhone(), spec = useSpecT(), me = useMe(), house = useHouse(), { toast } = useToast(), may = useMayChange(), tables = shopTables(box), { words, view, picks, sort, ticked } = useLeft(), down = useDown('goods')
  const [open, setOpen] = useState<'filter' | 'columns' | 'new' | 'gather' | 'deal'>(), [choosing, setChoosing] = useState(false), setTicked = (next: ReadonlySet<string>) => setLeft({ ticked: next }), [as = 'list', keepAs] = useKeep<'list' | 'pictures'>('as')
  const { all, part } = useThingsSoon(phone && as === 'list' && !open && !choosing && !words && view === 'all' && !picked(picks) && !sort && !ticked.size && !downTo('goods'))
  const columns = columnsOf(tables, (one) => t[one as 'name'])
  const { columns: kept, setColumns: keep } = useSavedColumns('goods', { required: ['name'], allowed: columns.map((c) => c.id) })
  const saved = useSavedFilters('goods', { allowed: GOODS_FILTER_KEYS })
  const rights = useGoodsUrlFilters(saved)
  const check = !rights.hideCost ? picks.check : undefined
  const on = (kept ?? usual(columns)).filter((one) => columns.some((each) => each.id === one)), maySeeCost = seesCosts(box, box.me), baseThings = inOrder(sift(all, view, words, picks, rights), sort)
  const things = !check ? baseThings : !maySeeCost ? [] : baseThings.filter((one) => { if (!costOf(one.table)) return false; const cost = lastCost(box, one.table, one.row); return check === 'no_cost' ? cost === undefined : one.price !== undefined && cost !== undefined && cost > 0 && one.price < cost })
  const adds = tables.filter((one) => may(one))
  // Whoever only sells sees them in the order a customer asks; so does everybody who set the columns up for that.
  const forSale = columns.filter((one) => SALE.includes(one.id)), selling = kept ? kept.length === forSale.length && forSale.every((one) => kept.includes(one.id)) : !adds.length, shown = selling ? SALE.flatMap((id) => forSale.filter((one) => one.id === id)) : columns.filter((one) => on.includes(one.id) && (kept || one.id !== 'full' || view === 'missing' || !!picks.miss?.length))
  const see = (thing: string, what?: Need) => go('goods', thing, what), chosen = all.filter((one) => ticked.has(one.id))
  const copy = async () => { const text = listFor(chosen, { facts: h.factsAre, brand: h.brand, ask: h.askUs, left: h.left, none: h.none }); try { await navigator.clipboard.writeText(text); toast({ type: 'success', title: t.copied, description: count(chosen.length, t.products) }) } catch { toast({ type: 'error', title: t.notCopied }) } }
  if (!tables.length) return <div className="ws-sheet"><Nothing card="mouse-shelves-box" scene="market-stall" title={t.none} line={t.noneWhy}><Button size="sm" onClick={() => go('till', 'settings')}>{t.till}</Button></Nothing></div>
  return (
    <div ref={down} className="ws-sheet gd-page">
      <Bar title={t.title} say={t.more} act={adds.length ? { label: t.add, icon: <Plus aria-hidden="true" />, run: () => setOpen('new') } : undefined} more={[
        { id: 'runs', label: t.runs, icon: <CalendarClock aria-hidden="true" />, onSelect: () => go('goods','runs') },
        adds.length>0 && isDeputyOrOwner(box,me) && { id:'split', label:t.split, icon:<Layers aria-hidden="true" />, onSelect:()=>go('goods','split') },
        phone && { id: 'several', label: choosing ? t.stopIt : t.several, icon: <ListTodo aria-hidden="true" />, onSelect: () => { setChoosing(!choosing); setTicked(new Set()) } }, adds.length > 0 && { id: 'many', label: t.many, icon: <ListChecks aria-hidden="true" />, onSelect: () => go('goods', 'many') }, adds.length > 0 && { id: 'file', label: t.fromFile, icon: <FileSpreadsheet aria-hidden="true" />, onSelect: () => go('goods', 'file') }, { id: 'prices', label: t.prices, icon: <Tags aria-hidden="true" />, onSelect: () => go('goods', 'prices') }, canApprovePrices(box, me) && { id: 'approve', label: approveLabel.approve, icon: <ListChecks aria-hidden="true" />, onSelect: () => go('goods', 'approve') }, adds.length > 0 && { id: 'batches', label: batch.title, icon: <Tags aria-hidden="true" />, onSelect: () => go('goods', 'batches') }, { id: 'others', label: t.others, icon: <Tags aria-hidden="true" />, onSelect: () => go('goods', 'others') },
        canSetFacts(box,me) && tables.some(t => t.sell?.group) && { id: 'sets', label: spec.sets, icon: <ListChecks aria-hidden="true" />, onSelect: () => go('goods', 'sets') },
        { id: 'way', label: t.fresh, icon: <PackagePlus aria-hidden="true" />, onSelect: () => go('goods', 'way') }, { id: 'left', label: t.whatLeft, icon: <PackageCheck aria-hidden="true" />, onSelect: () => go('goods', 'left') }, isOwner(me) && all.some((one) => one.brand) && { id: 'logos', label: t.logos, icon: <ImagePlus aria-hidden="true" />, onSelect: () => go('goods', 'logos') }, tables.some((one) => one.sell!.online) && { id: 'online', label: t.shelf, icon: <Globe aria-hidden="true" />, onSelect: () => go('goods', 'online') }, tables.some((one) => one.sell!.channels?.length) && { id: 'places', label: t.places, icon: <Store aria-hidden="true" />, onSelect: () => go('goods', 'places') }, tables.some((one) => one.sell!.code) && { id: 'codes', label: t.codes, icon: <ScanLine aria-hidden="true" />, onSelect: () => go('goods', 'codes') }, adds.length > 0 && { id: 'same', label: t.twice, icon: <GitMerge aria-hidden="true" />, onSelect: () => go('goods', 'same') }, { id: 'scan', label: t.scanIn, icon: <ScanBarcode aria-hidden="true" />, onSelect: () => go('goods', 'scan') }, { id: 'tags', label: t.shelfTags, icon: <Tags aria-hidden="true" />, onSelect: () => go('goods', 'tags') }, { id: 'labels', label: t.labels, icon: <Tag aria-hidden="true" />, onSelect: () => toLabels([], all) },
      ]} />
      {selling ? null : <Now all={all} part={part} />}
      {selling && phone ? <SaleTools onFilter={() => setOpen('filter')} /> : <Tools all={all} part={part} onFilter={() => setOpen('filter')} onColumns={phone || as === 'pictures' ? undefined : () => setOpen('columns')} as={as} onAs={(next) => keepAs(next === 'list' ? undefined : next)} />}
      {selling && phone ? <Button variant="ghost" size="sm" onClick={() => keepAs(as === 'list' ? 'pictures' : undefined)}>{as === 'list' ? t.asPictures : t.asList}</Button> : <Chosen all={all} />}
      {check ? <div className="gd-check-chip"><Button size="sm" variant="outline" onClick={() => setLeft({ picks: { ...picks, check: undefined } })}>{house.lang === 'vi' ? (check === 'under_cost' ? 'Giá bán thấp hơn giá vốn ×' : 'Thiếu giá vốn ×') : (check === 'under_cost' ? 'Priced below cost ×' : 'Missing cost ×')}</Button></div> : null}
      {things.length ? as === 'pictures' ? <Tiles things={things} onOpen={see} ticked={ticked} onTick={phone && !choosing && !ticked.size ? undefined : setTicked} /> : phone ? <Rows things={things} onOpen={see} ticked={choosing || ticked.size ? ticked : undefined} onTick={setTicked} /> : <Goods things={things} columns={shown} fixed={!!kept} sort={sort} onSort={(next) => setLeft({ sort: next })} onOpen={see} ticked={ticked} onTick={setTicked} />
        : words.trim() ? <StateNotice kind="no-results" title={`${t.noMatch} “${words.trim()}”`} action={<Button variant="outline" onClick={() => setLeft({ words: '' })}>{t.clearSearch}</Button>} />
          : all.length ? <StateNotice kind="no-results" title={picked(picks) ? t.noPicks : `${t.noMatch} “${t[view]}”`} action={<Button variant="outline" onClick={() => setLeft({ view: 'all', picks: {} })}>{t.clear}</Button>} /> : <Nothing under scene="market-stall" title={t.none}>{adds.length ? <Button size="sm" onClick={() => setOpen('new')}><Plus aria-hidden="true" />{t.add}</Button> : undefined}</Nothing>}
      {things.length === all.length ? null : <p className="gd-total">{count(things.length, t.products)}</p>}
      <PickBar className="gd-group-actions" count={chosen.length} says={`${chosen.length} ${t.chosen}`} total={things.length} onAll={() => setTicked(new Set(things.map((one) => one.id)))} onNone={() => { setTicked(new Set()); setChoosing(false) }}>
        {adds.length ? <BatchLink /> : null}<SetFloors some={chosen} />
        <Button size="sm" variant="outline" onClick={() => void copy()}><Copy aria-hidden="true" />{t.copyMany}</Button><Button size="sm" variant="outline" onClick={() => toLabels(chosen, all)}><Tag aria-hidden="true" />{t.labels}</Button>{adds.length ? <Button size="sm" variant="outline" onClick={() => setOpen('deal')}><CalendarClock aria-hidden="true" />{t.deal}</Button> : null}{chosen.length > 1 && adds.length ? <Button size="sm" variant="outline" onClick={() => setOpen('gather')}><Layers aria-hidden="true" />{t.gather}</Button> : null}
      </PickBar>
      {adds.length ? <Suspense fallback={null}><Gather some={chosen} all={all} open={open === 'gather'} onClose={() => setOpen(undefined)} onDone={() => { setOpen(undefined); setTicked(new Set()); setChoosing(false) }} /><DealSheet some={chosen} open={open === 'deal'} onClose={() => setOpen(undefined)} onDone={() => { setOpen(undefined); setTicked(new Set()); setChoosing(false) }} /></Suspense> : null}
      <Filters open={open === 'filter'} onClose={() => setOpen(undefined)} all={all} shown={things.length} columns={columns.filter((one) => on.includes(one.id))} />
      <Columns open={open === 'columns'} onClose={() => setOpen(undefined)} all={columns} now={selling ? shown.map((one) => one.id) : on} onPick={keep} />
      {open==='new' && <Suspense fallback={null}><Fresh open onClose={() => setOpen(undefined)} /></Suspense>}
    </div>
  )
}
