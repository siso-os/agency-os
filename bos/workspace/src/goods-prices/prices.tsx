// origin: a partner's screen, taken over as code and set on the box.
// The price list: a line for each product, a column for each place it is sold at. A price in ink was set by hand, a quiet one follows its rule. New
// prices are pasted out of a spreadsheet or worked out for all that the filters keep, and both show what they will do before they do it.
import { useState, type ReactNode } from 'react'
import { ClipboardPaste, ListFilter, PencilLine, TriangleAlert } from 'lucide-react'
import { Button, Drawer, DrawerSection, Field, Input, SearchInput, SegmentedControl, StateNotice, StatusBadge, Textarea, formatNumber, useDrawerItem, useToast } from '@siso-blocks/bos/ui'
import { DataTable, TabPanel, Tabs, usePhone, type DeskColumn } from '@siso-blocks/bos/desk'
import { minorDigits } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import { readNumber } from '../base/number.ts'
import { Top, Two, type Part } from '../base/list.tsx'
import { count, go } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { minor } from '../money/sums.ts'
import { Bar } from '../base/page-bar.tsx'
import { columnsOf, picked, shopTables, sift, type Thing } from '../goods/list.ts'
import { usePriceT, type PriceSaid } from './price-words.ts'
import { askEach, costIn, leftOf, planOf, priceAt, putPrices, readPaste, type Left, type Line, type Plan } from './reprice.ts'
import { Stand, TheirsCell, plainCodeOf } from '../goods/table.tsx'
import { DealUntil } from './deal.tsx'
import { Picture } from '../base/picture.tsx'
import { PriceLines } from './price-lines.tsx'
import { Promos } from './promos.tsx'
import { Chosen, Filters } from '../goods/tools.tsx'
import { setLeft, useGoodsUrlFilters, useLeft, useMayChange, useThings } from '../goods/use.ts'
import { useT } from '../goods/words.ts'
import './prices.css'

