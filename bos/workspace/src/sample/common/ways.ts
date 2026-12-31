// origin: siso build. Guides, read receipts, a counter onboarding course, and two proposed edits at Common.
import type { Amend, Doc, Held, Lang, Person, Quiz } from '../../base/model.ts'
import { dayStart } from '../../base/words.ts'
import { write, type Block } from '../../docs/write.ts'
import { IN_APP } from '../../ways/ready-app.ts'
import { GUIDES, readyIn } from '../../ways/ready.ts'
import { named, signOf } from '../../ways/ways.ts'
import { daysOn } from '../../time/hours.ts'

const HOUR = 3_600_000
const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)

export const COMMON_COURSE = 'way-common-counter'

const OUT: Record<string, { team: string; by: string; back: number; not?: string[]; before?: string[] }> = {
  open: { team: 'Delivery', by: 'priya', back: 28, not: ['noor'] },
  close: { team: 'Delivery', by: 'marcus', back: 28, not: ['noor'], before: ['linh'] },
  unhappy: { team: '', by: 'hana', back: 12, not: ['noor', 'leo'] },
  sick: { team: '', by: 'amara', back: 40, not: ['noor'] },
  pack: { team: 'Delivery', by: 'marcus', back: 19, not: ['noor'] },
  answer: { team: 'Customers', by: 'hana', back: 4, before: ['tom'] },
}

