// origin: siso build. Where an agent stands after a tool: at what it wrote last, or at what it opened. People see it there, and can go along.
import type { Box } from '../base/box.ts'
import { gatheredWhere } from '../base/gather-said.ts'
import type { LinkBox } from '../base/kind.ts'
import { same } from '../base/merge.ts'
import type { Change, Kind, Place, Row } from '../base/model.ts'
import { addressOf, tableBy } from './names.ts'

const at = (path: string, of: Kind, item: string, on?: string): Place => ({ path, of, item, ...(on ? { on } : {}) })
function thing(box: Box, of: Kind, id: string): Place | null {
  const own = gatheredWhere(of, id, box as unknown as LinkBox)
  if (own !== undefined) return own as Place | null
  switch (of) {
    case 'table': return at(`tables/${id}`, of, id)
    case 'row': { const row = box.one('row', id); return row ? at(`tables/${row.table}`, 'table', row.table, `${id}/`) : null }
    case 'room': return at(`talk/${id}`, of, id)
    case 'message': case 'later': { const said = box.one(of, id); return said ? at(`talk/${said.room}`, 'room', said.room) : null }
    case 'pitch': return at(`posts/at/${id}`, of, id)
    case 'copy': return at(`words/check/${id}`, of, id)
    case 'advert': return at(`adverts/at/${id}`, of, id)
    case 'route': return at(`posts/links/${id}`, of, id)
    case 'stay': return at(`people/${id}/start`, 'person', id)
    case 'job': case 'deed': return at(`agents/${id}`, of, id)
    case 'person': return at(`people/${id}`, of, id)
    default: return null
  }
}
/** Where an edit was made: the row and the field of it, if it was one. */
export function placeOf(box: Box, { of, item, was, now }: Change): Place | null {
  const place = thing(box, of, item)
  if (!place || of !== 'row') return place
  const z = (now as Partial<Row> | null)?.values ?? {}, a = (was as Partial<Row> | null)?.values ?? {}, field = Object.keys(z).find((one) => !same(z[one], a[one]))
  return field ? { ...place, on: `${item}/${field}` } : place
}
export function whereIs(box: Box, message: unknown, step: Change[]): Place | null {
  const wrote = step.findLast(({ of, now, by }) => !!now && by === box.me && !['notice', 'deed', 'past'].includes(of))
  if (wrote) {
    const place = placeOf(box, wrote)
    return place && { ...place, does: 'writes' }
  }
  const { method, params } = (message ?? {}) as { method?: string; params?: { name?: string; arguments?: Record<string, unknown> } }, given = params?.arguments ?? {}
  if (method !== 'tools/call') return null
  const said = [given.what, given.on, given.to, given.table].find((one): one is string => typeof one === 'string'), address = said ? addressOf(said) : null
  if (address && box.one(address[0], address[1])) return thing(box, ...address)
  if (typeof given.table === 'string') try { return thing(box, 'table', tableBy(box, given.table).id) } catch { return null }
  return params?.name === 'look' ? { path: 'home' } : params?.name === 'outside' ? { path: 'outside' } : params?.name === 'rota' ? { path: 'rota' } : null
}
