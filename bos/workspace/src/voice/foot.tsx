// origin: siso build. The call you are in, at the foot of the frame: it goes with you to every page. The edge of the page above it
// moves with the voices. In place of a call: somebody who calls you, or why you are not in one any more.
import { useRef } from 'react'
import { AudioLines, Ellipsis, Hand, Mic, MicOff, PhoneOff, ScreenShare, Video, VideoOff, X } from 'lucide-react'
import { Button, Switch } from '@siso-blocks/bos/ui'
import { useAfter, useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, usePeople } from '../base/box.ts'
import { Pop } from '../base/pop.tsx'
import { go, to, usePath } from '../base/words.ts'
import { useHues, type Caller } from '../live/live.ts'
import { roomName } from '../talk/rooms.ts'
import type { Call, Why } from './call.ts'
import { Film, Voiced, firstOf, useAllIn } from './faces.tsx'
import { useRing, useVoice } from './now.ts'
import { Microphones } from './which.tsx'
import { useEdge, useTalks } from './use-call.ts'
import { useOwnWhy } from './use-why.ts'
import { useT } from './words.ts'
import './voice.css'

export default function Foot() {
  const voice = useVoice(), ring = useRing(), box = useBox(), people = usePeople(), t = useT(), name = (id: string) => { const room = box.one('room', id); return room ? roomName(room, box.me, people) : '' }
  useAfter(voice.note, voice.note ? 9_000 : 0, () => { if (voice.note) voice.hush() })
  if (voice.call) return <InCall key={voice.call.room} call={voice.call} name={name(voice.call.room)} />
  if (voice.coming) return <div className="ws-call" data-says=""><p role="status"><i className="ws-call-wait" aria-hidden="true" />{t.coming}: {name(voice.coming)}</p></div>
  if (ring) return <Ring one={ring} onJoin={() => { void voice.join(ring.call.room) }} onNo={() => voice.refuse(ring)} />
  if (voice.note) return <div className="ws-call" data-says=""><p role="status">{t[voice.note.why]}</p><button type="button" className="ws-call-shut" aria-label={t.shut} onClick={() => voice.hush()}><X aria-hidden="true" /></button></div>
  return null
}
function Ring({ one, onJoin, onNo }: { one: Caller; onJoin: () => void; onNo: () => void }) {
  const t = useT(), person = usePeople().get(one.who), hues = useHues()
  return <div className="ws-call" data-says="" data-ring="" role="alertdialog" aria-label={`${person?.name} ${t.calls}`} style={{ '--h': hues.get(one.who) ?? 230 } as object}><p><span className="ws-ringing"><Who person={person} size={36} /></span><b>{person?.name}</b> {t.calls}</p><Button size="sm" onClick={onJoin}>{t.answer}</Button><button type="button" className="ws-quiet" onClick={onNo}>{t.later}</button></div>
}
const long = (ms: number) => { const all = Math.max(0, Math.floor(ms / 1000)), hours = Math.floor(all / 3600), some = [Math.floor(all / 60) % 60, all % 60].map((one) => String(one).padStart(2, '0')).join(':'); return hours ? `${hours}:${some}` : some.replace(/^0/, '') }
export function Since({ at }: { at: number }) { const now = useNow(1_000); return <time>{long(now - at)}</time> }

