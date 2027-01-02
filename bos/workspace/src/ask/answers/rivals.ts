// origin: siso build. "How many products have a competitor price, and how many do not?": the count of the page Prices of others, with why the others have none.
import { formatNumber } from '@siso-blocks/ui'
import { to } from '../../base/words.ts'
import { shopTables, thingsOf } from '../../goods/door.ts'
import { countGroups, rivalGroups, seesRivals } from '../../goods-stalls/api.ts'
import { pick, type Answers } from '../answer.ts'

export const rivals: Answers = {
  id: 'rivals', place: 'goods', kinds: ['table', 'row', 'rival'], whole: { kinds: [], tables: (box) => shopTables(box).map((one) => one.id) }, only: 'now',
  is: (plain, vi) => (/\bhow many\b/.test(plain) && /\b(competitors?|rivals?|other shops?)\b/.test(plain) && /\b(products|items|articles)\b/.test(plain)) || (vi && /\bbao nhieu (san pham|mat hang|mon|ma)\b/.test(plain) && /\b(doi thu|noi khac|ben khac|cho khac|shop khac)\b/.test(plain)),
  answer: ({ box, lang }) => {
    const w = <T,>(en: T, vi: T) => pick(lang, en, vi)
    if (!seesRivals(box)) return { say: w('The prices of other shops are not open to you, so I give no count of them.', 'Bạn chưa được xem giá của nơi khác, nên tôi không đưa ra con số.') }
    const n = countGroups(rivalGroups(box, thingsOf(box)).values()), href = to('goods', 'others'), from = [{ id: 'goods', title: w('Prices of others', 'Giá của nơi khác'), href }]
    if (!n.total) return { say: w('Nothing is for sale here yet, so there is no price to compare.', 'Ở đây chưa có sản phẩm nào để bán, nên chưa có giá để so.'), from }
    const why = ([['waiting', w('Found, price not usable yet', 'Có nơi bán, giá chưa dùng được')], ['nothing', w('Searched, nothing found', 'Đã tìm, không thấy')], ['unasked', w('Not searched yet', 'Chưa tìm')], ['nocode', w('No code to search for', 'Thiếu mã để tìm')]] as const).filter(([id]) => n[id])
    return {
      say: w(`**${formatNumber(n.priced)} of ${formatNumber(n.total)} products** have a competitor price, **${formatNumber(n.missing)}** do not yet.`, `**${formatNumber(n.priced)} trên ${formatNumber(n.total)} sản phẩm** đã có giá đối thủ, **${formatNumber(n.missing)} sản phẩm** chưa có.`),
      ...(why.length ? { parts: [{ is: 'rows', label: w('Why there is none yet', 'Vì sao chưa có'), rows: why.map(([id, title]) => ({ id, title, value: formatNumber(n[id]), href })) }] } : {}), from,
    }
  },
}
