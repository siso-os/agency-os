// origin: siso build. Display name of a room, including direct rooms by the other members' names.
import type { Person, Room } from './model.ts'

export const roomName = (room: Room, me: string, people: Map<string, Person>) =>
  room.kind === 'direct'
    ? room.people.filter((id) => id !== me).map((id) => people.get(id)?.name).filter(Boolean).join(', ') || people.get(me)?.name || ''
    : room.name
