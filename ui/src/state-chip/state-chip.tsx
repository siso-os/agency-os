// uihub: siso:status-badge (StateChip: a host's state machines drawn on ./status-badge)
// One chip for every state machine the host registers (registerStateMachines), so a state code reads the same word and
// colour on every screen. Pass the machine and the raw code from the API; an unknown code is still shown (underscores as
// spaces, quiet tone), never dropped. Tones: ok done, live work happening now (pulses), next waiting on someone, warn
// needs a look, crit cancelled/failed/owed, info neutral fact, quiet archived.
import { StatusBadge, type Tone } from '../status-badge/status-badge.tsx'
import { kitT } from '../i18n/kit.ts'
import { useLocale } from '../i18n/i18n.ts'

export interface StateWord { label: string; /** The English word; `label` follows the page locale. */ en?: string; tone: Tone; /** What it means, for the hover title and agents. */ means: string }

export type StateMachines = Record<string, Record<string, StateWord>>

const machines: StateMachines = {}

/** A host registers its own state machines (machine -> state code -> word) once, before its screens draw. A later call
 *  adds machines or replaces one of the same name. The kit ships none: the codes and what they mean are the host's.
 *  `kitT('state.draft')` and the other `state.*` words are there for a host's words to reuse. */
export function registerStateMachines(map: StateMachines): void {
  Object.assign(machines, map)
}

/** The machines registered so far. */
export function stateMachines(): Readonly<StateMachines> {
  return machines
}

export type StateMachine = string

/** The word and tone for a code, or a quiet fallback for an unknown machine or code. */
export function stateWord(machine: StateMachine, code: string | null | undefined): StateWord {
  const word = code ? machines[machine]?.[code] : undefined
  if (word) return word
  return { label: code ? code.replace(/_/g, ' ') : '—', tone: 'quiet', get means() { return kitT('state.unknown') } }
}

export function StateChip({ machine, state, className }: { machine: StateMachine; state: string | null | undefined; className?: string }) {
  useLocale()
  const word = stateWord(machine, state)
  return (
    <span title={word.means} className="inline-flex" data-state={state ?? ''}>
      <StatusBadge tone={word.tone} className={className}>{word.label}</StatusBadge>
    </span>
  )
}
