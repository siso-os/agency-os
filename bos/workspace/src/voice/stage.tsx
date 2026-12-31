// origin: siso build. A call, large: everybody's face with their voice round it, a shared screen that all can point at, and what is
// written in the room beside it. Before you are in, who is there and the way in.
import { Fragment, Suspense, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, MessagesSquare, MousePointer2, ScreenShare, UserPlus, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { Moment, Pulse, Waiting } from '../base/art.tsx'
import { useBox, usePeople } from '../base/box.ts'
import { late } from '../base/late.ts'
import type { Room } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { NowAt } from '../live/here.tsx'
import { useHues, useSpots } from '../live/live.ts'
import { PickPerson } from '../tables/fields.tsx'
import { insideOf, roomName } from '../talk/rooms.ts'
import { Talk } from '../talk/room.tsx'
import type { Call } from './call.ts'
import { Film, Voiced, firstOf, useAllIn, type One } from './faces.tsx'
import { useIn, useVoice } from './now.ts'
import { usePointers, useTalkKeys, useTalks } from './use-call.ts'
import { useT } from './words.ts'
import './voice.css'

const Made = late(() => import('./made.tsx'), 'large')

export default function Stage({ room }: { room: Room }) {
  const box = useBox(), people = usePeople(), voice = useVoice(), t = useT(), name = roomName(room, box.me, people), [written, setWritten] = useState(true), inside = insideOf(box, room), inNow = voice.call?.room === room.id
  const [wasIn, setWasIn] = useState(inNow), [air, setAir] = useState<{ name: 'on-air' | 'off-air'; key: number } | null>(null)
  if (wasIn !== inNow) { setWasIn(inNow); setAir((cur) => ({ name: inNow ? 'on-air' : 'off-air', key: (cur?.key ?? 0) + 1 })) }
  return (
    <div className="ws-stage" data-written={written || undefined}>
      <section className="ws-stage-main" aria-label={`${t.call}: ${name}`}>
        <header><a data-up="" className="ws-quiet" href={to('talk', room.id)} aria-label={t.back} title={t.back}><ArrowLeft aria-hidden="true" /></a>{air || inNow ? <span className="ws-stage-air" aria-hidden="true">{air ? <Moment name={air.name} size={28} playKey={air.key} onRest={() => setAir(null)} /> : <Pulse on tone="live" size={8} />}</span> : null}<h1>{name}</h1>
          {room.kind === 'room' && room.id !== 'everyone' ? <Pop label={t.join} align="end" trigger={<button type="button" className="ws-quiet"><UserPlus aria-hidden="true" /></button>}>{() => <PickPerson label={t.join} chosen={inside} onPick={(id) => { if (!inside.includes(id)) box.patch('room', room.id, { people: [...inside, id] }) }} />}</Pop> : null}
          <button type="button" className="ws-quiet ws-stage-written" aria-pressed={written} onClick={() => setWritten(!written)}><MessagesSquare aria-hidden="true" />{t.messages}</button></header>
        {inNow ? <Inside key={room.id} call={voice.call!} /> : <Before room={room} />}
      </section>
      {written ? <aside className="ws-stage-beside" aria-label={t.messages}><header><h2>{t.messages}</h2><button type="button" aria-label={t.shut} onClick={() => setWritten(false)}><X aria-hidden="true" /></button></header><Talk room={room} onThread={(message) => go('talk', room.id, message)} /></aside> : null}
    </div>
  )
}

/** Not in it yet. */
function Before({ room }: { room: Room }) {
  const t = useT(), voice = useVoice(), there = useIn(room.id), people = usePeople(), hues = useHues()
  return (
    <div className="ws-stage-before">
      {there.length ? <ul>{there.map((one) => <li key={one.tab} style={{ '--h': hues.get(one.who) ?? 230 } as object}><Who person={people.get(one.who)} size={96} /><b>{people.get(one.who)?.name}</b></li>)}</ul> : <span className="ws-stage-none" aria-hidden="true"><AudioLines /></span>}
      <p>{there.length ? null : t.alone}</p>
      <Button size="lg" disabled={voice.coming === room.id} onClick={() => { void voice.join(room.id) }}>{voice.coming === room.id ? <Waiting name="connecting" size={20} /> : <AudioLines aria-hidden="true" />}{there.length ? t.join : t.talk}</Button>
    </div>
  )
}
function Inside({ call }: { call: Call }) {
  const t = useT(), all = useAllIn(call), talks = useTalks(call), [chosen, setChosen] = useState<string | null>(null), sharers = all.filter((one) => one.screen), on = sharers.find((one) => one.key === chosen) ?? sharers.findLast((one) => !one.me) ?? sharers[0]
  useTalkKeys(call)
  return (
    <div className="ws-stage-in" data-shares={on ? '' : undefined}>
      {on ? <Shared key={on.key} call={call} one={on} all={all} /> : null}
      {sharers.length > 1 ? <div className="ws-stage-which" role="group" aria-label={t.screen}>{sharers.map((one) => <button key={one.key} type="button" aria-pressed={one === on} onClick={() => setChosen(one.key)}><ScreenShare aria-hidden="true" />{one.me ? t.you : firstOf(one)}</button>)}</div> : null}
      <ul className="ws-seats" data-n={Math.min(9, all.length)}>{all.map((one) => <Seat key={one.key} call={call} one={one} talks={one.mic && talks.includes(one.key)} small={!!on} size={on ? 44 : all.length < 3 ? 148 : all.length < 5 ? 116 : 92} />)}</ul>
      {all.length === 1 ? <p className="ws-stage-alone"><b>{t.alone}</b> {t.ask}</p> : null}
    </div>
  )
}
function Seat({ call, one, talks, small, size }: { call: Call; one: One; talks: boolean; small: boolean; size: number }) {
  const t = useT(), away = !useSpots().find((spot) => spot.who === one.who)?.path.startsWith(`talk/${call.room}`), { heard } = call, says = one.agent && heard?.who === one.who ? heard.words : null
  return (
    <li className="ws-seat" data-talks={talks || undefined} data-film={one.face ? '' : undefined} data-says={says ? '' : undefined} style={{ '--h': one.hue } as object}>
      {one.face ? <Film stream={one.face} mirror={one.me} /> : null}
      <Voiced call={call} one={one} size={one.face ? 44 : size} />
      <p className="ws-seat-name"><b>{one.me ? t.you : small ? firstOf(one) : one.person?.name}</b>{one.agent ? <small>{t.agent}</small> : one.state === 'in' ? null : <small>{one.state === 'lost' ? t.lost : t.waits}</small>}</p>
      {says ? <blockquote role="status">{says}</blockquote> : null}
      {one.me || one.agent || small || !away || one.state !== 'in' ? null : <NowAt who={one.who} go />}
    </li>
  )
}
/** A shared screen. Whoever moves over it points for all of them; a press leaves a ring. */
function Shared({ call, one, all }: { call: Call; one: One; all: One[] }) {
  const t = useT(), of = useRef<HTMLDivElement>(null), own = call.live.between?.tab ?? '', key = one.me ? own : one.key, mine = all.find((other) => other.me)!
  usePointers(of, call, key)
  return (
    <figure className="ws-shared" style={{ '--h': one.hue } as object}>
      <div ref={of} className="ws-shared-in" data-hue={mine.hue}>
        {one.screen === 'made' ? <Suspense fallback={null}><Made /></Suspense> : one.screen ? <Film stream={one.screen} /> : null}
        {all.map((other) => (other.me || other.agent ? <Fragment key={other.key} /> : <span key={other.key} className="ws-points" data-tab={other.key} style={{ '--h': other.hue } as object} aria-hidden="true"><MousePointer2 /><b>{firstOf(other)}</b></span>))}
      </div>
      <figcaption><ScreenShare aria-hidden="true" />{one.me ? t.yours : `${one.person?.name} ${t.shows}`}</figcaption>
    </figure>
  )
}
