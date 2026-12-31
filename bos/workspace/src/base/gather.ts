// origin: siso build. Tiny first-page gatherer reading only `../kinds.ts`: kind names, menu placement, role parts and links.
// Everything that can wait (`told`, `worth`, `wall`, `reach`, `says`, `where`, role rules, settings groups) stands in `./gather-said.ts`.
import * as KIND_MODULES from '../kinds.ts'
import type {
  AskModuleId, FindModuleId, GatheredKey, GatheredKindsOf, LinkBox, LinkedKey,
  ModulePageMeta, PageModuleKey, RolePart, SideGroup, SourceCalls, SourceFields,
} from './kind.ts'

export type GatheredKinds = GatheredKindsOf<typeof KIND_MODULES>
export type GatheredKind = GatheredKey<typeof KIND_MODULES>
export type GatheredLinkedKind = LinkedKey<typeof KIND_MODULES>
export type GatheredPageModule = PageModuleKey<typeof KIND_MODULES>
export type GatheredAskId = AskModuleId<typeof KIND_MODULES>
export type GatheredFindId = FindModuleId<typeof KIND_MODULES>

interface ErasedKindMeta {
  readonly part: RolePart | 'rows' | null
  readonly link?: { href(id: string, box: LinkBox, at?: string): string; name?(one: unknown, box: LinkBox): string }
}

interface ErasedModule {
  readonly id: string
  readonly page?: ModulePageMeta
  readonly kinds: Record<string, ErasedKindMeta>
}

export function gatheredSources(calls: SourceCalls): SourceFields {
  const fields: SourceFields = {}
  for (const mod of Object.values(KIND_MODULES)) {
    if (!mod.source) continue
    const part = mod.source(calls)
    for (const name of Object.keys(part)) if (Object.hasOwn(fields, name)) throw new Error(`Duplicate source method: ${name}`)
    Object.assign(fields, part)
  }
  return fields
}

export const GATHERED_KINDS: GatheredKind[] = []
export const GATHERED_PART = {} as Record<GatheredKind, RolePart | 'rows' | null>
export const GATHERED_PAGE_PART: Partial<Record<string, RolePart>> = {}
export const GATHERED_FEW: string[] = []
export const GATHERED_ALWAYS: string[] = []
export const GATHERED_SIDE_GROUPS: Record<SideGroup, { id: string; after?: string }[]> = {
  sell: [], shelf: [], purse: [], push: [], team: [], keep: [], self: [], alone: [],
}
const links = new Map<string, NonNullable<ErasedKindMeta['link']>>()

for (const mod of Object.values(KIND_MODULES) as unknown as readonly ErasedModule[]) {
  for (const [key, spec] of Object.entries(mod.kinds)) {
    GATHERED_KINDS.push(key as GatheredKind)
    GATHERED_PART[key as GatheredKind] = spec.part
    if (spec.link) links.set(key, spec.link)
  }
  const page = mod.page
  if (!page) continue
  if (page.part) GATHERED_PAGE_PART[mod.id] = page.part
  if (page.few) GATHERED_FEW.push(mod.id)
  if (page.always) GATHERED_ALWAYS.push(mod.id)
  if (!page.aside && page.sideGroup !== null) {
    const side = page.sideGroup ?? (page.group === 'day' ? undefined : page.group)
    if (side) GATHERED_SIDE_GROUPS[side].push(page.after ? { id: mod.id, after: page.after } : { id: mod.id })
  }
}

export const gatheredHref = (of: string, id: string, box: LinkBox, at?: string): string | undefined =>
  links.get(of)?.href(id, box, at)

export const gatheredName = (of: string, id: string, box: LinkBox): string | undefined => {
  const name = links.get(of)?.name
  if (!name) return undefined
  const item = box.one(of, id)
  return item ? name(item, box) : ''
}
