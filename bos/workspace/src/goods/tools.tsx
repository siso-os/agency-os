// origin: a partner's screen, taken over as code and set on the box.
// The one line between the name of the page and the products: the search, the quick views, the filters behind one button, the columns behind another.
import { useState, type ReactNode } from 'react'
import { Columns3, LayoutGrid, List, ListFilter, X } from 'lucide-react'
import { Button, Drawer, DrawerSection, Input, SearchInput, SegmentedControl, formatNumber } from '@siso-blocks/bos/ui'
import { PickOne, Sheet, usePhone } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { count, words } from '../base/words.ts'
import { Views } from '../base/views.tsx'
import { major, minor } from '../money/sums.ts'
import { readNumber } from '../base/number.ts'
import { minorDigits } from '@siso-blocks/bos'
import { EXTRA_GAPS, VIEWS, batchOptionsOf, countViews, filterChipsOf, heapsOf, missingCountsOf, picked, supplierOptionsOf, togglePickList, usual, type AvailabilityFilter, type Column, type ExtraGap, type Need, type Picks, type Sort, type State, type Thing, type View } from './list.ts'
import { SALE } from './sale.tsx'
import { setLeft, useFilterRights, useLeft } from './use.ts'
import { useT } from './words.ts'

const useOrderNote = words({ first: 'Sold-out products are listed first' }, { first: 'Sản phẩm hết hàng được xếp trước' })
const SHORT: View[] = ['here', 'missing']
export function Tools({ all, part, onFilter, onColumns, as, onAs }: { all: Thing[]; /** Only the first of them are here: nothing is counted yet. */ part?: boolean; onFilter: () => void; onColumns?: () => void; as?: 'list' | 'pictures'; onAs?: (as: 'list' | 'pictures') => void }) {
  const t = useT(), order = useOrderNote(), { words, view, picks, sort } = useLeft(), many = countViews(all), on = picked(picks), shown = VIEWS.filter((one) => one === 'all' || one === view || (SHORT.includes(one) && (part || many[one] > 0)))
  return (
    <>
    <div className="dk-tools gd-tools">
      <SearchInput className="gd-search" label={t.find} placeholder={t.search} value={words} onValueChange={(next) => setLeft({ words: next })} onKeyDown={(event) => { if (event.key === 'Escape' && words) { event.preventDefault(); setLeft({ words: '' }) } }} />
      <div className="gd-views"><Views label={t.views} value={view} onValueChange={(next) => setLeft({ view: next as View })} options={shown.map((one) => ({ value: one, label: t[one], accessory: <span className="gd-n">{part ? '…' : formatNumber(many[one])}</span> }))} /></div>
      <span className="dk-tools-gap" />
      <Button variant="outline" className="gd-filter" aria-haspopup="dialog" onClick={onFilter}><ListFilter aria-hidden="true" />{t.filter}{on ? <span className="dk-more-n">{on}</span> : null}</Button>
      {onAs ? <div className="gd-as" role="group" aria-label={t.look}>{([['list', t.asList, List], ['pictures', t.asPictures, LayoutGrid]] as const).map(([value, says, Mark]) => <button key={value} type="button" aria-pressed={as === value} aria-label={says} title={says} onClick={() => onAs(value)}><Mark aria-hidden="true" /></button>)}</div> : null}
      {onColumns ? <Button variant="outline" size="icon" aria-haspopup="dialog" aria-label={t.columns} title={t.columns} onClick={onColumns}><Columns3 aria-hidden="true" /></Button> : null}
    </div>
    {!sort && !on && !words && view === 'all' && all.some(one => one.state === 'out') ? <small>{order.first}</small> : null}
    </>
  )
}

