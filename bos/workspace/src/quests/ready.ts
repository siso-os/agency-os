// origin: siso build. Sets to begin with: a few quests that fit the work, each of which can be counted or shown on the first day.
import type { Lang, Quest, QuestCounts, QuestPer } from '../base/model.ts'
import { nameFor, takesFor } from './sentence.ts'

export type SetId = 'shop' | 'kitchen' | 'agency' | 'office'
export const SETS: SetId[] = ['shop', 'kitchen', 'agency', 'office']
type Line = { per: QuestPer; need: number; counts: QuestCounts; says?: [en: string, vi: string]; about?: [en: string, vi: string]; minutes?: number }
const app = (per: QuestPer, need: number, what: Extract<QuestCounts, { by: 'app' }>['what'], within?: number): Line => ({ per, need, counts: { by: 'app', what, ...(within ? { within } : {}) } })
const show = (per: QuestPer, need: number, says: [string, string], about: [string, string], minutes = 15): Line => ({ per, need, counts: { by: 'eye' }, says, about, minutes })
const LINES: Record<SetId, Line[]> = {
  shop: [app('day', 5, 'order'), app('day', 3, 'answer', 15), app('day', 1, 'check'), app('week', 4, 'clean'), show('week', 1, ['Make one shelf look its best', 'Bày một kệ hàng thật đẹp'], ['One picture of it from the front.', 'Một ảnh chụp từ phía trước.'], 45), app('month', 2, 'cover')],
  kitchen: [app('day', 2, 'check'), show('day', 1, ['Leave your station spotless', 'Dọn chỗ làm sạch bóng'], ['One picture before you go.', 'Một ảnh trước khi về.'], 20), app('day', 1, 'thanks'), app('week', 4, 'clean'), show('week', 1, ['Plate something new', 'Bày một món mới'], ['One picture of the plate.', 'Một ảnh chụp món ăn.'], 60)],
  agency: [app('day', 5, 'answer', 5), app('day', 2, 'task'), app('day', 1, 'check'), app('day', 1, 'thanks'), app('week', 40, 'line'), app('week', 2, 'show'), app('week', 5, 'reach'), show('week', 1, ['Share a clip you are proud of', 'Chia sẻ một clip bạn tự hào'], ['A link is enough.', 'Chỉ cần đường dẫn.'], 45), app('month', 2, 'cover')],
  office: [app('day', 3, 'task'), app('day', 1, 'thanks'), app('week', 2, 'check'), app('week', 4, 'clean'), show('month', 1, ['Teach somebody one thing', 'Chỉ cho đồng nghiệp một điều'], ['A picture of your notes, or a link to the page.', 'Ảnh ghi chú hoặc đường dẫn tới trang.'], 60)],
}
export type Ready = Pick<Quest, 'name' | 'about' | 'per' | 'need' | 'counts' | 'minutes'>
export const setOf = (id: SetId, lang: Lang): Ready[] => LINES[id].map(({ says, about, minutes, ...one }) => { const at = lang === 'vi' ? 1 : 0; return { ...one, name: says?.[at] ?? nameFor(one.counts, one.need, lang), ...(about ? { about: about[at] } : {}), minutes: minutes ?? takesFor(one.counts, one.need) } })
