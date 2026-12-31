// origin: siso build. Type-only contract for each module's `said.ts`: words for history, agent reach, worth, customer walls,
// role rules, and agent places. Never imported by the first page.
import type { LinkBox, ModuleKindsMap, Reach, RolePart } from './kind.ts'
import type { Person } from './model.ts'

export interface WallLook {
  row(id: string | undefined): boolean
  thing(of: string | undefined, id: string | undefined): boolean
  on(at: { of?: string; id?: string } | undefined): boolean
  name(words: string | undefined): boolean
  says(words: string | undefined): boolean
  ofThem(one: { row?: string; order?: string; bill?: string; thread?: string }): boolean
  fileHushed(id: string, cell?: readonly string[]): boolean
}

export interface RoleSeesCtx {
  who: Person
  partOf(part: RolePart): 'none' | 'own' | 'all'
  whole(part: RolePart): boolean
  own(id: string | undefined): boolean
  ours(id: string | undefined): boolean
  above(id: string | undefined): boolean
  one(of: string, id: string | undefined): unknown
  sees(of: string, item: unknown): boolean
}

export interface ToldAbout { name: string; where: string; at: string; href?: string }

export interface KindPlace<K extends string = string> {
  path: string
  of?: K
  item?: string
  on?: string
}

export interface KindTold<T> {
  /** Keyed by verb (`new`, `changed`, `gone`, or custom); prefixed with `<kind>.` into `hands/told.ts`. */
  readonly en: Readonly<Record<string, string>>
  readonly vi: Readonly<Record<string, string>>
  about(one: T, id: string, here: boolean, box: LinkBox): ToldAbout
  /** Optional custom verb key (without `<kind>.` prefix unless it contains `.`), e.g. `'sent'`, `'terms'`. */
  says?(how: 'new' | 'changed' | 'gone', was: T | null, now: T | null): string | undefined
}

export interface SaidSpec<T> {
  readonly worth: 'free' | 'sum' | 'any'
  readonly reach: Reach
  readonly opensUp?: (was: T | null, now: T) => boolean
  readonly opensUpNull?: (was: T) => boolean
  readonly says: 'no' | 'always' | ((was: T | null, now: T | null, who: string) => boolean)
  readonly wall: 'open' | ((one: T, look: WallLook) => boolean)
  readonly roleSees?: (one: T, ctx: RoleSeesCtx) => boolean | undefined
  readonly roleOwn?: (one: T, ctx: RoleSeesCtx) => boolean
  readonly roleMe?: readonly string[]
  readonly where?: (id: string, box: LinkBox) => KindPlace | null
  readonly told: KindTold<T>
}

export type SaidFor<M> = { [K in keyof ModuleKindsMap<M>]: SaidSpec<ModuleKindsMap<M>[K]> }

export interface PageLine { readonly en: string; readonly vi: string }
