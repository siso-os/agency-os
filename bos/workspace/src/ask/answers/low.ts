// origin: siso build. "What is running low?": what the page Stock says has to be ordered, the most pressing first, with how long it still lasts.
import { formatNumber } from '@siso-blocks/ui'
import { count, to } from '../../base/words.ts'
import { shortOf, toOrder, type Item, stockOf, shelvesOf } from '../from.ts'
import { firstOf, pick, type Answers, type Asked, type RowsPart } from '../answer.ts'

const lowIn = ({ box, named }: Asked): Item[] => box.all('table').filter((one) => stockOf(one)).flatMap((table) => shortOf(box, table)).filter((one) => !named || one.from === named.name)
export const low: Answers = {
  id: 'low', who: ['supplier'], place: 'stock', kinds: ['table', 'row', 'order', 'batch'], whole: { kinds: ['order'], tables: shelvesOf }, at: ['stock', 'products', 'buying', 'tables'],
  is: (plain, vi) => /\b(running (low|out)|low (on|in|stock)|out of stock|sold out|re-?order|need to (buy|order)|(what|which|anything).*\b(low|order|restock))\b/.test(plain) || /\b(stock|inventory)\b.*\b(low|left|levels?|short)\b/.test(plain) || (vi && /\b(sap het|het hang|ton kho|can (dat|nhap|mua) (them|hang)|thieu hang)\b/.test(plain)),
  offer: (asked) => { const n = lowIn(asked).length; return n ? { words: pick(asked.lang, 'What is running low?', 'Hàng nào sắp hết?'), line: pick(asked.lang, `${n} to order`, `${n} món cần đặt`) } : undefined },
  answer: (asked) => {
    const { box, lang } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), tables = box.all('table').filter((one) => stockOf(one)), all = lowIn(asked), none = all.filter((one) => one.stand === 'none'), kept = tables.reduce((n, table) => n + box.all('row').filter((one) => one.table === table.id && !one.bin).length, 0)
    const read = [{ what: w('product|products', 'sản phẩm'), n: kept }], from = [{ id: 'stock', title: w('Stock', 'Kho'), href: to('stock') }]
    if (!tables.length) return { say: w('Nothing is kept count of here yet, so I cannot tell what is low.', 'Ở đây chưa đếm tồn kho món nào, nên tôi chưa biết món nào sắp hết.'), from }
    if (!all.length) return { say: asked.named ? w(`Nothing from ${asked.named.name} has to be ordered right now.`, `Hiện chưa cần đặt thêm gì của ${asked.named.name}.`) : w('Nothing has to be ordered right now.', 'Hiện chưa cần đặt thêm gì.'), read, from }
    // Those that run out first; without a pace nobody knows when, and it is not guessed.
    const lead = all.find((one) => one.stand !== 'none' && one.days !== undefined)
    const says = (one: Item) => { const left = one.level ?? 0; return left <= 0 ? w('none left', 'đã hết') : [w(`${formatNumber(left)} left`, `còn ${formatNumber(left)}`), one.days === undefined ? '' : one.days < 1 ? w('gone today', 'hết trong hôm nay') : w(`lasts ${count(Math.floor(one.days), 'day|days', lang)}`, `đủ ${Math.floor(one.days)} ngày`), one.coming ? w(`${formatNumber(one.coming)} on the way`, `${formatNumber(one.coming)} đang về`) : ''].filter(Boolean).join(' · ') }
    const rows: RowsPart = { is: 'rows', label: w('How many to order', 'Nên đặt bao nhiêu'), ...firstOf(lang, all, 6, (one) => [{ id: one.row.id, title: one.name, line: says(one), value: formatNumber(toOrder(one)), ...((one.level ?? 0) <= 0 ? { tone: 'late' as const } : {}), href: to('tables', one.row.table, 'row', one.row.id) }], { href: to('stock'), vi: 'món' }) }
    return { say: [w(`**${count(all.length, 'thing|things', lang)}** ${asked.named ? `from ${asked.named.name} ` : ''}${all.length === 1 ? 'has' : 'have'} to be ordered${none.length ? `, **${none.length}** of them ${none.length === 1 ? 'is' : 'are'} gone already` : ''}.`, `**${all.length} món**${asked.named ? ` của ${asked.named.name}` : ''} cần đặt thêm${none.length ? `, **${none.length}** món đã hết` : ''}.`), lead ? w(`${lead.name} runs out next.`, `${lead.name} sẽ hết tiếp theo.`) : ''].filter(Boolean).join(' '), parts: [rows], read, from }
  },
}
