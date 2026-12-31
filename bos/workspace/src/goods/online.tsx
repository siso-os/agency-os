// origin: a partner's screen, taken over as code and set on the box.
// What stands in the online shop, and what does not yet, by the one thing that keeps it out. A line opens the product here, with the box for what it
// misses open first; what misses nothing is put there by a tick.
import { useMemo, useState, type ReactNode } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Fold, MoreMenu, PickBar } from '@siso-blocks/bos/desk'
import { ListChecks } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import { count, go } from '../base/words.ts'
import { fill } from '../store/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { says, shopTables, type Thing } from './list.ts'
import { bySale, shelfOf, showThere, type Out } from './left.ts'
import { haltSays, useLeftT } from './left-words.ts'
import { NeedsSheet } from './needs.tsx'
import type { Halt } from './ready.ts'
import { Picture } from '../base/picture.tsx'
import { plainCodeOf } from './table.tsx'
import { useMayChange, useMayShape, useThings } from './use.ts'
import { useT } from './words.ts'
import './left.css'

export default function OnlineShelf() {
  const box = useBox(), t = useT(), l = useLeftT(), all = useThings(), may = useMayChange(), { toast } = useToast(), [chosen, setTab] = useState<'on' | 'off'>(), [words, setWords] = useState(''), [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const waits = useAll('wait'), inLine = useMemo(() => { const many = new Map<string, number>(); for (const one of waits) if (!one.told && !one.off) many.set(one.thing, (many.get(one.thing) ?? 0) + 1); return many }, [waits]), order = useMemo(() => bySale(inLine), [inLine]), [asks, setAsks] = useState(false), shape = useMayShape(), needy = shopTables(box).filter(shape)
  const sale = (one: Thing) => { const n = inLine.get(one.id), month = Math.round((one.item?.pace ?? 0) * 30); return n ? fill(l.waits, { n: formatNumber(n) }) : month ? fill(l.sells, { n: formatNumber(month) }) : one.free ? fill(l.lies, { n: formatNumber(one.free) }) : null }
  const whole = shelfOf(all, order), shelf = shelfOf(all.filter((one) => says(one, words)), order), tab = chosen ?? (whole.on.length ? 'on' : 'off'), can = (one: Thing) => { const field = one.table.sell!.online; return !!field && may(one.table, one.row, field) }, ready = shelf.out.find((one) => one.why === 'off')?.things ?? [], listed = tab === 'on' ? shelf.on : ready, picks = listed.filter((one) => ticked.has(one.id) && can(one))
  const turn = (ids: string[], on: boolean) => { const next = new Set(ticked); for (const each of ids) if (on) next.add(each); else next.delete(each); setTicked(next) }, none = () => setTicked(new Set()), see = (one: Thing, what?: string) => go('goods', 'online', one.id, what)
  const show = (some: Thing[], on: boolean) => { const n = showThere(box, some, on); none(); if (n) toast({ type: 'success', title: `${some.length === 1 ? some[0]!.name : count(n, t.products)} ${on ? l.put : l.taken}`, action: { label: l.undo, onClick: () => { box.undo() } } }) }
  const lines = (some: Thing[], ticks: boolean, end: (one: Thing) => ReactNode, what?: string) => { const free = ticks ? some.filter(can) : []; return (
    <ul className="gl-shelf">
      {free.length ? <li className="gl-all"><label className="gl-tick"><input type="checkbox" checked={free.every((one) => ticked.has(one.id))} onChange={(event) => turn(free.map((one) => one.id), event.target.checked)} />{l.pickAll}</label></li> : null}
      {some.map((one, n) => <li key={one.id}>{ticks && can(one) ? <label className="gl-tick"><input type="checkbox" aria-label={`${l.pick}: ${one.name}`} checked={ticked.has(one.id)} onChange={(event) => turn([one.id], event.target.checked)} /></label> : null}<Picture src={one.pictures[0]} soon={n < 12} className="gd-pic-row" /><button type="button" className="gl-of" onClick={() => see(one, what)}><span>{one.name}</span><small translate="no" className="notranslate">{plainCodeOf(one)}</small></button><span className="gl-end">{end(one)}</span></li>)}
    </ul>
  ) }
  const plain = { off: l.isOff, under: l.isUnder, name: l.isName, price: l.isPrice, picture: l.isPicture } as Record<string, string>, why_ = (why: Out, some: Thing[]) => plain[why] ?? fill(l.isNo, { what: haltSays(l, some[0]!.table, why as Halt) }), searched = <StateNotice kind="no-results" title={`${t.noMatch} “${words.trim()}”`} action={<Button variant="outline" size="sm" onClick={() => setWords('')}>{t.clearSearch}</Button>} />
  return (
    <div className="ws-sheet gd-page">
      <Bar title={l.shelf} say={t.more} back={{ at: ['goods'], label: t.title }} more={needy.length ? [{ id: 'needs', label: l.needs, icon: <ListChecks aria-hidden="true" />, onSelect: () => setAsks(true) }] : []} />
      <NeedsSheet tables={needy} things={all} open={asks} onClose={() => setAsks(false)} />
      {all.length ? <Top figure={formatNumber(whole.on.length)} says={fill(l.inShop, { n: formatNumber(all.length) })} parts={[{ id: 'on', tone: 'action', sum: whole.on.length, shown: formatNumber(whole.on.length), says: l.isThere }, ...whole.out.map(({ why, things }) => ({ id: why, tone: why === 'off' ? 'info' as const : 'warn' as const, sum: things.length, shown: formatNumber(things.length), says: why_(why, things).toLowerCase(), go: () => { setTab('off'); none() } }))]} /> : null}
      <div className="dk-tools gl-shop">
        <SegmentedControl label={l.which} value={tab} onValueChange={(next) => { setTab(next as 'on'); none() }} options={[{ value: 'on', label: l.on, accessory: <span className="gd-n">{formatNumber(whole.on.length)}</span> }, { value: 'off', label: l.off, accessory: <span className="gd-n">{formatNumber(whole.off)}</span> }]} />
        <SearchInput label={t.find} placeholder={t.search} value={words} onValueChange={setWords} />
      </div>
      <PickBar count={picks.length} onNone={none}><Button variant={tab === 'on' ? 'outline' : 'default'} onClick={() => show(picks, tab === 'off')}>{tab === 'on' ? l.takeMany : l.putMany}</Button></PickBar>
      {tab === 'on' ? shelf.on.length ? lines(shelf.on, true, (one) => <>{one.state === 'out' ? <b>{l.out}</b> : null}{can(one) ? <MoreMenu label={`${t.more}: ${one.name}`} items={[{ id: 'off', label: l.takeOff, onSelect: () => show([one], false) }]} /> : <span className="gd-quiet">{one.table.sell!.online ? null : l.always}</span>}</>)
        : whole.on.length ? searched : <StateNotice kind="empty" title={l.nothingOn} why={l.nothingWhy} />
        : shelf.out.length ? <div className="gl-folds">{shelf.out.map(({ why, things }) => <Fold key={why} title={why_(why, things)} says={formatNumber(things.length)} open={why === 'off'}>{lines(things, why === 'off', (one) => (why === 'off' && can(one) ? <Button variant="outline" size="sm" aria-label={`${l.putOn}: ${one.name}`} onClick={() => show([one], true)}>{l.putOn}</Button> : <span className="gd-quiet">{sale(one)}</span>), why === 'off' ? undefined : why === 'under' ? 'price' : why)}</Fold>)}</div>
          : whole.off ? searched : <StateNotice kind="empty" title={l.allOn} />}
    </div>
  )
}
