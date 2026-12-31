// origin: siso build. Somebody to practise with: a customer, a guest, a caller, each with a reason to come, something they only tell when they are asked, and a
// worry. They answer by what was said to them, from a script and not from a model, so it works anywhere and costs nothing, and nothing that is said leaves the page.
import type { Mood } from '@siso-blocks/bos/papercut'
import { calledBy } from '../base/called.ts'
import type { Lang, PracticeSaid, RubricFor } from '../base/model.ts'
import { fold } from '../base/words.ts'

type Two = [en: string, vi: string]
export interface Part { id: string; fit: RubricFor[]; who: string; title: Two; line: Two; /** What they open with. */ first: Two; /** Told one by one, each to a question. */ facts: Two[]; /** Said once they hear something exact. */ worry: Two; /** What is said to it before they are glad. */ glad: Two; /** Too vague. */ vague: Two[]; gone: Two }
export const PARTS: Part[] = [
  { id: 'late', fit: ['talk', 'call'], who: 'Hanna Wolf', title: ['The parcel is late', 'Gói hàng đến trễ'], line: ['It was a present, and she is cross.', 'Đó là món quà, và khách đang giận.'],
    first: ['My parcel should have been here on Monday. This is really annoying.', 'Gói hàng của tôi đáng lẽ đến hôm thứ Hai. Bực mình thật đấy.'], facts: [['It is a present. The birthday is on Saturday.', 'Đó là quà. Sinh nhật là thứ Bảy.'], ['The number is 4471, for Wolf.', 'Mã là 4471, tên Wolf.'], ['Somebody is at home until noon.', 'Có người ở nhà đến trưa.']],
    worry: ['And if it is late again?', 'Lỡ lại trễ nữa thì sao?'], glad: ['All right. Thank you for being clear about it.', 'Được rồi. Cảm ơn bạn đã nói rõ ràng.'], vague: [['That is what they told me last time. When will it be here?', 'Lần trước cũng nói vậy. Vậy khi nào hàng đến?'], ['So you do not know either.', 'Vậy là bạn cũng không biết.']], gone: ['Never mind. I will buy it somewhere else.', 'Thôi, tôi mua chỗ khác.'] },
  { id: 'gift', fit: ['sale', 'talk'], who: 'Pavel Horak', title: ['A present, no idea which', 'Mua quà mà chưa biết chọn gì'], line: ['He has ten minutes and is a little lost.', 'Khách có mười phút và hơi bối rối.'],
    first: ['Hi. I need a present. I have no idea, honestly.', 'Chào bạn. Tôi cần mua quà mà chưa nghĩ ra gì cả.'], facts: [['It is for my sister. She turns forty.', 'Cho chị tôi. Chị tròn bốn mươi.'], ['She is always in the garden.', 'Chị lúc nào cũng ở ngoài vườn.'], ['Around fifty would be fine.', 'Khoảng năm trăm nghìn là được.']],
    worry: ['Is that not a bit much?', 'Giá đó có cao quá không?'], glad: ['You know what, I will take it.', 'Được, tôi lấy món này.'], vague: [['Hm. What do you mean exactly?', 'Hừm. Ý bạn là món nào cơ?'], ['I am not sure that helps me.', 'Nghe vậy tôi vẫn chưa biết chọn gì.']], gone: ['I will have a think. Bye.', 'Để tôi nghĩ thêm. Chào bạn.'] },
  { id: 'door', fit: ['guest', 'show'], who: 'Maja Lindgren', title: ['The first visit', 'Lần đầu đến'], line: ['She stands at the door and says little.', 'Khách đứng ở cửa, ít nói.'],
    first: ['Hello… is this the right place?', 'Xin chào… có phải chỗ này không ạ?'], facts: [['I have an appointment, I think at three.', 'Tôi có hẹn, hình như lúc ba giờ.'], ['A friend told me about you.', 'Một người bạn giới thiệu tôi.'], ['It is my first time, so I am a bit nervous.', 'Lần đầu nên tôi hơi hồi hộp.']],
    worry: ['Do I have to bring anything?', 'Tôi có cần mang gì không?'], glad: ['Oh good. That is really kind of you.', 'Hay quá. Bạn tử tế thật.'], vague: [['Sorry, where do I go?', 'Xin lỗi, tôi đi lối nào ạ?'], ['Should I come back another time?', 'Hay để hôm khác tôi quay lại?']], gone: ['I think I will come another day.', 'Chắc để hôm khác tôi đến.'] },
]
/** Who was played, by the name it was sent under. */
export const partNamed = (name: string) => PARTS.find((one) => one.title.includes(name))
export const partsFor = (fit: RubricFor | undefined) => [...PARTS].sort((a, z) => Number(!!fit && z.fit.includes(fit)) - Number(!!fit && a.fit.includes(fit)))
export const say = (two: Two, lang: Lang) => two[lang === 'vi' ? 1 : 0]

