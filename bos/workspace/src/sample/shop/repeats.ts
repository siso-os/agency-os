// origin: siso build. What the made-up shop's trade customers pay for again and again: linen, furniture on hire, flowers, care of what they bought.
import type { Lang } from '../../base/model.ts'
import type { Going } from '../common/repeats.ts'

export function lentTo(firm: (name: string) => { id: string; email?: string } | undefined, { lang, coins }: { lang: Lang; coins: (dollars: number) => number }): Going[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), c = coins
  const all: (Omit<Going, 'row' | 'email'>)[] = [
    { id: 'rep-juniper', who: 'Juniper House Hotel', words: t('Fresh linen for 24 rooms', 'Ga giường mới cho 24 phòng'), every: 'month', price: [[c(980), 11], [c(1180), 4]], on: 1 },
    { id: 'rep-ember', who: 'Ember Homes', words: t('Furniture for a show flat', 'Nội thất căn hộ mẫu'), count: 3, every: 'month', price: [[c(290), 8]], on: 5, late: 1 },
    { id: 'rep-bramble', who: 'Bramble Lodge', words: t('Hire of 12 lounge chairs', 'Thuê 12 ghế sảnh'), every: 'month', price: [[c(420), 10], [c(340), 5]], on: 15, once: [t('Two chairs re-covered', 'Bọc lại hai ghế'), c(160)] },
    { id: 'rep-saffron', who: 'Saffron House Hotel', words: t('Flowers for the lobby', 'Hoa cho sảnh'), every: 'week', price: [[c(85), 6]], on: 1 },
    { id: 'rep-quince', who: 'Quince Lodge', words: t('Care of the wooden floors', 'Chăm sóc sàn gỗ'), every: 'quarter', price: [[c(620), 9]], on: 1 },
    { id: 'rep-osprey', who: 'Osprey Studio', words: t('Props for the photo room', 'Đạo cụ phòng chụp'), every: 'month', price: [[c(180), 7], [c(260), 2]], on: 1, behind: true },
    { id: 'rep-fable', who: 'Fable Studio', words: t('Room set, changed every month', 'Bộ trưng bày, thay mỗi tháng'), every: 'month', price: [[c(310), 3]], on: 20, draft: true, until: 5 },
    { id: 'rep-gannet', who: 'Gannet Rooms', words: t('Fresh linen for 9 rooms', 'Ga giường mới cho 9 phòng'), every: 'month', price: [[c(410), 6]], on: 1, late: 2, rests: t('2 bills are not paid', '2 hoá đơn chưa trả') },
    { id: 'rep-kestrel', who: 'Kestrel Interiors', words: t('Library of samples', 'Thư viện mẫu vật liệu'), every: 'year', price: [[c(480), 9]], on: 12 },
    { id: 'rep-larch', who: 'Larch Inn', words: t('Hire of garden tables', 'Thuê bàn ngoài vườn'), every: 'month', price: [[c(230), 9]], on: 1, ended: [2, t('The garden closes for the winter', 'Khu vườn đóng cửa mùa đông')] },
  ]
  return all.flatMap((one) => { const at = firm(one.who); return at ? [{ ...one, row: at.id, ...(at.email ? { email: at.email } : {}) }] : [] })
}
