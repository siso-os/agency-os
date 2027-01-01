// origin: a partner's screen, taken over as code and set on the box. An order while you chat: who, then what, and at the right how it closes. Words
// typed or pasted become lines. What is typed is kept, and another chat may come in between.
import { useMemo, useState, type ClipboardEvent, type ReactNode } from 'react'
import { ChevronDown, ClipboardPaste, Pause, X } from 'lucide-react'
import { HelpNote, NextStep, rank, SearchPick, usePageBar, usePhone, type PickAnswer } from '@siso-blocks/bos/desk'
import { Button, Input, QuantityStepper, SegmentedControl, StatusBadge, Textarea, toMissing, useToast } from '@siso-blocks/bos/ui'
import { Moment, TurnIcon } from '../base/art.tsx'
import { useAll, useBox, useHouse, useOne, useSaving } from '../base/box.ts'
import { WhenRead } from '../base/far-text.tsx'
import type { Order, OrderLine, Thread } from '../base/model.ts'
import { Two } from '../base/list.tsx'
import { Marked } from '../base/marked.tsx'
import { Head } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { go, to, words as makeWords } from '../base/words.ts'
import { useCopied } from '../doors/use-window.ts'
import { PickBuyer } from '../customers/pick.tsx'
import { buyersOf, fromChat } from '../customers/who.ts'
import { turnsOf } from '../inbox/threads.ts'
import { inDays } from '../money/sums.ts'
import { rateOf, sumOf } from '../order-rules/order.ts'
import { newLine } from '../order-rules/new.ts'
import { stopSays } from '../order-rules/say.ts'
import { dayKey } from '../fields/values.ts'
import { Amount, Cut, Field, offWords } from '../till/fold.tsx'
import { lineFor, type Good } from '../till/goods.ts'
import { priceFor } from '../trade/terms.ts'
import { Heard } from '../came/on-order.tsx'
import { heardWords } from '../till/heard.ts'
import { useSources } from '../came/use.ts'
import { fromSays, useCameWords } from '../came/words.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { useGoods, useMayCut } from '../till/use.ts'
import { paidIn, place, quote, soldTo, sumFor, wrongDraft } from './acts.ts'
import { hasAny, PAYS, setAside, takeUp, useDraft, type Draft } from './draft.ts'
import { readChat, type Read } from './read.ts'
import { piecesOf, takeOver, wordsSince, type Piece } from './propose.ts'
import { Goes } from './goes.tsx'
import { Proposal } from './proposal.tsx'
import { useT } from './said.ts'
import './chatorder.css'

