// origin: siso build. All four collections share one stream position, including
// collections too small to need a second page.
import { PAGED, type Held, type Kind, type Kinds } from './model.ts'
import type { Overview } from '../today/board.ts'

export type RecentOrder = Pick<Kinds['order'], 'id' | 'number' | 'who' | 'at'> & { lines: { words: string; count: number }[] }

export interface Opening {
  at: number
  installationId: string
  held: Held
  overview?: Overview
  /** There are figures, and they are still being worked out: the time zone they are counted in. They are asked for by themselves (`/figures`). */
  soon?: string
  counts?: Partial<Record<Kind, number>>
  parts?: string
  pageSize?: number
  preview?: Held
}
export type OpeningView = (held: Held, overview: Overview | 'soon' | undefined, counts: Partial<Record<Kind, number>>) => void

/** `far`: products without their long texts (`base/far.ts`). An older server sends them along. */
export async function fill(all: Opening, get: <T>(path: string) => Promise<T>, kinds: readonly Kind[] = PAGED, far = false) {
  const limit = all.pageSize === 2000 ? 2000 : 250
  const held = { ...all.held }
  for (const kind of PAGED) {
    if (!kinds.includes(kind)) continue
    const total = all.counts?.[kind] ?? 0
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid collection size')
    const items: Kinds[Kind][] = [], seen = new Set<string>()
    let cursor: string | null = [all.parts, kind, 0].join(':')
    while (items.length < total) {
      const page: { at: number; total: number; rows: Kinds[Kind][]; nextCursor: string | null } =
        await get('/k/' + kind + '?limit=' + limit + (far && kind === 'row' ? '&far=1' : '') + '&cursor=' + encodeURIComponent(cursor!))
      if (page.at !== all.at || page.total !== total || !Array.isArray(page.rows) || !page.rows.length ||
        page.rows.length > limit || items.length + page.rows.length > total) throw new Error('Incomplete workspace page')
      for (const item of page.rows) {
        if (!item?.id || seen.has(item.id)) throw new Error('Invalid workspace record')
        seen.add(item.id)
        items.push(item)
      }
      cursor = page.nextCursor
      if (items.length < total ? !cursor : cursor !== null) throw new Error('Incomplete workspace collection')
    }
    Object.assign(held, { [kind]: items })
  }
  return held
}
