// origin: siso build. The letters of the made-up home shop: who asked for them, two that went out and what came of each, one that goes tomorrow, and one half written.
import type { Doc, Held, Lang, Order } from '../../base/model.ts'
import { write, type Block } from '../../docs/write.ts'
import type { Newsletter, Reader } from '../../news/kinds.ts'
import { slugOf } from '../../shop/goods.ts'
import { say, type Both } from './words.ts'
import { dice, midnight } from './year.ts'

const DAY = 86_400_000, HOUR = 3_600_000, HOME = 'news-home', SITE = 'https://hearthandloam.example/s'
/** `back`: so many days ago it went out, or in so many days it goes. `goods`: what is in its picture and behind its button. */
const LETTERS: { id: string; back?: number; goods?: string; title: Both; other?: Both; body: Both; links?: [to: string, part: number][]; whom?: Newsletter['whom'] }[] = [
  { id: 'nl-light', back: -38, goods: 'globe-floor-lamp', title: ['Which lamp goes where', 'Đèn nào đặt ở đâu'], other: ['Three lamps, and the room each one is for', 'Ba chiếc đèn, và căn phòng hợp với từng chiếc'], links: [['{goods}', 61], ['/guide/which-lamp-goes-where', 39]], body: [
    'One light in the middle of the ceiling makes any room look tired. Two or three small ones, at different heights, make it look lived in.\n\n## A tall one beside the chair\nIt throws light on the page and leaves the rest of the room soft.\n\n[See the tall globe lamp]({goods})\n\n## Where the others go\n- A low one on the shelf, so the wall behind it glows\n- A hanging one over the table, an arm\'s length above it\n- None of them brighter than you can look at\n\nWe wrote it all down in [a short guide with pictures](https://hearthandloam.example/s/guide/which-lamp-goes-where).\n\nSee you soon,\nSuki, for the shop',
    'Một bóng đèn giữa trần làm căn phòng nào cũng mệt mỏi. Hai ba chiếc nhỏ, cao thấp khác nhau, là phòng ấm lên ngay.\n\n## Một chiếc cao cạnh ghế\nĐủ sáng để đọc sách mà phần còn lại vẫn dịu.\n\n[Xem đèn cây cầu tròn]({goods})\n\n## Những chiếc khác đặt ở đâu\n- Một chiếc thấp trên kệ, để bức tường phía sau hắt sáng\n- Một chiếc treo trên bàn ăn, cách mặt bàn một cánh tay\n- Không chiếc nào chói đến mức không nhìn thẳng được\n\nChúng tôi đã viết lại thành [một bài hướng dẫn ngắn có hình](https://hearthandloam.example/s/guide/which-lamp-goes-where).\n\nHẹn gặp lại,\nSuki, thay mặt tiệm'] },
  { id: 'nl-rug', back: -9, goods: 'persian-rug-teal', title: ['The teal rug is back', 'Thảm xanh cổ vịt đã có lại'], other: ['You asked, so we wove more', 'Bạn hỏi, nên chúng tôi dệt thêm'], links: [['{goods}', 79], ['/products/', 24]], body: [
    'It was gone in eleven days last time, and forty of you asked when it would come back. It is here.\n\n[See the teal rug]({goods})\n\nThe same weavers, the same wool. The edge is sewn twice now, because some of you told us the first one came loose.\n\nThere are not many. When they are gone, the next ones take ten weeks. Until then there are [five others in the same wool](https://hearthandloam.example/s/products/).\n\nSuki, for the shop',
    'Lần trước hết hàng sau mười một ngày, và bốn mươi bạn đã hỏi khi nào có lại. Giờ thì có rồi.\n\n[Xem tấm thảm]({goods})\n\nVẫn những người thợ ấy, vẫn loại len ấy. Viền nay được may hai lần, vì có bạn báo tấm trước bị sút chỉ.\n\nSố lượng không nhiều. Hết đợt này thì mười tuần nữa mới có tiếp. Trong lúc chờ, tiệm còn [năm tấm khác cùng loại len](https://hearthandloam.example/s/products/).\n\nSuki, thay mặt tiệm'] },
  { id: 'nl-mirror', back: 1, goods: 'arch-mirror-whitewash', whom: 'again', title: ['A mirror makes a small room bigger', 'Gương làm phòng nhỏ rộng ra'], body: [
    'You have bought from us more than once, so you hear about this first.\n\nThe arched mirror comes in a chalk white from tomorrow. Stand it across from a window and the room is twice as deep.\n\n[See it before the others]({goods})\n\nSuki, for the shop',
    'Bạn đã mua ở tiệm hơn một lần, nên bạn được biết trước.\n\nGương vòm từ mai có thêm màu trắng phấn. Đặt đối diện cửa sổ, căn phòng sâu gấp đôi.\n\n[Xem trước mọi người]({goods})\n\nSuki, thay mặt tiệm'] },
  { id: 'nl-care', title: ['Five minutes that keep wood young', 'Năm phút giữ gỗ bền màu'], body: [
    'Wood dries out when the heating is on. A little oil, twice a year, is all it wants.\n\n## How we do it\n1. Wipe it with a dry cloth\n2. [Which oil, and how much]\n3. Leave it alone for a night\n\n[The button: a link to the oil]\n\nSuki, for the shop',
    'Gỗ khô đi khi bật máy sưởi hay máy lạnh. Một chút dầu, mỗi năm hai lần, là đủ.\n\n## Cách chúng tôi làm\n1. Lau bằng khăn khô\n2. [Dầu loại nào, bao nhiêu]\n3. Để yên một đêm\n\n[Nút bấm: đường dẫn tới dầu gỗ]\n\nSuki, thay mặt tiệm'] },
]
/** Found us without having bought yet. */
const LOOKING = ['Ines Calloway', 'Theo Marsh', 'Wren Abbott', 'Jonah Pike', 'Safiya Dunn', 'Milo Harker', 'Greta Olsen', 'Noor Halim', 'Felix Tran', 'Ada Whitlock', 'Rafe Corbin', 'Lucia Moreau', 'Osman Keller', 'Pia Lindqvist', 'Hugo Barnes', 'Yara Costa', 'Dev Anand', 'Tilda Frost', 'Emre Aksoy', 'Cleo Winters', 'Bo Larsen', 'Mina Park']