function InCall({ call, name }: { call: Call; name: string }) {
  const t = useT(), voice = useVoice(), all = useAllIn(call), talks = useTalks(call), edge = useRef<HTMLCanvasElement>(null), faces = useRef<HTMLUListElement>(null), [at, id, how] = usePath(), stands = at === 'talk' && id === call.room && how === 'voice'
  const { mine, heard } = call, silent = !mine.mic && talks.includes('me'), [why, tried] = useOwnWhy(call), shown = all.findLast((one) => one.screen && !one.me), shows = shown ?? all.find((one) => one.screen)
  useEdge(edge, faces, call)
  return (
    <section className="ws-call" aria-label={`${t.call}: ${name}`}>
      <canvas ref={edge} className="ws-call-edge" aria-hidden="true" />
      <a className="ws-call-room" href={to('talk', call.room, 'voice')} aria-current={stands ? 'page' : undefined} aria-label={`${t.open}: ${name}`}>
        {shows && !stands && shows.screen && shows.screen !== 'made' ? <Film stream={shows.screen} /> : <AudioLines aria-hidden="true" />}
        <span><b>{name}</b><small>{shows && !stands ? shows.me ? t.yours : `${firstOf(shows)} ${t.shows}` : <Since at={call.at} />}</small></span></a>
      <ul ref={faces} className="ws-call-faces">{all.map((one) => <li key={one.key} data-me={one.me || undefined} data-talks={(one.mic && talks.includes(one.key)) || undefined} title={one.me ? t.you : one.person?.name}><Voiced call={call} one={one} size={36} />
        <span className="sr-only">{one.me ? t.you : one.person?.name}{one.mic ? '' : `, ${t.micOff}`}</span>
        {one.agent && heard?.who === one.who && !stands ? <p className="ws-call-says" role="status" style={{ '--h': one.hue } as object}><b>{firstOf(one)}</b>{heard.words}</p> : null}
      </li>)}</ul>
      <Ways call={call} says={why ? { why: t[why], what: call.why ? t.reach : null } : silent ? { why: t.silent } : null} tried={tried} onLeave={() => { voice.leave(); if (stands) go('talk', call.room) }} />
    </section>
  )
}
/** Everything you can do in a call. */
function Ways({ call, says, tried, onLeave }: { call: Call; /** What is wrong with your microphone or camera, over the buttons. */ says: { why: string; what?: string | null } | null; tried: (why: Why | null) => void; onLeave: () => void }) {
  const t = useT(), { mine } = call, canShow = !!(navigator as Partial<Navigator>).mediaDevices?.getDisplayMedia, show = (kind: 'face' | 'screen') => { void call.show(kind, !mine[kind]).then(tried) }
  return (
    <div className="ws-call-do" role="group" aria-label={t.call}>
      {says ? <p className="ws-call-says" role="status" data-mine="">{says.what ? <b>{says.what}</b> : null}{says.why}</p> : null}
      <button type="button" data-mic="" aria-pressed={mine.mic} data-off={!mine.mic || undefined} aria-label={t.mic} title={`${mine.mic ? t.micOn : t.micOff}. ${t.space}`} onClick={() => { void call.talk(!mine.mic).then(() => tried(call.why)) }}>{mine.mic ? <Mic aria-hidden="true" /> : <MicOff aria-hidden="true" />}</button>
      <button type="button" aria-pressed={mine.face} aria-label={t.face} title={mine.face ? t.faceOn : t.faceOff} onClick={() => show('face')}>{mine.face ? <Video aria-hidden="true" /> : <VideoOff aria-hidden="true" />}</button>
      {canShow ? <button type="button" className="ws-call-wide" aria-pressed={mine.screen} aria-label={mine.screen ? t.screenOn : t.screen} title={mine.screen ? t.screenOn : t.screen} onClick={() => show('screen')}><ScreenShare aria-hidden="true" /></button> : null}
      <button type="button" className="ws-call-wide" aria-pressed={mine.hand} aria-label={mine.hand ? t.handOn : t.hand} title={mine.hand ? t.handOn : t.hand} onClick={() => call.raise(!mine.hand)}><Hand aria-hidden="true" /></button>
      <Pop label={t.more} side="top" align="end" className="ws-call-more" trigger={<button type="button" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}>{(close) => <>
        <Microphones call={call} onPick={close} />
        <Switch className="ws-room-switch" label={t.aloud} checked={call.aloud} onCheckedChange={(on) => call.readAloud(on)} /><small>{t.aloudHow}</small>
        <div className="ws-call-narrow">{canShow ? <button type="button" className="ws-quiet" onClick={() => { close(); show('screen') }}><ScreenShare aria-hidden="true" />{mine.screen ? t.screenOn : t.screen}</button> : null}<button type="button" className="ws-quiet" onClick={() => { close(); call.raise(!mine.hand) }}><Hand aria-hidden="true" />{mine.hand ? t.handOn : t.hand}</button></div>
      </>}</Pop>
      <button type="button" className="ws-call-leave" aria-label={t.leave} title={t.leave} onClick={onLeave}><PhoneOff aria-hidden="true" /><span>{t.leave}</span></button>
    </div>
  )
}
