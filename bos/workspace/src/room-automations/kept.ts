// origin: siso build. Between what is kept and the rules (`rules.ts`). The page and the server both make a room, a rule and a run here, out of the same records: a rule of one
// client can neither be set on, nor speak in, nor be set off by, the room of another.
import { happened, type Here } from './events.ts'
import { filled } from './filled.ts'
import type { RoomOf, RoomRule, RoomRun } from './kinds.ts'
import { ONE_HOUR_MS, RoomAutomationError, type ClientRoomRecord, type RoomAutomationErrorCode, type RoomAutomationRule, type RoomAutomationsState } from './model.ts'
import { createRoomAutomation, emptyRoomAutomationsState, executeRoomAutomation, registerClientRoom, setClientRoomStatus } from './rules.ts'

const roomOf = (one: RoomOf): ClientRoomRecord => ({ id: one.id, clientId: one.client, name: one.name, status: one.status, createdAtMs: one.at, updatedAtMs: one.changed })
const ruleOf = (one: RoomRule): RoomAutomationRule => ({ ...createRoomAutomation({ ...emptyRoomAutomationsState(), rooms: { [one.room]: { id: one.room, clientId: one.client, name: one.name, status: 'active', createdAtMs: 0, updatedAtMs: 0 } } }, { id: one.id, clientId: one.client, roomId: one.room, name: one.name, triggerKind: one.when, enabled: one.on, maxWritesPerHour: one.most, nowMs: one.at, createdBy: one.by }).rules[one.id]! })
const stateOf = (rooms: readonly RoomOf[], rules: readonly RoomRule[] = [], runs: readonly RoomRun[] = []): RoomAutomationsState => ({ ...emptyRoomAutomationsState(), rooms: Object.fromEntries(rooms.map((one) => [one.id, roomOf(one)])), rules: Object.fromEntries(rules.map((one) => [one.id, ruleOf(one)])), rateEvents: runs.map((one) => ({ ruleId: one.rule, atMs: one.at })) })

export function heldRoom(all: readonly RoomOf[], was: RoomOf | null, now: RoomOf, who: string): RoomOf {
  const state = stateOf(all), one = (was ? setClientRoomStatus(state, { roomId: now.id, status: now.status, actorId: who, nowMs: now.changed }) : registerClientRoom(state, { id: now.id, clientId: now.client, name: now.name, status: now.status, nowMs: now.at })).rooms[now.id]!
  return { id: one.id, client: one.clientId, name: one.name, status: one.status, changed: one.updatedAtMs, by: was?.by ?? now.by, at: one.createdAtMs }
}
/** The rule as the rules make it. Throws a `RoomAutomationError` when the room is another client's, shut, or not there. */
export function heldRule(rooms: readonly RoomOf[], now: RoomRule): RoomRule {
  const one = createRoomAutomation(stateOf(rooms), { id: now.id, clientId: now.client, roomId: now.room, name: now.name, triggerKind: now.when, enabled: now.on, maxWritesPerHour: now.most, nowMs: now.at, createdBy: now.by }).rules[now.id]!
  if (!now.words.trim() || now.words.length > 2000) throw new RoomAutomationError('INVALID_PAYLOAD', 'a rule needs something to say')
  return { id: one.id, client: one.clientId, room: one.roomId, name: one.name, when: now.when, words: now.words.trim(), on: one.enabled, most: one.maxWritesPerHour, changed: now.changed, by: one.createdBy, at: one.createdAtMs }
}

export type RunAsked = Pick<RoomRun, 'id' | 'rule' | 'client' | 'room' | 'event' | 'message' | 'by' | 'at'>
/** What the rule says about what happened, in its own client's room. Throws a `RoomAutomationError` for anything else. `dry`: only what it would say. */
export function ranBy(here: Here, asked: RunAsked, dry = false): RoomRun {
  const rule = here.one('roomrule', asked.rule); if (!rule) throw new RoomAutomationError('RULE_NOT_FOUND', `rule "${asked.rule}" is not here`)
  const room = here.one('clientroom', asked.room), own = asked.room === rule.room ? undefined : here.one('clientroom', rule.room), runs = here.all('roomrun').filter((one) => one.rule === rule.id && one.at > asked.at - ONE_HOUR_MS)
  if (!dry && here.all('roomrun').some((one) => one.rule === rule.id && one.event === asked.event)) throw new RoomAutomationError('IDEMPOTENCY_CONFLICT', 'it was said already')
  const facts = happened(here, rule.when, asked.event, asked.client); if (!facts) throw new RoomAutomationError('INVALID_INPUT', 'what it is about is not here')
  const done = executeRoomAutomation(stateOf([room, own].filter((one) => !!one), [dry ? { ...rule, on: true } : rule], runs), { ruleId: rule.id, targetRoomId: asked.room, idempotencyKey: asked.event, event: { id: asked.event, clientId: facts.client, kind: rule.when, occurredAtMs: asked.at }, payload: { body: filled(rule.words, facts) }, nowMs: asked.at, dryRun: dry })
  if (!done.ok) throw new RoomAutomationError(done.code, done.message)
  const said = done.receipt.previewMessage
  return { id: asked.id, rule: said.ruleId, client: said.clientId, room: said.roomId, when: rule.when, event: said.eventId, words: said.body, message: asked.message, by: asked.by, at: asked.at }
}

/** The app's one-word reasons (`base/kind.ts`) for what the rules refuse. Another client's room or news is simply not there. */
export const WHY = {
  INVALID_INPUT: 'unfilled', INVALID_CLOCK: 'fixed', INVALID_RULE_CONFIG: 'unfilled', DUPLICATE_ROOM_ID: 'said', DUPLICATE_RULE_ID: 'said', ROOM_NOT_FOUND: 'gone', ROOM_ARCHIVED: 'fixed', ROOM_LOCKED: 'fixed', RULE_NOT_FOUND: 'gone', RULE_DISABLED: 'fixed', CROSS_CLIENT_ROOM_FORBIDDEN: 'gone', CROSS_CLIENT_EVENT_FORBIDDEN: 'gone',
  ROOM_SCOPE_MISMATCH: 'gone', TRIGGER_MISMATCH: 'fixed', PAYLOAD_TOO_LARGE: 'unfilled', PAYLOAD_FIELD_LIMIT_EXCEEDED: 'unfilled', INVALID_PAYLOAD: 'unfilled', IDEMPOTENCY_CONFLICT: 'said', RATE_LIMITED: 'busy',
} as const satisfies Record<RoomAutomationErrorCode, string>