type Kind = 'unset' | 'under' | 'noCost'
export default function PriceList({ id }: { id?: string }) {
  const box = useBox(), t = useT(), p = usePriceT(), phone = usePhone(), may = useMayChange(), all = useThings(), { words, picks, sort } = useLeft(), [tab, setTab] = useState('list'), [kind, setKind] = useState<Kind | 'all'>('all'), [open, setOpen] = useState<'filter' | 'paste' | 'many'>()
  const rights = useGoodsUrlFilters()
  const things = sift(all, 'all', words, picks, rights), tables = shopTables(box), places = placesOf(all, t.price), costs = !rights.hideCost && all.some((one) => one.table.fields.some((each) => each.id === one.table.stock?.cost)), change = all.some((one) => one.prices.some((each) => each.field && may(one.table, one.row, each.field))), shown = useDrawerItem(id ?? null), one = all.find((each) => each.id === shown), see = (to: Thing) => go('goods', 'prices', to.id)
  const find = <SearchInput className="gd-search" label={p.find} placeholder={p.search} value={words} onValueChange={(next) => setLeft({ words: next })} />
  const list = (
    <div className="gp-view">
      <div className="dk-tools gd-tools gp-tools">{find}<span className="dk-tools-gap" /><Button variant="outline" className="gd-filter" onClick={() => setOpen('filter')}><ListFilter aria-hidden="true" />{t.filter}{picked(picks) ? <span className="gd-n">{picked(picks)}</span> : null}</Button></div>
      <Chosen all={all} />
      <DataTable label={p.list} rows={things} columns={columnsFor(places, p)} rowKey={(each) => each.id} maxHeight="none" pageSize={50} columnFilters={false} onOpen={see} activeKey={id}
        onClearFilters={() => setLeft({ words: '', picks: {} })} empty={words.trim() || picked(picks) ? { title: `${t.noMatch} “${words.trim() || t.filter}”`, action: <Button size="sm" variant="outline" onClick={() => setLeft({ words: '', picks: {} })}>{t.clear}</Button> } : { title: p.none }} />
    </div>
  )
  return (
    <div className="ws-sheet gd-page gp-page">
      <Bar title={p.title} say={t.more} back={{ at: ['goods'], label: t.title }} act={change && !phone ? { label: p.paste, icon: <ClipboardPaste aria-hidden="true" />, run: () => setOpen('paste') } : undefined}
        more={change ? [phone && { id: 'paste', label: p.paste, icon: <ClipboardPaste aria-hidden="true" />, onSelect: () => setOpen('paste') }, { id: 'many', label: `${p.many} (${formatNumber(things.length)})`, icon: <PencilLine aria-hidden="true" />, disabled: !things.length, onSelect: () => setOpen('many') }] : undefined} />
      <Stays all={all} costs={costs} p={p} onKind={(next) => { setTab('margin'); setKind(next) }} />
      <Tabs label={p.views} value={tab} onValueChange={setTab} items={[{ value: 'list', label: p.list }, ...(costs ? [{ value: 'margin', label: p.margin }] : []), { value: 'codes', label: p.codes }]}>
        <TabPanel value="list">{list}</TabPanel>
        {costs ? <TabPanel value="margin">{tab === 'margin' ? <Margin all={things} find={find} words={words} kind={kind} setKind={setKind} p={p} onOpen={see} /> : null}</TabPanel> : null}
        <TabPanel value="codes">{tab === 'codes' ? <Promos goods={all} /> : null}</TabPanel>
      </Tabs>
      <Filters open={open === 'filter'} onClose={() => setOpen(undefined)} all={all} shown={things.length} columns={columnsOf(tables, (each) => t[each as 'name'])} />
      <Opened open={!!id} onClose={() => go('goods', 'prices')} title={one?.name ?? ''} description={one ? `${plainCodeOf(one)}${plainCodeOf(one) ? ' · ' : ''}${p.edit}` : undefined} aside={one ? <span className="gp-aside"><Stand one={one} t={t} /><TheirsCell one={one} /></span> : undefined}>{one ? <div className="gd-one gp-one"><Picture src={one.pictures[0]} soon /><PriceLines one={one} /></div> : null}</Opened>
      <Drawer open={open === 'paste'} onClose={() => setOpen(undefined)} title={p.paste} description={p.pasteLine} closeLabel={t.close}><Change key={open} all={all} places={places} p={p} paste onDone={() => setOpen(undefined)} /></Drawer>
      <Drawer open={open === 'many'} onClose={() => setOpen(undefined)} title={p.manyTitle} description={`${formatNumber(things.length)} · ${p.manyLine}`} closeLabel={t.close}><Change key={`${open} ${sort?.by}`} all={things} places={places} p={p} onDone={() => setOpen(undefined)} /></Drawer>
    </div>
  )
}
/** What is left of a price once the thing is paid for; whoever does not see what things cost sees who set the prices. */
function Stays({ all, costs, p, onKind }: { all: Thing[]; costs: boolean; p: PriceSaid; onKind: (kind: Kind) => void }) {
  const lines = all.map(leftOf), known = lines.flatMap((one) => (one.mean === undefined ? [] : [one.mean])), many = (which: Kind) => lines.filter(KEEP[which]).length, part = (id: Kind | 'well' | 'hand' | 'rule', tone: Part['tone'], sum: number, says: string): Part => ({ id, tone, sum, shown: formatNumber(sum), says, ...(id in KEEP ? { go: () => onKind(id as Kind) } : {}) }), prices = all.flatMap((one) => one.prices.filter((each) => each.cents !== undefined))
  if (!all.length) return null
  if (costs && known.length) return <Top figure={`${formatNumber(Math.round(known.reduce((n, one) => n + one, 0) / known.length))}%`} says={p.staysSays} parts={!many('under') && !many('unset') && !many('noCost') ? [] : [part('well', 'action', lines.filter((one) => one.mean !== undefined && !one.under && !one.unset).length, p.well), part('under', 'crit', many('under'), p.fUnder.toLowerCase()), part('unset', 'warn', many('unset'), p.fUnset.toLowerCase()), part('noCost', 'neutral', many('noCost'), p.fNoCost.toLowerCase())]} />
  return <Top figure={formatNumber(all.filter((one) => one.price !== undefined).length)} says={p.pricedSays} parts={[part('hand', 'action', prices.filter((one) => one.own).length, p.byHand), part('rule', 'neutral', prices.filter((one) => !one.own).length, p.byRule)]} />
}
/** Tables may call their first price what they like: over all of them it has one name. */
const placesOf = (all: Thing[], first: string) => [...new Map(all.flatMap((one) => one.prices.map((each) => [each.id, each.id === 'price' ? first : each.name] as const))).entries()].map(([id, name]) => ({ id, name }))

