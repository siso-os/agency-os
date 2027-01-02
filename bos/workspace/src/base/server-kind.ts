// origin: siso build. Type-only contract for each module's `server.ts`. Zero runtime code; lives in `base/` so modules never depend on `server/`.
import type { Box } from './box.ts'
import type { CarrierFactoryInput, CountryPack } from './country-pack.ts'
import type { ModuleKindsMap, Why } from './kind.ts'
import type { Change, Kind, Kinds, Person, Room, Shift, Week } from './model.ts'

export type ServerHere = Pick<Box, 'one' | 'all'>

export interface SeesCtx {
  here: ServerHere
  inside(me: Person): boolean
  tills(me: Person): boolean
  customers(me: Person): boolean
  books(here: ServerHere, me: Person): boolean
  over(here: ServerHere, me: Person, who: string): boolean
  ofRow(here: ServerHere, me: Person, id: string): boolean
  paysFor(here: ServerHere, me: Person | undefined): boolean
  isOwner(me: Person | undefined): boolean
  isAbove(here: ServerHere, a: string, b: string): boolean
  sees<K extends Kind>(here: ServerHere, who: string, of: K, item: Kinds[K]): boolean
  seenBy<K extends Kind>(here: ServerHere, who: string, of: K, item: Kinds[K]): boolean
  inRoom(me: Person, room: Room | undefined): boolean
  seesOther(): readonly SeesOther[]
}

export type SeesFn<T> = (me: Person, item: T, ctx: SeesCtx) => boolean

/** Optional hooks when a module grants sight of records belonging to base kinds (`shift`, `week`). */
export interface SeesOther {
  shift?: (here: ServerHere, me: Person, one: Pick<Shift, 'on'>) => boolean
  week?: (here: ServerHere, me: Person, one: Pick<Week, 'who' | 'monday'>) => boolean
}

export interface WritesCtx<T> {
  me: Person
  was: T | null
  now: T | null
  here: ServerHere
  app?: string
  isOwner(me: Person | undefined): boolean
  books(here: ServerHere, me: Person): boolean
  paysFor(here: ServerHere, me: Person | undefined): boolean
  same(a: unknown, z: unknown): boolean
  sees<K extends Kind>(here: ServerHere, who: string, of: K, item: Kinds[K]): boolean
  only(was: object, now: object, keys: string[]): boolean
  moved(was: object, now: object): string[]
  ownKey(me: Person, was: Record<string, unknown> | undefined, now: Record<string, unknown> | undefined): boolean
  touched(asked: { me: Person; was: { by?: string } | null; now: { by?: string } | null }): true | Why
  inRoom(me: Person, room: Room | undefined): boolean
  saysMore(item: unknown): boolean
}

export type WritesFn<T> = (asked: WritesCtx<T>) => true | Why

export type SignedFn<T> = (who: string, was: T | null, now: T | null, here?: ServerHere) => T | null

export interface PlainlyCtx {
  here: ServerHere
  who: string
  me: Person | undefined
  paysFor(here: ServerHere, me: Person | undefined): boolean
}

export type PlainlyFn<T> = <S>(item: T, some: S, ctx: PlainlyCtx) => S

export interface TurnsSightCtx {
  here: ServerHere
  who: string
  item: string
  was: unknown
  now: unknown
  isGuest(me: Person): boolean
  seenBy<K extends Kind>(here: ServerHere, who: string, of: K, item: Kinds[K]): boolean
  inRoom(me: Person, room: Room | undefined): boolean
}

export type TurnsSightFn = (ctx: TurnsSightCtx) => boolean

// Links are tried in order. A row on an invoice takes precedence over its order.
// '*' means the whole record. Dotted paths descend through lists as well as objects.
export type ForgetRule = 'open' | { via: string[]; fields: '*' | string[] }

