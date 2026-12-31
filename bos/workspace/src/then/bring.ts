// origin: siso build. What of the page on the screen is other than it was, and how it comes back: as an edit made now, like any other.
import type { Box } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { same } from '../base/merge.ts'
import type { Kind, Kinds } from '../base/model.ts'
import { financial, parent, recoverable } from './bin.ts'
import { empty, fixed } from '../fields/values.ts'

export interface Lost { of: Kind; id: string; name: string; /** What of it is other now: names of fields. Nothing: all of it is gone. */ bits?: string[] }
type Thing = Record<string, unknown>
/** What makes a thing what it is. Who had it last and when is not that, nor who saw it. */
const TOLD = new Set(['id', 'at', 'by', 'made', 'seen', 'read', 'hands', 'bin', 'order', 'back', 'edited'])
const other = (a: Thing, z: Thing) => [...new Set([...Object.keys(a), ...Object.keys(z)])].filter((key) => !TOLD.has(key) && !same(a[key], z[key]))
const PARTS: Partial<Record<Kind, (box: Box, id: string) => [Kind, { id: string }[]][]>> = {
  board: () => [],
  doc: (box, id) => [['doc', box.all('doc').filter(one => one.parent === id)]],
  list: (box, id) => [['round', box.all('round').filter(one => one.list === id)]],
  day: (box, id) => [['day', box.all('day').filter(one => one.of?.day === id)]],
  flow: (box, id) => [['case', box.all('case').filter(one => one.flow === id)]],
  table: (box, id) => [['row', box.all('row').filter((one) => one.table === id)]],
  screen: (box, id) => [['part', box.all('part').filter((one) => one.screen === id)]],
  panel: (box, id) => [['card', box.all('card').filter((one) => one.panel === id)]],
}
const OF: Record<string, Kind> = { tables: 'table', docs: 'doc', boards: 'board', checks: 'list', calendar: 'day', files: 'file', flow: 'flow', screens: 'screen' }

/** `path` is the address of the page. */
export function lostAt(then: Box, live: Box, [module = '', id, how, row]: string[]): Lost[] {
  const of = module === 'numbers' ? 'panel' : OF[module], out: Lost[] = [], known = module === 'numbers' ? how : id
  if (!of) return out
  const look = (of: Kind, was: { id: string; bin?: number }) => {
    if (was.bin || financial(of, then.one(of, was.id)!)) return
    const now = live.one(of, was.id) as ({ id: string; bin?: number } & Thing) | undefined, name = String((was as unknown as Thing).title ?? (was as unknown as Thing).name ?? '') || nameOf(then)(of, was.id)
    if (!now || now.bin) { out.push({ of, id: was.id, name }); return }
    if (now === was) return
    if (of !== 'row') { const bits = other(was as unknown as Thing, now); if (bits.length && of !== 'table') out.push({ of, id: was.id, name, bits: [] }); return }
    const a = (was as unknown as Kinds['row']).values, z = (now as unknown as Kinds['row']).values, fields = live.one('table', (was as unknown as Kinds['row']).table)?.fields ?? [], bits = fields.filter((one) => !fixed(one) && !same(a[one.id], z[one.id]) && !(empty(a[one.id]) && empty(z[one.id]))).map((one) => one.name)
    if (bits.length) out.push({ of, id: was.id, name, bits })
  }
  if (how === 'row' && row) { const one = then.one('row', row); if (one) look('row', one); return out }
  const main = known ? then.one(of, known) : undefined
  if (main) { look(of, main as never); for (const [kind, some] of PARTS[of]?.(then, main.id) ?? []) for (const one of some) look(kind, one) }
  // An overview: what is gone from it.
  else if (!known) for (const one of then.all(of)) { const was = out.length; look(of, one as never); if (out[was]?.bits) out.length = was }
  return out
}

/** They come back as they were, in one step that undo takes back. */
export function bring(then: Box, live: Box, some: Lost[]) {
  const at = Date.now(), by = live.me
  // Validate the entire selection before touching the box. A selected parent includes only missing children.
  const group = new Map<string, Lost>()
  const include = (lost: Lost): boolean => {
    const { of, id } = lost, key = of + '/' + id, item = then.one(of,id)
    if (!recoverable.has(of) || !item || financial(of,item)) return false
    if (group.has(key)) return true
    const up = parent(of,item)
    if (up && !live.one(...up) && !group.has(up.join('/')) && !some.some(one => one.of === up[0] && one.id === up[1])) return false
    group.set(key,lost)
    if (lost.bits) return true
    for (const [kind, items] of PARTS[of]?.(then,id) ?? []) for (const child of items) {
      const now = live.one(kind, child.id), old = then.one(kind, child.id)!
      if ('bin' in old && old.bin || now && !('bin' in now && now.bin)) continue
      if (!include({of:kind,id:child.id,name:''})) return false
    }
    return true
  }
  if (!some.every(include)) return false
  live.together(() => {
    for (const { of, id } of group.values()) {
      const was = then.one(of, id) as (Thing & { id: string }) | undefined, now = live.one(of, id) as Thing | undefined
      if (!was) continue
      if (!now) { live.put(of, { ...was, bin: undefined, by, at } as never); continue }
      const part: Thing = { by, at, bin: undefined }
      for (const key of other(was, now)) part[key] = key === 'values' ? { ...(now.values as Thing), ...(was.values as Thing) } : was[key]
      live.patch(of, id, part as never)
    }
  })
  return true
}