// ---- the list

function columnsFor(places: { id: string; name: string }[], p: PriceSaid): DeskColumn<Thing>[] {
  return [
    { id: 'name', header: p.product, sortable: true, value: (one) => one.name, cell: (one) => <Who one={one} /> },
    { id: 'theirs', header: p.theirs, numeric: true, sortable: true, priority: 2, value: (one) => (!one.theirs ? null : one.theirs.hidden ? (one.theirs.orderable ? 1 : one.theirs.stale ? 0 : null) : one.theirs.qty !== undefined ? 10 + one.theirs.qty : one.theirs.hasUnknownQty ? 9 : one.theirs.staleOnly ? 0.5 : one.theirs.orderable ? 0.1 : null), cell: (one) => <TheirsCell one={one} /> },
    ...places.map((place, n): DeskColumn<Thing> => ({ id: place.id, header: place.name, numeric: true, sortable: true, ...(n ? { priority: 2 as const } : { phone: 'end' as const }), value: (one) => priceAt(one, place.id)?.cents ?? null, cell: (one) => <Cell one={one} place={place.id} p={p} /> })),
    // A card has no room for a column each: the other prices go under the product there, two to a line, each with its name.
    ...(places.length > 1 ? [{ id: 'more', header: <span className="gp-more-h">{p.more}</span>, phone: 'sub' as const, sortable: false, filter: false as const, cell: (one: Thing) => <span className="gp-more">{places.slice(1).flatMap((place) => { const each = priceAt(one, place.id); return each ? [<span key={place.id} data-own={each.own || undefined}><i>{place.name}</i><Amount one={one} cents={each.cents} /></span>] : [] })}</span> }] : []),
  ]
}
function Who({ one }: { one: Thing }) { const t = useT(); return <Two picture={one.pictures[0] ?? ''} top={one.name} under={<span className="gp-who">{plainCodeOf(one)}{one.state === 'out' || one.state === 'low' ? <>{plainCodeOf(one) ? ' · ' : ''}<span data-state={one.state}>{t[one.state]}</span></> : null}</span>} /> }
function Amount({ one, cents }: { one: Thing; cents?: number }) { const house = useHouse(); return <span className="gp-amount">{cents === undefined ? '—' : minor(cents, one.currency, one.currency === house.currency, true)}</span> }
/** Under a price stands only what needs a look: less than it cost, or what it was before. */
function Cell({ one, place, p }: { one: Thing; place: string; p: PriceSaid }) {
  const house = useHouse(), price = priceAt(one, place), cost = costIn(one), under = price?.cents !== undefined && cost !== undefined && price.cents < cost
  return <span className="gp-cell" data-own={price?.own || undefined} data-under={under || undefined}><Amount one={one} cents={price?.cents} />{under ? <small><TriangleAlert aria-hidden="true" />{p.under}</small> : price?.deal ? <small data-was=""><DealUntil price={price} /></small> : place === 'price' && one.was !== undefined ? <small data-was="">{p.was} {minor(one.was, one.currency, one.currency === house.currency, true)}</small> : null}</span>
}

// ---- what is left of each price

