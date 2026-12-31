// origin: siso build. A face in a call, with the rings of its own voice round it; and what everybody in a call has in common.
import { useRef } from 'react'
import { Hand, MicOff } from 'lucide-react'
import { Who } from '../agents/face.tsx'
import { useBox, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Person } from '../base/model.ts'
import { useHues } from '../live/live.ts'
import type { Call, Mate } from './call.ts'
import { useCall, useFilm, useLoud } from './use-call.ts'
import './voice.css'

/** One who is there: you, somebody else, or an agent that said something. */
export interface One { key: string; who: string; person?: Person; hue: number; mic: boolean; hand: boolean; face: MediaStream | null; screen: MediaStream | 'made' | null; state: Mate['state']; agent?: boolean; me?: boolean }
export function useAllIn(call: Call): One[] {
  useCall(call)
  const box = useBox(), people = usePeople(), hues = useHues(), { mine } = call, person = (who: string) => ({ who, person: people.get(who), hue: hues.get(who) ?? 230 })
  return [
    { key: 'me', ...person(box.me), mic: !!mine.mic, hand: !!mine.hand, face: call.face, screen: call.screen, state: 'in', me: true },
    ...call.mates.map((one): One => ({ key: one.tab, ...person(one.who), mic: !!one.call.mic, hand: !!one.call.hand, face: one.call.face ? one.face : null, screen: one.call.screen ? (one.screen ?? 'made') : null, state: one.state })),
    ...call.helpers.map((who): One => ({ key: `agent ${who}`, ...person(who), mic: true, hand: false, face: null, screen: null, state: 'in', agent: true })),
  ]
}
export const firstOf = (one: One) => called(one.person)
export function Voiced({ call, one, size }: { call: Call; one: One; size: number }) {
  const of = useRef<HTMLSpanElement>(null)
  useLoud(of, call, one.key)
  return <span ref={of} className="ws-voiced" data-voice={one.key} data-off={!one.mic || undefined} data-state={one.state === 'in' ? undefined : one.state} style={{ '--h': one.hue, '--s': `${size}px`, '--g': size > 100 ? .55 : 1 } as object}><i aria-hidden="true" /><Who person={one.person} size={size} />{one.hand ? <em><Hand aria-hidden="true" /></em> : one.mic ? null : <em data-mute=""><MicOff aria-hidden="true" /></em>}</span>
}
export function Film({ stream, mirror }: { stream: MediaStream; mirror?: boolean }) { const of = useRef<HTMLVideoElement>(null); useFilm(of, stream); return <video ref={of} muted playsInline autoPlay data-mirror={mirror || undefined} /> }
