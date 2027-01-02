// origin: a partner's screen, taken over as code and set on the box. Everything that waits for a yes: the queue on the left, each row saying what it
// is about, the money and how long it has waited, and the one picked on the right with its two buttons. After an answer the next one opens.
// On a phone the one picked is a page of its own.
import { ListEnd } from '../base/work-ends.tsx'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronRight, ListChecks, Undo2, X } from 'lucide-react'
import { Button, SearchInput, SegmentedControl, StateNotice, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Drawer, FilterGroup, FilterMenu, HelpNote, usePageBar } from '@siso-blocks/bos/desk'
import { Changes, DeedPage } from '../agents/deed.tsx'
import { asksAre } from '../asks-late.ts'
import * as whole from '../asks.ts'
import { Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse, useMe, useOne } from '../base/box.ts'
import type { Bill, Order } from '../base/model.ts'
import { byWhen } from '../base/by-when.ts'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { clock, count, to, when, words } from '../base/words.ts'
import { deedWaits, isShut, letGo, refuse } from '../hands/answer.ts'
import { setsUp } from '../hands/foresee.ts'
import { about, alongIn } from '../hands/told.ts'
import { undoneWhy } from './held.ts'
import { Shown } from '../marketing/shown.tsx'
import { useAsks, useNames, useNeeds } from '../modules.tsx'
import { Missing } from '../home/first.tsx'
import { isWhole } from '../needs.ts'
import { useQuietSince } from '../base/reading.ts'
import { minor } from '../money/sums.ts'
import { fill } from '../profit/say.ts'
import { tillOf } from '../order-rules/pay.ts'
import { isDeputyOrOwner, isOwner } from '../base/line.ts'
import { WaitsFor } from '../people/who.tsx'
import { dayAt, dayWords } from '../fields/values.ts'
import { agoOf } from '../today/board.ts'
import { AskFace } from './face.tsx'
import { rowName } from '../base/href.ts'
import { swingsIn } from '../prices/door.ts'
import { COST, isFresh, isGone } from './gate.ts'
import { answerMany, close, type Say } from './many.ts'
import { useMany } from './many-say.ts'
import { Many } from './many.tsx'
import { useT as useLogin } from '../logins/say.ts'
import { LeftOut } from '../logins/sure.tsx'
import { HeldBy, Yeses } from './parts.tsx'
import { shutSays, takeSays } from './wait-note.tsx'
import { ALL, ifYes, linesIn, mayTogether, nextTo, queueOf, sift, type Item, type Lines, type Sieve } from './queue.ts'
import { useYes } from './use-yes.ts'
import { useWide } from './wide.ts'
import './queue.css'

asksAre(whole)

