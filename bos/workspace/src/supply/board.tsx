// origin: a partner's screen, taken over as code and set on the box. What the suppliers have and what they ask. On top how many things that is: ours, ours
// that have run out here, and those that are none of ours yet. A row is one of our things, with its picture, and everybody who has it; or a line of
// theirs in their words, with a quiet button that says which one of ours it is.
import { useMemo, useState } from 'react'
import { Button, SearchInput, SearchSelect, SegmentedControl, StateNotice, formatCount, formatNumber } from '@siso-blocks/bos/ui'
import { Drawer, FilterGroup, FilterMenu, PickBar, best, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { sum } from '../base/money-say.ts'
import { LookTable } from '../base/records.tsx'
import { to } from '../base/words.ts'
import { GoodSheet } from './good.tsx'
import { Top, Two } from '../base/list.tsx'
import { Make } from '../base/make.tsx'
import { pictureOf } from '../buying/find.ts'
import type { PriceRun } from '../prices/door.ts'
import { OurPrices, PricesDone } from './our-prices.tsx'
import { Against, Amount, Left, Who } from './parts.tsx'
import { fill, useT, type T } from './say.ts'
import { useMayPrice, usePricesT, usePricesTold } from './use-our-prices.ts'
import type { May } from './use.ts'
import { sellOf, type Good, type Work } from './work.ts'

const HAS = { here: (one: Good) => one.here, ask: (one: Good) => !one.here && one.ask, out: (one: Good) => !one.here && !one.ask, all: () => true } as const
type Has = keyof typeof HAS
const OURS = { matched: (one: Good) => !!one.row, unmatched: (one: Good) => !one.row, all: () => true } as const
type Ours = keyof typeof OURS
type Stock = '' | 'gone' | 'rest'
/** Ours, they have it, and there is none here. */
const ranOut = (one: Good) => !!one.row && one.own !== undefined && one.own <= 0

const columnsFor = (t: T, may: May, picture: (row: string) => string, ours: Ours, cents: (row: string) => number | undefined, sells: (row: string) => string | undefined, onOpen: (id: string) => void): DeskColumn<Good>[] => { const own = ours === 'matched'; return [
  { id: 'name', header: t.item, width: '24rem', value: (one) => one.name, cell: (one) => (one.row ? <Two picture={picture(one.row)} top={one.name} under={<><Make name={one.brand} after={one.code} />{own && sells(one.row) ? <span className="md:hidden"> · {t.sellsFor} {sells(one.row)}</span> : null}</>} /> : <span className={ours === 'all' ? 'ws-sup-their' : undefined}><Two top={one.name} under={`${one.code} · ${t.notOurs}`} /></span>) },
  { id: 'who', header: t.supplier, priority: 3, phone: 'sub', sortable: false, value: (one) => one.theirs[0]?.who ?? '', cell: (one) => <Who good={one} money={may.money} /> },
  { id: 'left', header: t.theyHave, numeric: true, phone: 'end', value: (one) => one.theirs.find((each) => each.here && !each.old)?.line.left ?? null, cell: (one) => <Left good={one} own={own} /> },
  ...(own ? [{ id: 'own', header: t.yourStock, numeric: true, priority: 2, value: (one) => one.own ?? null, cell: (one) => (one.own === undefined ? <span className="text-muted-foreground">—</span> : <span className={one.own <= 0 ? 'text-warn' : 'text-muted-foreground'}>{formatCount(one.own)}</span>) }] satisfies DeskColumn<Good>[] : []),
  ...(may.money ? [
    { id: 'best', header: t.best, numeric: true, priority: 2, value: (one) => one.best?.cents ?? null, cell: (one) => <Amount cents={one.best?.cents} currency={one.best?.currency ?? ''} /> },
    ...(own ? [{ id: 'vs', header: <span title={t.vsWhy}>{t.vs}</span>, numeric: true, priority: 3, value: (one) => one.vs ?? null, cell: (one) => <Against vs={one.vs} /> }] satisfies DeskColumn<Good>[] : []),
  ] satisfies DeskColumn<Good>[] : []),
  ...(own ? [{ id: 'sells', header: t.sellsFor, numeric: true, priority: 2, value: (one) => (one.row ? cents(one.row) ?? null : null), cell: (one) => (one.row && sells(one.row)) || <span className="text-muted-foreground">—</span> }] satisfies DeskColumn<Good>[] : []),
  // On a phone the row itself opens the same thing.
  ...(may.write && !own ? [{ id: 'match', header: '', width: '6rem', numeric: true, priority: 2, sortable: false, cell: (one) => (one.row ? null : <Button size="sm" variant="ghost" className="ws-sup-quiet" aria-label={fill(t.matchOf, { n: one.name })} onClick={(event) => { event.stopPropagation(); onOpen(one.id) }}>{t.match}</Button>) }] satisfies DeskColumn<Good>[] : []),
] }
const words = (all: Good[], of: 'group' | 'brand') => [...new Set(all.map((one) => one[of]).filter(Boolean))].sort((a, z) => a.localeCompare(z)).map((one) => ({ value: one, label: one }))

export function Board({ goods: all, work, may, open, onOpen, seller: first }: { goods: Good[]; work: Work; may: May; open: string | null; onOpen: (id: string) => void; /** Opened from this supplier. */ seller?: string }) {
  const box = useBox(), house = useHouse(), t = useT(), pt = usePricesT(), mayPrice = useMayPrice(), told = usePricesTold(), [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [pricing, setPricing] = useState<readonly Good[] | null>(null), [run, setRun] = useState<PriceRun | null>(null), began: Ours = all.some((one) => one.row && one.here) ? 'matched' : 'all'
  const [asked, setAsked] = useState(''), [has, setHas] = useState<Has>('here'), [seller, setSeller] = useState(first ?? ''), [ours, setOurs] = useState<Ours>(began), [stock, setStock] = useState<Stock>(''), [group, setGroup] = useState(''), [brand, setBrand] = useState(''), [dear, setDear] = useState(false), q = asked.trim()
  const some = all.filter((one) => (!seller || one.theirs.some((each) => each.seller === seller)) && (!group || one.group === group) && (!brand || one.brand === brand) && (!dear || (one.vs ?? 0) > 0) && (!stock || ranOut(one) === (stock === 'gone')) && HAS[has](one)), found = q ? best(q, some, (one) => ({ label: one.name, codes: [one.code, ...one.theirs.flatMap((each) => [each.code, each.line.bars, each.line.model])] })) : some, rows = found.filter(OURS[ours])
  const reset = () => { setSeller(''); setHas('here'); setStock(''); setGroup(''); setBrand(''); setDear(false) }, clear = () => { reset(); setAsked(''); setHas('all'); setOurs('all') }, picture = (row: string) => pictureOf(box, row), cents = (row: string) => sellOf(box, row), sells = (row: string) => { const at = cents(row); return at === undefined ? undefined : sum(at, house.currency, true) }, columns = useMemo(() => columnsFor(t, may, picture, ours, cents, sells, onOpen), [t, may, box, work, house, ours, onOpen])
  const here = all.filter(HAS.here), mine = here.filter(OURS.matched), gone = mine.filter(ranOut), part = (id: string, n: number, says: string, tone: 'action' | 'warn' | 'neutral', go: () => void) => ({ id, sum: n, shown: formatNumber(n), says, tone, go }), show = (to: Ours, stock: Stock = '') => { reset(); setAsked(''); setOurs(to); setStock(stock) }
  // Only what is ours has a price of ours, and only whoever sets it gets the ticks.
  const prices = ours === 'matched' && rows.some((one) => mayPrice(one.row!)), ticked = prices ? rows.filter((one) => picked.has(one.id) && mayPrice(one.row!)) : [], every = () => setPicked(new Set(rows.map((one) => one.id))), none = () => setPicked(new Set())
  const tick: DeskColumn<Good> = { id: 'pick', width: '2.5rem', sortable: false, header: <input type="checkbox" className="size-4 align-middle" aria-label={t.tickAll} checked={rows.length > 0 && rows.every((each) => picked.has(each.id))} onChange={(event) => (event.target.checked ? every() : none())} />,
    cell: (each) => <label className="ws-sup-pick" onClick={(event) => event.stopPropagation()}><input type="checkbox" className="size-5 md:size-4" aria-label={fill(t.tickOf, { n: each.name })} checked={picked.has(each.id)} onChange={(event) => { const to = new Set(picked); if (event.target.checked) to.add(each.id); else to.delete(each.id); setPicked(to) }} /></label> }
  return (
    <section className={prices ? 'ws-sup-view ws-work-ticks' : 'ws-sup-view'}>
      {here.length ? <Top figure={formatNumber(here.length)} says={t.theyHaveNow} parts={[part('mine', mine.length - gone.length, t.areYours, 'action', () => show('matched', 'rest')), part('gone', gone.length, t.ranOut, 'warn', () => show('matched', 'gone')), part('new', here.length - mine.length, t.notYours, 'neutral', () => show('unmatched'))]} /> : null}
      <div className="dk-tools ws-work-line" role="group" aria-label={t.find}>
        <SearchInput value={asked} onValueChange={(next) => { if (!q && next.trim()) setOurs('all'); setAsked(next) }} label={t.search} placeholder={t.searchHint} />
        <span className="ws-work-slide"><SegmentedControl label={t.isOurs} value={ours} onValueChange={(to) => setOurs(to as Ours)} options={(['matched', 'unmatched', 'all'] as const).map((value) => ({ value, label: `${{ matched: t.mine, unmatched: t.notYoursYet, all: t.all }[value]} ${formatNumber(found.filter(OURS[value]).length)}` }))} /></span>
        <FilterMenu count={Number(!!group) + Number(!!brand) + Number(dear) + Number(!!stock) + Number(!!seller) + Number(has !== 'here')} onClear={reset}>
          <div className="grid gap-3">
            <SearchSelect label={t.supplier} value={seller || null} placeholder={t.allSellers} onValueChange={(to) => setSeller(to ?? '')} options={work.sellers.map((one) => ({ value: one.id, label: one.name, meta: formatNumber(work.theirs.filter((each) => each.seller === one.id).length) }))} />
            <FilterGroup name={t.inStock} value={has === 'all' ? '' : has} onValueChange={(to) => setHas((to || 'all') as Has)} options={(['here', 'ask', 'out'] as const).filter((one) => one !== 'ask' || one === has || all.some(HAS.ask)).map((value) => ({ value, label: t[value], count: all.filter(HAS[value]).length }))} />
            <SearchSelect label={t.group} placeholder={t.anyGroup} options={words(all, 'group')} value={group || null} onValueChange={(to) => setGroup(to ?? '')} />
            <SearchSelect label={t.brand} placeholder={t.anyBrand} options={words(all, 'brand')} value={brand || null} onValueChange={(to) => setBrand(to ?? '')} />
            <FilterGroup name={t.yourStock} value={stock} onValueChange={(value) => setStock(value as Stock)} options={[{ value: 'gone', label: t.onlyRanOut }, { value: 'rest', label: t.excludeRanOut }]} />
            {may.money ? <label className="ws-sup-tick"><input type="checkbox" checked={dear} onChange={(event) => setDear(event.target.checked)} />{t.dearer}</label> : null}
          </div>
        </FilterMenu>
      </div>
      {run ? <PricesDone run={run} onBack={() => setRun(null)} /> : null}
      {rows.length ? <LookTable<Good> label={t.board} columns={prices ? [tick, ...columns.map((one) => (one.id === 'name' ? { ...one, phone: 'sub' as const } : one))] : columns} rows={rows} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" pageSize={50} state="ready" look={{ title: one => one.name, href: one => to('supply', 'at', one.id),
        detail: (one, close) => <GoodSheet good={one} work={work} may={may} onDone={close} /> }} activeKey={open} />
        : <StateNotice kind="no-results" title={t.noMatch} action={<Button variant="outline" size="sm" onClick={clear}>{t.clear}</Button>} />}
      <PickBar count={ticked.length} says={fill(t.tickedN, { n: formatNumber(ticked.length) })} total={rows.length} onAll={every} onNone={none} className="ws-sup-picked"><Button onClick={() => setPricing(ticked)}>{fill(pt.changeN, { n: formatNumber(ticked.length) })}</Button></PickBar>
      <Drawer open={!!pricing} onClose={() => setPricing(null)} title={pt.title} closeLabel={t.close}>{pricing ? <OurPrices goods={pricing} may={may} onCancel={() => setPricing(null)} onDone={(done) => { setRun(done); told(done); setPricing(null); none() }} /> : null}</Drawer>
    </section>
  )
}
