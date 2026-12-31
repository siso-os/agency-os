// origin: siso build. What the open page is called, by what stands on it: "Projects" and not "Tables". The browser's own tab says it too, so
// that six open ones can be told apart, and the number on the bell.
import { roomName } from '../talk/room-read.ts'
import type { Box } from './box.ts'
import { rowName } from './href.ts'
import type { Kind } from './model.ts'

const HOLDS: Record<string, Kind> = { tables: 'table', docs: 'doc', talk: 'room', people: 'person', screens: 'screen', boards: 'board', checks: 'list', inbox: 'thread', money: 'bill', orders: 'order', agents: 'person', dept: 'department' }
export function pageName(box: Box, path: string[], label = ''): string {
  const [place = 'home', id] = path, row = path[2] && path.at(-1)
  if (place === 'tables' && row && box.one('row', row)) return rowName(box, row) || label
  const of = HOLDS[place], one = of && id ? (box.one(of, id) as { name?: string; title?: string; who?: string | { name: string } } | undefined) : undefined
  if (!one) return label
  if (of === 'room') return roomName(box.one('room', id!)!, box.me, new Map(box.all('person').map((each) => [each.id, each]))) || label
  return one.name || one.title || (typeof one.who === 'string' ? one.who : one.who?.name) || label
}
export const tabTitle = (name: string, house: string, unread: number) => `${unread ? `(${unread}) ` : ''}${name && name !== house ? `${name} · ` : ''}${house}`
