// origin: a partner's screen, taken over as code and set on the box.
// The supplier queue opens first. Search and filters cover the catalogue, including the counting table.
import { useMemo, useState } from 'react'
import { Ahead } from '../stock/ahead.tsx'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber } from '@siso-blocks/bos/ui'
import { DataTable, FilterGroup, FilterMenu, HelpNote, usePageBar, type DeskColumn } from '@siso-blocks/bos/desk'
import { Make } from '../base/make.tsx'
import { count, go, words } from '../base/words.ts'
import { plainCodeOf } from '../goods/table.tsx'
import { Shelves, type Layout } from './shelves.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Sum, Two, many } from './bits.tsx'
import { openStores } from './stores.ts'
import { VIEWS, found, inView, isOnly, sumOf, type Lying, type Picks, type View } from './lying.ts'
import type { Stock } from './use.ts'
import { useT, type Said } from './words.ts'

export interface Kept { words: string; view?: View; pick: Picks }
export const START: Kept = { words: '', pick: {} }
const useStockNote = words(
  { find: 'Find product', note: 'The top bar splits shelf stock into moving, slow, and standing items. Click any row to check batches, counts, or cost adjustments.' },
  { find: 'Tìm hàng', note: 'Thanh phía trên chia tồn kho thành hàng chạy, bán chậm và hàng đọng. Bấm vào dòng bất kỳ để xem lô nhập, kiểm kê hoặc chỉnh giá vốn.' },
)
const ONLY = ['low', 'coming', 'held', 'stay', 'slowStock', 'runningShort', 'unpricedStock', 'neverStocked'] as const
const byWord = (all: Lying[], of: 'brand' | 'group') => { const n = new Map<string, number>(); for (const one of all) if (one[of]) n.set(one[of], (n.get(one[of]) ?? 0) + 1); return [...n].sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0])).map(([value, many]) => ({ value, label: value, count: many })) }

export function Age({ one, t }: { one: Lying; t: Said }) {
  if (one.days === undefined || (one.level ?? 0) <= 0) return <span className="text-muted-foreground">—</span>
  return one.state === 'dead' ? <span className="text-crit">{many(one.days, t.deadDays)}</span> : one.state === 'slow' ? <span className="text-warn">{many(one.days, t.slowDays)}</span> : <span className="text-muted-foreground">{many(one.days, t.days)}</span>
}
function Left({ one, t }: { one: Lying; t: Said }) {
  if (one.level === undefined) return <span className="text-muted-foreground">—</span>
  return <span className="so-left" data-none={one.level === 0 || undefined}><b className={one.level < 0 ? 'text-crit' : undefined}>{formatNumber(one.level)}</b>{one.level < 0 ? <small>{t.ahead}</small> : one.low ? <small className="text-warn">{t.isLow}</small> : null}</span>
}
function columnsFor({ stores, costs, all }: Stock, visible: readonly Lying[], t: Said): DeskColumn<Lying>[] {
  const open = openStores(stores), split = open.length > 1, month = visible.some((one) => one.month !== undefined)
  return [
    { id: 'name', header: t.product, value: (one) => one.name, cell: (one) => <Two picture={one.thing.pictures[0] ?? ''} top={one.name} under={<Make name={one.brand} after={plainCodeOf(one)} />} /> },
    ...(split ? [...open.map((store): DeskColumn<Lying> => ({ id: `in-${store.id || 'main'}`, header: store.name, numeric: true, sortable: true, priority: 3, value: (one) => one.at.get(store.id) ?? 0, cell: (one) => <span className="text-muted-foreground">{formatNumber(one.at.get(store.id) ?? 0)}</span> })),
      ...(all.some((one) => one.way) ? [{ id: 'way', header: t.onWay, numeric: true, sortable: true, priority: 3 as const, value: (one: Lying) => one.way, cell: (one: Lying) => <span className="text-muted-foreground">{formatNumber(one.way)}</span> }] : [])] : []),
    { id: 'level', header: t.left, numeric: true, sortable: true, phone: 'end', value: (one) => one.level ?? null, cell: (one) => <Left one={one} t={t} /> },
    { id: 'days', header: t.age, numeric: true, sortable: true, phone: 'sub', value: (one) => ((one.level ?? 0) > 0 ? one.days ?? null : null), cell: (one) => <Age one={one} t={t} /> },
    ...(month ? [{ id: 'month', header: t.month, numeric: true, sortable: true, priority: 2 as const, value: (one: Lying) => one.month ?? null, cell: (one: Lying) => <span className="text-muted-foreground">{one.month === undefined ? '—' : formatNumber(one.month)}</span> }] : []),
    ...(costs ? [{ id: 'value', header: t.value, numeric: true, sortable: true, priority: 2 as const, value: (one: Lying) => one.value ?? null, cell: (one: Lying) => ((one.level ?? 0) <= 0 ? '—' : one.value === undefined ? <span className="text-warn">{t.noCost}</span> : <span className={one.unpriced ? 'text-warn' : undefined} title={one.unpriced ? t.someNoCost : undefined}><Sum cents={one.value} />{one.missing ? <small> · {one.missing} {t.noCost}</small> : null}</span>) }] : []),
  ]
}

