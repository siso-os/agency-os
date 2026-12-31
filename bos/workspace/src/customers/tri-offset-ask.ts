// origin: siso build. The one way a set-off between three reaches the book, for its page and for the approvals.
import { askDoor, type DoorSaid } from '../base/ask-door.ts'
import type { Box } from '../base/box.ts'
import type { TriOffset } from './kinds.ts'
import type { TriParty } from './tri-offset.ts'

const path = '/modules/customers/tri-offset', rules = async () => (await import('./requests.ts')).requests
export const sayThree = (box: Box, body: Record<string, unknown>): Promise<DoorSaid> => { const door = box.source.triOffset; return askDoor(box, { path, body, ...(door ? { door: () => door(body) } : {}), rules }) }
export const readThree = (box: Box, currency: string): Promise<DoorSaid<{ owing: TriParty[]; owed: TriParty[]; items: TriOffset[] }>> => { const door = box.source.triParties; return askDoor(box, { path, query: { currency }, ...(door ? { door: () => door(currency) } : {}), rules }) }
