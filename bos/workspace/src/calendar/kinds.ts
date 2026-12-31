// origin: siso build. Kinds and menu metadata for Calendar. Browser-safe, zero React/server imports.
import type { Repeat } from '@siso-blocks/bos'
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Tone } from '../base/model.ts'

export const resourceKinds = ['room', 'vehicle', 'tool', 'other'] as const
export interface Resource {
  id: string; code: string; name: string; kind: typeof resourceKinds[number]
  capacity: number; location?: string; description?: string; active: boolean
  hours: string; buffer: number; ahead: number; maxHours: number; allowPastCancel?: boolean
}
export interface AgendaRules { id: 'agenda'; off: string[]; ownLeave: boolean; teamShifts: boolean; phone: boolean; months: number }
export type Coming = 'yes' | 'maybe' | 'no'
/** Something in the calendar. `start` and `end` are its first time; `end` of a whole day is the midnight after it. */
export interface Day { kind?: 'event' | 'task'; id: string; title: string; start: number; end: number; all?: boolean; people: string[]; place?: string; tone: Tone; by: string; about?: string
  /** It comes round again, on the clock of the house's zone, counted from `start`. `skip`: the days ("2026-12-23") it does not. */
  repeat?: Repeat; skip?: Record<string, true>
  /** It stands in place of that day of a repeating one or, when it repeats itself, goes on from there. */
  of?: { day: string; on: string }
  /** Who comes. There from the start when people were asked; whoever is not in it has not said. */
  says?: Record<string, Coming>
  /** To everybody who is not in it: busy, and nothing more (`server/sight.ts`). */
  private?: boolean
  /** Rows it takes for itself: a room, a car (`Table.use`). */
  books?: string[]
  /** A managed staff booking. Kept on cancellation so it can be put back if the time is free. */
  resource?: string; attendees?: number; cancelled?: { by: string; reason: string }
  /** The task this hour is for. */
  row?: string
  /** The page of its notes, by the day it was on; `one` when it does not repeat. */
  notes?: Record<string, string> }
/** Somebody's own calendar somewhere else: the addresses it is read from, and the key of the one ours can be read at. Theirs alone. */
export interface Feed { subscription?: string; id: string; /** Letters nobody guesses; left out, nobody reads ours. */ key?: string; from: { id: string; url: string; name?: string }[]
  /** How reading each went, said by the server. */ went?: Record<string, { at: number; many?: number; wrong?: string }> }

export const calendar = defineModuleKinds({
  id: 'calendar',
  page: { part: 'days', group: 'day', sideGroup: 'alone' },
  asks: true,
  finds: true,
  kinds: {
    day: kind<Day>('days', { href: (id) => to('calendar', id) }),
    agenda: kind<AgendaRules>('days'),
    resource: kind<Resource>('days'),
    feed: kind<Feed>(null),
  },
})
