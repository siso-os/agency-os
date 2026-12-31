// origin: siso build. Late/server gatherer reading `../said-kinds.ts` and `../kinds.ts`: words for history, agent reach,
// worth, customer walls, role rules, settings groups and lines. Never imported by the first page.
import * as KIND_MODULES from '../kinds.ts'
import { GATHERED_LINES, GATHERED_SAID } from '../said-kinds.ts'
import type { GatheredKind, GatheredKinds } from './gather.ts'
import type { LinkBox, MenuGroup, ModulePageMeta, Reach } from './kind.ts'
import type { KindPlace, RoleSeesCtx, SaidSpec, ToldAbout, WallLook } from './said-kind.ts'

export { GATHERED_LINES } from '../said-kinds.ts'

interface ErasedModule { readonly id: string; readonly page?: ModulePageMeta }
const mods = Object.values(KIND_MODULES) as unknown as readonly ErasedModule[]
export const GATHERED_MODULE_IDS: readonly string[] = mods.map((mod) => mod.id)
export const GATHERED_PAGES: readonly string[] = mods.flatMap((mod) => (mod.page && !mod.page.aside ? [mod.id] : []))
export const GATHERED_GROUPS: Record<MenuGroup, string[]> = {
  day: [], keep: [], sell: [], shelf: [], purse: [], push: [], team: [], self: [],
}
for (const mod of mods) if (mod.page && !mod.page.aside) GATHERED_GROUPS[mod.page.group].push(mod.id)

interface ErasedSaid {
  readonly worth: 'free' | 'sum' | 'any'
  readonly reach: Reach
  readonly opensUp?: (was: unknown, now: unknown) => boolean
  readonly opensUpNull?: (was: unknown) => boolean
  readonly says: 'no' | 'always' | ((was: unknown, now: unknown, who: string) => boolean)
  readonly wall: 'open' | ((one: unknown, look: WallLook) => boolean)
  readonly roleSees?: (one: unknown, ctx: RoleSeesCtx) => boolean | undefined
  readonly roleOwn?: (one: unknown, ctx: RoleSeesCtx) => boolean
  readonly roleMe?: readonly string[]
  readonly where?: (id: string, box: LinkBox) => KindPlace | null
  readonly told: {
    en: Record<string, string>
    vi: Record<string, string>
    about(one: unknown, id: string, here: boolean, box: LinkBox): ToldAbout
    says?(how: 'new' | 'changed' | 'gone', was: unknown, now: unknown): string | undefined
  }
}

const entries = Object.entries(GATHERED_SAID) as [GatheredKind, ErasedSaid][]
const byKind = new Map<string, ErasedSaid>(entries)

export const GATHERED_WORTH = Object.fromEntries(entries.map(([key, spec]) => [key, spec.worth])) as Record<GatheredKind, 'free' | 'sum' | 'any'>
export const GATHERED_ABOUT = Object.fromEntries(entries.map(([key, spec]) => [key, spec.reach])) as Record<GatheredKind, Reach>
export const GATHERED_SAYS = Object.fromEntries(entries.map(([key, spec]) => [key, spec.says])) as {
  [K in GatheredKind]: SaidSpec<GatheredKinds[K]>['says']
}
export const GATHERED_WALL = Object.fromEntries(entries.map(([key, spec]) => [key, spec.wall])) as {
  [K in GatheredKind]: SaidSpec<GatheredKinds[K]>['wall']
}
export const GATHERED_ROLE_ME: Partial<Record<GatheredKind, readonly string[]>> = Object.fromEntries(
  entries.flatMap(([key, spec]) => (spec.roleMe ? [[key, spec.roleMe]] : [])),
)
export const GATHERED_TOLD_EN: Record<string, string> = Object.fromEntries(
  entries.flatMap(([key, spec]) => Object.entries(spec.told.en).map(([verb, words]) => [`${key}.${verb}`, words])),
)
export const GATHERED_TOLD_VI: Record<string, string> = Object.fromEntries(
  entries.flatMap(([key, spec]) => Object.entries(spec.told.vi).map(([verb, words]) => [`${key}.${verb}`, words])),
)

export const gatheredOpensUp = (of: string, was: unknown, now: unknown): boolean =>
  now ? (byKind.get(of)?.opensUp?.(was, now) ?? false) : (!!was && (byKind.get(of)?.opensUpNull?.(was) ?? false))

export const gatheredRoleSees = (of: string, item: unknown, ctx: RoleSeesCtx): boolean | undefined =>
  byKind.get(of)?.roleSees?.(item, ctx)

export const gatheredRoleOwn = (of: string, item: unknown, ctx: RoleSeesCtx): boolean | undefined =>
  byKind.get(of)?.roleOwn?.(item, ctx)

export const gatheredWhere = (of: string, id: string, box: LinkBox): KindPlace | null | undefined => {
  const spec = byKind.get(of)
  return spec?.where ? spec.where(id, box) : undefined
}

export const gatheredToldAbout = (of: string, item: unknown, id: string, here: boolean, box: LinkBox): ToldAbout | undefined =>
  byKind.get(of)?.told.about(item, id, here, box)

export const gatheredToldSays = (of: string, how: 'new' | 'changed' | 'gone', was: unknown, now: unknown): string | undefined => {
  const verb = byKind.get(of)?.told.says?.(how, was, now)
  return verb ? (verb.includes('.') ? verb : `${of}.${verb}`) : undefined
}

// The lists name a module by a word of the language (`postViews`), its page by its own id (`post-views`).
const lineOf = new Map(Object.entries(KIND_MODULES).flatMap(([key, mod]) => (key in GATHERED_LINES ? [[mod.id as string, GATHERED_LINES[key as keyof typeof GATHERED_LINES]] as const] : [])))
export const gatheredLine = (id: string, lang: 'en' | 'vi'): string | undefined => lineOf.get(id)?.[lang]