const STATES: State[] = ['fine', 'low', 'out', 'blank'], NEEDS: Need[] = ['price', 'picture', 'group', 'brand', 'code', 'words']
const GAP_LABEL_KEY: Record<ExtraGap, 'gapSupplier' | 'gapBuyingPrice' | 'gapModel' | 'gapBarcode' | 'gapSpecs' | 'gapOrigin' | 'gapWarranty' | 'gapLink' | 'gapArticle'> = {
  supplier: 'gapSupplier', buyingPrice: 'gapBuyingPrice', model: 'gapModel', barcode: 'gapBarcode', specs: 'gapSpecs', origin: 'gapOrigin', warranty: 'gapWarranty', link: 'gapLink', article: 'gapArticle',
}
/** What is on, each with a way to take it off. */
export function Chosen({ all = [] }: { all?: Thing[] }) {
  const box = useBox(), t = useT(), house = useHouse(), rights = useFilterRights(), { picks, sort } = useLeft(), off = (key: keyof Picks) => { const { [key]: _, ...rest } = picks; setLeft({ picks: rest }) }
  if (!picked(picks) && !sort) return null
  const supplierNames = new Map(supplierOptionsOf(all, box, rights.hideSuppliers).map((o) => [o.value, o.label]))
  const batchNames = new Map(batchOptionsOf(all, box, rights.hideSuppliers, { file: t.batchFile, lot: t.batchLot, list: t.batchList }).map((o) => [o.value, o.label]))
  const chips = filterChipsOf(picks, rights, {
    group: t.group, brand: t.brand, table: t.table, state: t.state, missing: t.missing, from: t.from, to: t.to,
    supplier: t.supplier, batch: t.batch, source: t.source, sourceOurs: t.sourceOurs, sourceTheirs: t.sourceTheirs, sourceNone: t.sourceNone,
    noCost: t.noCost, noKind: t.noKind, unmatched: t.unmatched,
    stateLabel: (one) => t[one === 'fine' ? 'fineOnly' : one], needLabel: (one) => t[one], gapLabel: (one) => t[GAP_LABEL_KEY[one]],
    money: (cents) => minor(cents, house.currency, true, true),
    supplierName: (id) => supplierNames.get(id) ?? id,
    batchName: (id) => batchNames.get(id) ?? id,
  })
  if (!chips.length && !sort) return null
  return <div className="gd-chips" role="group" aria-label={t.filters}>{chips.map(({ key, label }) => <button key={key} type="button" className="gd-chip" onClick={() => off(key)}><span>{label}</span><X aria-hidden="true" /></button>)}<Button variant="outline" className="gd-clear" onClick={() => setLeft({ picks: {}, sort: null })}>{chips.length ? t.clear : t.asIs}</Button></div>
}

