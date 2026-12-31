// origin: siso build. Files that came from outside in the sample shop: a trade customer whose signed terms wait for a look, a supplier whose
// price list was taken in, and a case that asked for photos of what broke.
import { say, type Both } from './words.ts'
import type { Hatch, HatchFile, Held, Kept, Lang } from '../../base/model.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
export function hatchesOf(held: Held, { now, lang }: { now: number; lang: Lang }): Pick<Held, 'hatch' | 'file' | 'notice'> {
  const t = (...both: Both) => say(lang, both), hotel = held.row!.find((one) => one.table === 'customers' && one.values.kind !== 'home'), maker = held.row!.find((one) => one.id === 'kilnstreet'), broken = held.case?.find((one) => one.flow === 'w-broken')
  const hatch: Hatch[] = [], file: Kept[] = [], until = (days: number) => dayOf(midnight(now, days)), key = (n: number) => `sample-files-in-${String(n).padStart(8, '0')}`
  const came = (id: string, name: string, type: string, size: number, hours: number, odd?: true): HatchFile => ({ id, name, type, size, at: now - hours * HOUR, ...(odd ? { odd } : {}) })
  if (hotel) hatch.push({ id: 'in-terms', key: key(1), who: String(hotel.values.name), on: { of: 'row', id: hotel.id }, words: t('The trade terms, signed, and your new delivery address.', 'Điều khoản bán sỉ đã ký, và địa chỉ giao hàng mới.'), until: until(5), by: 'nora', at: now - 2 * DAY, came: [came('in-f1', t('Terms, signed.pdf', 'Điều khoản đã ký.pdf'), 'application/pdf', 412_000, 3), came('in-f2', t('New address.pdf', 'Địa chỉ mới.pdf'), 'application/pdf', 38_000, 3, true)] })
  if (maker) {
    const words = 'code,name,price\nKS-101,Stoneware jug,14\nKS-102,Serving bowl,19\n', one = came('in-f3', t('Prices from January.csv', 'Giá từ tháng một.csv'), 'text/csv', words.length, 30)
    hatch.push({ id: 'in-prices', key: key(2), who: String(maker.values.name), on: { of: 'row', id: maker.id }, words: t('Your prices for the new year.', 'Bảng giá năm mới.'), until: until(9), by: 'petra', at: now - 4 * DAY, came: [{ ...one, said: { yes: true, by: 'petra', at: now - 26 * HOUR } }] })
    file.push({ id: one.id, name: one.name, folder: null, type: one.type, size: one.size, by: 'petra', at: now - 26 * HOUR, of: `row/${maker.id}`, url: `data:text/csv,${encodeURIComponent(words)}` })
  }
  if (broken) hatch.push({ id: 'in-photos', key: key(3), who: 'Harbour Ceramics', on: { of: 'case', id: broken.id }, words: t('Photos of the box as it left you.', 'Ảnh thùng hàng lúc xuất kho.'), until: until(2), by: 'petra', at: now - DAY })
  return { hatch, file, notice: hotel ? [{ id: 'in-heard', to: 'nora', by: '', at: now - 3 * HOUR, words: t(`${String(hotel.values.name)} sent 2 files. Have a look before anybody opens them.`, `${String(hotel.values.name)} đã gửi 2 tệp. Hãy xem trước khi mọi người mở.`), on: { of: 'hatch', id: 'in-terms' } }] : [] }
}