const KEEP: Record<Kind, (one: Left) => boolean> = { unset: (one) => one.unset, under: (one) => one.under, noCost: (one) => one.cost === undefined }
function Margin({ all, find, words, kind, setKind, p, onOpen }: { all: Thing[]; find: ReactNode; words: string; kind: Kind | 'all'; setKind: (kind: Kind | 'all') => void; p: PriceSaid; onOpen: (one: Thing) => void }) {
  const t = useT(), lines = sift(all, 'all', words, {}).map(leftOf), many = (which: Kind) => lines.filter(KEEP[which]).length, places = placesOf(all, t.price)
  const columns: DeskColumn<Left>[] = [
    { id: 'name', header: p.product, sortable: true, value: (each) => each.one.name, cell: (each) => <Who one={each.one} /> },
    { id: 'cost', header: p.bought, numeric: true, sortable: true, priority: 2, value: (each) => each.cost ?? null, cell: (each) => (each.cost === undefined ? <span className="gd-quiet">{p.noCost}</span> : <Amount one={each.one} cents={each.cost} />) },
    ...places.map((place): DeskColumn<Left> => ({ id: place.id, header: place.name, numeric: true, sortable: true, priority: 2, value: (each) => each.at.find((some) => some.id === place.id)?.keeps ?? null, cell: (each) => { const at = each.at.find((some) => some.id === place.id); return at?.cents === undefined ? <span className="gd-quiet">{p.unset}</span> : <span className="gp-cell" data-own=""><Amount one={each.one} cents={at.cents} /><Keeps n={at.keeps} p={p} /></span> } })),
    { id: 'mean', header: p.mean, numeric: true, sortable: true, phone: 'end', value: (each) => each.mean ?? null, cell: (each) => (each.mean === undefined ? <span className="gd-quiet">—</span> : <span className="gp-cell" data-own=""><Keeps n={each.mean} p={p} />{each.under ? <StatusBadge tone="crit">{p.fUnder}</StatusBadge> : null}</span>) },
  ]
  return (
    <div className="gp-view">
      <div className="dk-tools gd-tools gp-tools">{find}<div className="gd-views"><SegmentedControl label={p.margin} value={kind} onValueChange={(next) => setKind(next as Kind)} options={([['all', p.all, lines.length], ['unset', p.fUnset, many('unset')], ['under', p.fUnder, many('under')], ['noCost', p.fNoCost, many('noCost')]] as const).filter(([value, , n]) => value === 'all' || value === kind || n > 0).map(([value, label, n]) => ({ value, label, accessory: <span className="gd-n" data-bad={(value === 'under' && n > 0) || undefined}>{formatNumber(n)}</span> }))} /></div></div>
      <DataTable label={p.margin} rows={kind === 'all' ? lines : lines.filter(KEEP[kind])} columns={columns} rowKey={(each) => each.one.id} maxHeight="none" pageSize={50} columnFilters={false} onOpen={(each) => onOpen(each.one)} empty={{ title: p.none }} />
    </div>
  )
}
function Keeps({ n, p }: { n?: number; p: PriceSaid }) { return n === undefined ? null : <small data-bad={n < 0 || undefined}>{p.keeps} {formatNumber(Math.round(n * 10) / 10)}%</small> }

// ---- many at once

