// origin: a partner's screen, set on the box and drawn in our hand. Money moved between a drawer or a safe and an account, or between two accounts.
import { useState } from 'react'
import { ArrowRight, ArrowLeftRight } from 'lucide-react'
import { Button, DateField, Field, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer, SearchSelect } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { Reasons, useReason } from '../proof/reason.tsx'
import { typedCents } from '../base/money-say.ts'
import { toDay } from '../debts/say.ts'
import { alike, CASH, move, takeBack, wrongMove } from './moves.ts'
import { daySays, fill, useSum } from './say.ts'
import { useMore } from './say-more.ts'
import { useToday } from './use.ts'

function usePlaces() { const m = useMore(), { currency } = useHouse(), accounts = useAll('account'), list = [{ value: CASH, label: m.cash }, ...accounts.filter((one) => one.currency === currency).map((one) => ({ value: one.id, label: one.name }))]; return { list, name: (id: string) => (id === CASH ? m.cash : accounts.find((one) => one.id === id)?.name ?? '…') } }
export function Moves({ form, setForm }: { form: boolean; setForm: (open: boolean) => void }) {
  const m = useMore(), sum = useSum(), box = useBox(), { toast } = useToast(), people = usePeople(), today = useToday(), { list, name } = usePlaces(), all = [...useAll('transfer')].sort((a, z) => (a.day > z.day ? -1 : a.day < z.day ? 1 : z.at - a.at)), gone = new Set(all.flatMap((one) => one.turns ?? [])), [shown, setShown] = useState<string | null>(null), { said: because, setSaid, ready } = useReason()
  if (list.length < 2) return <Nothing under scene="road-map" title={m.noAccounts} line={m.noAccountsWhy}><a href={to('money', 'bank')}>{m.toBank}</a></Nothing>
  const back = (id: string) => { const said = takeBack(box, id, because!, today); toast(typeof said === 'string' ? { type: 'error', title: m[`m_${said}`] } : { type: 'success', title: m.took }); setShown(null) }
  return <>
    {all.length ? <section className="ws-profit-moves"><p className="ws-profit-note">{m.moveSays}</p><ul>{all.map((one) => <li key={one.id} data-gone={gone.has(one.id) || undefined}>
      <button type="button" disabled={!!one.turns || gone.has(one.id)} aria-expanded={shown === one.id} onClick={() => setShown(shown === one.id ? null : one.id)}><span className="ws-profit-name"><b>{name(one.from)}<ArrowRight aria-hidden="true" />{name(one.to)}</b><small>{[daySays(one.day), people.get(one.by)?.name, one.why, gone.has(one.id) ? m.took : one.turns ? m.turning : ''].filter(Boolean).join(' · ')}</small></span><strong>{sum(one.cents)}</strong></button>
      {shown === one.id ? <form className="ws-profit-why" onSubmit={(event) => { event.preventDefault(); back(one.id) }}><Reasons said={because} onSaid={setSaid} /><Button type="submit" variant="outline" disabled={!ready}>{m.takeBack}</Button></form> : null}
    </li>)}</ul></section> : <Nothing under scene="finding-nothing" title={m.noMoves} line={m.noMovesWhy} />}
    <Drawer open={form} onClose={() => setForm(false)} title={m.moveIt} closeLabel={m.close}><Write key={form ? 'open' : 'shut'} places={list} today={today} onClose={() => setForm(false)} /></Drawer>
  </>
}
function Write({ places, today, onClose }: { places: { value: string; label: string }[]; today: string; onClose: () => void }) {
  const m = useMore(), box = useBox(), { currency } = useHouse(), { toast } = useToast(), [from, setFrom] = useState<string | null>(CASH), [into, setInto] = useState<string | null>(places.length === 2 ? places[1]!.value : null), [typed, setTyped] = useState(''), [day, setDay] = useState(today), [why, setWhy] = useState(''), [done, setDone] = useState(false)
  const said = { from: from ?? '', to: into ?? '', cents: typedCents(typed, currency) ?? 0, day, why }, stop = wrongMove(box, said, today), there = stop === 'twice' ? alike(box, said)[0] : undefined
  const write = (again: boolean) => { if (done) return; const one = move(box, said, today, again); if (typeof one === 'string') { toast({ type: 'error', title: m[`m_${one}`] }); return } setDone(true); toast({ type: 'success', title: m.moved }); onClose() }
  return <form className="ws-profit-form" onSubmit={(event) => { event.preventDefault(); if (!stop || there) write(!!there) }}>
    <MoneyBox label={m.amount} value={typed} onValueChange={setTyped} currency={currency} />
    <SearchSelect label={m.from} placeholder={m.pick} emptyMessage={m.m_place} options={places} value={from} onValueChange={setFrom} />
    <SearchSelect label={m.to} placeholder={m.pick} emptyMessage={m.m_place} options={places.filter((one) => one.value !== from)} value={into} onValueChange={setInto} />
    <DateField label={m.day} value={toDay(day)} onChange={(date) => date && setDay(toDateKey(date))} />
    <Field label={m.note}>{(props) => <Input {...props} value={why} onChange={(event) => setWhy(event.target.value)} />}</Field>
    <ActionFoot stick note={there ? fill(m.likely, { d: [daySays(there.day), there.from].filter(Boolean).join(', ') }) : stop && said.cents && into ? m[`m_${stop}`] : undefined}><Button type="submit" disabled={!!stop && !there}><ArrowLeftRight aria-hidden="true" />{there ? m.another : m.moveIt}</Button></ActionFoot>
  </form>
}