const useT = words(
  { title: 'Approvals', gone: 'This approval is not here', find: 'Find an approval', show: 'Which to show', all: 'All', long: 'Waiting long', held: 'Waits for somebody else', filter: 'Filter', what: 'What it is about', who: 'Who asks', any: 'Anything', anyone: 'Anyone', many: 'Pick several', stop: 'Stop picking', pick: 'Pick', none: 'Nothing waits for you', noneLine: 'What needs your yes stands here, on the first page and on your phone.', nothing: 'Nothing like that waits', clear: 'Show all of it', choose: 'Choose what needs a yes', said: 'Answered', meter: 'Meter', rules: 'What needs a yes',
    m: 'min', h: 'hour|hours', d: 'day|days', now: 'now', asked: 'Asked by', number: 'Number', suppliers: 'Suppliers', day: 'Wanted for', note: 'Note', paid: 'Paid so far', due: 'To pay by', until: 'Needed by', holds: 'Needs a yes because', lines: 'What is in it', backLines: 'What comes back', backSum: 'Comes back', backWhy: 'Reason', off: 'Discount', tax: 'Tax', sum: 'Total', if: 'If you say yes:', change: 'What it changes',
    yes: 'Yes', pay: 'Approve {sum}', no: 'No', why: 'Why not? Whoever asked reads it.', send: 'Say no', back: 'Back', open: 'Open where it lives', take: 'Take it back', moved: 'Somebody has changed it since it was asked, so it cannot be done like this any more.', noSaid: 'You said no',
    chosen: 'picked', page: 'All of these', noMoney: 'What is about money, or goes to a customer, is answered one by one.', yesAll: 'Yes to all', noAll: 'No to all', went: 'answered', left: 'need a look', running: 'Running' },
  { title: 'Duyệt', gone: 'Không có mục duyệt này', find: 'Tìm mục cần duyệt', show: 'Xem những gì', all: 'Tất cả', long: 'Chờ lâu', held: 'Đang chờ người khác', filter: 'Lọc', what: 'Về việc gì', who: 'Ai đề nghị', any: 'Việc gì cũng được', anyone: 'Ai cũng được', many: 'Chọn nhiều', stop: 'Thôi chọn', pick: 'Chọn', none: 'Không có gì đang chờ bạn', noneLine: 'Việc cần bạn duyệt nằm ở đây, ở trang đầu và trên điện thoại.', nothing: 'Không có việc nào như vậy', clear: 'Xem tất cả', choose: 'Chọn việc cần duyệt', said: 'Đã trả lời', meter: 'Đo lường', rules: 'Việc gì cần duyệt',
    m: 'phút', h: 'giờ', d: 'ngày', now: 'vừa xong', asked: 'Người đề nghị', number: 'Số', suppliers: 'Nhà cung cấp', day: 'Cần vào', note: 'Ghi chú', paid: 'Đã trả', due: 'Hạn trả', until: 'Cần trước', holds: 'Cần duyệt vì', lines: 'Các dòng', backLines: 'Hàng khách trả', backSum: 'Giá trị hàng trả', backWhy: 'Lý do trả', off: 'Giảm giá', tax: 'Thuế', sum: 'Tổng cộng', if: 'Nếu duyệt:', change: 'Thay đổi gì',
    yes: 'Duyệt', pay: 'Duyệt {sum}', no: 'Từ chối', why: 'Vì sao không? Người đề nghị sẽ đọc.', send: 'Gửi từ chối', back: 'Quay lại', open: 'Mở nơi có việc này', take: 'Rút lại', moved: 'Có người đã sửa từ lúc được hỏi, nên không làm như vậy được nữa.', noSaid: 'Bạn đã từ chối',
    chosen: 'đã chọn', page: 'Chọn hết', noMoney: 'Việc có tiền hoặc gửi cho khách thì duyệt từng việc.', yesAll: 'Duyệt tất cả', noAll: 'Từ chối hết', went: 'đã trả lời', left: 'cần xem lại', running: 'Đang chạy' },
)
type Show = 'all' | 'long'

const useQueueNote = words(
  { note: 'Pick any request on the left to inspect its full details on the right before deciding. Money and customer-facing approvals are answered one by one.' },
  { note: 'Bấm vào từng mục bên trái để xem đủ chi tiết bên phải trước khi quyết. Các việc liên quan đến tiền hoặc gửi khách luôn được duyệt từng mục một.' },
)

