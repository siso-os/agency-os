// origin: siso build. How things are done in the made-up shop: the ready guides, put out for whom they are for, who has read which, a change one of them proposes,
// and one that was turned down.
import type { Amend, Doc, Lang, Person, Quiz } from '../../base/model.ts'
import { write, type Block } from '../../docs/write.ts'
import { IN_APP } from '../../ways/ready-app.ts'
import { GUIDES, readyIn } from '../../ways/ready.ts'
import { named, signOf } from '../../ways/ways.ts'
import { say } from './words.ts'
import { midnight } from './year.ts'

const HOUR = 3_600_000
export const COURSE = 'way-counter'
/** Whose it is, days since it was last asked to be read, who has not read it, and who has only read it as it was before. */
const OUT: Record<string, { team: '' | 'shop' | 'store'; by: string; back: number; not?: string[]; before?: string[] }> = {
  unhappy: { team: '', by: 'nora', back: 34, not: ['duc', 'suki'] }, sick: { team: '', by: 'nora', back: 80, not: ['duc'] }, answer: { team: '', by: 'idris', back: 3, not: ['kofi', 'rosa'], before: ['nora', 'tomas', 'bram', 'owen'] },
  open: { team: 'shop', by: 'idris', back: 60 }, close: { team: 'shop', by: 'idris', back: 60, not: ['duc'] }, pack: { team: 'store', by: 'mai', back: 45, not: ['rosa'] },
}
export function waysHere(people: Person[], { now, lang }: { now: number; lang: Lang }): { doc: Doc[]; amend: Amend[] } {
  const t = (en: string, vi: string) => say(lang, [en, vi]), teamOf = (id: string) => people.find((one) => one.id === id)?.team ?? '', team = { '': '', shop: teamOf('lena'), store: teamOf('finn') }, here = people.filter((one) => !one.agent && one.access !== 'guest')
  const doc = GUIDES.flatMap((one, n): Doc[] => {
    const guide = readyIn(one, lang), base = { id: `way-${one.id}`, parent: null, order: 20 + n, title: guide.title, icon: one.icon, body: write(guide.text), way: '', made: midnight(now, -200) }, sign = signOf(`${guide.title}\n${guide.text}`), out = OUT[one.id]
    if (!out) return [{ ...base, by: 'nora', at: midnight(now, -1) + 15 * HOUR, only: ['nora'], guide: { id: one.id, sign, at: midnight(now, -1) + 15 * HOUR } }]
    const at = midnight(now, -out.back) + 11 * HOUR, way = team[out.team]
    return [{ ...base, way, by: out.by, at, must: at, pen: [out.by], guide: { id: one.id, sign, at }, seen: Object.fromEntries(here.filter((each) => (!way || each.team === way) && !out.not?.includes(each.id)).map((each, k) => [each.id, each.id === out.by ? at : out.before?.includes(each.id) ? at - (20 + k) * 24 * HOUR : Math.min(now - HOUR, at + (3 + ((k * 7) % 40)) * HOUR)])) }]
  })
  const book = midnight(now, -150) + 10 * HOUR; doc.push({ id: 'way-app', parent: null, order: 60, title: t('How to use this app', 'Cách dùng ứng dụng này'), icon: 'BookOpen:action', body: write(t('Ask in your own words, on any page: press Ask. These are the answers.', 'Hỏi theo cách của bạn ở bất cứ trang nào: bấm Hỏi. Đây là các câu trả lời.')), by: 'nora', at: book, made: book })
  doc.push(...IN_APP.map((one, n): Doc => { const { title, text, shows, asked } = readyIn(one, lang), at = midnight(now, -150) + 10 * HOUR; return { id: `way-${one.id}`, parent: 'way-app', order: n + 1, title, icon: one.icon, body: write(text), way: '', by: 'nora', at, made: at, guide: { id: one.id, sign: signOf(`${title}\n${text}`), at }, ...(shows ? { shows } : {}), ...(asked ? { asked } : {}) } }))
  // A course for whoever stands at the counter: pages that are there anyway, and three questions.
  const ask = (id: string, part: string, words: [en: string, vi: string], right: number, ...options: [en: string, vi: string][]): Quiz => ({ id, words: t(...words), options: options.map((one) => t(...one)), right, part }), course = midnight(now, -40) + 11 * HOUR
  doc.push({ id: COURSE, parent: null, order: 10, title: t('Your first day at the counter', 'Ngày đầu tiên tại quầy'), icon: 'GraduationCap:info', way: team.shop, by: 'idris', pen: ['idris'], at: course, made: course, body: write(t('Five short pages and three questions. Take your time, and ask whoever is beside you.', 'Năm trang ngắn và ba câu hỏi. Cứ từ từ, chỗ nào chưa rõ thì hỏi người bên cạnh.')), course: { parts: ['way-open', 'way-app-order', 'way-unhappy', 'way-app-return', 'way-close'], asks: [
    ask('q-shout', 'way-unhappy', ['A customer is angry. What do you do first?', 'Khách đang bực. Bạn làm gì trước?'], 1, ['Explain why it happened', 'Giải thích vì sao'], ['Listen to the end', 'Nghe khách nói hết'], ['Give the money back at once', 'Hoàn tiền ngay']),
    ask('q-drawer', 'way-close', ['The drawer is short in the evening. What do you write down?', 'Tối đếm ngăn kéo thấy thiếu tiền. Bạn ghi số nào?'], 0, ['What is really there', 'Số tiền thật đang có'], ['What should be there', 'Số đáng ra phải có']),
    ask('q-key', 'way-open', ['Somebody else needs the key. What now?', 'Có người khác cần chìa khoá. Làm sao?'], 2, ['Hand it over', 'Đưa luôn'], ['Say no', 'Từ chối'], ['Ask first, and write down who has it', 'Hỏi trước, và ghi lại ai đang giữ']),
  ] } })
  const change = (id: string, of: string, by: string, was: [en: string, vi: string], next: [en: string, vi: string], note: [en: string, vi: string], more: Partial<Amend>): Amend[] => {
    const page = doc.find((one) => one.id === `way-${of}`), guide = GUIDES.find((one) => one.id === of); if (!page || !guide) return []; const text = readyIn(guide, lang).text; return [{ id, doc: page.id, title: page.title, body: named(page.body as Block[], write(text.replace(t(...was), t(...next)))), note: t(...note), by, at: now, from: page.at, state: 'open', ...more }]
  }
  const amend = [
    ...change('am-close', 'close', 'lena', ['3. Put away what is out, and note what has run low.', '3. Cất hàng đang bày, ghi lại món nào sắp hết.'], ['3. Put away what is out, and note what has run low.\n4. Switch off the lamps in the window.', '3. Cất hàng đang bày, ghi lại món nào sắp hết.\n4. Tắt đèn trong tủ kính.'], ['They burned all night twice this month.', 'Tháng này đèn sáng cả đêm hai lần.'], { at: midnight(now, -1) + 18 * HOUR }),
    ...change('am-pack', 'pack', 'finn', ['Two fingers of filling', 'Chèn dày hai ngón tay'], ['One finger of filling', 'Chèn dày một ngón tay'], ['It saves a lot of paper.', 'Đỡ tốn nhiều giấy.'], { at: midnight(now, -12) + 10 * HOUR, state: 'no', said: { by: 'mai', at: midnight(now, -11) + 9 * HOUR, why: t('We tried it in spring and four glasses broke.', 'Mùa xuân đã thử và vỡ bốn cái ly.') } }),
  ]
  return { doc, amend }
}