export function waysOf(people: Person[], lang: Lang = 'en'): Pick<Held, 'doc' | 'amend'> {
  const now = Date.now()
  const base = dayStart(now)
  const at = (days: number, hour = 10) => Math.min(now - 60_000, daysOn(base, days) + hour * HOUR)
  const here = people.filter((one) => !one.agent && one.access !== 'guest')

  const doc: Doc[] = GUIDES.flatMap((one, n): Doc[] => {
    const guide = readyIn(one, lang)
    const sign = signOf(`${guide.title}\n${guide.text}`)
    const out = OUT[one.id]
    const head = { id: `way-${one.id}`, parent: null, order: 20 + n, title: guide.title, icon: one.icon, body: write(guide.text), way: '', made: at(-60, 9) }
    if (!out) return [{ ...head, by: 'amara', at: at(-2, 15), only: ['ines', 'amara'], guide: { id: one.id, sign, at: at(-2, 15) } }]
    const when = at(-out.back, 11)
    const seen = Object.fromEntries(
      here
        .filter((each) => (!out.team || each.team === out.team) && !out.not?.includes(each.id))
        .map((each, k) => [each.id, each.id === out.by ? when : out.before?.includes(each.id) ? at(-out.back - 10 - k, 10) : Math.min(now - HOUR, when + (2 + (k * 5) % 24) * HOUR)]),
    )
    return [{ ...head, way: out.team, by: out.by, at: when, must: when, pen: [out.by], guide: { id: one.id, sign, at: when }, seen }]
  })

  const bookAt = at(-50, 10)
  doc.push({
    id: 'way-app',
    parent: null,
    order: 60,
    title: say(lang, 'How to use this app', 'Cách dùng ứng dụng này'),
    icon: 'BookOpen:action',
    body: write(say(lang, 'Short answers for every screen. Press Ask on any page if you cannot find one.', 'Hướng dẫn ngắn cho từng màn hình. Bấm Hỏi ở bất kỳ trang nào nếu cần tìm thêm.')),
    by: 'priya',
    at: bookAt,
    made: bookAt,
  })
  doc.push(...IN_APP.slice(0, 6).map((one, n): Doc => {
    const { title, text, shows, asked } = readyIn(one, lang)
    return { id: `way-${one.id}`, parent: 'way-app', order: n + 1, title, icon: one.icon, body: write(text), way: '', by: 'priya', at: bookAt, made: bookAt, guide: { id: one.id, sign: signOf(`${title}\n${text}`), at: bookAt }, ...(shows ? { shows } : {}), ...(asked ? { asked } : {}) }
  }))

  const ask = (id: string, part: string, words: [string, string], right: number, ...options: [string, string][]): Quiz => ({
    id, words: say(lang, words[0], words[1]), options: options.map(([en, vi]) => say(lang, en, vi)), right, part,
  })
  const courseAt = at(-18, 11)
  doc.push({
    id: COMMON_COURSE,
    parent: null,
    order: 10,
    title: say(lang, 'First week at Harbour Street', 'Tuần đầu tiên ở Harbour Street'),
    icon: 'GraduationCap:info',
    way: 'Delivery',
    by: 'priya',
    pen: ['priya', 'amara'],
    at: courseAt,
    made: courseAt,
    body: write(say(lang, 'Four short guides for anyone starting at the counter or in the workshop.', 'Bốn hướng dẫn ngắn cho người mới bắt đầu ở quầy hoặc xưởng.')),
    course: {
      parts: ['way-open', 'way-pack', 'way-unhappy', 'way-close'],
      asks: [
        ask('cq-1', 'way-unhappy', ['A customer calls about a wrong sign. What first?', 'Khách gọi báo biển hiệu sai. Làm gì trước?'], 1, ['Promise a refund immediately', 'Hứa hoàn tiền ngay'], ['Listen to the whole story first', 'Nghe khách kể hết trước'], ['Ask them to email instead', 'Bảo khách gửi email']),
        ask('cq-2', 'way-close', ['The drawer is twenty pence short. What goes on the slip?', 'Ngăn kéo hụt hai mươi xu. Ghi số nào?'], 0, ['The real cash counted', 'Số tiền thật đếm được'], ['What the screen expected', 'Số máy tính ra']),
        ask('cq-3', 'way-open', ['Someone asks to borrow the van key. What do you do?', 'Có người mượn chìa khoá xe. Bạn làm gì?'], 2, ['Hand it straight over', 'Đưa luôn'], ['Say no', 'Từ chối'], ['Check the calendar and write who has it', 'Xem lịch và ghi ai đang giữ']),
      ],
    },
  })

  const makeAmend = (id: string, of: string, by: string, fromText: [string, string], toText: [string, string], note: [string, string], more: Partial<Amend>): Amend[] => {
    const page = doc.find((one) => one.id === `way-${of}`)
    const guide = GUIDES.find((one) => one.id === of)
    if (!page || !guide) return []
    const text = readyIn(guide, lang).text
    return [{ id, doc: page.id, title: page.title, body: named(page.body as Block[], write(text.replace(say(lang, fromText[0], fromText[1]), say(lang, toText[0], toText[1])))), note: say(lang, note[0], note[1]), by, at: now, from: page.at, state: 'open', ...more }]
  }

  const amend: Amend[] = [
    ...makeAmend(
      'am-common-close',
      'close',
      'marcus',
      ['3. Put away what is out, and note what has run low.', '3. Cất hàng đang bày, ghi lại món nào sắp hết.'],
      ['3. Put away what is out, and note what has run low.\n4. Turn off the coffee grinder and lock the yard gate.', '3. Cất hàng đang bày, ghi lại món nào sắp hết.\n4. Tắt máy xay cà phê và khoá cổng sân.'],
      ['The yard gate was left unlatched on Tuesday.', 'Thứ ba cổng sân quên cài chốt.'],
      { at: at(-1, 17) },
    ),
    ...makeAmend(
      'am-common-pack',
      'pack',
      'linh',
      ['Two fingers of filling', 'Chèn dày hai ngón tay'],
      ['One finger of filling', 'Chèn dày một ngón tay'],
      ['Would cut down on cardboard.', 'Đỡ tốn giấy chèn hơn.'],
      { at: at(-7, 10), state: 'no', said: { by: 'priya', at: at(-6, 9), why: say(lang, 'Two Harbour mugs cracked with less filling.', 'Đã thử và bị nứt hai cái cốc Harbour.') } },
    ),
  ]

  return { doc, amend }
}
