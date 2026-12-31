// origin: siso build. "How many customers do we have?": one count of one list, and who may open that list.
import type { Kind } from '../../base/model.ts'
import type { Box } from '../../base/box.ts'
import { works } from '../../base/line.ts'
import { formatNumber } from '@siso-blocks/ui'
import { count, to } from '../../base/words.ts'
import { buyersOf, peopleTables, shelvesOf, stockOf } from '../from.ts'
import { pick, type Answers } from '../answer.ts'

/** Asked for some of them ("how many customers owe us"), it is another question. */
const ALL = /\b(do we have|have we got|are there|we have|work (here|for us|with us)|in all|in total)\b/, ALL_VI = /\b(co|tat ca|tong cong) (tat ca |tong cong )?bao nhieu\b|\bbao nhieu \S+( \S+){0,2}$/, SOME = /\b(owe|owes|owed|late|overdue|low|left|wait|waiting|today|tomorrow|yesterday|week|month|year|new|bought|sold|order|orders|unpaid|no|tre|het|cho|mua|ban|moi|hom nay|thang|tuan|nam)\b/
const many = (id: string, place: string, kinds: readonly Kind[], en: RegExp, vi: RegExp, words: [en: string, vi: string], title: [en: string, vi: string], n: (box: Box) => number, tables?: (box: Box) => string[]): Answers => ({
  id: `many-${id}`, place, kinds, whole: { kinds: [], ...(tables ? { tables } : {}) }, only: 'now',
  is: (plain, maybe) => !SOME.test(plain) && ((/\bhow many\b/.test(plain) && en.test(plain) && ALL.test(plain)) || (maybe && ALL_VI.test(plain) && vi.test(plain))),
  answer: ({ box, lang }) => { const all = n(box), from = [{ id: place, title: pick(lang, ...title), href: to(place) }]; return { say: pick(lang, `${id === 'people' ? '' : all === 1 ? 'There is ' : 'There are '}**${count(all, words[0], lang)}**${id === 'people' ? (all === 1 ? ' works here' : ' work here') : ''}.`, `Có **${formatNumber(all)} ${words[1]}**${id === 'people' ? ' đang làm ở đây' : ''}.`), from } },
})
export const counts: readonly Answers[] = [
  many('customers', 'customers', ['row', 'table'], /\b(customers|clients)\b/, /\bkhach( hang)?\b/, ['customer|customers', 'khách hàng'], ['Customers', 'Khách hàng'], (box) => buyersOf(box).length, (box) => peopleTables(box).map((one) => one.id)),
  many('products', 'stock', ['row', 'table'], /\b(products|items|articles)\b/, /\b(san pham|mat hang|mon hang)\b/, ['product|products', 'sản phẩm'], ['Stock', 'Kho'], (box) => { const tables = new Set(box.all('table').filter((one) => stockOf(one)).map((one) => one.id)); return box.all('row').filter((one) => !one.bin && tables.has(one.table)).length }, shelvesOf),
  many('people', 'people', ['person'], /\b(people|staff|employees|colleagues|of us)\b/, /\b(nhan vien|nguoi lam)\b/, ['person|people', 'người'], ['People', 'Mọi người'], (box) => box.all('person').filter((one) => works(one) && one.role !== 'agent').length),
]
