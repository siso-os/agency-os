// Layer 5 own-block SDK barrel: the sole public contract for business-owned blocks (`own/<name>/`).
// Exposes block registration, capability-checked server doors, safe data helpers, and UI primitives
// without leaking internal workspace modules.
import type { Box } from '../base/box.ts'
import { late } from '../base/late.ts'
import { same } from '../base/merge.ts'
import type { Change, Choice, Field as ModelField, Held, House, Kinds, Person, Table } from '../base/model.ts'
import { words } from '../base/words.ts'

export type List = Kinds['list']

/** Lazy-loaded page header to keep the Layer 5 SDK barrel acyclic and server-safe. */
export const Head = late(() => import('../base/parts.tsx').then((m) => ({ default: m.Head })))
import type { OutsideFact } from '../goods/door.ts'
import type { Outway } from '../goods-stalls/stalls.ts'
import type { More } from '../hands/mcp.ts'
import { arrive } from '../inbox/mail.ts'
import type { Field, Two } from '../keys/services.ts'
import { minor } from '../base/money-say.ts'
import type { InboundWebhookEvent, Storefront } from '../storefront-webhooks/index.ts'
import type { WireOut } from '../wires/wire.ts'
import { block, folderOf, isOn, named, type Block, type Lang, type MakeBlock } from './block.ts'
import {
  deny,
  guard,
  guardCapabilityCall,
  guardIdentity,
  guardTableRead,
  guardTableWrite,
  hasPrototypePollution,
  type Denial,
  type Identity,
  type LocalSession,
  type OwnCapabilityCall,
  type OwnRequest,
  type OwnTableReadRequest,
  type OwnTableWriteRequest,
} from './compat/guard.ts'
import {
  createOwnCompatHost,
  type CheckedTableRead,
  type CheckedTableWrite,
  type Destination,
  type OwnAdapters,
  type OwnCompatHost,
  type OwnDataResult,
  type OwnDispatchResult,
} from './compat/host.ts'
import {
  routeFor,
  verifyManifest,
  type DataCapabilities,
  type ManifestError,
  type OwnCompatManifest,
  type Route,
} from './compat/manifest.ts'

export const OWN_SDK_VERSION = '1' as const

export {
  arrive,
  block,
  createOwnCompatHost,
  deny,
  folderOf,
  guard,
  guardCapabilityCall,
  guardIdentity,
  guardTableRead,
  guardTableWrite,
  hasPrototypePollution,
  isOn,
  late,
  minor,
  named,
  routeFor,
  same,
  verifyManifest,
  words,
}

export type {
  Block,
  Box,
  Change,
  CheckedTableRead,
  CheckedTableWrite,
  DataCapabilities,
  Denial,
  Destination,
  Field,
  Held,
  House,
  Identity,
  Lang,
  LocalSession,
  MakeBlock,
  ManifestError,
  More,
  Outway,
  OwnAdapters,
  OwnCapabilityCall,
  OwnCompatHost,
  OwnCompatManifest,
  OwnDataResult,
  OwnDispatchResult,
  OwnRequest,
  OwnTableReadRequest,
  OwnTableWriteRequest,
  Person,
  Route,
  Table,
  Two,
  WireOut,
}

/** Authenticated workspace caller passed into Layer 5 own doors. */
export interface OwnWho {
  id: string
  name: string
  access: string
  email?: string
  roles?: string[]
}

/** `request` carries the app-relative address after `/api/own/<name>` is stripped. */
export type Door = (request: Request, who: OwnWho, box: Box, keys: GetKeys) => Promise<Response> | Response

/** Sealed settings keys isolated to this block, or null while any required key is missing. */
export type GetKeys = () => Promise<Record<string, string> | null>

/** Declare a Layer 5 own-block HTTP door. */
export const door = (open: Door): Door => open

/** Live per-server connector returned by a block's `bridge` hook. */
export interface OwnRecords {
  refresh(): Promise<void>
  project(visible: Held, person: Person): Held
  owns(changes: Change[]): boolean
  save(changes: Change[], person: Person, verified: boolean): Promise<null | { status: number; why: string }>
}

export interface OwnBridgeLive {
  records?: OwnRecords
  whatsapp?: () => Promise<(WireOut & { line?: string }) | null>
  open?: Door
  stop?: () => Promise<void> | void
}

/** Prefix-scoped non-secret key-value state for a Layer 5 own-block server bridge. */
export interface ScopedKv {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
}

/** Workspace media store handed to Layer 5 own-block server bridges so accepted media survives external outages. */
export interface OwnMediaStore {
  get(id: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string; by: string } | null>
  put(id: string, file: { bytes: Uint8Array<ArrayBuffer>; type: string; by: string }): Promise<void>
  drop(id: string): Promise<boolean>
}