interface FiltersProps { open: boolean; onClose: () => void; all: Thing[]; shown: number; columns: Column[] }
/** It counts every product for every choice, so it is there from the first time somebody opens it, and not before. */
export function Filters(props: FiltersProps) {
  const [asked, setAsked] = useState(props.open); if (props.open && !asked) setAsked(true)
  return asked || props.open ? <FiltersIn {...props} /> : null
}
function FiltersIn({ open, onClose, all, shown, columns }: FiltersProps) {
  const box = useBox(), t = useT(), phone = usePhone(), house = useHouse(), rights = useFilterRights(), { picks, sort, view } = useLeft()
  const groups = heapsOf(all, 'group'), brands = heapsOf(all, 'brand'), tables = [...new Map(all.map((one) => [one.table.id, one.table])).values()]
  const suppliers = supplierOptionsOf(all, box, rights.hideSuppliers)
  const batches = batchOptionsOf(all, box, rights.hideSuppliers, { file: t.batchFile, lot: t.batchLot, list: t.batchList })
  const set = (key: 'group' | 'brand' | 'state' | 'table' | 'supplier' | 'batch', value: string) => { const { [key]: _, ...rest } = picks; setLeft({ picks: value ? { ...rest, [key]: [value] } : rest }) }
  const setSource = (value: string) => { const { source: _, ...rest } = picks; setLeft({ picks: value ? { ...rest, source: value as AvailabilityFilter } : rest }) }
  const flipMiss = (need: Need) => { const next = togglePickList(picks.miss, need); const { miss: _, ...rest } = picks; setLeft({ picks: next ? { ...rest, miss: next } : rest }) }
  const flipGap = (gap: ExtraGap) => { const next = togglePickList(picks.gaps, gap); const { gaps: _, ...rest } = picks; setLeft({ picks: next ? { ...rest, gaps: next } : rest }) }
  const missCounts = missingCountsOf(all, rights)
  const visibleGaps = EXTRA_GAPS.filter((gap) => (gap !== 'supplier' || !rights.hideSuppliers) && (gap !== 'buyingPrice' || !rights.hideCost))
  const hasKind = tables.some((one) => !!one.sell?.specs?.kind)
  const flipFlag = (key: 'noCost' | 'noKind' | 'unmatched') => { const { [key]: was, ...rest } = picks; setLeft({ picks: was ? rest : { ...rest, [key]: true } }) }
  const amount = (key: 'from' | 'to', typed: string) => { const { [key]: _, ...rest } = picks, n = readNumber(typed); setLeft({ picks: typed.trim() && Number.isFinite(n) && n >= 0 ? { ...rest, [key]: Math.round(n * 10 ** minorDigits(house.currency)) } : rest }) }
  const one = (key: 'group' | 'brand' | 'state' | 'table' | 'supplier' | 'batch', label: string, options: { value: string; label: string; meta?: ReactNode }[]) => (options.length ? <PickOne label={label} showLabel options={options} value={picks[key]?.[0] ?? ''} empty={t.every} onChange={(value) => set(key, value)} /> : null)
  return (
    <Drawer open={open} onClose={onClose} title={t.filters} description={t.filtersLine} closeLabel={t.close}>
      <div className="gd-filters">
        {phone ? <DrawerSection title={t.sortBy}><SortBy columns={columns} sort={sort} /></DrawerSection> : null}
        <DrawerSection title={t.which}><PickOne label={t.which} plain options={VIEWS.filter((each) => each !== 'all').map((each) => ({ value: each, label: t[each], meta: formatNumber(countViews(all)[each]) }))} value={view === 'all' ? '' : view} empty={t.all} onChange={(next) => setLeft({ view: (next || 'all') as View })} /></DrawerSection>
        <DrawerSection title={t.aboutIt}><div>{one('group', t.group, groups.map((each) => ({ value: each.name, label: each.name, meta: formatNumber(each.many) })))}{one('brand', t.brand, brands.map((each) => ({ value: each.name, label: each.name, meta: formatNumber(each.many) })))}{tables.length > 1 ? one('table', t.table, tables.map((each) => ({ value: each.id, label: each.name }))) : null}
          <label className="gd-field"><span>{t.from}</span><Input inputMode="decimal" key={`from ${picks.from}`} defaultValue={picks.from === undefined ? '' : major(picks.from, house.currency)} onBlur={(event) => amount('from', event.target.value)} /></label><label className="gd-field"><span>{t.to}</span><Input inputMode="decimal" key={`to ${picks.to}`} defaultValue={picks.to === undefined ? '' : major(picks.to, house.currency)} onBlur={(event) => amount('to', event.target.value)} /></label></div></DrawerSection>
        <DrawerSection title={t.aboutShelf}><div>
          {one('state', t.state, STATES.map((each) => ({ value: each, label: t[each === 'fine' ? 'fineOnly' : each] })))}
          <PickOne label={t.source} showLabel plain options={[{ value: 'ours', label: t.sourceOurs }, { value: 'theirs', label: t.sourceTheirs }, { value: 'none', label: t.sourceNone }]} value={picks.source ?? ''} empty={t.every} onChange={setSource} />
          {!rights.hideSuppliers ? one('supplier', t.supplier, suppliers.map((each) => ({ value: each.value, label: each.label, meta: formatNumber(each.many) }))) : null}
          {one('batch', t.batch, batches.map((each) => ({ value: each.value, label: each.label, meta: formatNumber(each.many) })))}
        </div></DrawerSection>
        <DrawerSection title={t.aboutPage}><div className="gd-miss-grid">
          {NEEDS.map((each) => <button key={each} type="button" className="gd-pill gd-miss-pill" aria-pressed={!!picks.miss?.includes(each)} onClick={() => flipMiss(each)}>{t[each]} <span className="gd-n">{formatNumber(missCounts[each])}</span></button>)}
          {hasKind ? <button type="button" className="gd-pill gd-miss-pill" aria-pressed={!!picks.noKind} onClick={() => flipFlag('noKind')}>{t.noKind} <span className="gd-n">{formatNumber(missCounts.noKind)}</span></button> : null}
          {visibleGaps.map((gap) => <button key={gap} type="button" className="gd-pill gd-miss-pill" aria-pressed={!!picks.gaps?.includes(gap)} onClick={() => flipGap(gap)}>{t[GAP_LABEL_KEY[gap]]} <span className="gd-n">{formatNumber(missCounts[gap])}</span></button>)}
          {!rights.hideCost ? <button type="button" className="gd-pill gd-miss-pill" aria-pressed={!!picks.noCost} onClick={() => flipFlag('noCost')}>{t.noCost} <span className="gd-n">{formatNumber(missCounts.noCost)}</span></button> : null}
          {!rights.hideSuppliers ? <button type="button" className="gd-pill gd-miss-pill" aria-pressed={!!picks.unmatched} onClick={() => flipFlag('unmatched')}>{t.unmatched} <span className="gd-n">{formatNumber(missCounts.unmatched)}</span></button> : null}
        </div></DrawerSection>
        <footer>{picked(picks) ? <Button variant="outline" onClick={() => setLeft({ picks: {} })}>{t.clear}</Button> : null}<Button onClick={onClose}>{t.show} {count(shown, t.products)}</Button></footer>
      </div>
    </Drawer>
  )
}
function SortBy({ columns, sort }: { columns: Column[]; sort: Sort }) {
  const t = useT(), can = columns.filter((one) => one.id !== 'picture')
  return <div className="gd-sort"><PickOne label={t.sortBy} options={can.map((one) => ({ value: one.id, label: one.name }))} value={sort?.by ?? ''} empty={t.asIs} onChange={(by) => setLeft({ sort: by ? { by, down: sort?.by === by && sort.down } : null })} />{sort ? <SegmentedControl label={t.sortBy} value={sort.down ? 'down' : 'up'} onValueChange={(way) => setLeft({ sort: { ...sort, down: way === 'down' } })} options={[{ value: 'up', label: t.up }, { value: 'down', label: t.down }]} /> : null}</div>
}

