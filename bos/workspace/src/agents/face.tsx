// origin: siso build. The face of an agent: its house photo if it has one, else its drawn Crew character at 24 px and up, or its line icon below that.
import { Face } from '@siso-blocks/bos'
import type { CrewState } from '@siso-blocks/bos/crew'
import type { CSSProperties } from 'react'
import { Crew } from '../base/art.tsx'
import type { Person } from '../base/model.ts'
import { Glyph, TONE, readGlyph } from '../base/glyph.tsx'
import { crewRoleOf } from '../base/marked.tsx'
import './face.css'

const even = (n: number) => {
  const raw = Math.round(n * .56)
  return raw <= 14 ? 14 : raw <= 16 ? 16 : raw <= 18 ? 18 : raw <= 20 ? 20 : raw <= 24 ? 24 : raw
}

export function AgentFace({ person, size, busy, state, full }: { person?: Person; size: number; busy?: boolean; state?: CrewState; full?: boolean }) {
  const { name, tone } = readGlyph(person?.icon, 'Bot'), at: CrewState = state ?? (busy ? 'working' : 'resting'), useCrew = !person?.photo && (full || size >= 24)
  const style = { ...(tone === 'neutral' ? {} : TONE[tone]), '--s': `${size}px` } as CSSProperties
  return (
    <span className="ws-agent" data-person={person?.id} data-busy={busy || undefined} data-crew={useCrew || undefined} data-full={(useCrew && full) || undefined} style={style}>
      {person?.photo ? <Face name={person.name} src={person.photo} size={size} />
        : useCrew ? <Crew role={crewRoleOf(name, person?.role)} state={at} size={size} bust={!full} className="ws-agent-crew" />
        : <Glyph icon={person?.icon} or="Bot" size={even(size)} />}
    </span>
  )
}
/** Anybody's face, person or agent. */
export const Who = ({ person, size, className, state }: { person?: Person; size: number; className?: string; state?: CrewState }) => (person?.agent ? <AgentFace person={person} size={size} state={state} /> : <Face of={person?.id} name={person?.name ?? '?'} src={person?.photo} size={size} className={className} />)
