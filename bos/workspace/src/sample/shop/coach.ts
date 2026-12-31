// origin: siso build. The coach of the made-up shop: what good looks like at the counter and in a message, eight weeks of looks Idris and Nora made, what Echo thinks of
// three real talks, one thing each for two people, and three talks with a practice customer that were sent. Those customers answer here as they do on the page.
import type { Focus, Held, Lang, Practice, PracticeSaid, Rubric, Score, ScoreLine } from '../../base/model.ts'
import { PARTS, replyTo, say as told } from '../../coach/play.ts'
import { readyOne } from '../../coach/ready.ts'
import { idOf, keyOf, type On } from '../../coach/score.ts'
import { say, type Both } from './words.ts'
import { dayOf, midnight } from './year.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE
/** An hour somebody stood beside them: how many days ago, who, and which lines were missed. Everything else was right. */
const COUNTER: [days: number, who: string, missed: number[]][] = [
  [2, 'lena', []], [4, 'ayla', [5]], [6, 'tomas', [2]], [8, 'duc', [4]], [11, 'lena', [5]], [13, 'tomas', [2, 5]], [16, 'ayla', [5]], [19, 'duc', [2, 4]], [22, 'lena', []], [25, 'tomas', [2, 3]], [29, 'ayla', [3, 5]], [33, 'duc', [1, 4]], [37, 'lena', [3]], [41, 'tomas', [1, 2, 5]], [46, 'ayla', [2, 5]], [51, 'duc', [2, 4, 6]], [55, 'lena', [3, 5]],
]
const MESSAGES: [days: number, who: string, missed: number[]][] = [[9, 'suki', [4]], [17, 'idris', [1]], [24, 'suki', [3, 4]], [35, 'idris', []], [44, 'suki', [1, 4]]]
const DAYS: Both[] = [['Sunday', 'Chủ nhật'], ['Monday', 'Thứ Hai'], ['Tuesday', 'Thứ Ba'], ['Wednesday', 'Thứ Tư'], ['Thursday', 'Thứ Năm'], ['Friday', 'Thứ Sáu'], ['Saturday', 'Thứ Bảy']]
/** What was said to the customer in each talk that was sent: which customer, who, how many days ago at what hour, and the lines. */
const TALKS: [part: string, who: string, rubric: 'sale' | 'talk', days: number, hour: number, lines: Both[]][] = [
  ['gift', 'duc', 'sale', -1, 18, [['Hello! Good that you came in. Who is it for?', 'Chào anh! Anh mua tặng ai ạ?'], ['Lovely. What does she like to do on a Sunday?', 'Hay quá. Chủ nhật chị thích làm gì ạ?'], ['Then these two: a watering can, or a lantern for the evening. I would take the lantern, it is forty-five.', 'Vậy có hai món: bình tưới, hoặc đèn lồng cho buổi tối. Em thì chọn đèn, bốn trăm năm mươi nghìn ạ.'], ['It lasts twenty years, and I will wrap it for you now.', 'Đèn dùng được hai mươi năm, và em gói quà luôn cho anh nhé.']]],
  ['late', 'finn', 'talk', -1, 16, [['Oh no, I am so sorry, Hanna. Which number is on it?', 'Ôi, xin lỗi chị Hanna. Mã trên đơn là gì ạ?'], ['We do our best, it should be soon.', 'Bên em đang cố hết sức, chắc sắp tới rồi ạ.'], ['You are right, soon helps nobody. I will put a new one on the van tonight, and it is with you tomorrow before noon.', 'Chị nói đúng, “sắp” thì chẳng giúp gì. Tối nay em cho món mới lên xe, trưa mai chị có ạ.'], ['Then I bring it to you myself on Friday.', 'Vậy thứ Sáu em tự mang tới cho chị.']]],
  ['door', 'ayla', 'sale', -5, 13, [['Hi there, come in! Is it your first time here?', 'Chào chị, mời chị vào! Lần đầu chị ghé ạ?'], ['Come with me, I will show you the lamps first.', 'Chị đi cùng em nhé, em giới thiệu đèn trước.'], ['Nothing at all. I will bring you a tea.', 'Không cần gì đâu ạ. Để em mang trà cho chị.']]],
]
export function coachOf(held: Held, now: number, lang: Lang): Pick<Held, 'rubric' | 'score' | 'focus' | 'practice'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), at = (days: number, hour: number) => Math.min(now - 12 * MINUTE, midnight(now, days) + hour * HOUR), on = (days: number) => dayOf(midnight(now, days))
  const talk = readyOne('talk', lang, 'nora', at(-70, 10), 'sc-talk'), sale = readyOne('sale', lang, 'idris', at(-70, 11), 'sc-sale'), score: Score[] = []
  const look = (where: On, who: string, judge: string, when: number, rubric: Rubric, missed: Record<number, Partial<ScoreLine>>, part: Partial<Score> = {}) => score.push({
    id: idOf(keyOf(where, who), judge), on: where, who, judge, rubric: rubric.id, version: 1, by: judge, at: when, done: when, seen: when + HOUR, ...part,
    lines: Object.fromEntries(rubric.lines.map((line, n): [string, ScoreLine] => { const no = missed[n + 1]; return [line.id, !no ? { ok: true } : no.unsure ? { unsure: true } : { ok: false, why: line.miss, ...no }] })),
  })
  const stood = (all: typeof COUNTER, judge: (who: string) => string, hour: number, rubric: Rubric, where: Both) => all.forEach(([days, who, missed]) => { const when = at(-days, hour), day = DAYS[new Date(when).getDay()]!; look({ of: 'seen', id: `${rubric.id}-${days}`, name: `${say(lang, day)}, ${say(lang, where)}` }, who, judge(who), when, rubric, Object.fromEntries(missed.map((one) => [one, {}]))) })
  stood(COUNTER, () => 'idris', 16, sale, ['at the till', 'ở quầy']); stood(MESSAGES, () => 'nora', 17, talk, ['the messages of the day', 'tin nhắn trong ngày'])
  // Echo read three real talks. A person still has to say what stands.
  const read = (id: string, who: string, missed: Record<number, Partial<ScoreLine>>) => { const one = held.thread?.find((each) => each.id === id); if (one && held.turn?.some((each) => each.thread === id && each.by === who)) look({ of: 'thread', id }, who, 'echo', Math.min(now - 20 * MINUTE, one.at + HOUR), talk, missed, { seen: undefined }) }
  read('t-wobbles', 'idris', { 1: { why: t('Straight to the screw, with no hello.', 'Vào thẳng chuyện con ốc, chưa chào.'), at: 't-wobbles-3' }, 5: { unsure: true } })
  read('t-colour', 'suki', { 1: { why: t('No name, and it was right there.', 'Chưa gọi tên, dù tên có sẵn.'), at: 't-colour-2' }, 4: { unsure: true } }); read('t-back', 'suki', { 3: { why: t('She never asked what would fit instead.', 'Chưa hỏi món nào sẽ vừa hơn.'), at: 't-back-2' }, 4: { why: t('No day for the money.', 'Chưa nói ngày nào tiền về.'), at: 't-back-3' } })
  const focus: Focus[] = [
    { id: 'sc-focus-tomas', who: 'tomas', rubric: sale.id, line: sale.lines[1]!.id, words: t('You know every chair in here. Ask whom it is for first, then show one.', 'Ghế nào bạn cũng rành. Hỏi mua cho ai trước, rồi hãy đưa một chiếc.'), until: on(5), by: 'idris', at: at(-6, 17) },
    { id: 'sc-focus-suki', who: 'suki', rubric: talk.id, line: talk.lines[3]!.id, words: t('People love your answers. Now give them a day or an hour, every time.', 'Ai cũng thích cách bạn trả lời. Giờ hãy nói rõ ngày hay giờ, lần nào cũng vậy.'), until: on(3), by: 'nora', at: at(-9, 18) },
  ]
  const practice = TALKS.map(([id, who, rubric, days, hour, lines]): Practice => {
    const part = PARTS.find((one) => one.id === id)!, said: PracticeSaid[] = [{ id: `${id}-0`, by: 'them', words: told(part.first, lang), at: 0 }]
    lines.forEach((line, n) => { const when = (n + 1) * 14_000; said.push({ id: `${id}-${n * 2 + 1}`, by: 'me', words: say(lang, line), at: when }); said.push({ id: `${id}-${n * 2 + 2}`, by: 'them', words: replyTo(part, said, lang).words, at: when + 1 }) })
    return { id: `sc-practice-${who}`, who, rubric: rubric === 'sale' ? sale.id : talk.id, name: told(part.title, lang), how: 'talk', said, long: (lines.length + 1) * 14_000, by: who, at: at(days, hour) }
  })
  look({ of: 'practice', id: 'sc-practice-ayla' }, 'ayla', 'idris', at(-4, 10), sale, { 2: { at: 'door-3' } })
  return { rubric: [talk, sale], score, focus, practice }
}
