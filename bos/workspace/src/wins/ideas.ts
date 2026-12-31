// origin: siso build. What other owners give, for whoever has not decided yet.
import type { Lang, Rung } from '../base/model.ts'
import { longOf } from './road.ts'

/** What owners give. Shown to an owner who has not said yet, and never as if it were promised. */
export const IDEAS: { en: string; vi: string; from: number }[] = [
  { en: 'Lunch with the whole team', vi: 'Bữa trưa cùng cả đội', from: 0 }, { en: 'Your own kit', vi: 'Bộ đồ nghề riêng', from: 25 }, { en: 'A course you choose', vi: 'Một khoá học tự chọn', from: 55 }, { en: 'An extra day off', vi: 'Thêm một ngày nghỉ', from: 85 },
  { en: 'Money for your desk', vi: 'Tiền sửa chỗ làm', from: 175 }, { en: 'Two nights away', vi: 'Hai đêm đi chơi', from: 360 }, { en: 'A month from anywhere', vi: 'Một tháng làm từ nơi bạn thích', from: 720 }, { en: 'Three weeks off, paid', vi: 'Ba tuần nghỉ có lương', from: 1090 }, { en: 'A share of the year', vi: 'Một phần lợi nhuận của năm', from: 1800 },
]
export const ideasFor = (one: Pick<Rung, 'days' | 'months'>, lang: Lang) => { const long = longOf(one); return [...IDEAS].sort((a, z) => Math.abs(a.from - long) - Math.abs(z.from - long)).slice(0, 3).map((idea) => idea[lang]) }
