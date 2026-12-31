// origin: siso build. What goes on around the made-up shop's year: price lists, quotes and posts. Each is made from what happened in
// that year, so a quote that was taken is the order it became.
import type { Lang } from '../../base/model.ts'
import type { Around, Copy, Quote } from './shapes.ts'
import { slipped } from './slips.ts'
import { supplied } from './supply.ts'
import { say, type Both } from './words.ts'
import { dayOf, dice, midnight, type Year } from './year.ts'

const HOUR = 3_600_000
const POSTS: [words: Both, group: string, day: number, state: Copy['state']][] = [
  [['The table is set. All it needs is people.', 'Bàn đã bày xong. Chỉ còn thiếu người ngồi.'], 'table', -21, 'out'], [['One lamp in the corner, and the room is done.', 'Một chiếc đèn ở góc, thế là xong căn phòng.'], 'light', -19, 'out'], [['It does not wobble. We tried.', 'Không hề lung lay. Chúng tôi thử rồi.'], 'dining', -17, 'out'], [['Everything in its box. Even the cables.', 'Món nào vào hộp nấy. Kể cả dây sạc.'], 'storage', -14, 'out'],
  [['A rug your feet notice first.', 'Tấm thảm mà bàn chân nhận ra trước.'], 'rugs', -12, 'out'], [['Sunday, and nobody has to get up.', 'Chủ nhật, chẳng ai phải dậy sớm.'], 'bedroom', -10, 'out'], [['A pan that goes from the stove to the table.', 'Chiếc chảo đi thẳng từ bếp ra bàn.'], 'kitchen', -8, 'out'], [['A mirror makes a small hall longer.', 'Một tấm gương làm lối vào dài hơn.'], 'decor', -6, 'out'],
  [['Towels as thick as a book.', 'Khăn dày như một cuốn sách.'], 'bath', -4, 'out'], [['Cushions first, then the rest.', 'Chọn gối trước, rồi mới đến món khác.'], 'textile', -1, 'out'], [['For everybody who still needs one more chair.', 'Cho ai vẫn còn thiếu một chiếc ghế.'], 'dining', 1, 'planned'], [['A quiet corner, ready by the new year.', 'Một góc yên tĩnh, kịp đón năm mới.'], 'living', 3, 'planned'],
  [['New shelves for new books.', 'Kệ mới cho sách mới.'], 'storage', 5, 'planned'], [['The chair by the window is taken.', 'Chiếc ghế cạnh cửa sổ có người ngồi rồi.'], 'living', 4, 'asks'], [['Cook less, sit longer.', 'Nấu ít hơn, ngồi lâu hơn.'], 'kitchen', 7, 'asks'], [['Spring starts on the balcony.', 'Mùa xuân bắt đầu từ ban công.'], 'garden', 40, 'draft'],
]

export function aroundOf(year: Year, { lang, currency }: { lang: Lang; currency: string }): Around {
  const { now, items, held } = year, random = dice(4711), one = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!, t = (en: string, vi: string) => say(lang, [en, vi]), inRoom = (group: string) => items.filter((item) => item.family.group === group)

  const firms = year.buyers.filter((each) => each.trade), sold = held.order.filter((each) => year.ways.get(each.id) === 'trade').slice(-4)
  const quotes = Array.from({ length: 14 }, (_, n): Quote => {
    const state = (['yes', 'yes', 'yes', 'yes', 'no', 'no', 'over', 'over', 'sent', 'sent', 'sent', 'sent', 'draft', 'draft'] as const)[n]!, from = state === 'yes' ? sold[n] : undefined, at = from ? midnight(from.at, -4) + 11 * HOUR : midnight(now, [-70, -44, -95, -61, -9, -6, -4, -2, -1, -1][n - 4]!) + (10 + (n % 6)) * HOUR, firm = from ? firms.find((each) => each.id === from.row)! : firms[(n * 13) % firms.length]!, when = Math.min(at, now - HOUR)
    const lines = from ? from.lines.map(({ stock, words, count, price }) => ({ product: stock!, words, count, price })) : [...new Set(Array.from({ length: 3 }, () => one(items)))].map((item) => ({ product: item.id, words: item.name, count: 2 + Math.floor(random() * 10), price: item.price }))
    return { id: `q${n + 1}`, number: `Q-${201 + n}`, who: firm.name, row: firm.id, by: 'bram', at: when, until: dayOf(midnight(when, 21)), state, off: firm.off, lines, ...(from ? { order: from.id } : {}), ...(state === 'no' ? { why: n % 2 ? t('They wanted it a month sooner', 'Họ cần sớm hơn một tháng') : t('Found it cheaper elsewhere', 'Họ tìm được chỗ rẻ hơn') } : {}) }
  })

  const copies = POSTS.map(([words, group, day, state], n): Copy => ({ id: `w${n + 1}`, words: say(lang, words), product: one(inRoom(group)).id, where: n % 3 ? t('Photo feed', 'Bảng ảnh') : t('Short films', 'Phim ngắn'), at: midnight(now, day) + (9 + (n % 9)) * HOUR, by: n % 4 ? 'ink' : 'suki', state, ...(state === 'out' ? { seen: 400 + Math.floor(random() * 5200), liked: 20 + Math.floor(random() * 300) } : {}) }))

  return { channels: [{ id: 'shop', name: t('In the shops', 'Tại cửa hàng'), mark: '1-, 2-' }, { id: 'web', name: t('Our own web shop', 'Web của mình'), mark: 'W' }, { id: 'market', name: t('Marketplace', 'Sàn thương mại'), mark: 'M' }, { id: 'trade', name: t('Trade', 'Khách sỉ'), mark: 'T' }], ...supplied(year, currency, t), slip: slipped(year, lang), purchases: year.purchases, carries: year.carries, counts: year.counts, quotes, copies }
}
