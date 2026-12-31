// origin: a partner's screen, taken over as code and drawn in our own hand.
// Somebody wants a thing that is sold out: they are written down with their yes, on the page of the product, at the till and in a chat. The product says
// who waits for it, whose turn it is, and who was told.
import { useMemo, useState } from 'react'
import { BellRing, Trash2 } from 'lucide-react'
import { Button, Checkbox, Field, Input, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { MoreMenu, PickOne, Sheet } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Thread, Wait } from '../base/model.ts'
import { readNumber } from '../base/number.ts'
import { since } from '../calls/say.ts'
import { shown } from '../base/phones.ts'
import { EMAIL } from '../booking/book.ts'
import { Piece } from '../store/life.tsx'
import { fill } from '../till/said.ts'
import { calledIn, freeOf, isAway, lineFor, MOST, putDown, takeOff, toldThem, turnFor, type Not } from './back.ts'
import { useThings } from './use.ts'
import { useWaitT } from './wait-words.ts'
import './wait.css'

/** `thing`: what they wait for. Without one it is picked, among those that are sold out. `thread`: the chat they asked in. */
export interface WaitFor { thing?: string; thread?: Thread; from: Wait['from'] }
export function WaitSheet({ open, onClose, ...one }: WaitFor & { open: boolean; onClose: () => void }) { const t = useWaitT(); return <Sheet open={open} onClose={onClose} title={t.sheet} description={t.line}>{open ? <Form {...one} onDone={onClose} /> : null}</Sheet> }
function Form({ thing, thread, from, onDone }: WaitFor & { onDone: () => void }) {
  const box = useBox(), t = useWaitT(), { toast } = useToast(), things = useThings(), gone = useMemo(() => (thing ? [] : things.filter((one) => isAway(box, one.id))), [box, things, thing])
  const [id, setId] = useState(thing ?? ''), [name, setName] = useState(thread?.who.name ?? ''), [reach, setReach] = useState(() => (thread?.who.phone ? shown(thread.who.phone) : thread?.who.handle?.includes('@') ? thread.who.handle : '')), [many, setMany] = useState('1'), [yes, setYes] = useState(false), [wrong, setWrong] = useState<Not | 'what'>()
  if (!thing && !gone.length) return <StateNotice kind="empty" title={t.none} />
  const save = () => {
    if (!id) { setWrong('what'); return }
    const said = reach.trim(), n = readNumber(many), done = putDown(box, { thing: id, n: Number.isFinite(n) ? Math.min(MOST, n) : 1, name, ...(said ? (EMAIL.test(said) ? { email: said } : { phone: said }) : {}), ...(thread ? { thread: thread.id } : {}), from, yes })
    if (!done.ok) { setWrong(done.why); return }
    toast({ type: 'success', title: done.again ? t.again : t.saved, ...(done.again ? {} : { action: { label: t.undo, onClick: () => { box.undo() } } }) }); onDone()
  }
  return (
    <form className="gj-form" noValidate onSubmit={(event) => { event.preventDefault(); save() }}>
      {thing ? null : <PickOne label={t.what} showLabel value={id} onChange={(next) => { setId(next); setWrong(undefined) }} empty={t.pickOne} placeholder={t.pickOne} options={gone.map((one) => ({ value: one.id, label: one.name }))} />}
      <Field label={t.name}>{(own) => <Input {...own} value={name} autoComplete="off" onChange={(event) => setName(event.target.value)} />}</Field>
      <Field label={t.reach} help={thread ? t.here : undefined}>{(own) => <Input {...own} value={reach} autoComplete="off" onChange={(event) => { setReach(event.target.value); setWrong(undefined) }} />}</Field>
      <Field label={t.many}>{(own) => <Input {...own} inputMode="numeric" value={many} onChange={(event) => setMany(event.target.value)} />}</Field>
      <Checkbox checked={yes} onCheckedChange={(on) => { setYes(on); setWrong(undefined) }} label={t.yes} />
      {wrong ? <p role="alert">{t[`no_${wrong}`]}</p> : null}
      <Button type="submit">{t.save}</Button>
    </form>
  )
}
const reachOf = (one: Wait) => [one.who.phone ? shown(one.who.phone) : '', one.who.email ?? ''].filter(Boolean).join(' · ')
/** On the page of the product: who is in line, the next one on top. It is there while somebody waits, or while there is none to sell. */
export function Waiting({ id }: { id: string }) {
  const box = useBox(), { lang } = useHouse(), t = useWaitT(), now = useNow(60_000), [asks, setAsks] = useState(false); useAll('wait'); useAll('order'); useAll('trip')
  const line = lineFor(box, id), away = isAway(box, id), turn = new Set((freeOf(box, id) ? turnFor(box, id, now) : []).map((one) => one.id)), told = box.all('wait').filter((one) => one.thing === id && one.told).sort((a, z) => z.told!.at - a.told!.at).slice(0, 3)
  if (!line.length && !told.length && !away) return null
  return (
    <Piece title={t.title} n={line.length || undefined} aside={away ? <Button variant="outline" size="sm" onClick={() => setAsks(true)}><BellRing aria-hidden="true" />{t.ask}</Button> : null}>
      {line.length + told.length ? <ul className="gj-list">
        {line.map((one) => <li key={one.id} data-turn={turn.has(one.id) || undefined}>
          <div><b>{one.who.name || reachOf(one) || t.nobody}{one.n > 1 ? <span>× {one.n}</span> : null}</b><small>{turn.has(one.id) ? `${t.turn}${one.who.name && reachOf(one) ? ` · ${reachOf(one)}` : ''}` : [one.who.name ? reachOf(one) : '', t[`by_${one.from}`], fill(t.since, { day: since(one.at, now, lang) })].filter(Boolean).join(' · ')}</small></div>
          {turn.has(one.id) ? <Button variant="outline" size="sm" onClick={() => toldThem(box, one.id, 'hand')}>{t.tell}</Button> : null}
          <MoreMenu label={t.more} items={[{ id: 'off', label: t.drop, icon: <Trash2 aria-hidden="true" />, onSelect: () => takeOff(box, one.id) }]} />
        </li>)}
        {told.map((one) => <li key={one.id} data-over=""><div><b>{one.who.name || reachOf(one) || t.nobody}</b><small>{fill(t.told, { day: since(one.told!.at, now, lang) })}</small></div></li>)}
      </ul> : null}
      <WaitSheet open={asks} onClose={() => setAsks(false)} thing={id} from="till" />
    </Piece>
  )
}
/** In a chat: what they wait for, and the way to write it down. */
export function ChatWaits({ thread }: { thread: Thread }) {
  const box = useBox(), t = useWaitT(), [asks, setAsks] = useState(false), mine = useAll('wait').filter((one) => one.thread === thread.id && !one.told && !one.off)
  return <>{mine.map((one) => <a key={one.id} className="ws-quiet" href={`#/goods/${one.thing}`}><BellRing aria-hidden="true" />{fill(t.waits, { name: calledIn(box, one.thing) })}</a>)}<button type="button" className="ws-quiet" onClick={() => setAsks(true)}><BellRing aria-hidden="true" />{t.sheet}</button><WaitSheet open={asks} onClose={() => setAsks(false)} thread={thread} from="chat" /></>
}