export function newsOf(held: Held, { now, lang }: { now: number; lang: Lang }): Pick<Held, 'doc' | 'reader' | 'newsletter' | 'order'> {
  const docs = held.doc ?? [], roll = dice(9091), t = (both: Both) => say(lang, both), buyers = (held.row ?? []).filter((one) => one.table === 'customers' && !one.bin && typeof one.values.email === 'string')
  // They came in ever faster over the year. The newest few have not pressed the link in the first mail yet, and somebody leaves now and then.
  const joined = (n: number) => now - Math.round(350 * DAY * (1 - n) ** 1.7 + roll() * 6 * HOUR)
  const someone = (email: string, name: string | undefined, how: Reader['how'], part: number): Reader => { const at = joined(part), left = roll() < .06 && now - at > 30 * DAY ? at + Math.round((now - at) * (.3 + roll() * .6)) : undefined, waits = how === 'web' && now - at < 3 * DAY; return { id: `rd-${slugOf(email.split('@')[0]!)}`, email, ...(name ? { name } : {}), lang, how, ...(waits ? {} : { yes: at + Math.round((how === 'web' ? .1 + roll() : 0) * HOUR) }), ...(left ? { left } : {}), by: how === 'hand' ? 'lena' : 'news', at } }
  const bought = buyers.filter(() => roll() < .62), reader = [
    ...bought.map((one, n) => someone(String(one.values.email).toLowerCase(), String(one.values.name), roll() < .12 ? 'hand' : 'order', n / bought.length)),
    ...LOOKING.map((name, n) => someone(`${name.toLowerCase().replace(/[^a-z]+/g, '.')}@post.example`, n % 4 === 3 ? undefined : name, 'web', (n + 6) / (LOOKING.length + 5.6))),
  ]
  const goods = (id?: string) => held.row!.find((one) => id && one.id.startsWith(id)) ?? held.row!.find((one) => one.table === 'products' && one.values.online === true)!
  const at = (days: number) => midnight(now, days) + 9 * HOUR, doc: Doc[] = [{ id: HOME, parent: null, order: Math.max(0, ...docs.map((one) => one.order)) + 1, title: t(['Letters', 'Thư gửi khách']), icon: 'Mail:info', body: [], by: 'suki', at: at(-52), made: at(-52) }]
  const newsletter = LETTERS.map((one, n): Newsletter => {
    const thing = goods(one.goods), link = `${SITE}/products/${slugOf(String(thing.values.name))}/${thing.id}`, shot = [thing.values.picture].flat()[0], went = one.back !== undefined && one.back < 0 ? at(one.back) : undefined, made = went ? went - 3 * DAY : at(-2 - (n % 2))
    const page = (of: Lang): string => { const lines = write(say(of, one.body).replaceAll('{goods}', link)), body: Block[] = one.goods && typeof shot === 'string' && shot ? [lines[0]!, { id: `${one.id}-shot`, type: 'image', props: { url: shot, name: String(thing.values.name) } } as Block, ...lines.slice(1)] : lines; doc.push({ id: `${one.id}-${of}`, parent: HOME, order: n * 2 + (of === lang ? 1 : 2), title: say(of, one.title), body, by: 'suki', at: made, made }); return `${one.id}-${of}` }
    const base: Newsletter = { id: one.id, docs: { [lang]: page(lang) }, whom: one.whom ?? 'all', slug: slugOf(t(one.title)), ...(one.other ? { other: { [lang]: t(one.other) } } : {}), by: 'suki', at: made }
    if (one.back === undefined) return base
    if (!went) return { ...base, go: { at: at(one.back), by: 'nora' }, try: { at: made + 2 * HOUR, by: 'suki', went: made + 2 * HOUR + 20_000 } }
    const sent = reader.filter((each) => each.yes && each.yes < went && !(each.left && each.left < went)).length, pressed = Math.round(sent * (n ? .31 : .19)), first = Math.round(pressed * (n ? .28 : .55))
    return { ...base, go: { at: went, by: 'nora' }, out: { at: went, many: sent, sent, done: went + 40 * 60_000 }, came: { people: [first, pressed - first], links: one.links!.map(([to, part]) => ({ to: to === '{goods}' ? link : `${SITE}${to}`, n: Math.max(1, Math.round((pressed * part) / 88)) })), left: n ? 1 : 2 } }
  })
  // Who bought in the days after one went out, and came from it.
  const after = newsletter.filter((one) => one.out), order = (held.order ?? []).map((one): Order => {
    const from = one.from === 'web' && after.find((each) => one.at > each.out!.at && one.at - each.out!.at < 6 * DAY); if (!from || roll() > .34) return one
    const touch = { at: one.at - Math.round((.3 + roll() * 9) * HOUR), source: 'newsletter', medium: 'email', campaign: from.slug }
    return { ...one, came: one.came ? { ...one.came, last: touch } : { first: touch } }
  })
  return { doc: [...docs, ...doc], reader, newsletter, order }
}
