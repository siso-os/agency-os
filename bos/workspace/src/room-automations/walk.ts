// origin: siso build. Walk-test fixtures for Room automations, in a room everybody there stands in, so only the client hides them: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { roomAutomations } from './kinds.ts'

export const walk: WalkFor<typeof roomAutomations> = {
  clientroom: ({ base, mark }) => [{ ...base, id: 'hall', client: 'hid', name: mark('clientroom.name'), status: 'active', changed: 1 }],
  roomrule: ({ base, mark }) => [{ ...base, id: 'rr', client: 'hid', room: 'hall', name: mark('roomrule.name'), when: 'by.hand', words: mark('roomrule.words'), on: true, most: 20, changed: 1 }],
  roomrun: ({ base, mark }) => [{ ...base, id: 'rn', rule: 'rr', client: 'hid', room: 'hall', when: 'by.hand', event: 'e', words: mark('roomrun.words'), message: 'm' }],
}
