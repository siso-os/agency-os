// origin: siso build. What Room automations keeps (`clientroom`, `roomrule`, `roomrun`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { RoomStatus } from './model.ts'

/** What sets a rule off: a new file in the client's drive, a post of theirs that is out, or somebody's press. */
export type RoomWhen = 'file.new' | 'post.out' | 'by.hand'
/** A chat room that belongs to one client. Its id is the id of the room itself, so a room has one client and never another. */
export interface RoomOf { id: string; client: string; name: string; status: RoomStatus; changed: number; by: string; at: number }
/** What is said in that room by itself. `words` may hold {name} and {link} of what happened. `most` times an hour. */
export interface RoomRule { id: string; client: string; room: string; name: string; when: RoomWhen; words: string; on: boolean; most: number; changed: number; by: string; at: number }
/** It was said: by which rule, about what (`event`), and which message in the room it is. */
export interface RoomRun { id: string; rule: string; client: string; room: string; when: RoomWhen; event: string; words: string; message: string; by: string; at: number }

export const roomAutomations = defineModuleKinds({
  id: 'room-automations',
  page: { few: true, group: 'self', after: 'rules' },
  kinds: {
    clientroom: kind<RoomOf>('customers', { href: () => to('room-automations', 'rooms'), name: (one) => one.name }),
    roomrule: kind<RoomRule>('customers', { href: (id) => to('room-automations', id), name: (one) => one.name }),
    roomrun: kind<RoomRun>('customers'),
  },
})
