// origin: own build. Somebody cut from paper in their arch: the pieces of `puppets.ts` pinned together. The mood is said on the outside; the styles turn the face.
import type { CSSProperties } from 'react'
import { PUPPETS, type Piece } from './puppets.ts'
import '../scenery/living.css'
import './puppet.css'

/** As they came in, listening, not so sure, and how it ended. */
export type Mood = 'first' | 'heard' | 'doubt' | 'glad' | 'gone'
function Bit({ one, beat }: { one: Piece; beat: number }) {
  const { is, pin, d, fill, line, flat, twin } = one, mouth = is === 'cp-mouth' && beat > 0
  const me = <g key={mouth ? beat : undefined} className={[is, d && !flat && !line ? 'cp-cut' : ''].filter(Boolean).join(' ') || undefined} style={pin ? { transformOrigin: `${pin[0]}px ${pin[1]}px` } : undefined}>
    {d ? <path d={d} fill={line ? 'none' : fill} stroke={line?.[0]} strokeWidth={line?.[1]} /> : null}
    {mouth ? <g key={beat} className="cp-says" style={{ transformOrigin: `${pin![0]}px ${pin![1]}px` }}>{one.in?.map((each, n) => <Bit key={n} one={each} beat={beat} />)}</g> : one.in?.map((each, n) => <Bit key={n} one={each} beat={beat} />)}
  </g>
  return twin ? <>{me}<g className="cp-twin">{me}</g></> : me
}
/** `beat` goes up with every word of theirs: then the mouth moves. `hears`: somebody is writing to them. */
export function PaperGuest({ id, mood = 'first', beat = 0, hears, className }: { id: string; mood?: Mood; beat?: number; hears?: boolean; className?: string }) {
  const one = PUPPETS[id]; if (!one) return null
  return <span className={['cp', className].filter(Boolean).join(' ')} data-who={id} data-mood={mood} data-peeks={one.peeks} data-hears={hears || undefined} style={{ '--paper': one.paper } as CSSProperties} aria-hidden="true">
    <span className="cp-arch" /><svg className="cp-stage" viewBox="0 0 320 320"><g className="cp-who">{one.pieces.map((each, n) => <Bit key={n} one={each} beat={beat} />)}</g></svg><span className="cp-counter" />
  </span>
}
