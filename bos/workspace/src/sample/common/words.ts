// origin: siso build. Product descriptions in progress at Common: one batch of three written by Quill waiting for yes (one flagged with a boast), and one batch of two queued.
import type { Copy, Held, Job, Lang } from '../../base/model.ts'
import { dayStart } from '../../base/words.ts'
import { daysOn } from '../../time/hours.ts'

const HOUR = 3_600_000
const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)

export function wordsOf(lang: Lang = 'en'): Pick<Held, 'copy' | 'job'> {
  const now = Date.now()
  const base = dayStart(now)
  const at = (days: number, hour = 9) => Math.min(now - 60_000, daysOn(base, days) + hour * HOUR)

  const job: Job[] = [
    {
      id: 'j-copy-common',
      agent: 'quill',
      title: say(lang, 'Write descriptions for the lunch counter', 'Viết mô tả cho nhóm món ăn trưa'),
      by: 'hana',
      at: at(0, 8),
      state: 'running',
      cost: 28,
      steps: [
        { id: 's0', words: say(lang, 'Read prices, ingredients and sizes', 'Đọc giá, thành phần và kích cỡ'), state: 'done' },
        { id: 's1', words: say(lang, 'Draft short descriptions', 'Viết nháp mô tả ngắn'), state: 'done' },
        { id: 's2', words: say(lang, 'Check claims before publishing', 'Rà lại câu chữ trước khi đăng'), state: 'now' },
      ],
      lines: [
        { id: 'l1', by: 'hana', at: at(0, 7.5), words: say(lang, 'Write short descriptions for the lunch items and the tote and gift card.', 'Viết mô tả ngắn cho món ăn trưa, túi vải và thẻ quà tặng.') },
        { id: 'l2', by: 'quill', at: at(0, 8), words: say(lang, 'Three lunch items are ready for your yes. Working on the tote bag and gift card next.', 'Ba món ăn trưa đã xong, chờ bạn duyệt. Đang viết tiếp túi vải và thẻ quà tặng.') },
      ],
    },
  ]

  const copy: Copy[] = [
    {
      id: 'cw-1', good: 'shop-toastie', state: 'asks', by: 'quill', at: at(0, 8), batch: 'cw-lunch', called: say(lang, 'Lunch counter and gifts', 'Món trưa và quà tặng'), job: 'j-copy-common',
      words: say(lang, 'Thick sourdough slices toasted with mature cheddar and a brush of mustard butter, served hot from the press.', 'Hai lát bánh mì chua dày nướng cùng phô mai cheddar và bơ mù tạt, dùng nóng ngay tại quầy.'),
      facts: { stuff: say(lang, 'Sourdough, cheddar, mustard butter', 'Bánh mì chua, cheddar, bơ mù tạt'), size: say(lang, 'One sandwich', 'Một phần') },
    },
    {
      id: 'cw-2', good: 'shop-salad', state: 'asks', by: 'quill', at: at(0, 8.1), batch: 'cw-lunch', called: say(lang, 'Lunch counter and gifts', 'Món trưa và quà tặng'), job: 'j-copy-common',
      words: say(lang, 'Crisp seasonal leaves, cucumber, shaved radish and toasted seeds dressed lightly with lemon and olive oil.', 'Xà lách theo mùa, dưa leo, củ cải bào và hạt rang giòn, trộn nhẹ dầu ô liu và chanh tươi.'),
      facts: { stuff: say(lang, 'Mixed greens, radish, olive oil', 'Rau xanh, củ cải, dầu ô liu'), size: say(lang, 'One bowl', 'Một tô') },
    },
    {
      id: 'cw-3', good: 'shop-quiche', state: 'asks', by: 'quill', at: at(0, 8.2), batch: 'cw-lunch', called: say(lang, 'Lunch counter and gifts', 'Món trưa và quà tặng'), job: 'j-copy-common',
      // Deliberately contains a boast ("The best" / "tốt nhất thị trường") so the check highlights a real flag.
      words: say(lang, 'The best leek and herb quiche in shortcrust pastry, baked fresh by Marsh Lane Farm every morning.', 'Món bánh mặn tỏi tây tốt nhất thị trường, vỏ giòn bơ, do Marsh Lane Farm nướng mỗi sáng.'),
      facts: { stuff: say(lang, 'Egg, cream, leek, pastry', 'Trứng, kem, tỏi tây, bột bơ'), size: say(lang, 'One slice', 'Một miếng') },
    },
    { id: 'cw-4', good: 'shop-tote', state: 'todo', words: '', by: 'quill', at: at(-1, 15), batch: 'cw-gifts', called: say(lang, 'Bags and gift cards', 'Túi vải và thẻ quà'), job: 'j-copy-common' },
    { id: 'cw-5', good: 'shop-card', state: 'todo', words: '', by: 'quill', at: at(-1, 15), batch: 'cw-gifts', called: say(lang, 'Bags and gift cards', 'Túi vải và thẻ quà'), job: 'j-copy-common' },
  ]

  return { copy, job }
}
