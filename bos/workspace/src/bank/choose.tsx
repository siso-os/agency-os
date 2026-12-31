// origin: siso build. Something else than what was guessed: point at what the line paid, one thing or several, or say what it was for. What
// comes out even is booked at once; what does not is asked about.
import { useRef, useState, type KeyboardEvent } from 'react'
import { Check, X } from 'lucide-react'
import { useBox } from '../base/box.ts'
import type { Entry } from '../base/model.ts'
import { Do } from '../base/do.tsx'
import { PickList, type Pickable } from '../base/pop.tsx'
import { dayWords } from '../fields/values.ts'
import { heapsOf } from './books.ts'
import { daysBetween } from './figures.ts'
import type { Act } from './match.ts'
import { actsOf, leftOver, restOf, type Picked, type RestIs } from './pick.ts'
import { fill, useT } from './said.ts'
import { useSum, useWorld } from './use-bank.ts'

/** So many stand there before anything is typed, and only those the amount speaks for; every other one is found by its name. */
const NEAR = 5
const key = (one: Picked) => `${one.is}/${one.one.id}`
export function Choose({ entry, onActs }: { entry: Entry; onActs: (acts: Act[]) => void }) {
  const box = useBox(), t = useT(), world = useWorld(), sum = useSum(), [picked, setPicked] = useState<Picked[]>([]), [rest, setRest] = useState<RestIs>()
  const came = entry.cents > 0, money = sum.money(entry.account), same = (one: { currency?: string }) => (one.currency ?? world.currency) === money, left = leftOver(entry.cents, picked), ways = restOf(entry.cents, picked), has = new Set(picked.map(key))
  const all: (Picked & { name: string; line: string; group: string })[] = [
    ...world.dues.filter((one) => !one.supplierCollected && same(one) && (came ? one.way === 'in' : one.way === 'out')).map((one) => ({ is: 'due' as const, one, name: `${one.who || t.nobody} ${one.number}`.trim(), line: `${sum.plain(one.cents, entry.account)} · ${dayWords(one.due)}`, group: came ? t.gWait : t.gPay })),
    ...world.noted.filter((one) => same(one) && one.cents > 0 === came).map((one) => ({ is: 'noted' as const, one, name: `${one.who || t.nobody} ${one.number}`.trim(), line: `${sum.plain(one.cents, entry.account)} · ${dayWords(one.on)}`, group: t.gNoted })),
    ...world.others.filter((one) => same(one) && one.account !== entry.account && one.cents === -entry.cents).map((one) => ({ is: 'move' as const, one, name: world.accounts.find((each) => each.id === one.account)?.name ?? '', line: `${sum.of(one)} · ${dayWords(one.on)} · ${one.words}`, group: t.gMove })),
  ]
  // What is nearest to the amount stands first: it is what most lines turn out to be.
  const near = (one: Picked) => Math.abs(Math.abs(one.one.cents) - Math.abs(picked.length ? left : entry.cents)), order = [t.gWait, t.gPay, t.gNoted, t.gMove], far = ({ one }: Picked) => Math.abs(daysBetween(('on' in one ? one.on : one.due) || entry.on, entry.on))
  const likely = (one: Picked) => (one.is === 'due' || picked.length ? near(one) <= Math.abs(entry.cents) : !near(one))
  const things = all.filter((one) => !has.has(key(one))).sort((a, z) => order.indexOf(a.group) - order.indexOf(z.group) || near(a) - near(z) || far(a) - far(z))
  const heaps = heapsOf(box, came ? 'in' : 'out'), asksHeap = !picked.length || rest === 'heap'
  const items: Pickable[] = [...(rest === 'heap' ? [] : things.map((one, n): Pickable => ({ id: key(one), label: one.name, line: one.line, group: one.group, ...(n < NEAR && likely(one) ? {} : { deep: true }) }))), ...(asksHeap ? heaps.map((one): Pickable => ({ id: `heap/${one}`, label: one, group: t.gHeap })) : [])]
  const heap = (name: string) => { if (!picked.length) return onActs([{ do: 'heap', heap: name.trim(), cents: entry.cents }]); const acts = actsOf(entry.cents, picked, 'heap', name); if (acts) onActs(acts) }
  const take = (id: string) => {
    if (id.startsWith('heap/')) return heap(id.slice(5))
    const one = all.find((each) => key(each) === id)
    if (!one) return
    const next = [...picked, { is: one.is, one: one.one } as Picked], acts = actsOf(entry.cents, next)
    if (acts) onActs(acts); else { setPicked(next); setRest(undefined) }
  }
  // Whoever says yes with Enter, line after line, must not book the first thing in the list when a line comes that nobody guessed.
  const pointed = useRef(false), keys = (event: KeyboardEvent) => { if (event.key.startsWith('Arrow')) pointed.current = true; if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.target.value.trim() && !pointed.current) { event.preventDefault(); event.stopPropagation() } }
  const say = { part: t.isPart, fee: t.isFee, more: t.isMore, heap: t.isHeap }, done = rest && rest !== 'heap' ? actsOf(entry.cents, picked, rest) : undefined
  return (
    <section className="ws-bank-choose" onKeyDownCapture={keys} onKeyDown={(event) => { if (event.key === 'Escape' && event.target instanceof HTMLInputElement) event.target.blur() }}>
      {picked.length ? <>
        <ul className="ws-bank-picked">{picked.map((one) => { const of = all.find((each) => key(each) === key(one)); return <li key={key(one)}><b>{of?.name}</b><span>{sum.plain(one.one.cents, entry.account)}</span><button type="button" className="ws-icon-button" aria-label={`${t.no} ${of?.name ?? ''}`} onClick={() => { setPicked(picked.filter((each) => each !== one)); setRest(undefined) }}><X aria-hidden="true" /></button></li> })}</ul>
        {ways.length ? <div className="ws-bank-rest"><p>{fill((left > 0) === came ? t.over : t.short, { sum: sum.plain(left, entry.account) })}</p><div className="ws-layers" role="group" aria-label={t.which}>{ways.map((one) => <button key={one} type="button" aria-pressed={rest === one} onClick={() => setRest(rest === one ? undefined : one)}>{say[one]}</button>)}</div>{done ? <Do icon={<Check aria-hidden="true" />} label={t.book} onClick={() => onActs(done)} /> : null}</div> : null}
      </> : null}
      {done ? null : <><h3>{picked.length ? (rest === 'heap' ? t.gHeap : t.addMore) : t.noGuess}</h3><PickList key={`${entry.id}${picked.length}${rest ?? ''}`} items={items} label={t.another} placeholder={t.find} onPick={take} onMake={asksHeap ? heap : undefined} /></>}
    </section>
  )
}