const useChatNote = makeWords(
  { note: 'Paste any customer message into the product box to pull items, phone number, and delivery address in one step.' },
  { note: 'Dán thẳng đoạn tin nhắn của khách vào ô sản phẩm để tự tách món, số điện thoại và địa chỉ giao trong một bước.' },
)
/** What one line comes to by itself. */
const lineOf = (one: OrderLine) => sumOf({ lines: [one] }).lines[0]!
export default function ChatOrder({ thread: id }: { /** The talk it is made from. */ thread?: string }) {
  const box = useBox(), t = useT(), chatNote = useChatNote(), pageBar = usePageBar(), c = useCameWords(), sources = useSources(), house = useHouse(), { currency } = house, { toast } = useToast(), goods = useGoods(), mayCut = useMayCut(), phone = usePhone(), [kept, put, keep] = useDraft(), draft = kept.now, thread = useOne('thread', id), turns = useAll('turn'), orders = useAll('order')
  const [open, setOpen] = useState<'paste' | 'new'>(), [text, setText] = useState(''), [unsure, setUnsure] = useState<Read[]>([]), [made, setMade] = useState<{ order: Order; paid: number }>(), [changing, setChanging] = useState(false), sum = (n: number) => exact(n, currency)
  const byId = useMemo(() => new Map(goods.map((one) => [one.id, one])), [goods]), all = sumFor(box, draft), wrong = wrongDraft(box, draft), paid = paidIn(draft, all.all).reduce((n, one) => n + one.amount, 0), buyer = useOne('row', draft.row)
  const reach = useMemo(() => (buyer ? buyersOf(box).find((one) => one.id === buyer.id) : undefined), [box, buyer])
  const add = (good: Good, count = 1, lines = draft.lines, row = draft.row): OrderLine[] => { const at = lines.findIndex((one) => one.stock === good.id && !one.note && !one.off); return at < 0 ? [...lines, lineFor(good, count, priceFor(box, row, good.id))] : lines.map((one, n) => (n === at ? { ...one, count: one.count + count } : one)) }
  /** What was pasted, as lines: the sure ones at once, the others to pick from. */
  const read = (said: string) => {
    const chat = readChat(said, goods), sure = chat.lines.filter((one) => one.good), found = !draft.who && (chat.phone || chat.email) ? fromChat(box, chat.phone, chat.email) : undefined
    put({ lines: sure.reduce((lines, one) => add(one.good!, one.count, lines), draft.lines), ...(chat.place && !draft.place ? { place: chat.place } : {}), ...(chat.phone ? { phone: chat.phone } : {}), ...(found ? { who: found.name, row: found.id } : {}) })
    setUnsure(chat.lines.filter((one) => !one.good)); setMade(undefined)
    if (!chat.lines.length && !chat.place && !found) toast({ type: 'info', title: t.nothing, description: t.nothingWhy }); else setOpen(undefined)
    return chat.lines.length
  }
  const paste = (event: ClipboardEvent) => { const said = event.clipboardData.getData('text'); if (/\n/.test(said.trim()) || said.trim().length > 48) { event.preventDefault(); if (!read(said)) { setText(said); setOpen('paste') } } }
  // The talk says who they are and what they wrote since the last order; a person takes over what is right, and nothing is typed twice.
  const words = useMemo(() => (thread && draft.thread !== thread.id ? wordsSince(thread, turns, orders) : ''), [thread, draft.thread, turns, orders]), pieces = useMemo(() => (thread && draft.thread !== thread.id ? piecesOf(box, thread, words, goods) : []), [box, thread, draft.thread, words, goods])
  const takeThese = (some: Piece[]) => { if (!thread) return; const fresh = setAside(kept), done = takeOver(fresh.now, thread.id, some, (good, count, lines) => add(good, count, lines, fresh.now.row)); keep({ ...fresh, now: soldTo(box, done.draft, fresh.now.row) }); setUnsure(done.unsure); setText(words); setMade(undefined) }
  const line = (one: OrderLine, part: Partial<OrderLine>) => put({ lines: draft.lines.flatMap((each) => (each.id !== one.id ? [each] : (part.count ?? 1) <= 0 ? [] : [{ ...each, ...part }])) })
  const answers = useMemo(() => goods.filter((one) => one.price !== undefined && !one.weighed).map((one): PickAnswer => ({ value: one.id, label: one.name, codes: one.codes, hint: [one.codes[0], one.left === undefined ? '' : one.left ? fill(t.left, { n: numbered(one.left) }) : t.gone].filter(Boolean).join(' · '), meta: sum(one.price!), ...(one.picture ? { image: <img className="ws-co-thumb" src={one.picture} alt="" /> } : {}) })), [goods, t, currency])
  const finish = (kind: 'order' | 'quote') => {
    const done = kind === 'order' ? place(box, draft, t.cashAtDoor) : quote(box, draft, inDays(14))
    if (typeof done === 'string' && done !== 'twice') { toast({ type: 'error', title: stopSays(done, house.lang) }); return }
    const order = typeof done === 'string' ? box.one('order', draft.id)! : done
    keep({ ...setAside(kept), aside: kept.aside }); setUnsure([]); setText(''); setMade({ order, paid: kind === 'quote' ? -1 : paid })
  }
  const today = dayKey(Date.now()), todays = orders.filter((one) => one.from === 'chat' && one.state !== 'cancelled' && !one.quote && dayKey(one.at) === today)
  const why = wrong === 'empty' ? (draft.lines.length ? t.whyLines : t.whyNone) : wrong === 'over' ? t.whyOver : wrong === 'place' ? t.whyPlace : wrong === 'who' ? t.whyWho : ''
  const linked = (one: Thread) => (one.came ? fromSays(c, box, { how: 'known', ...sources.touch(one.came.last ?? one.came.first) }).name : undefined), from = draft.thread && thread?.id === draft.thread && thread.came ? fromSays(c, box, { how: 'known', ...sources.touch(thread.came.last ?? thread.came.first) }) : undefined, bring = [draft.place.trim(), draft.day].filter(Boolean).join(' · ')
  // What is missing is said above the buttons, and a press on one that waits for it goes there.
  const waits = (stops: boolean) => (stops ? { 'aria-disabled': true, 'aria-describedby': 'ws-co-why', 'data-off': '' } : {}), lead = () => toMissing(wrong === 'empty' && draft.lines.length ? 'lines' : wrong!), noQuote = wrong === 'who' || wrong === 'empty'
  const bar = <div role="group" aria-label={t.order} className="ws-co-bar">
      {why ? <p className="ws-co-why" id="ws-co-why" role="status">{why}</p> : null}
      {draft.lines.length ? <span className="ws-co-total"><span>{t.total}</span><strong>{sum(all.all)}</strong></span> : null}
      <Button variant="outline" {...waits(noQuote)} onClick={() => (noQuote ? lead() : finish('quote'))}>{t.quote}</Button>
      <Button {...waits(!!wrong)} onClick={() => (wrong ? lead() : finish('order'))}>{t.order}</Button>
    </div>
  return (
    <div className="ws-co">
      {pageBar ? <HelpNote>{chatNote.note}</HelpNote> : null}
      <Head title={t.title}><span className="ws-co-today">{t.today} <b>{todays.length}</b> {todays.length === 1 ? t.order1 : t.orders} · <b>{sum(todays.reduce((n, one) => n + sumOf(one).all, 0))}</b></span>
        <Pop label={t.others} align="end" className="ws-menu" trigger={<Button variant="outline"><Pause aria-hidden="true" />{t.others}{kept.aside.length ? ` (${kept.aside.length})` : ''}<ChevronDown aria-hidden="true" /></Button>}>{(close) => <>
          <button type="button" disabled={!hasAny(draft)} onClick={() => { keep(setAside(kept)); setUnsure([]); close() }}><span>{t.aside}</span></button>
          {kept.aside.map((one) => <button key={one.id} type="button" onClick={() => { keep(takeUp(kept, one.id)); setUnsure([]); setMade(undefined); close() }}><span>{one.who || t.nobody}</span><small>{fill(t.things, { n: numbered(one.lines.length) })} · {sum(sumFor(box, one).all)}</small></button>)}
        </>}</Pop></Head>
      {thread && draft.thread !== thread.id ? <Proposal key={thread.id} name={thread.who.name} thread={thread.id} from={linked(thread)} pieces={pieces} onTake={takeThese} /> : thread ? <p className="ws-co-from"><a href={to('inbox', thread.id)}>{fill(t.from, { name: thread.who.name })}</a></p> : null}
      <div className="ws-co-both">
        <section className="ws-co-card ws-co-who" data-need="who" aria-label={t.customer}>
          {draft.who && !changing ? <div className="ws-co-member"><Two who={draft.who} top={draft.row ? <a href={to('customers', draft.row)}>{draft.who}</a> : draft.who} under={reach?.phone || reach?.email || draft.phone || t.notInTable} /><Button variant="outline" onClick={() => setChanging(true)}>{t.change}</Button></div>
            : <><h2>{t.customer}</h2><PickBuyer seed={draft.phone} onTake={(who, row) => { const { row: _, ...rest } = draft; keep({ ...kept, now: soldTo(box, { ...rest, who, ...(row ? { row } : {}) }, draft.row) }); setChanging(false) }} /></>}
        </section>
        <section className="ws-co-card ws-co-what" aria-label={t.add}>
          <div className="ws-co-title"><h2>{t.add}</h2><span><Button variant="link" size="sm" className="px-0" aria-expanded={open === 'paste'} onClick={() => setOpen(open === 'paste' ? undefined : 'paste')}><ClipboardPaste aria-hidden="true" />{t.paste}</Button><Button variant="link" size="sm" className="px-0" aria-expanded={open === 'new'} onClick={() => setOpen(open === 'new' ? undefined : 'new')}>+ {t.other}</Button></span></div>
          {open === 'paste' ? <form className="ws-co-paste" onSubmit={(event) => { event.preventDefault(); read(text) }}><Textarea rows={4} aria-label={t.paste} placeholder={t.pasteHint} value={text} autoFocus onChange={(event) => setText(event.target.value)} /><div><Button type="button" variant="ghost" onClick={() => setOpen(undefined)}>{t.no}</Button><Button type="submit" variant="outline" disabled={!text.trim()}>{t.readIt}</Button></div></form> : null}
          {open === 'new' ? <Other currency={currency} tax={house.till?.tax ?? '0'} onAdd={(one) => { put({ lines: [...draft.lines, one] }); setOpen(undefined) }} /> : null}
          <div data-need="empty" onPaste={paste}><SearchPick label={t.add} hideLabel placeholder={t.find} find={(q) => rank(q, answers, 24)} onPick={(one) => { put({ lines: add(byId.get(one.value)!) }); setMade(undefined) }} /></div>
          {unsure.map((one, n) => <div key={`${n} ${one.words}`} className="ws-co-unsure"><p><q>{one.words}</q> {t.which}</p><div>{one.maybe.map((good) => <Button key={good.id} size="sm" variant="outline" onClick={() => { put({ lines: add(good, one.count) }); setUnsure(unsure.filter((each) => each !== one)) }}>{one.count > 1 ? `${one.count} × ` : ''}{good.name}</Button>)}<Button size="sm" variant="ghost" onClick={() => setUnsure(unsure.filter((each) => each !== one))}>{t.neither}</Button></div></div>)}
          {draft.lines.length ? <ul className="ws-co-lines" data-need="lines">{draft.lines.map((one) => <Row key={one.id} one={one} good={one.stock ? byId.get(one.stock) : undefined} sum={sum} mayCut={mayCut} currency={currency} onChange={(part) => line(one, part)} />)}</ul> : unsure.length ? null : <div className="ws-co-none"><Marked id="emptyBasket" icon={null} size={56} /><p>{t.empty}</p></div>}
        </section>
        <aside className="ws-co-card ws-co-close" aria-label={t.closes}>
          {draft.lines.length ? <><fieldset className="ws-co-pays"><legend>{t.how}</legend><SegmentedControl label={t.how} value={draft.pay} onValueChange={(pay) => put({ pay: pay as Draft['pay'] })} options={PAYS.map((one) => ({ value: one, label: t[one] }))} />
            {draft.pay === 'split' ? <div className="ws-pos-fields" data-need="over">{(['cash', 'transfer', 'card'] as const).map((way) => <Amount key={way} label={t[way]} value={draft.split[way]} currency={currency} empty onValue={(n) => put({ split: { ...draft.split, [way]: n } })} />)}<div className="ws-pos-field"><span>{t.stays}</span><strong className="ws-co-stays">{sum(Math.max(0, all.all - paid))}</strong></div></div> : null}
            <p className="ws-pos-note">{draft.pay === 'none' ? t.noneWhy : draft.pay === 'brought' ? t.broughtWhy : t.paidWhy}</p></fieldset>
            {mayCut ? <Fold name={t.discount} holds={draft.off ? `−${offWords(draft.off, currency)}` : ''} open={!!draft.off || draft.lines.some((one) => !!one.off)}><Cut off={draft.off} currency={currency} label={t.discount} onOff={(off) => { const { off: _, ...rest } = draft; keep({ ...kept, now: { ...rest, ...(off ? { off } : {}) } }) }} />{draft.off || draft.lines.some((one) => !!one.off) ? <Field label={t.discountReason}><Input value={draft.discountReason ?? ''} autoComplete="off" onChange={(event) => put({ discountReason: event.target.value })} /></Field> : null}</Fold> : null}
          </> : null}
          <Goes draft={draft} put={put} />
          <Fold name={t.note} holds={draft.note.trim()}><Field label={t.note}><Input value={draft.note} autoComplete="off" onChange={(event) => put({ note: event.target.value })} /></Field></Fold>
          {house.found?.chat === false && !from ? null : <Fold name={t.heard} holds={draft.heard ? heardWords(draft.heard, house.lang) : from?.name ?? ''}><div className="ws-came-ask">{from ? <p>{c.orLink}: {[from.name, from.line].filter(Boolean).join(' · ')}</p> : null}{house.found?.chat === false ? null : <Heard label={t.heard} value={draft.heard} onChange={(heard) => put({ heard })} />}</div></Fold>}
          {phone ? null : bar}
          {made ? <Made made={made} sum={sum} /> : null}
        </aside>
      </div>
      {phone ? bar : null}
    </div>
  )
}