export function StockList({ stock, kept, setKept, open }: { stock: Stock; kept: Kept; setKept: (next: Kept) => void; open?: string }) {
  const [layout, show] = useState<Layout>('row'), table = layout === 'table'
  const t = useT(), bar = usePageBar(), stockNote = useStockNote(), { all } = stock, { words, pick } = kept, view: View = kept.view ?? (all.some((one) => inView(one, 'here')) ? 'here' : 'all'), rows = useMemo(() => found(all, view, words, pick), [all, view, words, pick]), sum = sumOf(rows)
  const base = all.filter((one) => found([one], 'all', words, pick).length), views = VIEWS.filter((one) => one !== 'owed' || view === 'owed' || all.some((each) => each.state === 'owed')), picks = [pick.only, pick.brand, pick.group].filter((one) => one?.length).length, inNow = table ? all.filter((one) => inView(one, view)) : all
  const set = (part: Picks) => setKept({ ...kept, pick: { ...pick, ...part } }), one = (value: string) => (value ? [value] : undefined), only = ONLY.filter(value => stock.owner || value !== 'unpricedStock').map((value) => ({ value, label: t[value], count: all.filter((each) => isOnly(each, value)).length })).filter((each) => each.count || pick.only?.[0] === each.value)
  if (!all.length) return <Nothing card="mouse-shelves-box" under scene="stock-room" title={t.empty} line={t.emptyWhy}><Button onClick={() => go('goods')}>{t.goodsPage}</Button></Nothing>
  return (
    <section className="so-view">
      {bar ? <HelpNote>{stockNote.note}</HelpNote> : null}
      <Ahead />
      <Shelves all={all} layout={layout} show={show} reset={() => setKept(START)}
        filtered={words.trim() || picks || kept.view ? kept.view ? rows : base : undefined}
        scope={words.trim() ? words.trim() : kept.view ? t[kept.view] : picks ? t.filter : ''}
        tools={<div className="so-find" role="group" aria-label={t.filter}>
          <SearchInput className="so-search" label={t.find} placeholder={stockNote.find} value={words} onValueChange={(next) => setKept({ ...kept, words: next })} />
          {table && <div className="so-views"><SegmentedControl label={t.views} value={words.trim() ? 'all' : view} onValueChange={(next) => setKept({ ...kept, view: next as View })} options={views.map((value) => ({ value, label: `${t[value]} ${formatNumber(base.filter((each) => inView(each, value)).length)}` }))} /></div>}
          <FilterMenu count={picks + Number(!!kept.view)} onClear={() => setKept({ ...START, words })}>
            <div className="so-picks">
              {!table && <FilterGroup name={t.views} options={views.map(value => ({ value, label: t[value], count: base.filter(one => inView(one, value)).length }))} value={kept.view ?? ''} onValueChange={value => setKept({ ...kept, words: '', view: (value || undefined) as View | undefined })} />}
              {only.length ? <FilterGroup name={t.moreAbout} options={only} value={pick.only?.[0] ?? ''} onValueChange={(next) => setKept({ ...kept, ...(next ? { view: 'all' } : {}), pick: { ...pick, only: one(next) as Picks['only'] } })} /> : null}
              {byWord(inNow, 'brand').length ? <FilterGroup name={t.brand} options={byWord(inNow, 'brand')} value={pick.brand?.[0] ?? ''} onValueChange={(next) => set({ brand: one(next) })} /> : null}
              {byWord(inNow, 'group').length ? <FilterGroup name={t.group} options={byWord(inNow, 'group')} value={pick.group?.[0] ?? ''} onValueChange={(next) => set({ group: one(next) })} /> : null}
            </div>
          </FilterMenu>
        </div>} table={<>
        {rows.length && (words.trim() || picks) ? <p className="so-sum" role="status">{count(sum.things, t.things)} · {count(sum.pieces, t.pieces)}{sum.value === undefined ? null : <> · <b><Sum cents={sum.value} /></b></>}</p> : null}
        {rows.length ? <div className="so-stock"><DataTable label={t.stock} rows={rows} columns={columnsFor(stock, rows, t)} rowKey={(each) => each.id} columnFilters={false} onOpen={(each) => go('stock', 'thing', each.id)} activeKey={open ?? null} maxHeight="none" pageSize={50} /></div>
          : <StateNotice kind="no-results" title={words.trim() ? `${t.noMatch} “${words.trim()}”` : t.noMatch} action={<Button variant="outline" size="sm" onClick={() => setKept(START)}>{t.clear}</Button>} />}
      </>} />
    </section>
  )
}
