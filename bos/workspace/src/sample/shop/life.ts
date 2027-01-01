// origin: siso build. The days of the people in the made-up home shop, laid over its year: what they have to do and when they work, what they
// wrote down, keep and share, and what helps them.
import { Box } from '../../base/box.ts'
import { memorySource } from '../../base/browser.ts'
import type { Held, House, Lang, Table } from '../../base/model.ts'
import { byNeed, itemsOf } from '../../stock/shelf.ts'
import { asked } from './asked.ts'
import { helpers } from './helpers.ts'
import { hoursOf } from './hours.ts'
import { kept } from './keep.ts'
import { pages } from './pages.ts'
import { rounds } from './rounds.ts'
import { todo } from './todo.ts'
import type { Item } from './goods.ts'
import { dayOf, midnight, type Year } from './year.ts'

/** What the shelves say: what has to be ordered, the most pressing first, and what lies there and nobody has bought for three months. */
export interface Shelves { low: { item: Item; left: number }[]; still: Item[] }
function shelvesOf(held: Held, { now, items, levels }: Year): Shelves {
  const box = new Box(memorySource(), held), table = box.one('table', 'products')!, by = new Map(items.map((one) => [one.id, one])), sold = new Set((held.order ?? []).filter((one) => one.state !== 'draft' && one.at > midnight(now, -90)).flatMap((one) => one.lines.map((line) => line.stock!)))
  return { low: byNeed(itemsOf(box, table, undefined, dayOf(now)).filter((one) => one.order)).map((one) => ({ item: by.get(one.row.id)!, left: levels.get(one.row.id) ?? 0 })), still: items.filter((one) => !sold.has(one.id) && (levels.get(one.id) ?? 0) > 0).sort((a, z) => z.price - a.price) }
}

export function lifeOf(held: Held, year: Year, { lang, currency, pictures, tasks, by }: { lang: Lang; currency: string; pictures: string; tasks: Table; by: string }): Held {
  const shelves = shelvesOf(held, year), todos = todo(year, held, { lang, table: tasks, by, shelves })
  // The hours in the office went to a customer, a supplier or one piece of work, never to a yes or a no.
  const task = (id: string, word: RegExp) => todos.find((one) => (one.values.who as string[]).includes(id) && word.test(String(one.values.name)))?.id ?? [], trade = [...new Set(year.held.order.filter((one) => year.ways.get(one.id) === 'trade').slice(-6).map((one) => one.row!))], offer = (held.order ?? []).find((one) => one.quote && one.quote.step !== 'yes' && one.row)?.row ?? []
  const whose = new Map<string, string[]>([['nora', ['dovetail', offer].flat()], ['petra', ['loomfield', 'greengate', 'wickandwire']], ['bram', trade], ['suki', [task('suki', /rugs|thảm/)].flat()], ['idris', [task('idris', /Window|tủ kính/)].flat()]])
  const hours = hoursOf(year, { lang, tasks: whose }), row = [...(held.row ?? []), ...todos], was = asked(year, held, lang), all: Held = { ...held, row, thread: [...(held.thread ?? []), ...was.thread], turn: [...(held.turn ?? []), ...was.turn] }
  const { road, ...did } = helpers(year, all, { lang, currency, tasks, shelves })
  return { row, thread: all.thread, turn: all.turn, ...hours, notice: [...(held.notice ?? []), ...hours.notice], ...rounds(year, all, { lang, currency, table: tasks.id }), ...did, ...kept(year, { lang, currency, pictures }), ...pages(year, all, { lang, pictures, tasks }), house: held.house!.map((one): House => ({ ...one, road })) }
}