function Fold({ name, holds, open = false, children }: { name: string; holds: string; open?: boolean; children: ReactNode }) {
  const [is, setIs] = useState(open), [was, setWas] = useState(open)
  if (open !== was) { setWas(open); if (open) setIs(true) }
  return <details className="ws-co-fold" open={is} onToggle={(event) => { if (event.target === event.currentTarget) setIs(event.currentTarget.open) }}><summary>{name}<span>{holds}</span></summary><div>{children}</div></details>
}
export function Row({ one, good, sum, mayCut, currency, onChange }: { one: OrderLine; good?: Good; sum: (n: number) => string; mayCut: boolean; currency: string; onChange: (part: Partial<OrderLine>) => void }) {
  const t = useT(), { toast } = useToast(), box = useBox(), short = good?.left !== undefined && good.left < one.count, { full, cut } = lineOf(one), table = good && box.one('table', box.one('row', good.id)?.table)
  // The text is read when the line is drawn, and what is copied has all of it.
  const factsOf = (id: string) => { const about = table?.sell?.words ? String(box.one('row', id)!.values[table.sell.words] ?? '') : ''; return [one.words, sum(one.price), good?.left ? fill(t.left, { n: numbered(good.left) }) : '', about].filter(Boolean).join('\n') }
  return (
    <li className="ws-co-line">
      <div className="ws-co-name"><Two {...(good?.picture ? { picture: good.picture } : {})} top={one.stock ? <a href={to('tables', table?.id ?? '', one.stock)}>{one.words}</a> : <>{one.words} <StatusBadge tone="info">{t.notListed}</StatusBadge></>} under={<span data-short={short || undefined}>{[good?.codes[0], good?.left === undefined ? '' : good.left ? fill(t.canSell, { n: numbered(good.left) }) : t.gone].filter(Boolean).join(' · ')}</span>} /></div>
      <div className="ws-co-count"><QuantityStepper label={fill(t.count, { name: one.words })} hideLabel size="lg" min={1} max={9999} value={one.count} onValueChange={(n) => onChange({ count: Math.max(1, Math.round(n || 1)) })} /></div>
      <div className="ws-co-price">{cut ? <s>{sum(full)}</s> : null}<span>{sum(full - cut)}</span></div>
      <Button variant="ghost" size="icon-sm" className="ws-co-off" aria-label={fill(t.remove, { name: one.words })} title={fill(t.remove, { name: one.words })} onClick={() => onChange({ count: 0 })}><X aria-hidden="true" /></Button>
      {good || mayCut ? <details className="ws-co-more"><summary>{good ? t.facts : t.lineOff}</summary><div>{good ? <WhenRead id={good.id}>{() => <><p>{factsOf(good.id)}</p><CopyTurn text={factsOf(good.id)} label={t.copy} copiedLabel={t.copied} /></>}</WhenRead> : null}{mayCut ? <Cut off={one.off} currency={currency} label={t.lineOff} onOff={(off) => onChange({ off })} /> : null}</div></details> : null}
    </li>
  )
}
/** Something that stands in no list yet: what it is and what it costs. */
function Other({ currency, tax, onAdd }: { currency: string; tax: string; onAdd: (one: OrderLine) => void }) {
  const t = useT(), [name, setName] = useState(''), [price, setPrice] = useState(0)
  return <form className="ws-co-paste" onSubmit={(event) => { event.preventDefault(); if (name.trim()) onAdd(newLine({ words: name.trim(), count: 1, price }, rateOf(tax))) }}><div className="ws-pos-fields"><Field label={t.what}><Input value={name} autoFocus autoComplete="off" onChange={(event) => setName(event.target.value)} /></Field><Amount label={t.price} value={price} currency={currency} empty onValue={setPrice} /></div><div><Button type="submit" variant="outline" disabled={!name.trim() || !price}>{t.addIt}</Button></div></form>
}
/** A copy button whose mark turns into a check once copied. */
function CopyTurn({ text, label, copiedLabel, primary }: { text: string; label: string; copiedLabel: string; primary?: boolean }) {
  const { toast } = useToast(), [copied, copy] = useCopied(text)
  return <Button size="sm" variant={primary ? 'default' : 'outline'} onClick={() => { copy(); toast({ type: 'success', title: copiedLabel }) }}><TurnIcon from="copy" to="done" on={copied} size={16} tone="plain" />{label}</Button>
}
/** It stands, once the server has it: until then it says that it is on its way, and one that was refused stands on the list of `sync/left.tsx`. What may be done with it now, the words for the customer first. */
function Made({ made: { order: first, paid }, sum }: { made: { order: Order; paid: number }; sum: (n: number) => string }) {
  const box = useBox(), saving = useSaving(), order = useOne('order', first.id)
  if (!order) return null
  return <Stands order={order} paid={paid} sum={sum} way={!box.waitsWith('order', order.id) ? undefined : saving.state === 'waiting' ? 'later' : 'going'} />
}
function Stands({ order, paid, sum, way }: { order: Order; paid: number; sum: (n: number) => string; way?: 'later' | 'going' }) {
  const t = useT(), all = sumOf(order).all, isQuote = paid < 0
  const said = [isQuote ? t.sayQuote : fill(t.sayOrder, { n: order.number }), ...order.lines.map((one) => `${numbered(one.count)} × ${one.words}: ${sum(lineOf(one).full - lineOf(one).cut)}`), `${t.total}: ${sum(all)}`, !isQuote && paid < all ? `${t.stays}: ${sum(all - Math.max(0, paid))}` : '', order.place ? `${t.address}: ${order.place}` : ''].filter(Boolean).join('\n')
  return (
    <NextStep
      className="ws-co-made"
      title={way ? fill(t[way], { n: order.number }) : <>{isQuote ? null : <Moment name="order-in" size={24} playKey={order.id} />}{fill(isQuote ? t.quoted : t.ordered, { n: order.number })}</>}
      value={sum(all)}
      note={order.who}
    >
      {way ? null : <CopyTurn primary text={said} label={t.sayIt} copiedLabel={t.copied} />}
      <Button size="sm" variant="outline" onClick={() => go('orders', ...(isQuote ? ['quotes'] : []), order.id)}>{t.see}</Button>
    </NextStep>
  )
}
