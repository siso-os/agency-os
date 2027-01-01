// origin: siso build. The made-up home shop as its web page sees it: orders that wait for a yes with their goods kept for them, and people who want to
// hear when a thing is back. It only adds to what
// the year already wrote, so every sum of it still agrees.
import type { Held, Kept, Lang, Order, Row, Stall, Trip, Wait } from '../../base/model.ts'
import type { World } from '../../base/line.ts'
import { newKey } from '../../doors/keys.ts'
import { WAITS_DAYS } from '../../order-rules/waits.ts'
import { freeIn } from '../../stock/lots.ts'
import { lotsOf } from '../../stock/stock.ts'
import { TABLE } from './goods.ts'
import type { Buyer } from './people.ts'
import { dayOf } from './year.ts'

const DAY = 86_400_000
export function webshopOf(held: Held, { now, lang, buyers }: { now: number; lang: Lang; buyers: readonly Buyer[] }): Pick<Held, 'order' | 'trip' | 'site' | 'wait' | 'stall' | 'file' | 'row'> {
  const trip: Trip[] = [], taken = new Map<string, number>(), table = (held.table ?? []).find((one) => one.id === TABLE), rows = new Map((held.row ?? []).map((one) => [one.id, one]))
  const world = { all: (of: string) => held[of as 'trip'] ?? [], one: (of: string, id: string) => (held[of as 'trip'] ?? []).find((one) => one.id === id) } as unknown as World
  const order = (held.order ?? []).map((one, n): Order => {
    if (one.state !== 'draft' || one.from !== 'web' || one.quote || !table) return one
    const lines = one.lines.map((line) => {
      const row = rows.get(line.stock ?? ''); let open = row?.lots ? line.count : 0
      for (const cell of open ? lotsOf(world, table, row!, dayOf(now))?.cells ?? [] : []) { const at = `${cell.batch.id} ${cell.place}`, took = Math.min(open, Math.floor(freeIn(cell)) - (taken.get(at) ?? 0)); if (!(took > 0)) continue; open -= took; taken.set(at, (taken.get(at) ?? 0) + took); trip.push({ id: `tw-${one.id}-${line.id}-${trip.length}`, row: row!.id, batch: cell.batch.id, do: 'keep', n: took, on: dayOf(one.at), at: one.at, by: one.by, place: cell.place, order: one.id, who: one.who }) }
      return open > 0 && open < line.count ? { ...line, count: line.count - open } : line
    })
    return { ...one, lines, placed: { way: 'door', ...(one.place ? { to: one.place } : {}), phone: `+44 20 7946 0${String(700 + n % 200)}`, pay: n % 2 ? 'delivery' : 'transfer', lang, thread: '', holds: { until: one.at + WAITS_DAYS * DAY } } }
  })
  const all = [...(held.trip ?? []), ...trip], then = { all: (of: string) => (of === 'trip' ? all : held[of as 'trip'] ?? []), one: world.one } as unknown as World, homes = buyers.filter((one) => !one.trade)
  const free = (id: string) => { const row = rows.get(id)!; return (lotsOf(then, table!, row, dayOf(now))?.cells ?? []).reduce((n, cell) => n + Math.max(0, Math.floor(freeIn(cell))), 0) }, sold = table ? [...rows.values()].filter((one) => one.table === TABLE && !one.bin && one.lots) : [], away = sold.filter((one) => free(one.id) === 0), few = sold.find((one) => free(one.id) === 1)
  const waits = (id: string | undefined, some: [days: number, buyer: number, from: Wait['from'], n: number, mail: boolean, told?: number][]): Wait[] => (id ? some.map(([days, buyer, from, n, mail, told], k): Wait => { const who = homes[buyer % homes.length]!, at = now - days * DAY; return { id: `wait-${id}-${k}`, thing: id, n, who: { name: who.name, ...(mail ? { email: `${who.id}@mail.example` } : { phone: `442079460${300 + buyer}` }) }, row: who.id, from, lang, yes: at, by: from === 'web' ? 'pip' : 'mai', at, ...(told ? { told: { at: now - told * DAY, how: mail ? 'mail' : 'hand', by: 'mai' } } : {}) } }) : [])
  const stall: Stall[] = [{ id: 'stall-1', name: lang === 'vi' ? 'Chợ Bến Cảng' : 'Harbour Market', way: 'feed', key: newKey(), on: true, keep: 2, price: 'market', by: 'idris', at: now - 40 * DAY, read: now - DAY / 8 }, { id: 'stall-2', name: lang === 'vi' ? 'Trang nhà bạn' : 'The Friendly Barn', way: 'feed', key: newKey(), on: true, keep: 1, by: 'idris', at: now - 12 * DAY, read: now - 2 * DAY }]
  const { file, row } = shelves(held, sold.map((one) => one.id), { now, lang })
  return { stall, file, row, wait: [...waits(away[0]?.id, [[9, 14, 'web', 1, true], [6, 33, 'till', 2, false], [2, 51, 'chat', 1, false]]), ...waits(away[1]?.id, [[4, 60, 'web', 1, true]]), ...waits(few?.id, [[21, 71, 'web', 1, true, 5], [5, 27, 'till', 1, false], [3, 45, 'web', 1, true]])], order, trip: all, site: (held.site ?? []).map((one) => (one.kind === 'shop' ? { ...one, shop: { ...one.shop!, asks: { days: WAITS_DAYS }, back: true } } : one)) }
}
/** Some of the products have a shelf of pictures: one with an older version, and a few whose picture is too small while a better one lies ready. */
function shelves(held: Held, sold: readonly string[], { now, lang }: { now: number; lang: Lang }): { file: Kept[]; row: Row[] } {
  const some = new Set(sold.slice(0, 40)), file: Kept[] = [], word = lang === 'vi' ? { front: 'mặt trước', small: 'bản nhỏ' } : { front: 'front', small: 'small' }; let n = 0
  const row = (held.row ?? []).map((one): Row => {
    const at = one.table === TABLE && some.has(one.id) ? String([one.values.picture ?? ''].flat()[0] ?? '') : ''; if (!at.endsWith('-800.webp')) return one
    const k = n++, low = at.replace('-800.webp', '-320.webp'), pic = (id: string, url: string, wide: number, day: number, more: Partial<Kept> = {}): Kept => ({ id: `pic-${one.id}${id}`, name: `${String(one.values.name)}, ${wide < 800 ? word.small : word.front}.webp`, folder: null, type: 'image/webp', size: wide < 800 ? 9_200 : 41_000, by: k % 2 ? 'idris' : 'suki', at: now - (day + k) * DAY, url, wide, high: wide, shows: [one.id], ...more })
    if (k % 13 === 4) { file.push(pic('-low', low, 320, 90), pic('', at, 800, 6)); return { ...one, values: { ...one.values, picture: [low, ...[one.values.picture ?? []].flat().slice(1)] } } }
    file.push(...(k % 13 === 1 ? [pic('-1', low, 320, 120, { version: { of: `pic-${one.id}-1`, n: 1, old: true } }), pic('', at, 800, 20, { version: { of: `pic-${one.id}-1`, n: 2 } })] : [pic('', at, 800, 30)])); return one
  })
  return { file, row }
}