export interface WalkCtx {
  base: { by: string; at: number }
  made: { by: string; at: number; made: number }
  ann: string
  COST: number
  KEY: string
  day: number
  iso: string
  mark(place: string): string
}

export type WalkFn<T> = (ctx: WalkCtx) => T[]

export type SeesFor<M> = { [K in keyof ModuleKindsMap<M>]: SeesFn<ModuleKindsMap<M>[K]> }
export type WritesFor<M> = { [K in keyof ModuleKindsMap<M>]: WritesFn<ModuleKindsMap<M>[K]> }
export type SignedFor<M> = { [K in keyof ModuleKindsMap<M>]?: SignedFn<ModuleKindsMap<M>[K]> }
export type PlainlyFor<M> = { [K in keyof ModuleKindsMap<M>]?: PlainlyFn<ModuleKindsMap<M>[K]> }
export type TurnsSightFor<M> = { [K in keyof ModuleKindsMap<M>]?: TurnsSightFn }
export type ForgetFor<M> = { [K in keyof ModuleKindsMap<M>]: ForgetRule }
export type WalkFor<M> = { [K in keyof ModuleKindsMap<M>]: WalkFn<ModuleKindsMap<M>[K]> }

/** Prefix-scoped sealed secret storage for a module request. */
export interface ScopedSecrets {
  readonly ready: boolean
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
}

/** Prefix-scoped private file storage for a module request. */
export interface ScopedFiles {
  get(key: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string; by: string } | null>
  put(key: string, file: { bytes: Uint8Array<ArrayBuffer>; type: string; by: string }): Promise<void>
}

/** Requests see detached records as the caller sees them. Only the server applies the returned changes. */
export interface ModuleCall {
  who: string
  here: ServerHere
  body: Record<string, unknown>
  query: URLSearchParams
  bytes?: Uint8Array<ArrayBuffer> | null
  secrets?: ScopedSecrets
  files?: ScopedFiles
  /** Whether a line of a sale goes for less than it costs, by all the shop knows: `here` may hide the cost from whoever asks. */
  underCost?: (line: { stock?: string; supplierRow: string; supplierCode?: string; sellPrice: number }) => boolean
  /** Pre-indexed supplier stock per visible product row; anonymized for hiddenSupplier callers and price-stripped per #2311. */
  supplierAvailability?: (now: number) => unknown
  /** For somebody who is told no suppliers: her board of bare lines and her press, made on the whole shop so that only the answer reaches her (`supply/bare.ts`). */
  bare?: { board(now: number): { status: number; body: object }; ask(body: Record<string, unknown>, now: number): { status: number; body: object; changes?: Change[] } }
  /** Per-caller cached incremental supplier matching state so match endpoints skip cloning and re-matching untouched lines. */
  supplierWork?: (now: number) => unknown
  own?: <K extends Kind>(of: K, id: string) => Kinds[K] | undefined
  commit?: (changes: Change[]) => Promise<boolean>
  /** Optional carrier adapter factories from the mounted CountryPack (country-neutral). */
  carrierFactories?: CountryPack['carriers']
  /** Optional server-injected carrier HTTP transport (respects ZERO_EGRESS and offline test stubs). */
  carrierPost?: CarrierFactoryInput['post']
  /** Optional server environment reader for carrier credentials and non-production loopback guard. */
  carrierEnv?: (name: string) => string | undefined
}
export type ModuleReply = { value: unknown } | { changes: Change[] } | { response: Response }
export type ModuleRequest = { path: `/${string}` } & (
  | {
      method: 'GET' | 'POST'
      who: 'owner' | 'person' | 'agent'
      fresh?: true
      raw?: true
      secrets?: `${string}/`
      files?: `${string}/`
      own?: Kind
      write?: 'direct' | 'held'
      run(call: ModuleCall): ModuleReply | Promise<ModuleReply>
    }
  | { method: 'POST'; who: 'person'; customerPage: 'in' | 'shut' | 'link' }
)
