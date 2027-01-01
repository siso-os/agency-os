// origin: siso build. What a workspace holds, whatever the business does: re-exported from subject files so no import elsewhere changes.
import type { BadBackup } from '../watch/copies.ts'
import type { Level } from '../watch/level.ts'
import { GATHERED_KINDS, type GatheredKinds, type GatheredLinkedKind } from './gather.ts'
import type { Advert, Copy, Deed, Department, Gate, House, Job, Later, Letter, Message, Outlet, Pitch, Room, Route, Snag } from './model-house.ts'
import type { Hatch, Login, Person, Role, Stay } from './model-people.ts'
import type { Remark, Row, Table, Took } from './model-tables.ts'

export type { Lang, Reach, RolePart } from './kind.ts'
export * from './model-people.ts'
export * from './model-tables.ts'
export * from './model-house.ts'
export * from './model-source.ts'
export * from './model-aliases.ts'

export interface Notice { took?: Took; /** The server says something is wrong: `now` rings their phone at any hour. */ alarm?: Level; /** What of the watch it tells of: seen by one owner, it is seen for all. */ wrong?: string[]; /** What is wrong with the backup, for as long as it is: the server keeps it, and whoever has read the notice has made none. */ backup?: BadBackup; id: string; to: string; by: string; at: number; words: string; read?: boolean; /** Recipient only. This notice reappears unread in their bell at this instant. */ remindAt?: number; /** A private Inbox reminder, cleared by the next customer reply. */ followUp?: true; /** Optional in-app hash link opened when tapping this card (e.g. `#/goods?miss=picture`). */ href?: string; on?: { of: 'row' | 'room' | 'job' | 'paper' | 'deed' | 'stay' | 'login' | 'hatch' | 'settings' | GatheredLinkedKind; id: string; /** In a room: which message. */ at?: string }; /** The rule that sent it. */ via?: string }

/** Both devices derive the reminder from one instant. No second alert, scheduler or delivery race. */
export const noticeUnread = (one: Notice, now: number) => !one.read || (one.remindAt !== undefined && one.remindAt <= now)
const priority = (one: Notice) => one.read ? 0 : one.alarm === 'now' ? 2 : one.alarm ? 1 : 0
export const newsFirst = (a: Notice, b: Notice) => priority(b) - priority(a) || (b.remindAt ?? b.at) - (a.remindAt ?? a.at) || a.id.localeCompare(b.id)

interface BaseKinds { login: Login; hatch: Hatch; house: House; person: Person; remark: Remark; table: Table; row: Row; room: Room; message: Message; notice: Notice; job: Job; deed: Deed; later: Later; snag: Snag; gate: Gate; role: Role; outlet: Outlet; pitch: Pitch; advert: Advert; copy: Copy; letter: Letter; stay: Stay; route: Route; department: Department }
export type Kinds = BaseKinds & GatheredKinds
export type Kind = keyof Kinds
const BASE_KINDS: (keyof BaseKinds)[] = ['house', 'person', 'remark', 'table', 'row', 'room', 'message', 'notice', 'job', 'deed', 'later', 'snag', 'gate', 'role', 'outlet', 'pitch', 'advert', 'copy', 'letter', 'stay', 'login', 'hatch', 'route', 'department']
export const KINDS: Kind[] = [...BASE_KINDS, ...GATHERED_KINDS]

export const PAGED = ['order', 'bill', 'payment', 'row'] as const
