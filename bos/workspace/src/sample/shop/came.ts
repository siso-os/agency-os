// origin: siso build. What brought the customers of the made-up shop: its short links, what the orders of the web carry, what people said at the counter, and
// a good part of which nobody knows anything. Drawn from the name of each order, so it is the same every time.
import type { Advert, Came, House, Lang, Order, Route, RouteFor, Row, Thread, Touch } from '../../base/model.ts'
import { bothOf } from '../../came/touch.ts'
import { addDays } from '../../marketing/post.ts'
import { dayKey } from '../../fields/api.ts'
import { say, type Both } from './words.ts'
import { sumLines, type Year } from './year.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
const LINKS: [id: string, code: string, name: Both, what: RouteFor, by: string, days: number, daily: number, more?: Partial<Route>][] = [
  ['window', 'mhkw7n2', ['Window on Mill Lane', 'Cửa kính phố Mill'], 'window', 'nora', 120, 9], ['leaflet', 'p4rtz6c', ['Leaflet, the winter table', 'Tờ rơi bàn tiệc mùa đông'], 'paper', 'suki', 40, 5], ['story', 'q9xfd3v', ['Link under our photos', 'Link dưới ảnh của shop'], 'post', 'suki', 90, 21, { net: 'instagram' }],
  ['clip', 'k2jyw8s', ['One minute of the walnut table', 'Video một phút bàn gỗ óc chó'], 'post', 'ayla', 24, 14, { net: 'tiktok', pitch: 'post-m1' }], ['friend', 'v7bnc5g', ['The café next door', 'Quán cà phê bên cạnh'], 'person', 'nora', 60, 3], ['chat', 'd8mhq4r', ['Ask us on WhatsApp', 'Hỏi shop qua tin nhắn'], 'post', 'suki', 75, 6, { net: 'facebook', to: 'chat' }], ['table', 't3gwk9e', ['The set table, big poster', 'Bàn tiệc, áp phích lớn'], 'advert', 'suki', 30, 8, { advert: 'run-1' }],
]
const mix = (said: string) => { let n = 2166136261; for (let i = 0; i < said.length; i++) n = Math.imul(n ^ said.charCodeAt(i), 16777619); n ^= n >>> 15; n = Math.imul(n, 2246822507); return (n ^ (n >>> 13)) >>> 0 }
const part = (key: string) => mix(key) / 2 ** 32, pickOf = <T>(all: readonly (readonly [T, number])[], at: number): T => { let left = at * all.reduce((n, [, one]) => n + one, 0); for (const [one, many] of all) { left -= many; if (left < 0) return one } return all.at(-1)![0] }