export type OwnBridge = (ctx: {
  changed?: (writer?: string, posted?: string) => void
  box: Box
  inTurn: <T>(run: () => Promise<T>) => Promise<T>
  getKeys: GetKeys
  env: (name: string) => string | undefined
  fetch: typeof fetch
  media?: OwnMediaStore
  kv?: ScopedKv
  reach?: (address: string, most?: number, how?: { sealed?: boolean }) => Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string; at: string }>
}) => OwnBridgeLive

/** Agent tools exposed by a Layer 5 block alongside the workspace's built-in tools. */
export interface OwnHands {
  find?(words: string, who: OwnWho, box: Box): Promise<string>
  open?(at: string, who: OwnWho, box: Box): Promise<string | null>
}

export interface OwnKeySpec {
  name: string
  fields: Field[]
  line?: Two
  where?: string
}

export interface OwnJob {
  id: string
  name: Two
  every: number
  run(box: Box, keys: GetKeys, signal: AbortSignal, more?: {
    /** An order of another shop that this block fetched itself. It counts once, also when it was sent here as well. */
    takeOrder?: (event: InboundWebhookEvent) => Promise<Response>
    fetch?: typeof fetch
  }): Promise<number | void>
}

export interface OwnDoorConfig {
  open: Door
  /** Explicit Layer 5 capability manifest enforced by `createOwnCompatHost` (default-deny). */
  compat?: OwnCompatManifest
  bridge?: OwnBridge
  jobs?: OwnJob[]
  keys?: OwnKeySpec
  hands?: OwnHands
  outways?: (keys: GetKeys) => Outway[]
  /** What a web shop of ours says of its products, to fill what is empty here at night. Nothing when it is not set up. */
  facts?: (keys: GetKeys, signal: AbortSignal, fetch?: typeof globalThis.fetch) => Promise<OutsideFact[] | null>
  /** Another shop whose orders come in at `<web shop>/webhooks/<this block>`, sealed in its own way. */
  storefront?: (keys: GetKeys, lang?: Lang) => Storefront
  parts?: Record<string, string[]>
  links?: string
  plain?: string[]
}

/** Standard agency operations places enabled by an agency workspace blueprint. */
export const AGENCY_OPS_PLACES = [
  'home', 'day', 'customers', 'tables', 'yes', 'inbox', 'reach',
  'orders', 'bespoke', 'outside', 'retainer', 'money', 'repeats', 'time',
  'checks', 'calendar', 'docs', 'people', 'pay', 'hiring',
  'profit', 'bank', 'cash', 'accounts', 'agents',
  'claims', 'revshare', 'targets', 'post-views', 'client-drive', 'room-automations', 'talk',
] as const

export interface AgencyOpsBlueprint {
  readonly tables: Table[]
  readonly list: List
  readonly ledger: NonNullable<House['ledger']>
  readonly places: readonly string[]
}

