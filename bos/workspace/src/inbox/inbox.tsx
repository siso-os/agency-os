// origin: siso build. Every customer who writes, whichever wire they came by: what waits for us first, the talk in the middle, who they
// are at the right. inbox/<talk>, inbox/<talk>/who, inbox/<talk>/phone, inbox/settings.
import { ListEnd } from '../base/work-ends.tsx'
import { useMemo, useState } from 'react'
import { Check, ChevronRight, MessageCircle, Moon, Phone, Radio, Search, Settings, ShieldAlert, Smartphone, SquarePen, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { ContactFace } from '../base/bust.tsx'
import { SwipeRow, useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import { newId, type Thread } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Pop, PickList } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { formatDate, daysTo, fold, go, to, when, words } from '../base/words.ts'
import { fill } from '../profit/say.ts'
import { writesTo } from '../hands/answer.ts'
import { useDraft } from '../talk/draft.ts'
import './inbox.css'
import './flow.css'
import { failedAsks } from './asks.ts'
import { ACTION_LABELS, LANE_LABELS, routeThread } from './agent-router.ts'
import { useFlow } from './use-flow.ts'
import { PhonePane } from './phone.tsx'
import { abroad, digits, samePhone, shown } from '../base/phones.ts'
import { todayFor } from '../calls/who.ts'
import { useHas } from '../modules.tsx'
import { InboxSettings } from './settings.tsx'
import { Talk, near } from './talk.tsx'
import { owed, owedSum, promised, type Owed } from './owe.ts'
import { unreadFor } from './heap.ts'
import { HEAPS, HOUR, heapOf, hoursOf, inHeap, isFresh, isOpen, turnsOf, writing, type Heap } from './threads.ts'
import { Ticks, WireMark } from './turns.tsx'
import { useWait, waitTone } from './wait.ts'
import { useKeys } from '../base/keys.ts'
import { Beside } from '../cover/beside.tsx'
import { WhoPane, peopleTables } from './who.tsx'
import { newCustomer } from '../wires/pretend.ts'
import { called } from '../base/called.ts'

const useT = words(
  { inbox: 'Customers', gone: 'This talk is not here', ring: 'to ring today', open: 'Waiting for us', unread: '{n} unread for you', wait: 'wait for an answer', waitsOne: 'waits for an answer', over: '{n} past the reply time ({p})', overOne: 'Longer than we promised ({p})', within: 'All within what we promised ({p})', more: 'and {n} more', waiting: 'Waiting for them', later: 'Later', done: 'Done', away: 'Not for us', find: 'Find words', clear: 'Clear', none: 'Nobody waits', nothing: 'Nothing with that in it', write: 'Write to a customer', number: 'With the country, +84 90 555 0100', name: 'Name', start: 'Begin', settings: 'Wires, answers and hours', draft: 'Not sent yet', you: 'You', wrong: 'That number needs its country, such as +84', someone: 'Somebody else', closed: 'Closed now', first: 'Every customer who writes, in one place', firstLine: 'WhatsApp, web chat and calls land here with who they are beside the talk.', try: 'Try it on a phone', connect: 'Connect WhatsApp', newname: 'New customer', min: 'min', h: 'h', asks: 'An agent has an answer', allLanes: 'All', needsStaff: 'Needs staff' },
  { inbox: 'Khách', gone: 'Không có cuộc trò chuyện này', ring: 'khách cần gọi hôm nay', open: 'Khách đang chờ mình', unread: 'Bạn chưa đọc {n} cuộc trò chuyện', wait: 'khách chờ trả lời', waitsOne: 'khách chờ trả lời', over: '{n} khách chờ lâu hơn mình hứa ({p})', overOne: 'Lâu hơn mình hứa ({p})', within: 'Đều trong thời gian mình hứa ({p})', more: 'và {n} câu nữa', waiting: 'Mình đang chờ khách', later: 'Để sau', done: 'Xong', away: 'Không phải khách', find: 'Tìm lời nhắn', clear: 'Xoá', none: 'Không ai phải chờ', nothing: 'Không có gì như vậy', write: 'Nhắn cho khách', number: 'Số điện thoại, 090 555 0100', name: 'Tên', start: 'Bắt đầu', settings: 'Kênh, câu trả lời và giờ làm', draft: 'Chưa gửi', you: 'Bạn', wrong: 'Số này cần mã quốc gia, ví dụ +84', someone: 'Người khác', closed: 'Đang ngoài giờ', first: 'Mọi khách nhắn tin, ở một nơi', firstLine: 'Tin nhắn WhatsApp, web và cuộc gọi đều về đây cùng thông tin của khách.', try: 'Thử trên điện thoại', connect: 'Kết nối WhatsApp', newname: 'Khách mới', min: 'ph', h: 'giờ', asks: 'Trợ lý đã có câu trả lời', allLanes: 'Tất cả', needsStaff: 'Cần nhân viên' },
)
/** How much of the promised time is used up. Once it is over the red time says so, and a full bar on every such row would say it again. */
const WaitLine = ({ share }: { share: number }) => share >= 1 ? null : <i className="ws-wait-line" aria-hidden="true"><s style={{ inlineSize: `${Math.max(3, Math.min(1, share) * 100)}%` }} data-wait={waitTone(share)} /></i>
/** What somebody wrote under an evening live: it is answered over there. */
function Comment({ one, now }: { one: Owed; now: number }) {
  const t = useT(), wait = useWait(), has = useHas(), live = one.live!
  const body = <>
    <span className="ws-on-wire"><ContactFace name={one.name} size={44} /><i className="ws-wire" data-wire="live" aria-hidden="true"><Radio /></i></span>
    <span className="ws-line-in"><span><b>{one.name}</b><time data-wait={waitTone(one.share)}>{wait.since(one.since!, now)}</time></span><span><small>{live.words}{live.more ? ` ${fill(t.more, { n: String(live.more) })}` : ''}</small></span><WaitLine share={one.share} /></span>
  </>
  return <li>{has('orders') ? <a href={to('orders', 'live', live.id, 'comments')}>{body}</a> : <div>{body}</div>}</li>
}
function Line({ thread, share, on, now, asked, draft, finish }: { finish?: () => void; thread: Thread; /** How far their patience is used up. */ share: number; on: boolean; now: number; asked: string; draft: boolean }) {
  const box = useBox(), t = useT(), people = usePeople(), turns = turnsOf(useAll('turn'), thread.id).filter((one) => one.way !== 'note'), hit = asked ? turns.findLast((one) => fold(one.words).includes(asked)) : undefined, last = hit ?? turns.at(-1), heap = heapOf(thread, now), kept = useDraft(`${box.me}/customer/${thread.id}`), half = on || asked ? '' : kept.words.trim(), by = people.get(last?.by ?? ''), busy = writing(thread, box.me, now)
  const house = useHouse(), vi = house.lang === 'vi', byWhom = people.get(thread.putAsideBy ?? '')?.name
  const aside = heap === 'later' && byWhom ? (vi ? byWhom + ' đã để sau' : 'Put aside by ' + byWhom) : ''
  const back = heap !== 'open' ? '' : thread.returnedByReply ? (vi ? 'Khách đã trả lời' : 'Customer replied') : thread.state === 'later' ? (vi ? 'Đã đến giờ' : 'Back as scheduled') : ''
  const wait = useWait(), said = wait.said(last)
  const route = useMemo(() => (heap === 'open' && turns.some((one) => one.way === 'in' && one.words.trim()) ? routeThread(turns) : null), [heap, turns])
  const lang = vi ? 'vi' : 'en'
  return (
    <li><SwipeRow label={thread.who.name} action={t.done} readOnly={!finish || !!box.still} commitOnPull atHand icon={<Check aria-hidden="true" />} onAction={() => finish?.()}>
      <a href={to('inbox', thread.id)} aria-current={on ? 'page' : undefined} data-fresh={(isFresh(thread, box.me) && heap === 'open') || undefined}>
      <span className="ws-on-wire"><ContactFace name={thread.who.name} src={thread.who.photo} size={44} /><WireMark wire={thread.wire} /></span>
      <span className="ws-line-in">
        <span><b>{thread.who.name}</b><time data-wait={heap === 'open' ? waitTone(share) : undefined}>{heap === 'open' && thread.since ? wait.since(thread.since, now) : heap === 'later' ? formatDate(thread.until!, house.lang, { timeZone: house.zone || undefined, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : when(thread.at)}</time></span>
        <span><small>{half ? <><em>{t.draft}: </em>{half}</> : last?.way === 'out' ? last.by === box.me ? `${t.you}: ` : by ? `${called(by, box.one('house', 'house')?.lang)}: ` : '' : ''}{half ? null : hit ? near(said, asked) : said}</small>{last?.state === 'failed' ? <Ticks state="failed" /> : null}{busy.length ? <Who person={people.get(busy[0]!)} size={20} className="ws-busy" /> : draft ? <i className="ws-has-draft" title={t.asks} aria-label={t.asks} role="img" /> : null}{thread.whose ? <Who person={people.get(thread.whose)} size={20} /> : null}</span>
        {route && (route.requiresHuman || route.lane !== 'general_faq') ? <small className="ws-line-route" data-escalate={route.requiresHuman || undefined}>{route.requiresHuman ? <ShieldAlert aria-hidden="true" /> : null}{LANE_LABELS[route.lane][lang]}{route.requiresHuman ? ` · ${ACTION_LABELS[route.suggestedAction][lang]}` : ''}</small> : null}
        {aside || back ? <small className="ws-resumed">{aside || back}</small> : null}
        {heap === 'open' && thread.since ? <WaitLine share={share} /> : null}
      </span>
    </a></SwipeRow></li>
  )
}
/** How many wait, and how many of them longer than we said they would. Where accounts promise their own time, no single one is named. */
function Figure({ all, now, unread }: { all: Owed[]; now: number; unread: number }) {
  const t = useT(), house = useHouse(), { n, long: late } = owedSum(all), soon = promised(hoursOf(house)), p = `${soon.n} ${t[soon.of]}`, own = all.some((one) => one.thread?.desk), say = (words: string) => fill(own ? words.replace(' ({p})', '') : words, { n: String(late), p })
  if (!n) return <ListEnd small place="inbox" state="done" line={t.none} action={<a href={to('inbox', 'new')}>{t.write}</a>} />
  return <><h2><b>{n}</b><span>{n === 1 ? t.waitsOne : t.wait}</span>{isOpen(house, now) ? null : <i title={t.closed}><Moon role="img" aria-label={t.closed} /></i>}</h2><p data-late={late || undefined}>{say(late ? (n === 1 ? t.overOne : t.over) : t.within)}{unread ? <> · {fill(t.unread, { n: String(unread) })}</> : null}</p></>
}
/** Not everybody writes: whom to ring today, and why, is a page of its own. */
function RingToday() {
  const box = useBox(), t = useT(), has = useHas(), rows = useAll('row'), bills = useAll('bill'), calls = useAll('call'), threads = useAll('thread'), { next } = useMemo(() => todayFor(box), [box, rows, bills, calls, threads])
  return has('calls') && next.length ? <a className="ws-inbox-ring" href={to('calls')}><span><Phone aria-hidden="true" /></span><b>{next.length} {t.ring}</b><small>{next.slice(0, 3).map((one) => one.name).join(', ')}</small><ChevronRight aria-hidden="true" /></a> : null
}
/** Somebody we write to first: one we know, or a number. */
function WriteTo({ now, empty }: { now?: boolean; empty?: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), tables = peopleTables(useAll('table')), rows = useAll('row'), [fresh, setFresh] = useState(false), [open, setOpen] = useState(!!now)
  const begin = (name: string, number: string, row?: string) => {
    const home = { VND: '84', GBP: '44', USD: '1', JPY: '81', INR: '91', AUD: '61', SGD: '65', THB: '66' }[house.currency] ?? '', phone = abroad(number, home)
    if (phone.length < 8 || phone.startsWith('0')) return toast({ type: 'error', title: t.wrong })
    const had = box.all('thread').find((one) => one.wire === 'whatsapp' && one.who.phone && samePhone(one.who.phone, phone))
    const thread = had ?? box.put('thread', { id: newId(), wire: 'whatsapp', who: { name: name || shown(phone), phone }, state: 'waiting', whose: box.me, read: { [box.me]: Date.now() }, at: Date.now(), made: Date.now(), ...(row ? { row } : {}) })
    setOpen(false); go('inbox', thread.id)
  }
  const known = tables.flatMap((table) => { const phone = table.fields.find((one) => one.type === 'phone'), person = table.fields.find((one) => one.type === 'text' && one !== table.fields[0]); return phone ? rows.filter((row) => row.table === table.id && !row.bin && digits(String(row.values[phone.id] ?? ''))).map((row) => ({ id: row.id, label: String((person && row.values[person.id]) || rowName(box, row.id)), line: rowName(box, row.id), phone: String(row.values[phone.id]), mark: <Glyph icon={table.icon} size={16} /> })) : [] })
  return (
    <Pop label={t.write} align="end" open={open} onOpen={(on) => { setOpen(on); setFresh(!known.length); if (!on && now) go('inbox') }} trigger={<Do icon={empty ? <MessageCircle aria-hidden="true" /> : <SquarePen aria-hidden="true" />} label={t.write} data-quiet="" />}>
      {fresh ? <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); begin(String(form.get('name') ?? '').trim(), String(form.get('phone') ?? '')) }}><input autoFocus name="phone" type="tel" inputMode="tel" autoComplete="off" required className="ws-box" placeholder={t.number} aria-label={t.number} /><input name="name" autoComplete="off" className="ws-box" placeholder={t.name} aria-label={t.name} /><footer><Button size="sm" type="submit">{t.start}</Button></footer></form>
        : <><PickList label={t.write} items={known} onPick={(id) => { const one = known.find((each) => each.id === id)!; begin(one.label, one.phone, id) }} /><button type="button" className="ws-quiet" onClick={() => setFresh(true)}><MessageCircle aria-hidden="true" />{t.someone}</button></>}
    </Pop>
  )
}
export default function InboxPage({ path: [id, part, stand] }: { path: string[] }) {
  const box = useBox(), t = useT(), house = useHouse(), now = useNow(20_000), all = useAll('thread'), turns = useAll('turn'), deeds = useAll('deed'), lives = useAll('evening'), [asked, setAsked] = useState(''), [onlyEscalated, setOnlyEscalated] = useState(false), said = fold(asked).trim(), [wide, setWide] = useState<Partial<Record<Heap | 'away', boolean>>>({})
  const flow = useFlow(id, now), pending = flow.status?.sending
  const escalatedIds = useMemo(() => new Set(all.filter((one) => !one.unwanted && heapOf(one, now) === 'open' && routeThread(turnsOf(turns, one.id)).requiresHuman).map((one) => one.id)), [all, turns, now])
  const holds = useMemo(() => said ? new Set(turns.filter(one => fold(one.words).includes(said)).map(one => one.thread)) : null, [turns, said])
  const matched = useMemo(() => all.filter((one) => (!holds || holds.has(one.id) || fold(`${one.who.name} ${one.who.phone ?? ''} ${one.who.handle ?? ''}`).includes(said)) && (!onlyEscalated || escalatedIds.has(one.id))), [all, holds, said, onlyEscalated, escalatedIds])
  const notices = useAll('notice')
  const reminders = useMemo(() => {
    const visible = new Set(matched.map(one => one.id))
    return notices.filter(one => one.followUp && one.to === box.me && one.on?.of === 'thread' && visible.has(one.on.id) && one.remindAt && one.remindAt <= now)
  }, [notices, matched, box.me, now])
  const failures = useMemo(() => {
    const visible = new Set(matched.map(one => one.id))
    return failedAsks(box, house.lang).filter(one => visible.has(one.threadId))
  }, [box, house.lang, matched, turns, box.me])
  const some = useMemo(() => {
    const failed = new Set(failures.map(one => one.threadId))
    return matched.filter(one => one.id !== pending && !(one.state === 'waiting' && failed.has(one.id)))
  }, [failures, matched, pending])
  const waiting = useMemo(() => owed(box, now, some).filter((one) => !one.live || !said || fold(`${one.name} ${one.live.words}`).includes(said)), [box, now, some, said, lives, house]), heaps = [...HEAPS.map((heap) => ({ heap, list: inHeap(some.filter((one) => !one.unwanted), heap, now) })), { heap: 'away' as const, list: inHeap(some.filter((one) => one.unwanted), 'done', now) }], order = heaps.flatMap((one) => one.list), first = flow.stopped ? undefined : order[0], thread = all.find((one) => one.id === id) ?? first, drafts = new Set(deeds.filter((one) => one.state === 'asks').map(writesTo)), side = part === 'phone' ? 'phone' : 'who'
  const queueFor = (one: Thread) => one.unwanted ? heaps.at(-1)!.list : heapOf(one, now) === 'open' ? waiting.flatMap(row => row.thread ? [row.thread] : []) : heaps.find(group => group.heap === heapOf(one, now))!.list
  const move = (step: number) => (event: KeyboardEvent) => { if (thread && !event.isComposing) flow.step(thread, queueFor(thread), step) }
  useKeys({ j: move(1), k: move(-1), ArrowDown: move(1), ArrowUp: move(-1) })
  if (id === 'settings') return <InboxSettings />
  if (id && id !== 'new' && !all.some((one) => one.id === id)) return <NotHere title={t.gone} back={['inbox']} backLabel={t.inbox} />
  if (!all.length) return <div className="ws-inbox-empty"><Nothing scene="sorting-letters" title={t.first} line={t.firstLine}><button type="button" className="ws-do" onClick={() => go('inbox', newCustomer(box, t.newname).id, 'phone')}><Smartphone aria-hidden="true" />{t.try}</button><a className="ws-do" data-quiet="" href={to('inbox', 'settings')}><MessageCircle aria-hidden="true" />{t.connect}</a><WriteTo empty /></Nothing></div>
  return (
    <div className="ws-inbox" data-stop={(!thread && flow.stopped) || undefined} data-at={!id || id === 'new' || !thread ? 'list' : part === 'who' ? 'who' : part === 'phone' ? 'phone' : 'talk'} data-side={part === 'who' || part === 'phone' ? part : undefined}>
      <nav className="ws-inbox-list" onClick={event => { if ((event.target as Element).closest('a')) flow.reset() }} aria-label={t.inbox}>
        <div className="ws-inbox-find"><label><Search aria-hidden="true" /><input type="search" value={asked} placeholder={t.find} aria-label={t.find} onChange={(event) => { flow.reset(); setAsked(event.target.value) }} onKeyDown={(event) => { if (event.key === 'Escape') { flow.reset(); setAsked(''); event.currentTarget.blur() } }} />{asked ? <button type="button" aria-label={t.clear} onClick={() => { flow.reset(); setAsked('') }}><X aria-hidden="true" /></button> : null}</label><a href={to('inbox', 'settings')} aria-label={t.settings} title={t.settings}><Settings aria-hidden="true" /></a><WriteTo key={String(id === 'new')} now={id === 'new'} /></div>
        {escalatedIds.size > 0 ? (
          <div className="ws-route-filter">
            <button type="button" aria-pressed={!onlyEscalated} onClick={() => { flow.reset(); setOnlyEscalated(false) }}>{t.allLanes}</button>
            <button type="button" aria-pressed={onlyEscalated} data-escalate="" onClick={() => { flow.reset(); setOnlyEscalated((v) => !v) }}><ShieldAlert aria-hidden="true" />{t.needsStaff} ({escalatedIds.size})</button>
          </div>
        ) : null}
        {reminders.length ? <section className="ws-delivery ws-reminders">
          <h2>{house.lang === 'vi' ? 'Lời nhắc của tôi' : 'My reminders'}</h2>
          {reminders.map(one => <a key={one.id} href={to('inbox', one.on!.id)} onClick={() => {
            if (!box.still && box.one('notice', one.id) === one) box.quietly(() => box.patch('notice', one.id, { read: true, remindAt: undefined }))
          }}>{one.words}</a>)}
        </section> : null}
        {failures.length ? <section className="ws-delivery" aria-live="polite">
          <h2>{flow.t.needs}</h2>
          {failures.map(one => <a key={one.id} href={one.href}><b>{one.title}</b><span>{one.line}</span></a>)}
        </section> : null}
        {heaps.map(({ heap, list }) => {
          const folds = (heap === 'done' || heap === 'away') && !said, shut = folds && !wide[heap]
          if (heap === 'open') return (said || failures.length) && !waiting.length ? null : <section key={heap} data-heap={heap}><Figure all={waiting} now={now} unread={unreadFor(some, box.me)} />{waiting.length ? <ul>{waiting.map((one) => (one.thread ? <Line key={one.id} thread={one.thread} finish={() => flow.move(one.thread!, queueFor(one.thread!), undefined, one.id === thread?.id)} share={one.share} on={one.id === thread?.id} now={now} asked={said} draft={drafts.has(one.id)} /> : <Comment key={one.id} one={one} now={now} />))}</ul> : null}{said ? null : <RingToday />}</section>
          if (!list.length) return null
          return <section key={heap} data-heap={heap}><h2>{folds ? <button type="button" aria-expanded={!shut} onClick={() => setWide({ ...wide, [heap]: shut })}>{t[heap]}<ChevronRight aria-hidden="true" /></button> : t[heap]}<b>{list.length || ''}</b></h2>
            {shut ? null : <ul>{list.map((one) => <Line key={one.id} thread={one} share={0} on={one.id === thread?.id} now={now} asked={said} draft={drafts.has(one.id)} />)}</ul>}</section>
        })}
        {said && !order.length && !waiting.length && !failures.length ? <ListEnd small place="inbox" state="miss" line={t.nothing} action={<button type="button" onClick={() => setAsked('')}>{t.clear}</button>} /> : null}
      </nav>
      {thread ? <><Talk key={`${thread.id} ${stand ?? ''}`} thread={thread} open={!!id && id !== 'new'} side={side} at={part === 'at' ? stand : undefined} onMove={plan => flow.move(thread, queueFor(thread), plan?.until, true, plan?.mine)} onSend={flow.send(thread, queueFor(thread))} onJudge={() => flow.judge(thread, queueFor(thread))} pending={pending === thread.id} />{side === 'phone' ? <PhonePane key={thread.id} thread={thread} /> : thread.desk && box.one('desk', thread.desk) ? <Beside key={thread.id} thread={thread} /> : <WhoPane key={thread.id} thread={thread} />}</> : null}
      <div className="ws-inbox-flow" ref={flow.bar} role="status" aria-live="polite">{flow.status?.text}
        {flow.status?.undo ? <button type="button" data-undo="" onClick={flow.status.undo}>{flow.t.undo}</button> : null}
        {flow.status?.review ? <a href={to('inbox', flow.status.review)}>{flow.t.review}</a> : null}
      </div>
    </div>
  )
}