function Change({ all, places, p, paste, onDone }: { all: Thing[]; places: { id: string; name: string }[]; p: PriceSaid; paste?: boolean; onDone: () => void }) {
  const box = useBox(), house = useHouse(), may = useMayChange(), { toast } = useToast(), [place, setPlace] = useState('price'), [how, setHow] = useState<'percent' | 'amount'>('percent'), [typed, setTyped] = useState(''), [free, setFree] = useState(false), [plan, setPlan] = useState<Plan>()
  // What is applied is always what was shown: any change of the question takes the answer away.
  const set = <T,>(run: (next: T) => void) => (next: T) => { run(next); setPlan(undefined) }
  const { asked, unread } = paste ? readPaste(typed, house.currency) : { asked: [], unread: [] }, n = typed.trim() ? readNumber(typed) : NaN, ready = paste ? asked.length > 0 : Number.isFinite(n) && n !== 0 && all.length > 0
  const look = () => setPlan(planOf(all, place, paste ? asked : askEach(all, place, how === 'percent' ? { percent: n } : { amount: Math.round(n * 10 ** minorDigits(house.currency)) }), { free, may }))
  const apply = () => { const many = putPrices(box, place, plan!.take); toast({ type: 'success', title: `${count(many, p.prices)} ${p.changed}`, action: { label: p.undo, onClick: () => { box.undo() } } }); onDone() }
  return (
    <div className="gp-change">
      <div className="gp-form">
        {places.length > 1 ? <SegmentedControl label={p.place} value={place} onValueChange={set(setPlace)} options={places.map((each) => ({ value: each.id, label: each.name }))} /> : null}
        {paste ? <Field label={p.lines} help={asked.length ? count(asked.length, p.read) : p.linesHelp}>{(field) => <Textarea {...field} rows={8} className="gp-paste" value={typed} placeholder={all.filter((one) => plainCodeOf(one) && one.price !== undefined).slice(0, 2).map((one) => `${plainCodeOf(one)}\t${formatNumber(one.price! / 10 ** minorDigits(one.currency))}`).join('\n')} onChange={(event) => set(setTyped)(event.target.value)} />}</Field>
          : <><SegmentedControl label={p.how} value={how} onValueChange={(next) => { set(setHow)(next as 'percent'); setTyped('') }} options={[{ value: 'percent', label: p.percent }, { value: 'amount', label: p.amount }]} />
            <Field label={how === 'percent' ? p.percentOf : `${p.amountOf} (${house.currency})`} help={p.less}>{(field) => <Input {...field} inputMode="text" value={typed} placeholder={how === 'percent' ? '-5' : `-${formatNumber(house.currency === 'VND' ? 50_000 : 5)}`} onChange={(event) => set(setTyped)(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && ready) look() }} />}</Field></>}
        <Field label={p.odd} help={p.oddHelp}>{() => <SegmentedControl label={p.odd} value={free ? 'free' : 'hold'} onValueChange={(next) => set(setFree)(next === 'free')} options={[{ value: 'hold', label: p.hold }, { value: 'free', label: p.free }]} />}</Field>
        {unread.length ? <StateNotice kind="no-results" title={count(unread.length, p.unread)} why={`${unread.slice(0, 5).map((each) => `${p.atLine} ${each.at}: ${each.says}`).join(' · ')}${unread.length > 5 ? ' …' : ''}`} /> : null}
      </div>
      {plan ? <Shown plan={plan} p={p} /> : null}
      <footer className="gp-foot"><Button variant={plan ? 'outline' : 'default'} disabled={!ready} onClick={look}>{p.look}</Button>{plan?.take.length ? <Button onClick={apply}>{p.apply} {count(plan.take.length, p.prices)}</Button> : null}</footer>
    </div>
  )
}
const WHY = { unknown: 'unknown', twice: 'twice', big: 'big', cost: 'cost', none: 'noPrice', may: 'may' } as const
function Shown({ plan, p }: { plan: Plan; p: PriceSaid }) {
  const house = useHouse(), says = (line: Line, cents: number | undefined) => { const currency = line.one?.currency ?? house.currency; return cents === undefined ? p.blank : minor(cents, currency, currency === house.currency, true) }
  const who: DeskColumn<Line> = { id: 'code', header: p.product, cell: (line) => <Two picture={line.one?.pictures[0] ?? ''} top={line.one?.name ?? line.code} under={line.one ? line.code || plainCodeOf(line.one) : undefined} /> }
  return (
    <>
      <DrawerSection title={p.plan} note={plan.same.length ? `${formatNumber(plan.same.length)} ${p.same}` : undefined}><DataTable label={p.plan} rows={plan.take} rowKey={(line) => line.key} pageSize={20} density="compact" maxHeight="none" columnFilters={false} empty={{ title: p.nothing }} columns={[who, { id: 'was', header: p.oldPrice, numeric: true, priority: 2, cell: (line) => <span className="gd-quiet">{says(line, line.was)}</span> }, { id: 'now', header: p.newPrice, numeric: true, phone: 'end', cell: (line) => <b className="gp-amount">{says(line, line.cents)}</b> }]} /></DrawerSection>
      {plan.held.length ? <DrawerSection title={`${formatNumber(plan.held.length)} ${p.held}`}><DataTable label={p.held} rows={plan.held} rowKey={(line) => line.key} pageSize={20} density="compact" maxHeight="none" columnFilters={false} columns={[{ ...who, cell: (line) => <Two picture={line.one?.pictures[0] ?? ''} top={line.one?.name ?? line.code} under={<span className="gp-why">{p[WHY[line.why!]]}</span>} /> }, { id: 'now', header: p.newPrice, numeric: true, phone: 'end', cell: (line) => says(line, line.cents) }]} /></DrawerSection> : null}
    </>
  )
}
