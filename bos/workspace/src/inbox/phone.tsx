// origin: siso build. A phone in the customer's hand, drawn. What you write on it arrives beside it; what we send lights up on it, with
// the ticks they would see. It is how anybody tries the inbox without an account.
import { useRef, useState } from 'react'
import { ArrowLeft, Heart, Image as Picture, MapPin, Plus, SendHorizontal, ThumbsUp } from 'lucide-react'
import { useNow, LogoMark, squareOf } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { newId, type Thread, type Turn } from '../base/model.ts'
import { clock, dayStart, go, to, when, words } from '../base/words.ts'
import { useFeed } from '../talk/use-room.ts'
import { HEAP } from './mail.ts'
import { turnsOf, writing } from './threads.ts'
import { Bubble } from './turns.tsx'
import { useHeld } from './use-inbox.ts'
import { newCustomer, writeAs } from '../wires/pretend.ts'

const useT = words(
  { phone: 'Their phone', write: 'Message', send: 'Send', back: 'Back to the talk', picture: 'Send a picture', place: 'Send where I am', heart: 'Heart', thumb: 'Thumb up', other: 'Write as somebody new', name: 'New customer', typing: 'writing…', here: 'online', quay: 'Here I am' },
  { phone: 'Điện thoại của khách', write: 'Tin nhắn', send: 'Gửi', back: 'Về cuộc trò chuyện', picture: 'Gửi ảnh', place: 'Gửi vị trí', heart: 'Thả tim', thumb: 'Thích', other: 'Viết như một khách mới', name: 'Khách mới', typing: 'đang viết…', here: 'đang trực tuyến', quay: 'Mình ở đây' },
)
export function PhonePane({ thread }: { thread: Thread }) {
  const box = useBox(), t = useT(), house = useHouse(), now = useNow(20_000), turns = turnsOf(useAll('turn'), thread.id).filter((one) => one.way !== 'note' && one.state !== 'failed' && one.state !== 'sending'), pane = useRef<HTMLDivElement>(null), last = turns.at(-1), { toEnd } = useFeed(pane, last?.id ?? '', last?.way === 'in'), [said, setSaid] = useState(''), [picked, setPicked] = useState<string>()
  // What we have looked at has two blue ticks over there.
  const seen = Math.max(0, ...Object.values(thread.read)), busy = writing(thread, '').length > 0
  useHeld(thread, turns)
  const say = (part: Pick<Turn, 'words'> & Partial<Turn>) => { writeAs(box, thread, part); toEnd() }
  const send = () => { const text = said.trim(); if (text) { say({ words: text }); setSaid('') } }
  const picture = async (file: File | undefined) => { if (!file || !box.source.keepFile) return; const id = newId(); await box.source.keepFile(id, file); box.quietly(() => { if (!box.one('folder', HEAP)) box.put('folder', { id: HEAP, name: house.lang === 'vi' ? 'Khách gửi' : 'From customers', parent: null, tone: 'ok' }); box.put('file', { id, name: file.name, folder: HEAP, type: file.type, size: file.size, by: box.me, at: Date.now() }) }); say({ words: '', files: [id] }) }
  const mark = (one: Turn, put: string) => { box.quietly(() => box.patch('turn', one.id, { mark: one.mark === put ? undefined : put })); setPicked(undefined) }
  return (
    <aside className="ws-phone-side" aria-label={t.phone}>
      <div className="ws-phone">
        <div className="ws-phone-top" aria-hidden="true"><b>{clock(now)}</b><i /><span><s /><s /><s /><s /><em /></span></div>
        <header><a href={to('inbox', thread.id)} aria-label={t.back}><ArrowLeft aria-hidden="true" /></a><span className="ws-phone-mark">{squareOf(house.logo) ? <LogoMark of={squareOf(house.logo)!} name={house.name} size={26} /> : <Glyph icon={house.mark ?? 'Layers'} size={20} />}</span><span><b>{house.name}</b><small>{busy ? t.typing : t.here}</small></span></header>
        <div className="ws-phone-feed" ref={pane} role="log" aria-label={t.phone} tabIndex={0}><ol>
          {turns.map((one, n) => { const before = turns[n - 1], after = turns[n + 1], first = !before || before.way !== one.way, day = !before || dayStart(before.at) !== dayStart(one.at); return (
            <li key={one.id} data-way={one.way === 'in' ? 'out' : 'in'}>{day ? <h3>{when(one.at).replace(/^./, (letter) => letter.toUpperCase())}</h3> : null}
              <div onDoubleClick={() => { if (one.way === 'out') mark(one, '❤️') }} onClick={() => { if (one.way === 'out') setPicked(picked === one.id ? undefined : one.id) }}><Bubble turn={one} side={one.way === 'in' ? 'mine' : 'theirs'} first={first || day} last={!after || after.way !== one.way} state={one.way === 'in' ? (seen >= one.at ? 'read' : 'delivered') : undefined} />
                {picked === one.id ? <span className="ws-phone-marks"><button type="button" aria-label={t.heart} onClick={(event) => { event.stopPropagation(); mark(one, '❤️') }}><Heart aria-hidden="true" /></button><button type="button" aria-label={t.thumb} onClick={(event) => { event.stopPropagation(); mark(one, '👍') }}><ThumbsUp aria-hidden="true" /></button></span> : null}</div>
            </li>) })}
          {busy ? <li data-way="in"><span className="ws-phone-dots" aria-label={t.typing}><i /><i /><i /></span></li> : null}
        </ol></div>
        <form onSubmit={(event) => { event.preventDefault(); send() }}>
          <label title={t.picture}><Picture aria-hidden="true" /><input type="file" accept="image/*" className="sr-only" aria-label={t.picture} onChange={(event) => { void picture(event.target.files?.[0]); event.target.value = '' }} /></label>
          <button type="button" aria-label={t.place} title={t.place} onClick={() => say({ words: '', place: { lat: 51.5033, lng: -0.0195, name: t.quay } })}><MapPin aria-hidden="true" /></button>
          <input value={said} placeholder={t.write} aria-label={t.write} enterKeyHint="send" autoComplete="off" onChange={(event) => setSaid(event.target.value)} />
          <button type="submit" aria-label={t.send} disabled={!said.trim()}><SendHorizontal aria-hidden="true" /></button>
        </form>
      </div>
      <button type="button" className="ws-quiet" onClick={() => go('inbox', newCustomer(box, t.name).id, 'phone')}><Plus aria-hidden="true" />{t.other}</button>
    </aside>
  )
}
