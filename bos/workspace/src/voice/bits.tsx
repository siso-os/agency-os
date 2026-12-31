// origin: siso build. A call as the chat shows it: the way in at the head of a room, who talks under its name in the list, and the line
// that stays when it is over.
import { AudioLines, Headphones, PhoneCall } from 'lucide-react'
import { Who } from '../agents/face.tsx'
import { Pulse, Waiting } from '../base/art.tsx'
import { usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Message, Room } from '../base/model.ts'
import { clock, count, go, to } from '../base/words.ts'
import { useHues } from '../live/live.ts'
import { useIn, useVoice } from './now.ts'
import { useT } from './words.ts'
import './voice.css'

const by = (hues: ReadonlyMap<string, number>, who: string) => ({ '--h': hues.get(who) ?? 230 }) as object
/** At the head of a room. Quiet while nobody talks; with their faces when somebody does. */
export function TalkHere({ room }: { room: Room }) {
  const t = useT(), voice = useVoice(), there = useIn(room.id), people = usePeople(), hues = useHues()
  if (!voice.able) return null
  if (voice.in(room.id)) return <a className="ws-call-here" data-in="" href={to('talk', room.id, 'voice')}><AudioLines aria-hidden="true" /><span>{t.open}</span></a>
  const names = there.slice(0, 2).map((one) => called(people.get(one.who))).join(', ')
  return <button type="button" className="ws-call-here" data-on={there.length ? '' : undefined} disabled={voice.coming === room.id} aria-label={there.length ? `${t.join}: ${names}` : t.talk} title={there.length ? `${names} ${count(there.length, t.talking).replace(/^\d+ /, '')}` : t.talk} onClick={() => { void voice.join(room.id); if (there.length || room.kind === 'direct') go('talk', room.id, 'voice') }}>
    {voice.coming === room.id ? <><Waiting name="connecting" size={20} /><span>{t.talk}</span></> : there.length ? <><Pulse on tone="live" size={8} /><span className="ws-call-some">{there.slice(0, 3).map((one) => <span key={one.tab} style={by(hues, one.who)}><Who person={people.get(one.who)} size={24} /></span>)}</span><b>{t.join}</b></> : <><Headphones aria-hidden="true" /><span>{t.talk}</span></>}</button>
}
/** Under its name in the list of rooms. */
export function Talking({ room }: { room: string }) {
  const there = useIn(room), people = usePeople(), hues = useHues()
  return there.length ? <a className="ws-call-under" href={to('talk', room, 'voice')} tabIndex={-1} aria-hidden="true">{there.slice(0, 7).map((one) => <span key={one.tab} data-off={!one.call.mic || undefined} style={by(hues, one.who)}><Who person={people.get(one.who)} size={22} /></span>)}<AudioLines /></a> : null
}
/** What stays in the room when it is over. */
export function Talked({ message }: { message: Message }) {
  const t = useT(), people = usePeople(), { from, to: until, who } = message.talked!, minutes = Math.round((until - from) / 60_000)
  return <li className="ws-talked"><PhoneCall aria-hidden="true" /><b>{who.length < 2 ? `${people.get(message.by)?.name} ${t.called}` : minutes ? `${t.talked} ${count(minutes, t.minutes)}` : t.short}</b><span className="ws-call-some">{who.slice(0, 6).map((one) => <span key={one}><Who person={people.get(one)} size={22} /></span>)}</span><time>{clock(until)}</time></li>
}
