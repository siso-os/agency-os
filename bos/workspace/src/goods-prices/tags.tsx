// origin: a partner's shelf tags, drawn in our own hand. The tags that say another price than the shop asks, with a tick each; those that never had one; and
// what was printed when, by whom, with what it said then.
import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, Printer } from 'lucide-react'
import { Button, SegmentedControl, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { to, when } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { labelsAt } from '../print/picked.ts'
import { fill } from '../store/words.ts'
import { Bar } from '../base/page-bar.tsx'
import type { Thing } from '../goods/list.ts'
import { Picture } from '../base/picture.tsx'
import { haveTags, pileOf, runsOf, tagPrice, type Run, type Wanted } from './tags.ts'
import { useTagsT } from './tags-words.ts'
import { useThings } from '../goods/use.ts'
import './tags.css'

const FEW = 60, RUNS = 12
const open = (table: string, some: readonly { id: string; n: number }[], price: string | undefined) => { location.hash = labelsAt(table, Object.fromEntries(some.map((one) => [one.id, one.n])), price) }

export default function Tags() {
  const t = useTagsT(), all = useThings(), tables = useMemo(() => [...new Map(all.map((one) => [one.table.id, one.table])).values()], [all]), [chosen, setChosen] = useState<string>(), table = tables.find((one) => one.id === chosen) ?? tables[0], bar = { title: t.title, say: t.more, back: { at: ['goods'], label: t.back } }
  if (!table) return <div className="ws-sheet gd-page"><Bar {...bar} /><Nothing scene="stock-room" title={t.first} line={t.firstWhy} /></div>
  return <Pile key={table.id} table={table.id} things={all.filter((one) => one.table.id === table.id)} bar={bar}>{tables.length > 1 ? <SegmentedControl label={t.tables} value={table.id} onValueChange={setChosen} options={tables.map((one) => ({ value: one.id, label: one.name }))} /> : null}</Pile>
}
function Pile({ table, things, bar, children }: { table: string; things: Thing[]; bar: { title: string; say: string; back: { at: string[]; label: string } }; children: ReactNode }) {
  const box = useBox(), t = useTagsT(), me = useMe(), { toast } = useToast(), tags = useAll('tag'), own = useMemo(() => tags.filter((one) => one.table === table), [tags, table]), pile = useMemo(() => pileOf(things, own), [things, own]), runs = useMemo(() => runsOf(own), [own]), [off, setOff] = useState<ReadonlySet<string>>(new Set()), [many, setMany] = useState(FEW)
  const picked = pile.wants.filter((one) => !off.has(one.thing.id)), n = picked.reduce((sum, one) => sum + one.n, 0), price = things[0] && tagPrice(things[0].table), never = pile.none.length, turn = (id: string) => { const next = new Set(off); if (!next.delete(id)) next.add(id); setOff(next) }
  const print = () => open(table, picked.map((one) => ({ id: one.thing.id, n: one.n })), price)
  return (
    <div className="ws-sheet gd-page tag-page">
      <Bar {...bar} act={pile.wants.length ? { label: n === 1 ? t.print1 : n ? fill(t.print, { n: formatNumber(n) }) : t.nonePicked, icon: <Printer aria-hidden="true" />, run: print, off: !n } : undefined} />
      {children}
      {pile.wants.length ? <Top figure={formatNumber(pile.wants.length)} says={pile.wants.length === 1 ? t.one : t.on} line={fill(t.right, { n: formatNumber(pile.right) })} /> : <Nothing scene={own.length ? 'all-done' : 'stock-room'} title={own.length ? t.none : t.first} line={own.length ? t.noneWhy : t.firstWhy} />}
      {pile.wants.length > 1 ? <label className="tag-all"><input type="checkbox" checked={!off.size} onChange={() => setOff(off.size ? new Set() : new Set(pile.wants.map((one) => one.thing.id)))} />{t.every}</label> : null}
      {pile.wants.length ? <ul className="tag-list" aria-label={t.title}>{pile.wants.slice(0, many).map((one) => <Line key={one.thing.id} one={one} on={!off.has(one.thing.id)} turn={() => turn(one.thing.id)} />)}</ul> : null}
      {pile.wants.length > many ? <Button variant="ghost" onClick={() => setMany(pile.wants.length)}>{t.showAll}</Button> : null}
      {never ? <div className="tag-never"><p>{never === 1 ? t.never1 : fill(t.never, { n: formatNumber(never) })}</p>{me.access === 'guest' ? null : <Button size="sm" variant="ghost" onClick={() => toast({ type: 'success', title: fill(t.saved, { n: formatNumber(haveTags(box, pile.none)) }) })}>{t.have}</Button>}<Button size="sm" variant="outline" onClick={() => open(table, pile.none.map((one) => ({ id: one.id, n: 1 })), price)}>{t.printThem}</Button></div> : null}
      {runs.length ? <section className="tag-past"><h2>{t.printed}</h2><ul>{runs.slice(0, RUNS).map((run) => <Past key={run.id} run={run} things={things} />)}</ul></section> : null}
    </div>
  )
}
function Line({ one, on, turn }: { one: Wanted; on: boolean; turn: () => void }) {
  const t = useTagsT(), says = useSays(one.thing)
  return (
    <li><label>
      <input type="checkbox" checked={on} aria-label={fill(t.take, { n: one.thing.name })} onChange={turn} /><Picture src={one.thing.pictures[0]} />
      <span><b>{one.thing.name}</b><small>{[fill(t.tagged, { d: when(one.at) }), one.n > 1 ? fill(t.times, { n: formatNumber(one.n) }) : ''].filter(Boolean).join(' · ')}</small></span>
      <span className="tag-price"><span><s>{says(one.was)}</s><b>{says(one.now)}</b></span>{one.until ? <small>{fill(t.until, { d: when(one.until) })}</small> : null}</span>
    </label></li>
  )
}
/** What was printed stays as it was; to print it again takes the prices of today, and is a line of its own. */
function Past({ run, things }: { run: Run; things: Thing[] }) {
  const box = useBox(), t = useTagsT(), byId = useMemo(() => new Map(things.map((one) => [one.id, one])), [things]), says = useSays(things[0]), who = box.one('person', run.by)?.name ?? t.somebody, here = run.lines.filter((one) => byId.get(one.row)?.price !== undefined)
  return (
    <li><details>
      <summary><Face name={who} size={32} /><span className="tag-who"><b>{run.had ? fill(t.had, { n: formatNumber(run.n) }) : run.n === 1 ? t.by1 : fill(t.by, { n: formatNumber(run.n) })}</b><small>{who}</small></span><small>{when(run.at)}</small><ChevronDown aria-hidden="true" /></summary>
      <ul>{run.lines.slice(0, FEW).map((line) => { const thing = byId.get(line.row); return <li key={line.row}>{thing ? <a href={to('goods', line.row)}>{thing.name}</a> : <span>—</span>}<span>{line.n > 1 ? `${formatNumber(line.n)} × ` : ''}{says(line.cents)}</span></li> })}{run.lines.length > FEW ? <li><span>+ {formatNumber(run.lines.length - FEW)}</span></li> : null}</ul>
      {here.length && !run.had ? <Button size="sm" variant="outline" onClick={() => open(run.table, here.map((one) => ({ id: one.row, n: one.n })), run.price)}>{t.again}</Button> : null}
    </details></li>
  )
}
const useSays = (one: Thing | undefined) => { const house = useHouse(), currency = one?.currency ?? house.currency; return (cents: number) => minor(cents, currency, currency === house.currency, true) }