const HELLO = /\b(hi|hello|hey|welcome|good (morning|afternoon|evening)|chao|xin chao)\b/, SORRY = /\b(sorry|apolog\w*|understand|xin loi|thong cam|em hieu|minh hieu)\b/
/** Something one can hold somebody to: a figure, a day, or who does it by when. */
const EXACT = /\d|\b(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|noon|one|two|three|four|five|ten|twenty|thirty|forty|fifty|hom nay|toi nay|ngay mai|thu hai|thu ba|thu tu|thu nam|thu sau|thu bay|chu nhat|truoc trua|mot|hai|ba|bon|nam|muoi)\b/
const NEXT = /\b(i will|i'll|we will|we'll|let me|i am going to|call you|write to you|send you|bring you|come with me|see you|de minh|minh se|toi se|em se|ben minh se|goi lai|nhan lai|gui cho|di cung|hen gap)\b/
export type Sign = 'hello' | 'name' | 'asked' | 'heard' | 'exact' | 'next'
export const SIGNS: Sign[] = ['hello', 'name', 'asked', 'heard', 'exact', 'next']
const signs = (words: string, name: string): Record<Sign, boolean> => { const text = fold(words); return { hello: HELLO.test(text), name: text.split(/[^\p{L}\p{N}]+/u).includes(fold(calledBy(name).split(' ').at(-1)!)), asked: words.includes('?'), heard: SORRY.test(text), exact: EXACT.test(text), next: NEXT.test(text) } }

export type End = 'glad' | 'gone'
export interface Reply { words: string; end?: End }
/** What they say to the last thing that was said to them. The same talk always goes the same way. */
export function replyTo(part: Part, said: Pick<PracticeSaid, 'by' | 'words'>[], lang: Lang): Reply {
  const theirs = said.filter((one) => one.by === 'them').map((one) => one.words), has = (two: Two) => theirs.includes(say(two, lang)), last = said.findLast((one) => one.by === 'me')?.words ?? '', is = signs(last, part.who)
  if (has(part.worry) && (is.exact || is.next)) return { words: say(part.glad, lang), end: 'glad' }
  const fact = part.facts.find((one) => !has(one)); if (is.asked && fact) return { words: say(fact, lang) }
  // They have told something, or were told something exact: now comes what they are afraid of.
  if ((is.exact || is.next) && !has(part.worry)) return { words: say(part.worry, lang) }
  const nudge = part.vague.find((one) => !has(one))
  return nudge ? { words: say(nudge, lang) } : { words: say(part.gone, lang), end: 'gone' }
}
/** How they stand there after what was said. */
export function moodOf(part: Pick<Part, 'vague'>, said: Pick<PracticeSaid, 'by' | 'words'>[], lang: Lang, end?: End): Mood {
  if (end) return end
  const theirs = said.filter((one) => one.by === 'them'), last = theirs.at(-1)?.words
  return theirs.length < 2 ? 'first' : part.vague.some((one) => say(one, lang) === last) ? 'doubt' : 'heard'
}
/** What can be told from the words alone, and where it was. Whether it was good, a person says. */
export function noticed(part: Pick<Part, 'who'>, said: PracticeSaid[]): { sign: Sign; at?: string }[] {
  const mine = said.filter((one) => one.by === 'me').map((one) => ({ id: one.id, is: signs(one.words, part.who) }))
  return SIGNS.map((sign) => { const at = mine.find((one) => one.is[sign])?.id; return { sign, ...(at ? { at } : {}) } })
}