const MUST = ['name'], WEB = ['picture', 'name', 'group', 'channel:web', 'full', 'online']
/** Which columns the table shows: sets for a kind of work, then a tick for each. */
export function Columns({ open, onClose, all, now, onPick }: { open: boolean; onClose: () => void; all: Column[]; now: string[]; onPick: (next: string[] | undefined) => void }) {
  const t = useT(), [words, setWords] = useState(''), fixed = all.filter((one) => !one.field), more = all.filter((one) => one.field), found = more.filter((one) => one.name.toLowerCase().includes(words.trim().toLowerCase())), inOrder = (some: string[]) => all.map((one) => one.id).filter((id) => some.includes(id))
  const same = (some: string[]) => inOrder(some).join() === inOrder(now).join(), sets = [{ value: 'all', label: t.forAll, ids: usual(all) }, { value: 'sale', label: t.forSale, ids: inOrder(SALE) }, { value: 'web', label: t.forWeb, ids: inOrder(WEB) }], tick = (one: Column) => <label key={one.id}><input type="checkbox" checked={now.includes(one.id)} disabled={MUST.includes(one.id)} onChange={(event) => onPick(inOrder(event.target.checked ? [...now, one.id] : now.filter((id) => id !== one.id)))} /><span>{one.name}</span>{MUST.includes(one.id) ? <small>({t.colsMust})</small> : null}</label>
  return (
    <Sheet open={open} onClose={onClose} title={t.columns} phone="full">
      <div className="gd-cols">
        <section><p>{t.forWhat}</p><SegmentedControl label={t.forWhat} value={sets.find((one) => same(one.ids))?.value ?? ''} onValueChange={(value) => onPick(value === 'all' ? undefined : sets.find((one) => one.value === value)!.ids)} options={sets.map(({ value, label }) => ({ value, label }))} /></section>
        <div className="gd-cols-do"><Button variant="outline" size="sm" onClick={() => onPick(undefined)}>{t.colsUsual}</Button><Button variant="outline" size="sm" onClick={() => onPick(all.map((one) => one.id))}>{t.colsAll}</Button><small>{t.colsKept}</small></div>
        <fieldset><legend>{t.columns}</legend><div>{fixed.map(tick)}</div></fieldset>
        {more.length ? <fieldset><legend>{t.colsMore}</legend>{more.length > 8 ? <Input value={words} placeholder={t.colsFind} aria-label={t.colsFind} onChange={(event) => setWords(event.target.value)} /> : null}<div>{found.length ? found.map(tick) : <small>{t.colsNone}</small>}</div></fieldset> : null}
      </div>
    </Sheet>
  )
}
