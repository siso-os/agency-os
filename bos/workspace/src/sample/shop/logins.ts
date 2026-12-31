// origin: siso build. The logins the made-up shop shares: no such site and no such account exists. One of them somebody knew who has left since.
import type { Held, Lang, Login, LoginDeed, LoginKind } from '../../base/model.ts'
import { say, type Both } from './words.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
type Did = [who: string, daysAgo: number, did: LoginDeed['did']]
const ALL: [id: string, name: Both, kind: LoginKind, site: string, user: string, keeper: string, who: string[], did: Did[], note?: Both][] = [
  ['lg-marlow', ['Marlow Glass, trade shop', 'Marlow Glass, trang đặt hàng'], 'supplier', 'trade.marlowglass.example', 'orders@hearthandloam.example', 'petra', ['mai', '#g-back'], [['petra', 210, 'set'], ['jory', 64, 'copied'], ['mai', 33, 'copied'], ['mai', 6, 'copied']], ['Orders before noon leave the same day.', 'Đặt trước 12 giờ thì gửi trong ngày.']],
  ['lg-longtable', ['Longtable, order desk', 'Longtable, trang đặt hàng'], 'supplier', 'desk.longtable.example', 'hearth-loam', 'petra', ['mai'], [['petra', 40, 'set'], ['petra', 12, 'copied'], ['mai', 3, 'copied']]],
  ['lg-photos', ['Our photo account', 'Tài khoản ảnh của tiệm'], 'social', 'pictures.example', '@hearthandloam', 'suki', ['nora', '#g-online'], [['suki', 90, 'set'], ['suki', 2, 'copied'], ['suki', .3, 'copied']], ['Two posts a week, no more.', 'Mỗi tuần hai bài, không hơn.']],
  ['lg-short', ['Short videos', 'Video ngắn'], 'social', 'clips.example', '@hearthandloam', 'suki', [], [['suki', 25, 'set'], ['suki', 9, 'saw']]],
  ['lg-bank', ['Harbour Bank, only to read', 'Ngân hàng Bến Cảng, chỉ xem'], 'bank', 'online.harbourbank.example', 'HL-READER', 'nora', ['owen'], [['nora', 58, 'set'], ['owen', 57, 'saw'], ['owen', 1, 'copied']], ['It cannot pay anybody.', 'Không chuyển tiền được.']],
  ['lg-parcels', ['Parcel labels', 'In nhãn gửi hàng'], 'other', 'labels.swiftpost.example', 'packing@hearthandloam.example', 'mai', ['finn', 'rosa'], [['mai', 120, 'set'], ['finn', 5, 'copied'], ['rosa', 4, 'copied'], ['mai', 1.2, 'set'], ['finn', .9, 'copied']]],
]
export function loginsOf({ now, lang }: { now: number; lang: Lang }): Pick<Held, 'login'> {
  return { login: ALL.map(([id, name, kind, site, user, by, who, did, note]): Login => {
    const trail = did.map(([who, days, what], n): LoginDeed => ({ id: `${id}-${n}`, did: what, by: who, at: now - days * DAY })), set = trail.findLast((one) => one.did === 'set')!
    return { id, name: say(lang, name), kind, url: `https://${site}`, user, ...(note ? { note: say(lang, note) } : {}), who, by, at: trail[0]!.at, set: { by: set.by, at: set.at }, trail }
  }) }
}
