// origin: siso build. A room's messages and the line you write on. The same piece is the talk page, the thread beside it and the
// panel beside any other page.
import { FindRoom, type Place } from './find-room.tsx'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown } from 'lucide-react'
import { Button, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import type { Message, Room } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { count, dayStart, daysTo, words } from '../base/words.ts'
import { Writing } from '../live/marks.tsx'
import { Talked } from '../voice/bits.tsx'
import { Waiting } from './later.tsx'
import { insideOf } from './rooms.ts'
import { draftAt, keepDraft, currentDraft } from './draft.ts'
import { Said } from './said.tsx'
import { useFeed, useReadUpTo } from './use-room.ts'
import { Write } from './write.tsx'
import './talk.css'

const useT = words({ join: 'Come in', outside: 'You are reading along.', fresh: 'New', quiet: 'Nothing said yet', first: 'Say the first thing.', today: 'Today', down: 'To the newest', more: 'new message|new messages' }, { join: 'Vào phòng', outside: 'Bạn đang đọc từ bên ngoài.', fresh: 'Mới', quiet: 'Chưa có tin nhắn', first: 'Hãy mở lời.', today: 'Hôm nay', down: 'Xuống tin mới nhất', more: 'tin mới' })

export function Talk({ room, under, at, onThread, finding }: { finding?:()=>void; room: Room; /** The message whose answers these are. */ under?: string; /** The message to go to. */ at?: string; onThread?: (id: string) => void }) {
  const box = useBox(), t = useT(), all = useAll('message'), pane = useRef<HTMLDivElement>(null), [edit, setEdit] = useState<Message | null>(null), [mark, setMark] = useState(() => room.read[box.me] ?? 0), [held, setHeld] = useState(false)
  const [place,select] = useState<Place>()
  useLayoutEffect(()=>{
    if (!place) return
    const node = pane.current?.querySelector<HTMLElement>('#m-'+CSS.escape(place.id))
    const photo = place.photo && node?.querySelector<HTMLElement>('[data-photo="'+CSS.escape(place.photo)+'"]')
    const target = photo || node
    target?.scrollIntoView({block:'center'})
    if (photo) {
      photo.setAttribute('data-found','')
      return ()=>photo.removeAttribute('data-found')
    }
  },[place])
  const { shown, answers } = useMemo(() => { const mine = all.filter((one) => one.room === room.id).sort((a, z) => a.at - z.at), answers = new Map<string, Message[]>(); for (const one of mine) if (one.under) answers.set(one.under, [...(answers.get(one.under) ?? []), one]); return { shown: mine.filter((one) => (under ? one.id === under || one.under === under : !one.under || one.id===place?.id)), answers } }, [all, room.id, under, place])
  const inside = insideOf(box, room).includes(box.me), last = shown.at(-1), { end, toEnd } = useFeed(pane, last?.id ?? '', last?.by === box.me, at), read = room.read[box.me] ?? 0, below = end ? 0 : shown.filter((one) => one.at > read && one.by !== box.me).length
  useReadUpTo(box, room.id, last?.at ?? 0, !finding && end && !held && inside, under)
  const line = (day: number) => (daysTo(day) === 0 ? t.today : new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'long', day: 'numeric', month: 'long' }).format(day))
  const fresh = under ? undefined : shown.find((one) => one.at > mark && one.by !== box.me && !one.talked?.who.includes(box.me))?.id
  const reply = (one:Message) => {
    const key = draftAt(box.me,room.id,under)
    setEdit(null)
    keepDraft(key,{...currentDraft(key),replyTo:one.id})
    pane.current?.parentElement?.querySelector('textarea')?.focus({preventScroll:true})
  }
  const unread = (one: Message) => { setHeld(true); setMark(one.at - 1); box.quietly(() => box.patch('room', room.id, { read: { ...room.read, [box.me]: one.at - 1 } })) }
  return (
    <div className="ws-room">
      {finding && <FindRoom room={room} pane={pane} select={select} close={()=>{select(undefined);finding()}}/>}
      <div className="ws-room-pane" ref={pane}>
        {shown.length ? <ol>{shown.map((one, n) => { const before = shown[n - 1], day = !before || dayStart(before.at) !== dayStart(one.at); return <LineOf key={one.id} day={day && !under ? line(one.at) : ''} fresh={fresh === one.id ? t.fresh : ''}>{one.talked ? <Talked message={one} /> : <Said onReply={inside && !box.still ? ()=>reply(one) : undefined} message={one} lit={one.id === (place?.id ?? at)} highlight={one.id===place?.id ? place.text : undefined} first={day || before?.by !== one.by || one.at - before.at > 300_000 || !!answers.get(before.id)?.length} answers={under ? undefined : answers.get(one.id)} onThread={under || !onThread ? undefined : () => onThread(one.id)} onEdit={() => setEdit(one)} onUnread={under ? undefined : () => unread(one)} />}</LineOf> })}<Waiting room={room} under={under} /></ol> : <>{under ? <p className="ws-none">{t.quiet}. {t.first}</p> : <Nothing scene="team-table" picture="chat" title={t.quiet} line={t.first} under />}<ol><Waiting room={room} under={under} /></ol></>}
      </div>
      <div className="ws-foot"><Writing room={room.id} under={under} />{end ? null : <button type="button" className="ws-to-end" data-new={below > 0 || undefined} onClick={toEnd} aria-label={t.down}><ArrowDown aria-hidden="true" />{below ? count(below, t.more) : null}</button>}
      {inside ? <Write room={room} under={under} edit={edit} last={shown.findLast((one) => one.by === box.me)} onEdit={setEdit} onSent={() => setHeld(false)} /> : <p className="ws-outside">{t.outside}<Button size="sm" onClick={() => box.patch('room', room.id, { people: [...room.people, box.me] })}>{t.join}</Button></p>}</div>
    </div>
  )
}
function LineOf({ day, fresh, children }: { day: string; fresh: string; children: React.ReactNode }) { return <>{day || fresh ? <li className="ws-day-line" data-fresh={fresh ? '' : undefined}>{day ? <span>{day}</span> : null}{day && fresh ? <i /> : null}{fresh ? <span>{fresh}</span> : null}</li> : null}{children}</> }
