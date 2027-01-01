// origin: siso build. What the made-up home shop says to its customers: its posts and pages, what its team wrote down, its adverts by day, and words about
// products that wait to be written or read. The posts are those of `around.ts`; the rest is drawn from fixed seeds.
import type { Copy, Held, Lang, Outlet, Pitch, PitchTo, Row, Stint } from '../../base/model.ts'
import { addDays, stamp } from '../../marketing/post.ts'
import { ran, type Does } from '../../sample-adverts.ts'
import { dayKey } from '../../fields/values.ts'
import { coins, type Item } from './goods.ts'
import type { Around } from './shapes.ts'
import { say, type Both } from './words.ts'
import type { Year } from './year.ts'

const DAY = 86_400_000, THIN = 10
const RUNS: [name: Both, net: 'facebook' | 'instagram' | 'google' | 'tiktok', group: string, does: Does, daily: number][] = [
  [['The set table', 'Bàn tiệc cuối năm'], 'facebook', 'table', 'full', 90], [['Warm beds', 'Giường ấm'], 'google', 'bedroom', 'dear', 60], [['Small things to give', 'Quà nhỏ để tặng'], 'tiktok', 'decor', 'dull', 45], [['Lamps for dark evenings', 'Đèn cho tối mùa đông'], 'facebook', 'light', 'room', 70],
  [['New rugs', 'Thảm mới về'], 'instagram', 'rugs', 'poor', 50], [['Kitchen, every day', 'Bếp mỗi ngày'], 'google', 'kitchen', 'usual', 55], [['A chair by the window', 'Chiếc ghế cạnh cửa sổ'], 'facebook', 'living', 'usual', 65], [['Sofas, home trial', 'Sofa dùng thử tại nhà'], 'google', 'living', 'stopped', 80],
]
const DONE: [did: Stint['did'], words: Both, group: string, days: number, by: string, net?: Stint['net']][] = [
  ['photos', ['Photos of the blue rugs, six angles', 'Ảnh thảm xanh, sáu góc'], 'rugs', 0, 'ayla'], ['web', ['New words on the lamp pages', 'Viết lại trang đèn'], 'light', 1, 'suki'], ['web', ['Sizes for the shelves', 'Thêm kích thước cho kệ'], 'storage', 2, 'suki'], ['photos', ['One minute of the walnut table', 'Video một phút bàn gỗ óc chó'], 'dining', 2, 'ayla'], ['post', ['Answered under the chair post', 'Đăng ảnh khách gửi'], 'living', 3, 'suki', 'instagram'],
  ['web', ['Washing advice for cushions', 'Cách giặt vỏ gối'], 'textile', 8, 'suki'], ['other', ['Banner for the winter window', 'Băng rôn cho tủ kính mùa đông'], 'decor', 9, 'idris'], ['photos', ['Pans on the stove', 'Ảnh chảo trên bếp'], 'kitchen', 10, 'ayla'], ['web', ['Two sofas put together on one page', 'Gộp hai mẫu sofa một trang'], 'living', 16, 'suki'], ['photos', ['Towels, folded and hung', 'Ảnh khăn gấp và treo'], 'bath', 17, 'ayla'],
]
/** So that no week stands empty, whichever day it is. */
const MORE: [words: Both, group: string, nth: number, day: number, hour: number, pages: string[]][] = [
  [['Small lights for long evenings.', 'Đèn nhỏ cho buổi tối dài.'], 'light', 5, -6, 18, ['page']], [['Fold, stack, done.', 'Gấp, xếp, thế là xong.'], 'bath', 3, -5, 12, ['feed']], [['One pot, four people.', 'Một nồi, bốn người ăn.'], 'kitchen', 6, -3, 17, ['page', 'feed']], [['Room for every book you own.', 'Đủ chỗ cho mọi cuốn sách.'], 'storage', 4, -2, 10, ['map']],
  [['A mirror makes the hall twice as wide.', 'Gương làm lối vào rộng gấp đôi.'], 'decor', 7, 0, 9, ['feed']], [['The last evening before the guests.', 'Buổi tối cuối trước khi khách đến.'], 'table', 5, 0, 23, ['page']], [['Warm feet, quiet floor.', 'Ấm chân, êm sàn.'], 'rugs', 6, 2, 18, ['feed', 'page']], [['Two pillows are never enough.', 'Hai chiếc gối là chưa đủ.'], 'textile', 9, 3, 11, ['page']], [['A table that grows with the party.', 'Chiếc bàn dài ra theo số khách.'], 'dining', 2, 6, 12, ['page', 'map']],
]
export function marketedShop(year: Year, around: Around, { lang, currency, link }: { lang: Lang; currency: string; link?: string }): Pick<Held, 'outlet' | 'pitch' | 'stint' | 'advert' | 'copy'> {
  const { now, items } = year, today = dayKey(now), t = (both: Both) => say(lang, both), inRoom = (group: string) => items.filter((one) => one.family.group === group), ago = (days: number, hour = 10) => Math.min(now - 60_000 * (days + 1), Date.parse(`${addDays(today, -days)}T${String(hour).padStart(2, '0')}:20:00`))
  const outlet: Outlet[] = ([['page', 'facebook', 'Hearth & Loam'], ['map', 'google', 'Hearth & Loam, Mill Lane'], ['feed', 'instagram', 'hearthandloam.home'], ['clips', 'tiktok', 'Hearth & Loam at home']] as const).map(([id, net, name]) => ({ id: `page-${id}`, net, name, by: 'suki', at: ago(200) }))
  const pitch = around.copies.map((one, n): Pitch => {
    const when = stamp(new Date(one.at)), films = n % 3 === 0, pages = films ? ['clips'] : n % 3 === 1 ? ['page', 'feed'] : ['page'], out = one.state === 'out', failed = out && n === 9, by = one.by, said = { by: 'nora', at: one.at - DAY }
    const to = pages.map((page): PitchTo => ({ outlet: `page-${failed ? 'map' : page}`, ...(failed ? { state: 'failed', at: one.at, tries: 1, why: t(['The page asked to sign in again', 'Trang yêu cầu đăng nhập lại']) } : out ? { state: 'out', at: one.at, by: 'suki', seen: one.seen, pressed: Math.round((one.seen ?? 0) * .04) } : { state: 'waits' }) }))
    return { id: `post-${one.id}`, words: `${one.words}\n\n${items.find((item) => item.id === one.product)!.name}, {${lang === 'vi' ? 'giá' : 'price'}}.`, title: one.words.replace(/\.$/, ''), good: one.product, form: films ? 'short' : 'post', theme: 'product', ...(link ? { link } : {}), ...(one.state === 'draft' ? {} : { when }), state: one.state === 'draft' ? 'draft' : one.state === 'asks' ? 'asks' : 'yes', to, ...(one.state === 'out' || one.state === 'planned' ? { said, price: { cents: items.find((item) => item.id === one.product)!.price, currency } } : {}), by, at: Math.min(now - 3_600_000, one.at - 2 * DAY) }
  })
  for (const [n, [words, group, nth, day, hour, pages]] of MORE.entries()) {
    const those = inRoom(group), item = those[nth % those.length]!, at = Date.parse(`${addDays(today, day)}T${String(hour).padStart(2, '0')}:30:00`), out = at < now, seen = 900 + ((n * 1370) % 4100)
    pitch.push({ id: `post-m${n + 1}`, words: `${t(words)}\n\n${item.name}, {${lang === 'vi' ? 'giá' : 'price'}}.`, title: t(words).replace(/\.$/, ''), good: item.id, form: 'post', theme: 'product', ...(link ? { link } : {}), when: stamp(new Date(at)), state: 'yes', to: pages.map((page): PitchTo => ({ outlet: `page-${page}`, ...(out ? { state: 'out', at, by: 'suki', seen, pressed: Math.round(seen * .05) } : { state: 'waits' }) })), said: { by: 'nora', at: at - 2 * DAY < now ? at - 2 * DAY : now - 5_400_000 }, price: { cents: item.price, currency }, by: n % 2 ? 'ink' : 'suki', at: Math.min(now - 7_200_000, at - 3 * DAY) })
  }
  // One of them was agreed to before its price went up: it waits for a yes to the new one.
  const old = pitch.filter((one) => one.state === 'yes' && one.price && one.to.every((each) => each.state === 'waits')).sort((a, z) => (a.when ?? '~').localeCompare(z.when ?? '~'))[1]
  if (old?.price) old.price = { ...old.price, cents: Math.round(old.price.cents * .9 / 100) * 100 }
  const stint = DONE.map(([did, words, group, days, by, net], n): Stint => ({ id: `did-${n}`, did, words: t(words), good: inRoom(group)[n % 3]?.id, ...(net ? { net } : {}), by, at: ago(days, 11 + (n % 5)) })).concat(pitch.filter((one) => one.to.every((to) => to.state === 'out')).slice(-5, -2).map((one, n): Stint => ({ id: `again-${n}`, did: 'again', words: one.title!, good: one.good, pitch: one.id, to: t(['Neighbours’ group', 'Nhóm khu phố']), by: 'suki', at: one.to[0]!.at! + DAY })))
  // What they cost fits what these weeks sell: where they cost more than that, none of them ever pays.
  const advert = ran(RUNS.map(([name, net, group, does, daily], n) => ({ id: `run-${n + 1}`, net, name: t(name), does, daily: coins(daily * .08, currency), good: inRoom(group)[0]?.id })), { currency, today, by: 'suki', basket: coins(32, currency) })
  const thin = thinOf(items), copy = thin.map((item, n): Copy => {
    const facts = { size: item.family.cm ? `${item.family.cm.join(' × ')} cm` : '', weight: item.family.kg ? `${new Intl.NumberFormat(lang).format(item.family.kg)} kg` : '' }, written = { words: n === 2 ? `${t(item.family.say)} ${t(['It carries 300 kg.', 'Chịu được 300 kg.'])}` : t(item.family.say), facts: Object.fromEntries(Object.entries(facts).filter(([, value]) => value)) }
    return { id: `words-${n + 1}`, good: item.id, by: 'ink', at: ago(n < 6 ? 0 : 1, 9), batch: n < 6 ? 'words-today' : 'words-before', called: n < 6 ? t(['What has no words yet', 'Hàng chưa có mô tả']) : t(['Lamps, once more', 'Đèn, viết lại']), ...(n < 6 ? { state: 'asks', ...written } : { state: 'todo', words: '' }) }
  })
  return { outlet, pitch, stint, advert, copy }
}
/** These stand in the table without words of their own: somebody is writing them. */
export const thinOf = (items: readonly Item[]) => items.filter((_, n) => n % 41 === 7).slice(0, THIN)
/** The rows as they are while their words are being written. */
export const thinned = (rows: Row[], items: readonly Item[]): Row[] => { const those = new Set(thinOf(items).map((one) => one.id)); return rows.map((row) => { if (!those.has(row.id)) return row; const { about: _a, size: _s, weight: _w, ...values } = row.values; return { ...row, values } }) }
