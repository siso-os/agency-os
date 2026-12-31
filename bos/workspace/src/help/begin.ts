// origin: siso build. The first answers of a help centre, for any business: what we know of the house already stands in them, and what we do not is a gap in brackets.
// They are written in Docs like any page and stay shut until somebody has filled the gaps and opened them.
import { dateFormat } from '@siso-blocks/ui'
import type { Box } from '../base/box.ts'
import { newId, type Lang } from '../base/model.ts'
import { makeDoc } from '../docs/pages.ts'
import { write } from '../docs/door.ts'
import { hoursOf } from '../inbox/opening.ts'
import { readShop, said } from '../shop/settings.ts'
import { mainShop } from '../shop/shops.ts'
import type { HelpPage, HelpShelf } from './kinds.ts'
import { freeSlug } from './pages.ts'

type Both = readonly [en: string, vi: string]
interface First { title: Both; body: (facts: Facts) => Both }
interface FirstShelf { id: string; mark: string; name: Both; /** Only for a house that sends goods out. */ goods?: true; pages: First[] }
interface Facts { ways: Both; hours: Both; places: Both; reach: Both; pays: Both }

/** Monday is the first of January 2024. */
const dayName = (n: number, lang: Lang) => dateFormat(lang, { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2024, 0, ((n + 6) % 7) + 1))
function factsOf(box: Box): Facts {
  const house = box.one('house', 'house'), shop = readShop(mainShop(box)?.shop), both = (make: (lang: Lang) => string): Both => [make('en'), make('vi')], list = (lines: string[]) => lines.filter(Boolean).map((one) => `- ${one}`).join('\n')
  const ways = (shop.ways ?? []).filter((one) => !one.off), places = (shop.places ?? []).filter((one) => !one.store && one.address.trim()), phones = [...new Set((shop.areas ?? []).flatMap((one) => one.phone ?? []))], pays = shop.pays ?? []
  const PAY: Record<string, Both> = { delivery: ['When it arrives', 'Khi nhận hàng'], transfer: ['By bank transfer', 'Chuyển khoản'], card: ['By card', 'Bằng thẻ'] }
  return {
    ways: both((lang) => list(ways.map((one) => `**${said(one.name, lang)}**${one.days ? `: ${one.days[0] === one.days[1] ? one.days[0] : `${one.days[0]}–${one.days[1]}`} ${lang === 'vi' ? 'ngày làm việc' : 'working days'}` : ''}`)) || (lang === 'vi' ? '- [Cách giao và mất bao lâu]' : '- [How you deliver and how long it takes]')),
    hours: both((lang) => { if (!house?.hours) return lang === 'vi' ? '[Ngày và giờ mở cửa]' : '[Your days and hours]'; const { days, from, until } = hoursOf(house), order = [...days].sort((a, z) => ((a + 6) % 7) - ((z + 6) % 7)), row = order.length > 2 && order.every((one, n) => !n || (order[n - 1]! + 1) % 7 === one % 7); return `${row ? `${dayName(order[0]!, lang)} ${lang === 'vi' ? 'đến' : 'to'} ${dayName(order.at(-1)!, lang)}` : order.map((one) => dayName(one, lang)).join(', ')}, ${from} ${lang === 'vi' ? 'đến' : 'to'} ${until}` }),
    places: both((lang) => list(places.map((one) => `**${said(one.name, lang)}**: ${one.address}`)) || (lang === 'vi' ? '- [Địa chỉ của bạn]' : '- [Your address]')),
    reach: both((lang) => (phones.length ? phones.join(', ') : lang === 'vi' ? '[Số điện thoại của bạn]' : '[Your phone number]')),
    pays: both((lang) => list(pays.flatMap((one) => PAY[one]?.[lang === 'vi' ? 1 : 0] ?? [])) || (lang === 'vi' ? '- [Cách khách trả tiền]' : '- [The ways somebody can pay you]')),
  }
}
const FIRST: FirstShelf[] = [
  { id: 'orders', mark: 'deliver', name: ['Orders and delivery', 'Đơn hàng và giao hàng'], goods: true, pages: [
    { title: ['Where is my order?', 'Đơn hàng của tôi đang ở đâu?'], body: () => ['Open the link in the message we sent you when you ordered. It shows where your order is right now.\n\nNo message? Look in your spam folder first, then write to us with your name and the day you ordered.', 'Mở đường dẫn trong tin nhắn chúng tôi gửi khi bạn đặt hàng. Trang đó cho biết đơn đang ở đâu.\n\nKhông thấy tin nhắn? Hãy xem hộp thư rác trước, rồi nhắn cho chúng tôi tên bạn và ngày đặt.'] },
    { title: ['How long does delivery take?', 'Giao hàng mất bao lâu?'], body: (is) => [`${is.ways[0]}\n\nWe tell you as soon as it is on its way.`, `${is.ways[1]}\n\nChúng tôi sẽ báo ngay khi hàng lên đường.`] },
    { title: ['Can I change or cancel my order?', 'Tôi có đổi hoặc huỷ đơn được không?'], body: () => ['Yes, until it is packed. Write to us with your order number and what should change.\n\nIs it on its way already? Then send it back when it arrives: that works the same as any return.', 'Được, trước khi hàng được đóng gói. Hãy nhắn cho chúng tôi số đơn và điều bạn muốn đổi.\n\nHàng đã lên đường? Bạn cứ nhận rồi gửi trả lại như mọi món khác.'] },
  ] },
  { id: 'back', mark: 'returns', name: ['Returns and repairs', 'Đổi trả và sửa chữa'], goods: true, pages: [
    { title: ['How do I send something back?', 'Tôi muốn trả hàng thì làm thế nào?'], body: () => ['You have [how many days] from the day it arrived.\n\n1. Write to us with your order number\n2. Pack it the way it came\n3. We tell you where to send it, or fetch it\n\nYour money is back within [how many days] after it reaches us.', 'Bạn có [số ngày] kể từ ngày nhận hàng.\n\n1. Nhắn cho chúng tôi số đơn\n2. Đóng gói như lúc nhận\n3. Chúng tôi báo nơi gửi, hoặc đến lấy\n\nTiền được hoàn trong [số ngày] sau khi hàng về đến chúng tôi.'] },
    { title: ['Something is broken', 'Hàng bị hỏng'], body: () => ['We are sorry. Take a picture of it and write to us: what broke, and since when.\n\nWe mend it, send a new one or give your money back.', 'Rất xin lỗi bạn. Hãy chụp ảnh và nhắn cho chúng tôi: hỏng chỗ nào, từ khi nào.\n\nChúng tôi sẽ sửa, gửi món mới hoặc hoàn tiền.'] },
  ] },
  { id: 'pay', mark: 'payCard', name: ['Paying', 'Thanh toán'], pages: [
    { title: ['How can I pay?', 'Tôi có thể trả tiền thế nào?'], body: (is) => is.pays },
    { title: ['Can I have an invoice?', 'Tôi có thể nhận hoá đơn không?'], body: () => ['Yes. Tell us the name, the address and the tax number that should stand on it, and we send it by email.', 'Có. Hãy cho chúng tôi tên, địa chỉ và mã số thuế cần ghi, chúng tôi sẽ gửi qua email.'] },
  ] },
  { id: 'us', mark: 'shop', name: ['Reaching us', 'Liên hệ chúng tôi'], pages: [
    { title: ['When are you open?', 'Khi nào mở cửa?'], body: (is) => [`${is.hours[0]}.`, `${is.hours[1]}.`] },
    { title: ['Where are you?', 'Địa chỉ ở đâu?'], body: (is) => is.places },
    { title: ['How do I reach a person?', 'Làm sao để gặp nhân viên?'], body: (is) => [`Ring us on ${is.reach[0]}, or write with the form under this page. We answer on working days: ${is.hours[0]}.`, `Gọi ${is.reach[1]}, hoặc nhắn bằng mẫu ở cuối trang này. Chúng tôi trả lời trong giờ làm việc: ${is.hours[1]}.`] },
  ] },
]

