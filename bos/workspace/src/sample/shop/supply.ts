// origin: siso build. Each supplier's own price list, in their words and codes, and which of our things a line is. A line that reads almost like one
// of ours is left for somebody to look at, and some are nothing we sell.
import { stripDiacritics } from '../../base/fold.ts'
import type { Deed, Held, Night, Pair, Rival, Supply } from '../../base/model.ts'
import { nightId } from '../../supply/night.ts'
import { pairId } from '../../supply/pairs.ts'
import { coins, even, type Item } from './goods.ts'
import { MAKERS } from './people.ts'
import { codeOf, dayOf, dice, midnight, type Year } from './year.ts'

/** How a supplier writes it: capitals, no marks, long words cut short, the thing before what kind it is. */
export const theirs = (name: string): string => { const [thing = '', colour = ''] = stripDiacritics(name).toUpperCase().split(', '), words = thing.split(' '); return [...words.slice(-1), ...words.slice(0, -1), colour].filter(Boolean).map((word) => (word.length > 6 ? `${word.slice(0, 5)}.` : word)).join(' ') }
/** What one of them has new since this morning: one kettle in three colours under one code, and three things more. */
const FRESH: [code: string, name: [string, string], price: number, colour?: [string, string]][] = [['PL-K1', ['Stovetop kettle 2 L', 'Ấm đun bếp 2 L'], 16.4, ['Red', 'Đỏ']], ['PL-K1', ['Stovetop kettle 2 L', 'Ấm đun bếp 2 L'], 16.4, ['Cream', 'Kem']], ['PL-K1', ['Stovetop kettle 2 L', 'Ấm đun bếp 2 L'], 16.4, ['Black', 'Đen']], ['PL-T7', ['Cork trivet, round', 'Lót nồi bần tròn'], 2.1], ['PL-G2', ['Garlic press', 'Kẹp ép tỏi'], 5.8], ['PL-S9', ['Kitchen scale 5 kg', 'Cân bếp 5 kg'], 9.75]]
const DAILY = new Set(['copperpan', 'kilnstreet'])
const EXTRA = ['DISPLAY STAND', 'SAMPLE CARD', 'SPARE SCREWS 100', 'CARTON EMPTY', 'SHOWROOM SET']
/** What two other shops ask: two of our things cost less there, and one of theirs is not surely the same. */
export function othersIn({ now, items }: Pick<Year, 'now' | 'items'>, currency: string): Rival[] {
  const some = items.filter((one) => one.price > coins(60, currency)), day = 86_400_000, at = now - 5 * 3_600_000, seen = (cents: number, back: number) => ({ cents: Math.round(cents / coins(1, currency)) * coins(1, currency), currency, at: at - back * day, by: 'petra' })
  const other = (n: number, shop: string, item: Item | undefined, parts: [number, number][], sure = true): Rival[] => (item ? [{ id: `rival-${n}`, row: item.id, shop, url: `https://${shop.toLowerCase().replace(/\s+/g, '')}.example/p/${n}`, ...(sure ? { title: `${item.name} ${item.code}`, code: item.code } : { title: item.family.id.replace(/-/g, ' ') }), seen: parts.map(([part, back]) => seen(item.price * part, back)), by: 'petra', at: at - parts[0]![1] * day }] : [])
  const [a, b, c] = [some[2], some[Math.floor(some.length / 2)], some.at(-3)]
  return [...other(1, 'Long Shelf', a, [[.97, 9], [.92, 0]]), ...other(2, 'Bramble Row', a, [[1.04, 1]]), ...other(3, 'Long Shelf', b, [[.88, 0]]), ...other(4, 'Bramble Row', b, [[1, 20]]), ...other(5, 'Bramble Row', c, [[.9, 1]], false)]
}
export function supplied({ now, items, held }: Year, currency: string, t: (en: string, vi: string) => string): { supply: Supply[]; pair: Pair[] } {
  const random = dice(4711), pair: Pair[] = []
  const supply = MAKERS.map((maker, m): Supply => {
    const read = midnight(now, -2 - m * 3) + 9 * 3_600_000, buys = held.buy.filter((one) => one.from === maker.id && one.state !== 'off'), last = new Map(buys.flatMap((one) => one.lines.map((line) => [line.stock, line.price ?? 0] as const))), changes: Supply['changes'] = []
    const lines = items.flatMap((item, n): Supply['lines'] => {
      if (item.from !== maker.id || random() < .06) return []
      const code = codeOf(maker.mark, n), name = theirs(item.name), chance = random(), cost = last.get(item.id) || item.cost, price = chance < .8 ? cost : even(cost * (.95 + random() * .14), currency), has = random() > .07, known = chance < .7
      if (known) pair.push({ id: pairId(maker.id, code), seller: maker.id, code, by: 'petra', at: read, steps: [{ id: `${maker.id}-${code}-1`, to: 'held', row: item.id, by: 'petra', at: read, how: n % 3 ? 'code' : 'barcode', score: n % 3 ? 92 : 100 }] })
      if (price !== cost) changes.push({ id: `${maker.id}-c${n}`, at: read, code, name, what: 'price', was: cost, now: price })
      if (!has) changes.push({ id: `${maker.id}-o${n}`, at: read, code, name, what: 'out' })
      return [{ code, name, ...(n % 3 ? {} : { bars: item.code }), group: item.family.group.toUpperCase(), colour: item.colour.toUpperCase(), pack: random() < .1 ? item.pack * 2 : item.pack, has, left: has ? 4 + Math.floor(random() * 90) : 0, price, sell: item.price }]
    })
    // Two matches somebody has to look at again: a second code of theirs on one thing of ours, and a price that went up by half since the match was made.
    const mine = pair.filter((one) => one.seller === maker.id), look = mine.map((one) => lines.find((line) => line.code === one.code)!).find((line) => line.has && line.price)
    if (m === 1 && look) { const code = `${look.code}B`, row = mine.find((one) => one.code === look.code)!.steps[0]!.row; const { bars: _bars, ...plain } = look; lines.push({ ...plain, code, name: `${look.name} (NEW BOX)` }); pair.push({ id: pairId(maker.id, code), seller: maker.id, code, by: 'petra', at: read, steps: [{ id: `${maker.id}-${code}-1`, to: 'held', row, by: 'petra', at: read, how: 'name', score: 88 }] }) }
    if (m === 2 && look) { const one = mine.find((each) => each.code === look.code)!, at = read - 60 * 86_400_000; one.at = one.steps[0]!.at = at; changes.push({ id: `${maker.id}-up`, at: read, code: look.code, name: look.name, what: 'price', was: even(look.price! / 1.5, currency), now: look.price }) }
    const more = EXTRA.slice(0, 2 + Math.floor(random() * 4)).map((name, n) => ({ code: `${maker.mark}9${900 + n}`, name, has: true, price: coins(4 + n * 7, currency) }))
    const daily = DAILY.has(maker.id), morning = Math.min(midnight(now, 0) + 5 * 3_600_000 + 720_000, now - 900_000), days = daily ? [3, 2, 1, 0].map((back) => morning - back * 86_400_000) : []
    // One code in several colours is written as the reader writes it: the first as it is, the others with their colour behind it.
    const fresh = maker.id === 'copperpan' ? FRESH.map(([code, name, price, colour], n): Supply['lines'][number] => { const again = FRESH.findIndex((one) => one[0] === code) < n, word = colour && t(...colour); return { code: again ? `${code} · ${word}` : code, ...(again ? { of: code } : {}), name: t(...name), ...(word ? { colour: word } : {}), has: true, left: 12 + n * 6, price: coins(price, currency) } }) : []
    for (const one of fresh) changes.push({ id: `${maker.id}-n${one.code}`, at: morning, code: one.code, name: one.name, what: 'new', now: one.left! })
    // This morning's list says more than the ones before it: the bars of three codes nobody had matched, and another colour for one that was.
    if (maker.id === 'copperpan') { const mineToo = new Set(mine.map((one) => one.code)); for (const line of lines.filter((one) => one.has && !mineToo.has(one.code)).slice(0, 3)) line.bars = items.find((item, n) => item.from === maker.id && codeOf(maker.mark, n) === line.code)!.code; if (look) look.colour = t('PINK', 'HỒNG') }
    const all = [...lines, ...more, ...fresh], short = maker.id === 'kilnstreet' ? { id: `list-${maker.id}-r5`, at: morning, by: 'server', lines: all.slice(0, Math.round(all.length / 3)), map: {}, currency } : undefined
    const reads: Supply['reads'] = daily ? days.map((at, n) => ({ id: `list-${maker.id}-r${n + 2}`, at, by: 'server', many: n === 3 ? short?.lines.length ?? all.length : all.length - (n < 3 ? fresh.length : 0), ...(n === 3 && short ? { wrong: 'few' } : {}) })) : []
    return { id: `list-${maker.id}`, name: t('Price list', 'Bảng giá'), seller: maker.id, currency, days: 45, lines: all, read, reads: [{ id: `list-${maker.id}-r1`, at: read, by: 'petra', many: lines.length + more.length, file: `${maker.mark.toLowerCase()}-${dayOf(read)}.xlsx` }, ...reads], changes, by: 'petra', at: read,
      ...(daily ? { way: 'link' as const, url: `https://lists.example/${maker.id}/today.csv`, daily, days: 3, read: days[short ? 2 : 3]!, ...(short ? { held: short } : {}) } : { way: 'file' as const }) }
  })
  return { supply, pair }
}
/** What the last night has ready of the list that comes by itself: the three whose bars are ours, the one that is another colour now, and the new ones. */
export function readyIn(held: Pick<Held, 'supply' | 'pair' | 'row'>): Night[] {
  return (held.supply ?? []).filter((one) => one.daily && !one.held).map((one): Night => {
    const at = one.reads.at(-1)!.at, mine = new Map(held.pair!.filter((each) => each.seller === one.seller).map((each) => [each.code, each.steps.at(-1)!.row])), ours = new Map(held.row!.flatMap((row) => (typeof row.values.code === 'string' && !row.bin ? [[row.values.code, row.id] as const] : []))), odd = one.lines.find((line) => mine.has(line.code) && line.has && line.price)
    const like = one.lines.filter((line) => line.has && line.bars && !mine.has(line.code) && ours.has(line.bars)).slice(0, 3)
    return { id: nightId(one.seller), seller: one.seller, by: 'server', at, items: [...like.map((line) => ({ code: line.code, what: 'match' as const, row: ours.get(line.bars!)!, at })), ...(odd ? [{ code: odd.code, what: 'doubt' as const, row: mine.get(odd.code)!, at }] : []), ...one.changes.filter((each) => each.at === at && each.what === 'new').map((each) => ({ code: each.code, what: 'new' as const, at }))] }
  })
}
/** A helper has looked through the matches and asks to part the second code of one thing. It waits for a yes. */
export function partingIn(held: Pick<Held, 'pair' | 'house'>, now: number): Deed[] {
  const was = held.pair!.find((one) => one.code.endsWith('B') && one.steps.at(-1)!.how === 'name'), step = was?.steps.at(-1); if (!was || !step) return []
  const at = now - 25 * 60_000, vi = held.house![0]!.lang === 'vi', note = vi ? 'Mã này là hộp mới, mã kia của họ đã là sản phẩm này' : 'This is the new box; their other code is this product already'
  return [{ id: 'ai-part', by: 'atlas', at, tool: 'matches', state: 'asks', told: '', why: vi ? 'Một nhà cung cấp có hai mã cho một sản phẩm.' : 'One supplier has two codes on one product.', changes: [{ id: 'ai-part-1', of: 'pair', item: was.id, was, now: { ...was, at, steps: [...was.steps, { id: `${was.id}-off`, to: 'refused', row: step.row, by: 'atlas', at, note }] }, by: 'atlas', at }] }]
}
