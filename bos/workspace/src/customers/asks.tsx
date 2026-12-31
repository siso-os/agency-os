// origin: a partner's screen, taken over as code and set on the box. Who asked for what, in columns by step. A card opens beside them, and there it goes
// on: a step, why it came to nothing, or the same thing as an order.
import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Button, Field, Input, SearchInput, SegmentedControl, StateNotice, StatusBadge, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { best, DataTable, Drawer, PickOne, SearchPick, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import type { Heat, Order, OrderFrom } from '../base/model.ts'
import { Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import { Opened } from '../base/opened.tsx'
import { since } from '../calls/say.ts'
import { ask, step, stepOf, type Step } from '../order-rules/quotes.ts'
import { stopSays } from '../order-rules/say.ts'
import { fill, numbered } from '../till/said.ts'
import { useSources } from '../came/use.ts'
import { fromSays, useCameWords } from '../came/words.ts'
import { findGood, useGoods } from '../marketing/use.ts'
import { byHeat, HEATS, setHeat } from './heat.ts'
import { PickBuyer } from './pick.tsx'
import { FROMS, fromWords, useT } from './said.ts'

/** Three heaps: nobody spoke with them yet, we are talking, it is settled one way or the other. */
const HEAPS = ['new', 'talk', 'done'] as const
type Heap = (typeof HEAPS)[number]
const heapOf = (one: Order): Heap => { const at = stepOf(one); return at === 'new' ? 'new' : at === 'yes' || at === 'no' ? 'done' : 'talk' }
const titleOf = (one: Order) => one.quote?.title || one.lines.map((line) => line.words.trim()).filter(Boolean).join(', ')
export const useAsks = () => useAll('order').filter((one) => one.quote).sort((a, z) => z.quote!.at - a.quote!.at)
export function Asks({ id, sell }: { id?: string; sell: boolean }) {
  const t = useT(), c = useCameWords(), box = useBox(), sources = useSources(), { toast } = useToast(), [chosen, setChosen] = useState<ReadonlySet<string>>(new Set()), { lang } = useHouse(), people = usePeople(), all = useAsks(), now = useNow(60_000), [q, setQ] = useState(''), [picked, setPicked] = useState<Heap>(), one = useOne('order', id), [last, setLast] = useState(one), seller = (each: Order) => people.get(each.whose ?? each.by)?.name ?? ''
  if (one && one !== last) setLast(one)
  const many = (heap: Heap) => all.filter((each) => heapOf(each) === heap).length, show = picked ?? (many('new') || !many('talk') ? 'new' : 'talk')
  const rows = q.trim() ? best(q.trim(), all, (each) => ({ label: each.who, codes: [each.number], more: [seller(each), titleOf(each)] })) : all.filter((each) => heapOf(each) === show).sort(byHeat), picks = rows.filter((each) => chosen.has(each.id)), choose = (id: string) => setChosen((had) => { const next = new Set(had); if (!next.delete(id)) next.add(id); return next })
  const mark = (heat: Heat | undefined) => { const n = setHeat(box, picks.map((each) => each.id), heat); setChosen(new Set()); if (n) toast({ type: 'success', title: fill(c.marked, { n: numbered(n), what: c[`heat_${heat ?? 'none'}`] }), action: { label: c.undo, onClick: () => { box.undo() } } }) }, camp = (each: Order) => { const from = sources.of(each); return from.how === 'none' ? '' : fromSays(c, box, from).name }
  const columns: DeskColumn<Order>[] = [
    ...(sell && show !== 'done' && !q.trim() ? [{ id: 'pick', header: <span className="sr-only">{c.pickedN.replace('{n}', '')}</span>, width: 44, sortable: false, cell: (each) => <label className="ws-came-tick"><input type="checkbox" checked={chosen.has(each.id)} aria-label={fill(c.pickRow, { name: each.who })} onChange={() => choose(each.id)} /></label> } satisfies DeskColumn<Order>] : []),
    { id: 'who', header: t.who, sortable: false, phone: 'sub', cell: (each) => <Two who={each.who} top={each.who} under={titleOf(each) || each.number} /> },
    { id: 'step', header: t.move, phone: 'sub', sortable: false, cell: (each) => t[`step_${stepOf(each)}`] },
    { id: 'since', header: t.since, priority: 2, sortable: false, cell: (each) => fill(t.ago, { n: since(each.quote!.at, now, lang) }) },
    { id: 'heat', header: c.near, sortable: false, phone: 'end', cell: (each) => <Warmth heat={each.quote!.heat} /> },
    { id: 'from', header: c.source, priority: 3, sortable: false, cell: (each) => camp(each) || fromWords(each.from, lang) },
    { id: 'seller', header: t.owner, priority: 2, sortable: false, cell: seller },
  ]
  return (
    <div className="ws-cust-part">
      {all.length ? <>
        <div className="dk-tools" role="group" aria-label={t.asks}><SearchInput value={q} onValueChange={setQ} label={t.findAsk} placeholder={t.findAsk} />{q.trim() ? null : <SegmentedControl label={t.move} value={show} onValueChange={(to) => setPicked(to as Heap)} options={HEAPS.map((value) => ({ value, label: `${{ new: t.step_new, talk: t.step_talk, done: t.doneN }[value]} ${numbered(many(value))}` }))} />}</div>
        {picks.length ? <div className="ws-came-bar" role="group" aria-label={c.near}><b>{fill(c.pickedN, { n: numbered(picks.length) })}</b>{HEATS.map((heat) => <Button key={heat} size="sm" variant="outline" onClick={() => mark(heat)}>{c[`heat_${heat}`]}</Button>)}<Button size="sm" variant="ghost" onClick={() => setChosen(new Set())}>{c.clear}</Button></div> : null}
        {rows.length ? <DataTable<Order> label={t.asks} columns={columns} rows={rows} rowKey={(each) => each.id} openIn="who" columnFilters={false} state="ready" onOpen={(each) => go('customers', 'asks', each.id)} /> : <StateNotice kind="no-results" title={q.trim() ? t.noMatch : t.laneNone} />}
      </> : <Nothing under scene="team-table" title={t.asksNone} line={t.asksWhy} />}
      <Drawer open={id === 'new' && sell} onClose={() => go('customers', 'asks')} title={t.addAsk} closeLabel={t.close}>{id === 'new' ? <New /> : null}</Drawer>
      <Opened open={!!one?.quote} onClose={() => go('customers', 'asks')} title={last?.who ?? ''}>{last?.quote ? <Card key={last.id} one={last} write={sell} /> : null}</Opened>
    </div>
  )
}
function Warmth({ heat }: { heat: Heat | undefined }) { const c = useCameWords(); return heat ? <StatusBadge tone={heat === 'warm' ? 'warn' : heat === 'later' ? 'info' : 'quiet'}>{c[`heat_${heat}`]}</StatusBadge> : <span className="ws-cust-soft">–</span> }
/** How near they are, what they looked at and which advert it was. Each is kept as soon as it is picked. */
function Interest({ one }: { one: Order }) {
  const box = useBox(), c = useCameWords(), goods = useGoods(), adverts = useAll('advert').filter((each) => !each.off || each.id === one.quote?.advert), { likes = [], heat, advert } = one.quote!, set = (part: Partial<NonNullable<Order['quote']>>) => box.patch('order', one.id, { quote: { ...one.quote!, ...part } }), from = useSources().of({ ...one, quote: { ...one.quote!, advert: undefined } }), known = from.how === 'none' ? undefined : fromSays(c, box, from)
  return <>
    <SegmentedControl label={c.near} value={heat ?? ''} onValueChange={(next) => set({ heat: (next || undefined) as Heat | undefined })} options={HEATS.map((value) => ({ value, label: c[`heat_${value}`] }))} />
    {goods.length ? <Field label={c.likes}>{() => <div className="ws-came-likes">{likes.map((id) => { const good = goods.find((each) => each.id === id); return good ? <span key={id}>{good.name}<button type="button" aria-label={fill(c.out, { name: good.name })} onClick={() => set({ likes: likes.filter((each) => each !== id) })}><X aria-hidden="true" /></button></span> : null })}<SearchPick label={c.likes} hideLabel placeholder={c.findLikes} find={findGood(goods)} onPick={(each) => { if (!likes.includes(each.value)) set({ likes: [...likes, each.value] }) }} /></div>}</Field> : null}
    {adverts.length ? <PickOne plain showLabel label={c.advertOf} value={advert ?? ''} onChange={(next) => set({ advert: next || undefined })} options={[{ value: '', label: known ? [known.name, known.line].filter(Boolean).join(' · ') : c.unknown }, ...adverts.map((each) => ({ value: each.id, label: each.name }))]} /> : null}
  </>
}
function New() {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), { toast } = useToast(), [who, setWho] = useState<{ name: string; row?: string }>(), [title, setTitle] = useState(''), [from, setFrom] = useState('chat'), [whose, setWhose] = useState(box.me), [note, setNote] = useState(''), [wrong, setWrong] = useState(false)
  const add = (event: FormEvent) => { event.preventDefault(); if (!who) return setWrong(true); const made = ask(box, { who: who.name, ...(who.row ? { row: who.row } : {}), title, ...(from !== 'shop' ? { from: from as OrderFrom } : {}), whose, note }); if (typeof made === 'string') return; toast({ type: 'success', title: fill(t.madeAsk, { name: made.who }) }); go('customers', 'asks') }
  return (
    <form className="ws-cust-form" onSubmit={add}>
      <Field label={t.who} {...(wrong && !who ? { error: t.needWho } : {})}>{() => (who ? <div className="ws-cust-taken"><b>{who.name}</b><Button type="button" variant="ghost" size="sm" onClick={() => setWho(undefined)}>{t.undo}</Button></div> : <PickBuyer autoFocus onTake={(name, row) => setWho({ name, ...(row ? { row } : {}) })} />)}</Field>
      <Field label={t.wants}>{(part) => <Input {...part} autoComplete="off" value={title} onChange={(event) => setTitle(event.target.value)} />}</Field>
      <PickOne label={t.channel} showLabel value={from} onChange={setFrom} options={FROMS.map((value) => ({ value, label: fromWords(value === 'shop' ? undefined : value, lang) }))} />
      <PickOne label={t.owner} showLabel value={whose} onChange={setWhose} options={[...people.values()].filter((one) => !one.agent && !one.left).map((one) => ({ value: one.id, label: one.name }))} />
      <Field label={t.note}>{(part) => <Textarea {...part} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      <div className="ws-cust-do"><Button type="submit">{t.addAsk}</Button></div>
    </form>
  )
}
function Card({ one, write }: { one: Order; write: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), at = stepOf(one), [to_, setTo] = useState<Step>(at), [why, setWhy] = useState(one.quote?.why ?? ''), [wrong, setWrong] = useState(''), open = one.state === 'draft'
  const save = (event: FormEvent) => { event.preventDefault(); const stop = step(box, one.id, to_, why); if (stop) setWrong(stop === 'why' ? t.needWhy : stop === 'empty' ? t.needLines : stopSays(stop, lang)); else go('customers', 'asks') }
  return (
    <div className="ws-cust-form">
      {titleOf(one) ? <h2 className="ws-cust-asked">{titleOf(one)}</h2> : null}
      <p className="ws-cust-line ws-cust-soft">{[one.number, t[`step_${at}`], one.from ? fromWords(one.from, lang) : '', people.get(one.whose ?? one.by)?.name].filter(Boolean).join(' · ')}</p>
      {one.note ? <p className="ws-cust-said ws-cust-soft">{one.note}</p> : null}
      {one.row ? <p className="ws-cust-line"><a href={to('customers', one.row)}>{fill(t.open, { name: one.who })}</a></p> : null}
      {open && write ? <Interest one={one} /> : null}
      {open && write ? <form className="ws-cust-form" onSubmit={save}>
        <PickOne label={t.move} showLabel value={to_} onChange={(next) => { setTo(next as Step); setWrong('') }} options={(['new', 'talk', 'sent', 'yes', 'no'] as const).map((value) => ({ value, label: t[`step_${value}`] }))} />
        {to_ === 'no' ? <Field label={t.whyNo}>{(part) => <Input {...part} value={why} onChange={(event) => { setWhy(event.target.value); setWrong('') }} />}</Field> : null}
        {wrong ? <p role="alert" className="ws-cust-wrong">{wrong}</p> : null}
        <div className="ws-cust-do"><Button type="submit" disabled={to_ === at}>{t.keep}</Button><Button type="button" variant="outline" onClick={() => go('orders', 'quotes', one.id)}>{t.toQuote}</Button></div>
      </form> : open ? null : <span><Button variant="outline" onClick={() => go('orders', one.id)}>{t.toOrder}</Button></span>}
      {at === 'no' && one.quote?.why ? <p className="ws-cust-said">{one.quote.why}</p> : null}
    </div>
  )
}