/** The page in Docs that the answers lie under: the one the others are in, or a new one. */
export function homeDoc(box: Box, lang: Lang): string {
  for (const page of box.all('helppage')) for (const id of Object.values(page.docs)) { const up = box.one('doc', box.one('doc', id)?.parent); if (up && !up.bin && !up.only) return up.id }
  return makeDoc(box, { title: lang === 'vi' ? 'Trung tâm trợ giúp' : 'Help centre', icon: 'BookOpen:info' }).id
}
/** One more shelf, behind the others. */
export function addShelf(box: Box, name: string, mark?: string): HelpShelf {
  const last = box.all('helpshelf').reduce((n, one) => Math.max(n, one.order), 0)
  return box.put('helpshelf', { id: newId(), name: name.trim(), ...(mark ? { mark } : {}), order: last + 1, by: box.me, at: Date.now() })
}
/** One more answer, shut, with an empty page to write it on or the words it begins with. */
export function addPage(box: Box, { title, body = '', shelf, lang }: { title: string; body?: string; shelf?: string | undefined; lang: Lang }): HelpPage {
  return box.together(() => {
    const doc = makeDoc(box, { parent: homeDoc(box, lang), title: title.trim(), body: write(body) }), all = box.all('helppage'), last = all.filter((one) => one.shelf === shelf).reduce((n, one) => Math.max(n, one.order), 0)
    return box.put('helppage', { id: newId(), slug: freeSlug(title.trim() || 'answer', all), docs: { [lang]: doc.id }, ...(shelf ? { shelf } : {}), order: last + 1, on: false, by: box.me, at: Date.now() })
  })
}
/** The same answer in the other language: an empty page of the same place, to be written. */
export function addLang(box: Box, page: HelpPage, lang: Lang, title: string): string {
  return box.together(() => { const doc = makeDoc(box, { parent: homeDoc(box, lang), title }); box.patch('helppage', page.id, { docs: { ...page.docs, [lang]: doc.id }, at: Date.now() }); return doc.id })
}
/** The answers most businesses need first. */
export function begin(box: Box, lang: Lang) {
  const n = lang === 'vi' ? 1 : 0, facts = factsOf(box), goods = !!mainShop(box) || box.all('table').some((one) => one.sell)
  box.together(() => { for (const shelf of FIRST) { if (shelf.goods && !goods) continue; const made = addShelf(box, shelf.name[n], shelf.mark); for (const page of shelf.pages) addPage(box, { title: page.title[n], body: page.body(facts)[n], shelf: made.id, lang }) } })
}
