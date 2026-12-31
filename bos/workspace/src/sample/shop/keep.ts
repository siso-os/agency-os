// origin: siso build. The files of the made-up home shop, each made on the spot from its own year: price lists and an order as sheets, signs as small
// papers, and photos that already lie beside the products.
import type { Folder, Held, Kept, Lang } from '../../base/model.ts'
import { pictureOf, shown } from './goods.ts'
import { MAKERS } from './people.ts'
import { say } from './words.ts'
import { dayOf, midnight, type Year } from './year.ts'

const HOUR = 3_600_000
export const bytes = (text: string) => new TextEncoder().encode(text).length, address = (type: string, text: string) => `data:${type};charset=utf-8,${encodeURIComponent(text)}`
const cell = (value: string | number) => (/[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value)), sheet = (rows: (string | number)[][]) => rows.map((row) => row.map(cell).join(',')).join('\n')
/** One page of large words, written by hand as the format wants it. Its own letters know no Vietnamese, so there a sign is a drawing. */
function paper(title: string, lines: string[]): string {
  const safe = (text: string) => text.replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '\\$&'), text = `BT /F1 30 Tf 60 740 Td (${safe(title)}) Tj /F2 15 Tf 0 -52 Td ${lines.map((line) => `(${safe(line)}) Tj 0 -27 Td`).join(' ')} ET`
  const parts = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>', `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let out = '%PDF-1.4\n'; const at = parts.map((part, n) => { const from = out.length; out += `${n + 1} 0 obj\n${part}\nendobj\n`; return from }), end = out.length
  return `${out}xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${at.map((from) => `${String(from).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${parts.length + 1} /Root 1 0 R >>\nstartxref\n${end}\n%%EOF\n`
}
export const plain = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
export const drawn = (wide: number, high: number, inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide} ${high}" font-family="Helvetica, Arial, sans-serif"><rect width="${wide}" height="${high}" fill="#fff"/>${inside}</svg>`
const poster = (title: string, lines: string[]) => drawn(595, 842, `<text x="60" y="110" font-size="32" font-weight="700" fill="#22301f">${plain(title)}</text>${lines.map((line, n) => `<text x="60" y="${170 + n * 32}" font-size="18" fill="#333">${plain(line)}</text>`).join('')}`)

/** Photos that are there, and how big each is. */
const PHOTOS: [id: string, bytes: number, star?: true][] = [['persian-rug-teal', 63_996, true], ['diamond-rug-taupe', 33_276], ['arch-mirror-whitewash', 20_160], ['tufted-sofa-emerald', 10_044]]
export function kept(year: Year, { lang, currency, pictures }: { lang: Lang; currency: string; pictures: string }): Required<Pick<Held, 'file' | 'folder'>> {
  const { now, items, held } = year, t = (en: string, vi: string) => say(lang, [en, vi]), at = (day: number, hour: number) => Math.min(now, midnight(now, day) + hour * HOUR), name = new Map(items.map((one) => [one.id, one.name])), money = (cents: number) => shown(cents, currency)
  const folder: Folder[] = [{ id: 'f-makers', name: t('Suppliers', 'Nhà cung cấp'), parent: null, tone: 'warn' }, { id: 'f-photos', name: t('Photos', 'Ảnh'), parent: null, tone: 'info' }, { id: 'f-shop', name: t('In the shops', 'Ở cửa hàng'), parent: null, tone: 'ok' }], file: Kept[] = []
  const add = (id: string, title: string, into: string | null, type: string, text: string, by: string, when: number, star?: true) => { file.push({ id, name: title, folder: into, type, size: bytes(text), by, at: when, url: address(type, text), ...(star ? { star } : {}) }) }
  const sign = (id: string, title: string, lines: string[], by: string, when: number, star?: true) => (lang === 'vi' ? add(id, `${title}.svg`, 'f-shop', 'image/svg+xml', poster(title, lines), by, when, star) : add(id, `${title}.pdf`, 'f-shop', 'application/pdf', paper(title, lines), by, when, star))

  const prices = (id: string, maker: string, when: number, star?: true) => { const one = MAKERS.find((each) => each.id === maker)!; add(id, `${t('Price list', 'Bảng giá')}, ${one.name}.csv`, 'f-makers', 'text/csv', sheet([[t('Code', 'Mã'), t('Thing', 'Món hàng'), t('In a box', 'Một thùng'), `${t('Price', 'Giá')} (${currency})`], ...items.filter((item) => item.from === maker).map((item) => [item.code, item.name, item.pack, money(item.cost)])]), 'petra', when, star) }
  prices('k-wick', 'wickandwire', at(-2, 10.2), true); prices('k-four', 'fourlegs', at(-34, 15)); prices('k-tarn', 'softgoods', at(-61, 9.6))
  const next = year.purchases.filter((one) => one.state === 'open' || one.state === 'late').at(-1); if (next) add('k-buy', `${next.number}, ${MAKERS.find((one) => one.id === next.supplier)!.name}.csv`, 'f-makers', 'text/csv', sheet([[t('Code', 'Mã'), t('Thing', 'Món hàng'), t('How many', 'Số lượng'), `${t('Each', 'Đơn giá')} (${currency})`, `${t('Together', 'Thành tiền')} (${currency})`], ...next.lines.map((line) => [line.code, name.get(line.product)!, line.count, money(line.cents), money(line.cents * line.count)])]), 'petra', Math.min(now, next.made))
  if (pictures) for (const [n, [id, size, star]] of PHOTOS.entries()) if (name.has(id)) file.push({ id: `k-photo-${n + 1}`, name: `${name.get(id)}.webp`, folder: 'f-photos', type: 'image/webp', size, by: 'suki', at: at(-5 - n * 3, 11 + n), url: pictureOf(pictures, id), ...(star ? { star } : {}) })
  sign('k-hours', t('Opening hours', 'Giờ mở cửa'), [t('Mill Lane: Monday to Saturday, 9 to 6', 'Mill Lane: thứ hai đến thứ bảy, 9 giờ đến 18 giờ'), t('Quayside: Tuesday to Saturday, 9 to 6', 'Quayside: thứ ba đến thứ bảy, 9 giờ đến 18 giờ'), t('Sundays we are at home ourselves.', 'Chủ nhật chúng tôi cũng ở nhà.'), '', t('Something you saw is gone? Ask us, it may lie in the back.', 'Món bạn thích đã hết? Cứ hỏi, có thể còn trong kho.')], 'idris', at(-120, 12), true)
  sign('k-back', t('Bringing something back', 'Mang trả hàng'), [t('30 days, with the receipt, as it was sold.', 'Trong 30 ngày, có hoá đơn, còn như lúc mua.'), t('You get the money back the way you paid.', 'Hoàn tiền theo đúng cách bạn đã trả.'), t('Broken on the way? Show us a photo, we send a new one.', 'Vỡ khi giao? Gửi ảnh cho chúng tôi, chúng tôi gửi món mới.')], 'idris', at(-88, 9.5))
  // What each till took in the last seven days it was open, day by day.
  const days = held.drawer.filter((one) => one.at >= midnight(now, -7) && one.closed).map((one) => { const all = held.payment.filter((each) => each.drawer === one.id), sum = (cash: boolean) => all.filter((each) => (each.way === 'cash') === cash).reduce((n, each) => n + (each.dir === 'in' ? each.amount : -each.amount), 0); return [dayOf(one.at), one.till, money(sum(true)), money(sum(false)), money(sum(true) + sum(false))] })
  add('k-takings', `${t('Takings, last seven days', 'Doanh thu quầy, bảy ngày qua')}.csv`, null, 'text/csv', sheet([[t('Day', 'Ngày'), t('Till', 'Quầy'), t('Cash', 'Tiền mặt'), t('Card', 'Thẻ'), `${t('Together', 'Tổng')} (${currency})`], ...days]), 'owen', at(0, 8.9))
  add('k-plan', `${t('Floor plan, Quayside', 'Mặt bằng Quayside')}.svg`, null, 'image/svg+xml', drawn(640, 420, `<path d="M40 40h560v340H40z" fill="#f6f4ee" stroke="#22301f" stroke-width="8"/><path d="M40 300v80h180v-80z" fill="#dbe7ee" stroke="#22301f" stroke-width="3"/><path d="M280 376h90" stroke="#fff" stroke-width="12"/>${([[70, 70, 150, 60, t('Rugs', 'Thảm')], [250, 70, 150, 60, t('Lamps', 'Đèn')], [430, 70, 140, 60, t('Mirrors', 'Gương')], [70, 170, 200, 90, t('Table for six', 'Bàn sáu người')], [330, 180, 110, 70, t('Sofa', 'Sofa')], [480, 250, 90, 90, t('Till', 'Quầy')], [60, 315, 140, 50, t('Window', 'Tủ kính')]] as const).map(([x, y, w, h, words]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#fff" stroke="#8a9a80" stroke-width="2"/><text x="${x + w / 2}" y="${y + h / 2 + 6}" text-anchor="middle" font-size="16" fill="#22301f">${plain(words)}</text>`).join('')}`), 'idris', at(-40, 16.4))
  return { file, folder }
}