export function cameShop(orders: readonly Order[], adverts: readonly Advert[], rows: readonly Row[], year: Pick<Year, 'now' | 'ways'>, { lang, talks = [] }: { lang: Lang; talks?: readonly Thread[] }): { route: Route[]; order: Order[]; row: Row[]; thread: Thread[]; found: NonNullable<House['found']> } {
  const { now } = year, today = dayKey(now)
  const route = LINKS.map(([id, code, name, what, by, days, daily, more]): Route => ({ id: `link-${id}`, code, name: say(lang, name), to: '/s/', for: what, taps: Object.fromEntries(Array.from({ length: days }, (_, n) => addDays(today, n + 1 - days)).map((day) => [day, Math.round(daily * (.45 + 1.1 * part(`${id}${day}`)))] as const).filter(([, n]) => n)), by, at: now - days * DAY, ...more }))
  const link = (id: string): Partial<Touch> => { const one = route.find((each) => each.id === `link-${id}`)!; return { route: one.id, ...(one.net ? { net: one.net } : {}) } }, run = (n: number): Partial<Touch> => { const one = adverts.find((each) => each.id === `run-${n}`); return one ? { net: one.net, source: one.net, medium: 'paid', campaign: one.name } : link('story') }
  // Every eighth order of the web comes from the set table, and the rugs (`run(5)`) bring nobody: in any month one advert pays and one does not.
  const WAYS: [Partial<Touch> | undefined, number][] = [[run(1), 7], [run(3), 5], [run(4), 10], [run(6), 9], [run(7), 11], [run(2), 5], [run(8), 3], [link('story'), 9], [link('clip'), 6], [link('table'), 5], [link('leaflet'), 3], [link('window'), 3], [link('friend'), 2], [link('chat'), 2], [{ net: 'google' }, 7], [{ source: 'newsletter', medium: 'email', campaign: say(lang, ['December letter', 'Thư tháng 12']) }, 4], [undefined, 16]]
  const SAID: [string | undefined, number][] = [['passing', 11], ['again', 9], ['friend', 9], ['social', 25], ['search', 13], ['video', 9], ['paper', 7], ['market', 1], [undefined, 24]]
  /** A firm mostly orders again. Nobody asked about a quarter of what firms buy, one after another as it went out: one job is worth a hundred sales at the
   *  counter, so drawn by chance a whole month of them was known, or half of it was not. */
  const FIRMS: [string, number][] = [['again', 13], ['friend', 4]], unasked = new Set<string>(), wentAt = (one: Order) => (one.state === 'over' ? one.steps.at(-1)!.at : now + one.at)
  let due = 0
  for (const one of orders.filter((each) => year.ways.get(each.id) === 'trade').sort((a, z) => wentAt(a) - wentAt(z))) { const worth = sumLines(one.lines); due += worth / 4; if (due >= worth) { due -= worth; unasked.add(one.id) } }
  /** What somebody had pressed before they came in and said so. */
  const PRESSED: Record<string, [Partial<Touch>, number][]> = { social: [[run(1), 13], [run(7), 12], [run(4), 5], [link('story'), 4]], video: [[run(3), 8], [link('clip'), 3]], search: [[run(6), 11], [run(2), 4], [run(8), 1]], paper: [[link('table'), 5], [link('leaflet'), 4]], '': [[run(1), 4], [run(7), 3], [link('story'), 3]] }, theirs = new Map<string, Came>()
  let web = 0
  const order = orders.map((one): Order => {
    const way = year.ways.get(one.id); if (one.came || one.heard || way === 'market') return one
    if (way === 'trade') return unasked.has(one.id) ? one : { ...one, heard: pickOf(FIRMS, part(`${one.id}/said`)) }
    if (way === 'web') {
      const what = web++ % 8 ? pickOf(WAYS, part(`${one.id}/way`)) : run(1); if (!what) return one
      const last: Touch = { at: one.at - Math.round((.2 + 60 * part(`${one.id}/when`) ** 3) * HOUR), ...what }, before = part(`${one.id}/first`) < .3 ? pickOf(WAYS, part(`${one.id}/before`)) : undefined
      const came: Came = before && before !== what ? { first: { at: last.at - Math.round((1 + 9 * part(`${one.id}/long`)) * DAY), ...before }, last } : { first: last }; return { ...one, came }
    }
    const heard = pickOf(SAID, part(`${one.id}/said`)), pressed = PRESSED[heard ?? '']
    if (one.row && pressed && part(`${one.id}/pressed`) < (heard ? .9 : .3)) theirs.set(one.row, bothOf([theirs.get(one.row), { first: { at: one.at - Math.round((2 + 100 * part(`${one.id}/when`)) * HOUR), ...pickOf(pressed, part(`${one.id}/what`)) } }])!)
    return heard ? { ...one, heard } : one
  })
  const thread = talks.map((one) => (one.id === 't-wish' ? { ...one, came: { first: { at: one.made - HOUR / 6, ...run(1) } } } : one))
  return { route, order, thread, row: rows.map((one) => (theirs.has(one.id) ? { ...one, came: theirs.get(one.id)! } : one)), found: { till: true, chat: true } }
}