/** Pure empty agency-operations structure (tables, onboarding checklist, ledger, places) for Layer 5 blocks. */
export function agencyOpsBlueprint(house: Pick<House, 'currency' | 'zone' | 'lang'>, by: string, now = Date.now()): AgencyOpsBlueprint {
  const t = (en: string, vi: string) => (house.lang === 'vi' ? vi : en)
  const pick = (...all: [string, string, Choice['tone']][]): Choice[] =>
    all.map(([id, label, tone]) => ({ id, label, tone }))
  const project: ModelField = { id: 'project', name: t('Project', 'Dự án'), type: 'link', to: 'projects' }
  const deliverable: ModelField = { id: 'deliverable', name: t('Deliverable', 'Sản phẩm bàn giao'), type: 'link', to: 'deliverables' }
  const tasks: Table = {
    id: 'tasks',
    name: t('Tasks', 'Công việc'),
    one: t('Task', 'Công việc'),
    icon: 'CheckSquare:action',
    order: 1,
    by,
    at: now,
    fields: [
      { id: 'name', name: t('Task', 'Công việc'), type: 'text' },
      {
        id: 'state',
        name: t('Status', 'Trạng thái'),
        type: 'choice',
        options: pick(['todo', t('To do', 'Cần làm'), 'neutral'], ['doing', t('Doing', 'Đang làm'), 'info'], ['done', t('Done', 'Xong'), 'ok']),
      },
      {
        id: 'rank',
        name: t('Priority', 'Ưu tiên'),
        type: 'choice',
        options: pick(['low', t('Low', 'Thấp'), 'neutral'], ['mid', t('Normal', 'Thường'), 'info'], ['high', t('High', 'Cao'), 'warn']),
      },
      { id: 'who', name: t('Owner', 'Phụ trách'), type: 'person' },
      { id: 'due', name: t('Due', 'Hạn'), type: 'date', due: true },
      project,
      deliverable,
    ],
    views: [
      { id: 'all', name: t('All', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] },
      { id: 'board', name: t('By status', 'Theo trạng thái'), kind: 'board', group: 'state', tests: [], sort: [], hidden: [] },
    ],
  }
  const tables: Table[] = [tasks]
  const addTable = (id: string, name: string, one: string, icon: string, options: Choice[], ...extra: ModelField[]) => {
    tables.push({
      id,
      name,
      one,
      icon,
      order: tables.length + 1,
      by,
      at: now,
      fields: [
        { id: 'name', name: one, type: 'text' },
        ...extra.map(f => ({ ...f })),
        { id: 'state', name: t('Status', 'Trạng thái'), type: 'choice', options },
        { id: 'who', name: t('Owner', 'Phụ trách'), type: 'person' },
        { id: 'due', name: t('Due', 'Hạn'), type: 'date', due: true },
      ],
      views: [
        { id: 'all', name: t('All', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] },
        { id: 'board', name: t('By status', 'Theo trạng thái'), kind: 'board', group: 'state', tests: [], sort: [], hidden: [] },
      ],
    })
  }
  addTable('clients', t('Clients', 'Khách hàng'), t('Client', 'Khách hàng'), 'Users:info',
    pick(['new', t('Onboarding', 'Tiếp nhận'), 'warn'], ['active', t('Active', 'Đang làm việc'), 'ok'], ['paused', t('Paused', 'Tạm dừng'), 'neutral']),
    { id: 'inbox', name: t('Shared inbox', 'Hộp thư chung'), type: 'email' })
  addTable('projects', t('Projects', 'Dự án'), project.name, 'Folder:action',
    pick(['brief', t('Scoping', 'Xác định phạm vi'), 'neutral'], ['active', t('In progress', 'Đang làm'), 'info'], ['done', t('Complete', 'Hoàn tất'), 'ok']),
    { id: 'client', name: t('Client', 'Khách hàng'), type: 'link', to: 'clients' })
  addTable('deliverables', t('Deliverables', 'Sản phẩm bàn giao'), deliverable.name, 'Files:info',
    pick(['draft', t('Draft', 'Bản nháp'), 'neutral'], ['review', t('In review', 'Đang duyệt'), 'warn'], ['done', t('Delivered', 'Đã bàn giao'), 'ok']),
    project)
  addTable('approvals', t('Approvals', 'Duyệt'), t('Decision', 'Quyết định'), 'ClipboardCheck:action',
    pick(['pending', t('Awaiting review', 'Chờ duyệt'), 'warn'], ['revise', t('Changes requested', 'Cần sửa'), 'info'], ['approved', t('Approved', 'Đã duyệt'), 'ok']),
    deliverable)
  addTable('client-desk-updates', t('Client desk updates', 'Cập nhật cho khách hàng'), t('Update', 'Cập nhật'), 'MessageSquare:info',
    pick(['draft', t('Internal draft', 'Bản nháp nội bộ'), 'neutral'], ['ready', t('Reviewed', 'Đã xem xét'), 'ok']),
    project,
    { id: 'approval', name: t('Approval', 'Duyệt'), type: 'link', to: 'approvals' })

  let today = new Date(now).toISOString().slice(0, 10)
  try {
    today = new Intl.DateTimeFormat('en-CA', { timeZone: house.zone || 'UTC' }).format(new Date(now))
  } catch { /* fallback to UTC date */ }

  const list: List = {
    id: 'onboarding',
    name: t('Client onboarding', 'Tiếp nhận khách hàng'),
    icon: 'ListChecks:action',
    order: 1,
    by,
    at: now,
    start: today,
    repeat: { every: 'never' },
    who: [by],
    steps: [
      { id: 'scope', ask: 'tick', words: t('Agree on the scope and delivery date', 'Thống nhất phạm vi và ngày bàn giao') },
      { id: 'reviewer', ask: 'tick', words: t('Confirm the reviewer and review date', 'Xác nhận người duyệt và ngày duyệt') },
      { id: 'update', ask: 'tick', words: t('Draft the first client desk update', 'Soạn cập nhật đầu tiên cho khách hàng') },
    ],
  }
  const ledger: NonNullable<House['ledger']> = { on: true, ...(house.currency === 'VND' ? { list: 'vn' as const } : {}) }
  return { tables, list, ledger, places: AGENCY_OPS_PLACES }
}
