// origin: siso build. One talk: what was said by day, the notes between us in another colour, and an agent's answer standing in its place,
// not sent yet.
import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUp, Bot, Check, CircleSlash, Clock, CornerUpLeft, Ellipsis, Hand, PencilLine, SendHorizontal, ShoppingBag, Smartphone, UserPlus, X, Zap } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { ContactFace } from '../base/bust.tsx'
import { useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { putAway } from '../care/acts.ts'
import { Away } from '../care/away.tsx'
import type { Deed, Person, Thread, Turn } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { ChooseLater } from './choose-later.tsx'
import type { Plan } from './later.ts'
import { dayStart, daysTo, fold, go, to, when, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { useMayOrder } from '../order-rules/door.ts'
import { agree, deedWaits, mayAnswer, refuse, writesTo } from '../hands/answer.ts'
import { WaitsFor } from '../people/who.tsx'
import { MessageTasks, rich } from '../talk/said.tsx'
import { keepDraft } from '../talk/draft.ts'
import { useFeed } from '../talk/use-room.ts'
import { BriefOf, GiveTo } from './give.tsx'
import { shown } from '../base/phones.ts'
import { TheirClock } from './there.tsx'
import { HOUR, WINDOW, freeUntil, heapOf, startOf, turnsOf, writing } from './threads.ts'
import { Bubble, WireMark } from './turns.tsx'
import { usePhone } from '../base/turn.ts'
import { useKeys } from '../base/keys.ts'
import { toLine, useRead } from './use-inbox.ts'
import { plays } from '../wires/pretend.ts'
import { ThreadCase } from '../flow/from-thread.tsx'
import type { QueueSend } from './use-flow.ts'
import { Recover } from './recover.tsx'
import { mayPutAway } from './unwanted.ts'
import { FirstTime, SentAway, useAwayWords } from './unwanted.tsx'
import { Answer } from './write.tsx'

const useT = words(
  { back: 'Customers', more: 'More actions', done: 'Done', open: 'Open again', later: 'Later', whose: 'Who answers', nobody: 'Nobody yet', who: 'Who they are', phone: 'Their phone', order: 'Make an order from this chat', send: 'Send', change: 'Change', no: 'No', draft: 'not sent yet', moved: 'More than 24 hours since they wrote. Send a ready message.', again: 'Send again', answer: 'Answer this', newest: 'To the newest', left: 'to answer freely', hour: 'In an hour', evening: 'This evening', tomorrow: 'Tomorrow', monday: 'Monday', whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram', email: 'Email', web: 'Our website', pretend: 'The drawn phone', writes: 'is writing', stop: 'Asked us not to write first', gave: 'gave you', from: 'drafted by', first: 'Nothing said yet', none: 'Nobody' },
  { back: 'Khách', more: 'Thao tác khác', done: 'Xong', open: 'Mở lại', later: 'Để sau', whose: 'Ai trả lời', nobody: 'Chưa có ai', who: 'Khách là ai', phone: 'Điện thoại của khách', order: 'Tạo đơn từ chat này', send: 'Gửi', change: 'Sửa', no: 'Không', draft: 'chưa gửi', moved: 'Đã quá 24 giờ từ khi khách nhắn. Hãy gửi tin mẫu.', again: 'Gửi lại', answer: 'Trả lời tin này', newest: 'Về tin mới nhất', left: 'để trả lời tự do', hour: 'Một giờ nữa', evening: 'Tối nay', tomorrow: 'Ngày mai', monday: 'Thứ Hai', whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram', email: 'Email', web: 'Trang web', pretend: 'Điện thoại vẽ', writes: 'đang viết', stop: 'Khách không muốn được nhắn trước', gave: 'giao cho bạn', from: 'nháp của', first: 'Chưa có gì', none: 'Không ai' },
)
/** What is left of the day in which we may write in our own words, as a ring. */
function Ring({ thread, now }: { thread: Thread; now: number }) {
  const t = useT(), until = freeUntil(thread), left = until - now, part = Math.max(0, Math.min(1, left / WINDOW)), hours = Math.floor(left / HOUR)
  if (thread.wire === 'web' || thread.wire === 'email' || left <= 0) return null
  return <span className="ws-day-left" data-low={left < 3 * HOUR || undefined} title={`${hours ? `${hours} h` : `${Math.ceil(left / 60_000)} min`} ${t.left}`}><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" /><circle cx="10" cy="10" r="8" pathLength="100" strokeDasharray={`${part * 100} 100`} /></svg>{hours ? `${hours} h` : `${Math.ceil(left / 60_000)} min`}</span>
}
export function Talk({ thread, side, open, at, onMove, onSend, onJudge, pending }: { thread: Thread; open: boolean; side: 'who' | 'phone'; /** Stands at this turn. */ at?: string; onMove: (plan?: Plan) => void; onSend: QueueSend; /** Not for us, or back among the customers. */ onJudge: () => void; pending: boolean }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), house = useHouse(), now = useNow(15_000), turns = turnsOf(useAll('turn'), thread.id), all = [...people.values()], pane = useRef<HTMLDivElement>(null)
  const drafts = useAll('deed').filter((one) => one.state === 'asks' && writesTo(one) === thread.id), last = turns.at(-1), { end, toEnd } = useFeed(pane, `${last?.id ?? ''}${drafts.length}`, last?.by === box.me, at)
  const [edit, setEdit] = useState<Deed | null>(null), [under, setUnder] = useState<Turn | null>(null), [putOff, setPutOff] = useState(false), heap = heapOf(thread, now), owner = people.get(thread.whose ?? ''), others = writing(thread, box.me).map((id) => people.get(id)).filter((one): one is Person => !!one), fresh = thread.read[box.me] ?? 0, mine = isFinite(fresh) ? startOf(turns, fresh)?.id : undefined
  const [repair, setRepair] = useState<Turn | null>(null)
  const [mark] = useState(drafts.length ? undefined : mine), cases = useAll('incident')
  useRead(thread, open)
  const no = useAwayWords()
  const later = (plan: Plan) => { setPutOff(false); if (!pending) onMove(plan) }, end_ = () => { if (!pending) onMove() }, line = () => document.getElementById('ws-answer')
  const aside = () => { keepDraft(`${box.me}/customer/${thread.id}`, { words: '', names: {}, note: true }); toLine() }
  useKeys({ '!': event => { if (!event.repeat && !pending && mayPutAway(thread) && pane.current?.checkVisibility?.()) onJudge() }, e: event => { if (!event.repeat && !event.isComposing && !thread.unwanted && pane.current?.checkVisibility?.()) end_() }, h: event => { if (!event.isComposing && !pending && !thread.unwanted && pane.current?.checkVisibility?.()) setPutOff(true) }, r: () => line()?.focus(), n: aside })
  const phone = usePhone(), has = useHas(), mayOrder = useMayOrder(), say = (deed: Deed) => onSend(() => {
    if (box.one('deed', deed.id) !== deed || agree(box, deed) === 'moved') { toast({ title: t.moved }); return false }
    return true
  }, () => {})
  const away = useMemo(() => putAway(box, thread.id), [box, thread.id, cases])
  const extras = <>
    {has('orders') && mayOrder ? <a className="ws-tool" href={to('orders', 'chat', thread.id)} aria-label={t.order} data-tip={t.order}><ShoppingBag aria-hidden="true" />{phone && t.order}</a> : null}
    <ThreadCase labelled={phone} threadId={thread.id} title={thread.subject || thread.who.name} />
    {plays(box, thread) ? <a className="ws-tool" data-on={side === 'phone' || undefined} href={to('inbox', thread.id, side === 'phone' ? undefined : 'phone')} aria-label={t.phone} data-tip={t.phone}><Smartphone aria-hidden="true" />{phone && t.phone}</a> : null}
  </>
  return (
    <section className="ws-inbox-talk" aria-label={thread.who.name}>
      <header>
        <a data-up="" className="ws-inbox-back" href={to('inbox')} aria-label={t.back}><ArrowLeft aria-hidden="true" /></a>
        {phone ? <a className="ws-origin" href={to('inbox', thread.id, 'who')} aria-label={t.who + ' · ' + t[thread.wire]}><WireMark wire={thread.wire} /><span>{t[thread.wire]}</span></a> :
        <a className="ws-inbox-name" data-tip={t.who} href={to('inbox', thread.id, 'who')}><span className="ws-on-wire"><ContactFace name={thread.who.name} src={thread.who.photo} size={42} /><WireMark wire={thread.wire} /></span><span><h1>{thread.who.name}</h1><small>{t[thread.wire]}{thread.who.phone ? <span>{shown(thread.who.phone)}</span> : null}</small></span></a>}
        <Ring thread={thread} now={now} />
        <Pop label={t.whose} align="end" trigger={<button type="button" className="ws-whose" aria-label={`${t.whose}: ${owner?.name ?? t.nobody}`} data-tip={t.whose + ' · ' + (owner?.name ?? t.nobody)}>{owner ? <Who person={owner} size={30} /> : <UserPlus aria-hidden="true" />}</button>}>{(close) => <GiveTo label={t.whose} thread={thread} onDone={close} />}</Pop>
        {thread.unwanted ? null : <>
          <Pop quietFocus label={t.later} align="end" className="ws-put-off-pop" open={putOff} onOpen={setPutOff} trigger={<button type="button" className="ws-tool" disabled={pending} aria-label={t.later} data-tip={t.later} aria-keyshortcuts="H" data-on={heap === 'later' || undefined}><Clock aria-hidden="true" />{phone && t.later}</button>}><ChooseLater choose={later} /></Pop>
          <button type="button" className="ws-tool" disabled={pending} aria-label={heap === 'done' ? t.open : t.done} data-tip={heap === 'done' ? t.open : t.done} aria-keyshortcuts="E" data-on={heap === 'done' || undefined} onClick={end_}><Check aria-hidden="true" />{phone && (heap === 'done' ? t.open : t.done)}</button>
        </>}
        {phone ? <Pop label={t.more} align="end" className="ws-chat-more" trigger={<button className="ws-tool" type="button" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}>
          <a className="ws-tool" href={to('inbox', thread.id, 'who')}><UserPlus aria-hidden="true" />{t.who}</a>
          {extras}
          {mayPutAway(thread) ? <button type="button" className="ws-tool" onClick={onJudge}><CircleSlash aria-hidden="true" />{no.no}</button> : null}
        </Pop> : extras}
      </header>
      <TheirClock thread={thread} />
      <div className="ws-inbox-feed" ref={pane} tabIndex={0} role="log" aria-label={thread.who.name}>
        <ol>
          {turns.length || drafts.length ? null : <li className="ws-none">{t.first}</li>}
          {turns.map((one, n) => {
            const before = turns[n - 1], after = turns[n + 1], day = !before || dayStart(before.at) !== dayStart(one.at), near = (other: Turn | undefined) => !!other && other.way === one.way && other.by === one.by && Math.abs(other.at - one.at) < 10 * 60_000 && dayStart(other.at) === dayStart(one.at), first = !near(before), by = people.get(one.by), draft = people.get(one.draft ?? ''), rule = one.via && box.one('rule', one.via)
            return (
              <li key={one.id} id={`m-${one.id}`} data-way={one.way} data-fresh={one.id === mark || undefined}>
                {day ? <h2><span>{daysTo(one.at) === 0 ? new Intl.RelativeTimeFormat(house.lang, { numeric: 'auto' }).format(0, 'day').replace(/^./, (letter) => letter.toUpperCase()) : when(one.at).replace(/^./, (letter) => letter.toUpperCase())}</span></h2> : null}
                {first && one.way !== 'in' && (by?.id !== box.me || one.way === 'note' || draft || rule) ? <p className="ws-by"><Who person={by} size={20} />{by?.name}{draft ? <span>{t.from} {draft.name}</span> : null}{rule ? <Zap aria-hidden="true" /> : null}</p> : null}
                <div><Away on={away.has(one.id)}><Bubble turn={one} side={one.way === 'in' ? 'theirs' : one.way === 'out' ? 'mine' : 'note'} first={first} last={!near(after)} state={one.way === 'out' ? one.state : undefined} answers={one.to ? answered(turns, one.to) : undefined} says={one.brief ? <BriefOf brief={one.brief} /> : one.way === 'note' ? rich(one.words, all) : undefined}>{one.state === 'failed' ? <Recover key={one.tries} thread={thread} turn={one} change={() => { setEdit(null); setRepair(one); toLine() }} /> : null}</Bubble></Away>
                  {one.way === 'in' && !away.has(one.id) ? <MessageTasks link={{ of: 'turn', id: one.id }} /> : null}
                  {one.way === 'in' && one.from ? <button type="button" className="ws-under" aria-label={t.answer} title={t.answer} onClick={() => { setUnder(one); line()?.focus() }}><CornerUpLeft aria-hidden="true" /></button> : null}</div>
              </li>
            )
          })}
          {drafts.map((deed) => { const by = people.get(deed.by), turn = deed.changes.find((one) => one.of === 'turn')!.now as Turn, may = mayAnswer(box, box.me, deed); return edit?.id === deed.id ? null : (
            <li key={deed.id} data-way="draft">
              <p className="ws-by"><Who person={by} size={20} />{by?.name}<span>{t.draft}</span></p>
              <div className="ws-draft"><p>{turn.words}</p>{deed.why ? <small><Bot aria-hidden="true" />{deed.why}</small> : null}
                {may ? <footer><Button size="sm" onClick={() => say(deed)}><SendHorizontal aria-hidden="true" />{t.send}</Button>{turn.ready ? null : <Button size="sm" variant="outline" onClick={() => { setRepair(null); setEdit(deed); toLine() }}><PencilLine aria-hidden="true" />{t.change}</Button>}<Button size="sm" variant="ghost" onClick={() => refuse(box, deed)}><X aria-hidden="true" />{t.no}</Button></footer> : <footer><WaitsFor who={deedWaits(box, deed)} /></footer>}</div>
            </li>) })}
        </ol>
      </div>
      {end ? null : <button type="button" className="ws-inbox-newest" aria-label={t.newest} onClick={toEnd}><ArrowUp aria-hidden="true" style={{ rotate: '180deg' }} /></button>}
      <div className="ws-inbox-foot">
        {others.length ? <p className="ws-writes">{others.map((one) => <Who key={one.id} person={one} size={20} />)}<span>{others.map((one) => called(one)).join(', ')} {t.writes}</span><i aria-hidden="true" /></p> : thread.stop ? <p className="ws-writes"><Hand aria-hidden="true" /><span>{t.stop}</span></p> : null}
        {pending ? null : thread.unwanted ? <SentAway thread={thread} by={people.get(thread.unwanted.by)} onBack={onJudge} /> : <><FirstTime thread={thread} turns={turns} onAway={onJudge} /><Answer repair={repair} cancelRepair={() => setRepair(null)} onSend={onSend} thread={thread} turns={turns} edit={edit} to={under} onEdit={(deed) => { setEdit(deed); if (!deed) toEnd() }} onUnder={setUnder} /></>}
      </div>
    </section>
  )
}
const answered = (turns: Turn[], id: string) => { const one = turns.find((each) => each.id === id); return one ? one.words || one.place?.name || '…' : undefined }
/** A few words with what was looked for in them. */
export const near = (text: string, asked: string) => { const at = fold(text).indexOf(asked); return at > 40 ? `…${text.slice(at - 24)}` : text }
export const openThread = (id: string) => go('inbox', id)
