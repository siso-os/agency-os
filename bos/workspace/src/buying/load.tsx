// origin: siso build, after a partner's rules. The container or pallet of one supplier on the page "To order": how full it is by room and by weight, how it comes
// and how often, and what to add or leave out, taken over with one press. Without a supplier picked: one line for each who sends one.
import { ChevronRight } from 'lucide-react'
import { Button, formatCount, formatNumber, Input, Select } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Load } from '../base/model.ts'
import { changesFor, EVERY, FAR, fullOf, lineOf, loadOf, sayLoad, shortOf, SIZES, wishOf } from '../stock/load.ts'
import type { Plan } from '../stock/plan.ts'
import { useL } from './load-say.ts'
import { fill, typedCount } from './say.ts'
import './load.css'

const WAYS = ['c20', 'c40', 'hc40', 'pallet'] as const, NAMED = 4
const pct = (share: number) => formatNumber(Math.round(share * 100)), some = (n: number) => formatCount(n, n < 10 ? 1 : 0)
/** What goes in as it stands: what somebody changed, else what lasts until the next one. */
export const inLoad = (one: Plan, load: Load, picked: ReadonlyMap<string, number>) => picked.get(one.row.id) ?? wishOf(one, load.every)
const heapOf = (plans: readonly Plan[]) => plans.reduce((all, one) => (one.from && loadOf(one) ? all.set(one.from, [...(all.get(one.from) ?? []), one]) : all), new Map<string, Plan[]>())

/** Everybody who sends one, and how full it is now. */
export function Loads({ plans, picked, onOpen }: { plans: readonly Plan[]; picked: ReadonlyMap<string, number>; onOpen: (who: string) => void }) {
  const l = useL(), heaps = [...heapOf(plans)]
  if (!heaps.length) return null
  return <section className="ws-loads" aria-labelledby="ws-loads"><h3 id="ws-loads">{l.title}</h3><ul>{heaps.map(([from, all]) => {
    const load = loadOf(all[0]!)!, full = fullOf(all.map((one) => lineOf(one, inLoad(one, load, picked))), load), most = Math.max(full.room, full.weight)
    return <li key={from}><button type="button" onClick={() => onOpen(all[0]!.who)}><b>{all[0]!.who}</b><span>{l[load.size]}</span><strong data-over={most > 1 || undefined}>{most > 1 ? fill(l.over, { n: pct(most - 1) }) : fill(l.full, { n: pct(most) })}</strong><ChevronRight aria-hidden="true" /></button></li>
  })}</ul></section>
}
function Bar({ name, share, says, lacks }: { name: string; share: number; says: string; lacks?: string }) {
  return <div className="ws-cargo-bar"><span>{name}</span><i role="img" aria-label={`${name}: ${pct(share)}%`}><i data-over={share > 1 || undefined} style={{ inlineSize: `${Math.min(100, share * 100)}%` }} /></i><b data-over={share > 1 || undefined}>{pct(share)}%</b><small>{[says, lacks].filter(Boolean).join(' · ')}</small></div>
}
/** The one of this supplier. */
export function Filling({ plans, picked, onPicked, may }: { plans: readonly Plan[]; picked: ReadonlyMap<string, number>; onPicked: (next: ReadonlyMap<string, number>) => void; may: boolean }) {
  const box = useBox(), l = useL(), one = plans[0], from = one?.from, load = one && loadOf(one)
  if (!one || !from || (!load && (one.lead.days < FAR || !may))) return null
  const set = (next: Load | undefined) => sayLoad(box, one.table, from, next)
  const how = may ? <label><span>{l.how}</span><Select className="ws-box" value={load?.size ?? ''} onChange={(event) => { const size = event.target.value as Load['size'] | ''; set(size ? { size, every: load?.every ?? EVERY } : undefined) }}><option value="">{l.none}</option>{WAYS.map((way) => <option key={way} value={way}>{l[way]}</option>)}</Select></label> : null
  if (!load) return <section className="ws-cargo" data-asks=""><p>{fill(l.far, { n: formatNumber(one.lead.days) })}</p>{how}</section>
  const lines = plans.map((each) => lineOf(each, inLoad(each, load, picked))), full = fullOf(lines, load), size = SIZES[load.size], short = shortOf(lines, load.every, one.lead.days), changes = changesFor(lines, load, one.lead.days), less = changes.some((each) => each.by < 0), names = new Map(plans.map((each) => [each.row.id, each.item.name])), now = new Map(lines.map((each) => [each.id, each.n]))
  const take = () => { const next = new Map(picked); for (const { id, n } of lines) if (n > 0) next.set(id, n); for (const { id, by } of changes) { const n = now.get(id)! + by; if (n > 0) next.set(id, n); else next.delete(id) } if (less) for (const { id, by } of changes) if (now.get(id)! + by <= 0) next.set(id, 0); onPicked(next) }
  return (
    <section className="ws-cargo" aria-label={l[load.size]}>
      <div className="ws-cargo-how">{how}{may ? <label><span>{l.every}</span><Input key={load.every} inputMode="numeric" defaultValue={String(load.every)} onBlur={(event) => { const n = typedCount(event.target.value); if (n && n !== load.every) set({ ...load, every: n }) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /></label> : null}</div>
      <div className="ws-cargo-bars">
        <Bar name={l.room} share={full.room} says={fill(l.m3, { a: some(full.m3), b: formatCount(size.m3, 1) })} {...(full.noM3 ? { lacks: fill(l.noM3, { n: full.noM3 }) } : {})} />
        <Bar name={l.weight} share={full.weight} says={fill(l.kg, { a: some(full.kg), b: formatNumber(size.kg) })} {...(full.noKg ? { lacks: fill(l.noKg, { n: full.noKg }) } : {})} />
        <p>{short ? fill(l.short, { n: formatNumber(short), d: formatNumber(load.every) }) : fill(l.lasts, { n: formatNumber(load.every) })}</p>
      </div>
      {changes.length ? <div className="ws-cargo-do"><p><b>{less ? l.less : l.add}</b> {changes.slice(0, NAMED).map(({ id, by }) => `${formatNumber(Math.abs(by))} × ${names.get(id)}`).join(', ')}{changes.length > NAMED ? ` ${fill(l.more, { n: changes.length - NAMED })}` : ''}</p>{may ? <Button size="sm" variant="outline" onClick={take}>{less ? l.do_less : l.do_add}</Button> : null}</div> : lines.some((each) => each.n > 0) ? <p>{Math.max(full.room, full.weight) > 0.9 ? l.fits : l.enough}</p> : null}
    </section>
  )
}