export default function Queue({ at }: { at?: string }) {
  const box = useBox(), t = useT(), bar = usePageBar(), queueNote = useQueueNote(), w = useMany(), lock = useLogin(), boss = useMe(), { lang } = useHouse(), now = useNow(60_000), wide = useWide(), names = useNames(), { toast } = useToast(), sayYes = useYes(), owner = isOwner(boss), canMeter = isDeputyOrOwner(box, boss), pane = useRef<HTMLElement>(null)
  const sure = isWhole(useNeeds(), useQuietSince()), asks = useAsks(), deeds = useAll('deed'), gates = useAll('gate'), { mine, held } = useMemo(() => queueOf(box, asks, lang, now), [box, asks, deeds, lang, now])
  const [show, setShow] = useState<Show>('all'), [sieve, setSieve] = useState<Sieve>(ALL), [picking, setPicking] = useState(false), [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [several, setSeveral] = useState<{ items: Item[]; start: 'yes' | 'no' }>(), [left, setLeft] = useState<{ id: string; then?: string }>()
  const both = [...mine, ...held], list = sift(mine, { ...sieve, long: show === 'long' }), others = sift(held, { ...sieve, long: show === 'long' }), wants = left && at === left.id ? left.then : at, asked = both.find((one) => one.id === wants), other = useOne('deed', wants && !asked ? wants : undefined)
  const open = asked ?? (wide ? list[0] ?? others[0] : undefined), turn = (id: string | undefined) => location.replace(to('yes', id))
  /** One is answered: the next in the queue opens beside it, or a phone goes back to the queue. */
  const leave = (id: string) => { const then = wide ? nextTo(list, id) : undefined; setLeft({ id, then }); turn(then); pane.current?.focus({ preventScroll: true }) }
  /** What asks without a deed does its own writing: it is answered once that is down, and a no of the book leaves it standing here. */
  const wrote = async (run: () => unknown) => { try { await run() } catch (why) { toast({ type: 'error', title: why instanceof Error ? why.message : String(why) }); return false } return (await box.settled()).state !== 'refused' }
  const yes = async (one: Item) => { if (one.yes?.opens) { one.yes.run(); return } if (one.deed) { if (sayYes(one.deed, undefined, true)) leave(one.id); return } if (!(await wrote(() => one.yes?.run()))) return; toast({ type: 'success', icon: <Moment name="approved" size={28} />, title: `${one.yes?.label}: ${one.words}` }); leave(one.id) }
  const no = async (one: Item, why?: string) => { if (one.deed) refuse(box, one.deed, why); else if (!(await wrote(() => (one.refuse ? one.refuse(why ?? '') : one.no?.run())))) return; toast({ type: 'info', icon: <Moment name="sent-back" size={28} />, title: `${t.noSaid}: ${one.words}` }); leave(one.id) }
  if (other) return <DeedPage key={other.id} deed={other} />
  if (wants && !asked) return <NotHere title={t.gone} back={['yes']} backLabel={t.title} />
  const detail = open ? <Detail key={open.id} item={open} now={now} onYes={() => void yes(open)} onNo={(why) => void no(open, why)} onShut={() => { if (open.deed) close(box, open.deed, w.gone); toast({ type: 'info', title: w.f_closed }); leave(open.id) }} /> : null
  if (!wide && open) return <div className="ws-sheet ws-yq"><Head title={t.title} /><section className="ws-yq-pane" ref={pane} tabIndex={-1} aria-label={open.words}>{detail}</section></div>
  const kinds = [...new Set(both.map((one) => one.of))], people = [...new Set(both.flatMap((one) => (one.by ? [one.by] : [])))], some = list.filter(mayTogether), on = list.filter((one) => picked.has(one.id)), many = (id: string, key: 'of' | 'by') => both.filter((one) => one[key] === id).length
  const tick = (id: string, yes: boolean) => setPicked((had) => { const next = new Set(had); if (yes) next.add(id); else next.delete(id); return next })
  // Whoever was picked stays in it, whatever others do meanwhile: what became of each is said then.
  const send = async (all: readonly Say[]) => { const fates = await answerMany(box, all, { asked: (id) => mine.some((one) => one.id === id), gone: w.gone }); setPicked(new Set()); setPicking(false); turn(undefined); return fates }
  const yesAll = async () => {
    const fates = [...(await send(on.map((item) => ({ item, say: 'yes' })))).values()], n = (...is: string[]) => fates.filter((one) => is.includes(one.is)).length, left = n('moved', 'stuck')
    toast({ type: left ? 'info' : 'success', title: [`${n('went', 'closed')} ${t.went}`, n('before') ? fill(w.first, { n: n('before') }) : '', left ? `${left} ${t.left}` : ''].filter(Boolean).join(', ') })
  }
  const line = (one: Item) => {
    const { n, of } = agoOf(one.at, now)
    return <li key={one.id} data-picked={picked.has(one.id) || undefined}>
      {picking ? <label className="ws-yq-tick" data-off={!mayTogether(one) || undefined}>{mayTogether(one) ? <input type="checkbox" checked={picked.has(one.id)} onChange={(event) => tick(one.id, event.target.checked)} aria-label={`${t.pick}: ${one.words}`} /> : null}</label> : null}
      <a href={to('yes', one.id)} title={one.title} aria-current={(wide && one.id === open?.id) || undefined} onClick={(event) => { if (wide && !event.metaKey && !event.ctrlKey) { event.preventDefault(); setLeft(undefined); turn(one.id) } }}>
        <AskFace id={one.id} href={one.href} by={one.by} /><b>{one.words}</b>{one.deed?.progress?.state === 'running' ? <strong className="ws-yq-prog" data-testid="deed-progress">{one.deed.progress.done}/{one.deed.progress.total}</strong> : one.sum ? <strong>{one.sum}</strong> : <i />}<span>{[one.line, one.who].filter(Boolean).join(' · ') || names(one.of)}</span><time dateTime={new Date(one.last ?? one.at).toISOString()} data-long={one.long || undefined}>{one.last !== undefined ? byWhen(one.last, now, lang) : n ? count(n, t[of]) : t.now}</time></a>
    </li>
  }
  return (
    <div className="ws-sheet ws-yq">
      {bar ? <HelpNote>{queueNote.note}</HelpNote> : null}
      <Head title={t.title} />
      {isOwner(boss) ? <LeftOut says={lock.held} /> : null}
      {mine.length || held.length ? <div className="ws-yq-tools" role="group" aria-label={t.show}>
        <SearchInput value={sieve.text} onValueChange={(text) => setSieve({ ...sieve, text })} label={t.find} placeholder={t.find} />
        <SegmentedControl label={t.show} value={show} onValueChange={(value) => setShow(value as Show)} options={([['all', mine.length], ['long', mine.filter((one) => one.long).length]] as [Show, number][]).map(([value, n]) => ({ value, label: t[value], accessory: <span className="ws-yq-n">{formatNumber(n)}</span> }))} />
        {kinds.length > 1 || people.length > 1 ? <FilterMenu label={t.filter} count={Number(!!sieve.of) + Number(!!sieve.by)} onClear={() => setSieve({ ...sieve, of: '', by: '' })}>
          {kinds.length > 1 ? <FilterGroup name={t.what} all={t.any} value={sieve.of} onValueChange={(of) => setSieve({ ...sieve, of })} options={kinds.map((id) => ({ value: id, label: names(id), count: many(id, 'of') }))} /> : null}
          {people.length > 1 ? <FilterGroup name={t.who} all={t.anyone} value={sieve.by} onValueChange={(by) => setSieve({ ...sieve, by })} options={people.map((id) => ({ value: id, label: box.one('person', id)?.name ?? '', count: many(id, 'by') }))} /> : null}
        </FilterMenu> : null}
        {some.length > 1 ? <Button variant="outline" className="ws-yq-many" aria-pressed={picking} aria-label={picking ? t.stop : t.many} onClick={() => { setPicking(!picking); setPicked(new Set()) }}><ListChecks aria-hidden="true" /><span>{picking ? t.stop : t.many}</span></Button> : null}
      </div> : null}
      {picking ? <div className="ws-yq-bar" data-on={on.length > 0 || undefined}><label><input type="checkbox" checked={some.length > 0 && some.every((one) => picked.has(one.id))} onChange={(event) => setPicked(new Set(event.target.checked ? some.map((one) => one.id) : []))} />{t.page}</label><b>{on.length} {t.chosen}</b><small>{t.noMoney}</small>
        <span><Button disabled={!on.length} onClick={() => void yesAll()}><Check aria-hidden="true" />{t.yesAll}</Button><Button type="button" variant="outline" disabled={!on.length} onClick={() => setSeveral({ items: on, start: 'no' })}><X aria-hidden="true" />{t.noAll}</Button></span></div> : null}
      <Drawer open={!!several} onClose={() => setSeveral(undefined)} title={fill(w.title, { n: several?.items.length ?? 0 })} closeLabel={w.close}>{several ? <Many items={several.items} start={several.start} onSend={send} onClose={() => setSeveral(undefined)} /> : null}</Drawer>
      <div className="ws-yq-split" data-two={(wide && !!open) || undefined}>
        <div>
          {mine.length && !sure ? <Missing /> : null}
          {list.length ? <ul className="ws-yq-list">{list.map(line)}</ul>
            : mine.length ? <StateNotice kind="no-results" title={t.nothing} action={<Button variant="outline" size="sm" onClick={() => { setSieve(ALL); setShow('all') }}>{t.clear}</Button>} />
              : !sure ? <Missing /> : <ListEnd small place="approvals" state={deeds.some(one => one.state === 'done' || one.state === 'no') ? 'done' : 'new'} line={t.none}
                action={owner && !gates.length ? <a href={to('yes', 'rules')}>{t.choose}</a> : <a href={to('yes', 'said')}>{t.said}</a>} />}
          {others.length ? <section className="ws-yq-others"><h2>{t.held}</h2><ul className="ws-yq-list">{others.map(line)}</ul></section> : null}
          <nav className="ws-yq-ways" aria-label={t.title}>{(canMeter ? (['said', 'meter', 'rules'] as const) : (['said', 'rules'] as const)).map((one) => <a key={one} href={to('yes', one)}><span>{t[one]}</span>{one === 'rules' && gates.length ? <b>{formatNumber(gates.length)}</b> : null}<ChevronRight aria-hidden="true" /></a>)}</nav>
        </div>
        {wide && open ? <section className="ws-yq-pane" ref={pane} tabIndex={-1} aria-label={open.words}>{detail}</section> : null}
      </div>
    </div>
  )
}

/** A no with its reason. */
function NoForm({ onSay, onBack }: { onSay: (why: string) => void; onBack?: () => void }) {
  const t = useT(), [why, setWhy] = useState('')
  return <form className="ws-yq-no" onSubmit={(event) => { event.preventDefault(); if (why.trim()) onSay(why.trim()) }}><textarea className="ws-box" rows={2} autoFocus aria-label={t.why} placeholder={t.why} value={why} onChange={(event) => setWhy(event.target.value)} />
    <div><Button type="submit" variant="destructive" disabled={!why.trim()}><X aria-hidden="true" />{t.send}</Button>{onBack ? <Button type="button" variant="ghost" onClick={onBack}>{t.back}</Button> : null}</div></form>
}

/** The one picked: what it is, what is in it, what a yes does, and the answer held at its foot. */
function Detail({ item, now, onYes, onNo, onShut }: { item: Item; now: number; onYes: () => void; onNo: (why?: string) => void; onShut: () => void }) {
  const box = useBox(), t = useT(), w = useMany(), { lang, currency } = useHouse(), [saying, setSaying] = useState(false), { deed } = item, inside = linesIn(box, item.id), does = item.held ? undefined : ifYes(box, item, lang), gone = !!deed && isGone(box, deed), shut = !!deed && isShut(box, deed), fresh = !shut && (!deed?.gates || isFresh(box, deed))
  const along = alongIn(deed?.changes ?? []), rest = deed ? deed.changes.filter((one) => one.of !== 'order' && one.of !== 'bill' && !along.has(one)) : [], big = !!deed && !!setsUp(deed.changes), home = deed ? (big ? to('agents', deed.id) : about(box, deed.changes[0]!).href) : item.href
  const why = deed?.why ?? (deed ? undoneWhy(deed.changes) : '')
  // Nobody says yes to a cost they cannot read: what the thing cost, and what it would cost.
  const costs = deed?.state === 'asks' && deed.gates?.includes(COST) ? swingsIn(box, deed.changes, deed.by) : []
  const facts: [string, ReactNode][] = [...(item.who ? [[t.asked, item.who] as [string, ReactNode]] : []), ...(inside ? aboutIt(inside.of, inside.thing, t, tillOf(box), !!inside.lines.bills) : []), ...(inside?.lines.back ? [[t.backWhy, inside.lines.back] as [string, ReactNode]] : []), ...(item.facts ?? []), ...(item.until !== undefined && inside?.of !== 'bill' ? [[t.until, when(item.until)] as [string, ReactNode]] : []), ...(deed?.gates?.length ? [[t.holds, <HeldBy key="held" deed={deed} />] as [string, ReactNode]] : [])]
  return <>
    <header><AskFace id={item.id} href={item.href} by={item.by} size={56} /><div><h2>{item.words}</h2><p>{deed || !item.line ? null : `${item.line} · `}<time dateTime={new Date(item.at).toISOString()}>{now - item.at < 86_400_000 * 365 ? `${when(item.at)}${/:/.test(when(item.at)) ? '' : ` ${clock(item.at)}`}` : when(item.at)}</time></p></div>{item.sum ? <strong>{item.sum}</strong> : null}</header>
    {why ? <blockquote>{why}</blockquote> : null}
    {facts.length ? <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl> : null}
    {inside ? <Sums lines={inside.lines} /> : null}
    {item.of === 'posts' || item.of === 'words' ? <Shown id={item.id} /> : null}
    {costs.length || (rest.length && !big) ? <div className="ws-yq-change"><h3>{t.change}</h3>{costs.length ? <div className="ws-yq-lines">{costs.map((one) => <p key={one.row}><span>{rowName(box, one.row)}</span><b>{minor(one.was, currency)} → {minor(one.now, currency)} ({one.now > one.was ? '+' : '−'}{formatNumber(Math.abs(Math.round((one.now - one.was) / one.was * 100)))}%)</b></p>)}</div> : null}{big ? null : <Changes changes={rest} />}</div> : null}
    {does ? <p className="ws-yq-if"><b>{t.if}</b> {does}</p> : null}
    {fresh ? null : <p className="ws-yq-moved">{gone ? w.goneLine : shut ? shutSays(item.held === 'own', lang) : t.moved}</p>}
    {item.held === 'own' && deed && !shut ? <p className="ws-yq-if">{takeSays(lang)}</p> : null}
    <footer>
      {deed ? <Yeses deed={deed} /> : null}
      {deed?.progress?.state === 'running' ? <div className="ws-yq-prog" role="status" aria-live="polite" data-testid="deed-progress"><b>{t.running} {deed.progress.done}/{deed.progress.total}</b></div>
        : item.held ? <div><WaitsFor who={deed ? deedWaits(box, deed) : []} size={28} />{item.held === 'own' && deed ? <Button variant="outline" onClick={() => letGo(box, deed)}><Undo2 aria-hidden="true" />{t.take}</Button> : null}</div>
        : gone && deed ? <div><Button onClick={onShut}>{w.shut}</Button></div>
        : saying ? <NoForm onSay={onNo} onBack={() => setSaying(false)} />
          : <div>{fresh ? <Button onClick={onYes}><Check aria-hidden="true" />{item.sum && [undefined, t.yes].includes(item.yes?.label) ? t.pay.replace('{sum}', item.sum) : item.yes?.label ?? t.yes}</Button> : null}{item.no || deed || item.refuse ? <Button variant="outline" onClick={() => { if (deed || item.refuse) setSaying(true); else onNo() }}><X aria-hidden="true" />{item.no?.label ?? t.no}</Button> : null}{home ? <a href={home}>{t.open}<ArrowUpRight aria-hidden="true" /></a> : null}</div>}
    </footer>
  </>
}
function aboutIt(of: 'order' | 'bill', thing: Order | Bill, t: ReturnType<typeof useT>, till: ReturnType<typeof tillOf>, several = false): [string, ReactNode][] {
  const out: [string, ReactNode][] = several ? [] : [[t.number, thing.number]]
  if (of === 'bill') { const bill = thing as Bill; return bill.due ? [...out, [t.due, dayWords(bill.due)]] : out }
  const order = thing as Order, { paid } = till.order(order)
  return [...out, ...(order.day ? [[t.day, [dayWords(order.day), order.time].filter(Boolean).join(' ')] as [string, ReactNode]] : []), ...(paid > 0 ? [[t.paid, minor(paid, order.currency, true)] as [string, ReactNode]] : []), ...(order.note ? [[t.note, order.note] as [string, ReactNode]] : [])]
}
function Sums({ lines: { bills, back, lines, off, tax, all, currency } }: { lines: Lines }) {
  const t = useT(), says = (cents: number) => minor(cents, currency, true)
  return <div className="ws-yq-lines"><h3>{bills ? t.suppliers : back !== undefined ? t.backLines : t.lines} ({lines.length})</h3><ul>{lines.map((one) => <li key={one.id}><span>{one.words}</span><span>{says(one.cents)}</span><small>{[bills ? '' : `${formatNumber(one.count)} × ${says(one.price)}`, one.note].filter(Boolean).join(' · ')}</small></li>)}</ul>
    {off ? <p><span>{t.off}</span><span>−{says(off)}</span></p> : null}{tax ? <p><span>{t.tax}</span><span>{says(tax)}</span></p> : null}<p data-all=""><span>{back !== undefined ? t.backSum : t.sum}</span><b>{says(all)}</b></p></div>
}
