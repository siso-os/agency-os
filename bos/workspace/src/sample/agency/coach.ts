// origin: siso build. The coach of the made-up agency: what good looks like in a talk and in a show, eight weeks of looks that rosa and mateo made, two talks that
// wait to be looked at with what Echo thinks of them, one line two people read in two ways, one thing each for two people, and two pieces of practice that were sent.
import type { Focus, Held, Kept, Practice, PracticeSaid, Score, ScoreLine, Thread, Turn } from '../../base/model.ts'
import { idOf, keyOf, type On } from '../../coach/score.ts'
import { PARTS, say } from '../../coach/play.ts'
import { readyOne } from '../../coach/ready.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000
/** Lines of a talk that were missed, by who and how many days ago. Everything else was right. */
const SEEN: [days: number, who: string, by: string, missed: number[]][] = [
  [3, 'mina', 'rosa', [4]], [5, 'petra', 'rosa', [3, 4]], [6, 'lucas', 'rosa', [4]], [9, 'sami', 'tariq', [2, 4]], [11, 'mina', 'rosa', []], [13, 'tariq', 'rosa', [4]], [16, 'lucas', 'rosa', [3]], [19, 'petra', 'rosa', [2, 4]], [23, 'mina', 'rosa', [5]], [26, 'lucas', 'rosa', [4]],
  [31, 'mina', 'rosa', [3, 4]], [34, 'petra', 'rosa', [1, 3]], [38, 'lucas', 'rosa', [3, 5]], [41, 'tariq', 'rosa', [4]], [45, 'mina', 'rosa', [3]], [50, 'petra', 'rosa', [3, 4]], [53, 'lucas', 'rosa', [2]],
]
const DAYS: [string, string][] = [['Sunday', 'Chủ nhật'], ['Monday', 'Thứ Hai'], ['Tuesday', 'Thứ Ba'], ['Wednesday', 'Thứ Tư'], ['Thursday', 'Thứ Năm'], ['Friday', 'Thứ Sáu'], ['Saturday', 'Thứ Bảy']]
export const coachOf = (a: Agency): Held => {
  const { t, now, at, on, house } = a, { lang } = house, talk = { ...readyOne('talk', lang, 'rosa', at(-70), 'co-talk') }, show = readyOne('show', lang, 'mateo', at(-60), 'co-show'), guest = readyOne('guest', lang, 'iris', at(-40), 'co-guest')
  const score: Score[] = [], thread: Thread[] = [], turn: Turn[] = []
  const look = (where: On, who: string, judge: string, when: number, rubric: typeof talk, missed: Record<number, Omit<ScoreLine, 'ok'>>, part: Partial<Score> = {}) => score.push({ id: idOf(keyOf(where, who), judge), on: where, who, judge, rubric: rubric.id, version: 1, lines: Object.fromEntries(rubric.lines.map((line, n) => { const no = missed[n + 1]; return [line.id, no ? { ok: false, why: line.miss, ...no, ...(no.unsure ? { ok: undefined } : {}) } : { ok: true }] })), by: judge, at: when, done: when, seen: when + 60 * MINUTE, ...part })
  /** A talk of some days ago that is finished. `''` is whoever wrote. */
  const said = (id: string, name: string, desk: string, days: number, hour: number, lines: [minutes: number, by: string, en: string, vi: string][]) => {
    const start = at(-days, hour), all = lines.map(([minutes, by, en, vi], n): Turn => ({ id: `co-${id}-${n + 1}`, thread: `co-${id}`, way: by ? 'out' : 'in', by, at: start + minutes * MINUTE, words: t(en, vi), ...(by ? { state: 'read' as const } : {}) }))
    turn.push(...all); thread.push({ id: `co-${id}`, wire: 'web', who: { name }, desk, state: 'done', read: {}, made: start, at: all.at(-1)!.at, heard: all.findLast((one) => one.way === 'in')!.at } as Thread); return { of: 'thread' as const, id: `co-${id}` }
  }
  const ruben = said('ruben', 'Ruben Falk', 'fern', 1, 17, [[0, '', 'My two pots came broken. They were for my mother’s balcony.', 'Hai chậu cây của tôi bị vỡ khi đến nơi. Tôi mua cho ban công của mẹ.'], [6, 'petra', 'Oh no, that is not nice to hear.', 'Ôi, nghe buồn quá.'], [8, '', 'Can you send new ones? Her birthday is on Sunday.', 'Bên bạn gửi lại được không? Chủ nhật là sinh nhật mẹ.'], [15, 'petra', 'Sure, we will send new ones soon. They will be there in time, I promise!', 'Được ạ, bên mình sẽ gửi lại sớm. Chắc chắn đến kịp, mình hứa!'], [17, '', 'When is soon?', 'Sớm là khi nào ạ?'], [31, 'petra', 'As quickly as we can.', 'Nhanh nhất có thể ạ.']])
  const nadia = said('nadia', 'Nadia Kern', 'dance', 2, 19, [[0, '', 'Hi, is there a class for my son? He is seven.', 'Chào bạn, có lớp nào cho con trai tôi không? Bé bảy tuổi.'], [3, 'lucas', 'Hello Nadia! Yes, on Tuesdays at four. Has he danced before?', 'Chào chị Nadia! Có ạ, thứ Ba lúc bốn giờ. Bé đã học nhảy bao giờ chưa?'], [5, '', 'Only in the kitchen.', 'Mới nhảy trong bếp thôi.'], [7, 'lucas', 'The best place to begin. Bring soft shoes, and come ten minutes early. I will tell the teacher his name.', 'Chỗ bắt đầu tuyệt nhất đấy ạ. Chị cho bé mang giày mềm và đến sớm mười phút. Mình sẽ báo tên bé cho cô giáo.'], [9, '', 'Lovely, he is Jonas.', 'Hay quá, bé tên Jonas.']])
  const tess = said('tess', 'Tess Albright', 'nova', 5, 18, [[0, '', 'Will you sing the old songs again this week?', 'Tuần này bạn có hát lại mấy bài cũ không?'], [4, 'mina', 'Hello Tess! Yes, we do. Which one do you miss most?', 'Chào Tess! Có chứ. Bạn nhớ bài nào nhất?'], [6, '', 'The one about the harbour.', 'Bài về bến cảng ấy.'], [9, 'mina', 'Good choice. I will ask for it.', 'Bạn chọn khéo quá. Mình sẽ nhờ hát bài đó.']])
  look(ruben, 'petra', 'echo', at(-1, 20), talk, { 1: { why: t('She never used his name.', 'Chưa gọi tên khách lần nào.'), at: 'co-ruben-2' }, 4: { why: t('He asked twice when. “Soon” is all he heard.', 'Khách hỏi hai lần khi nào. Chỉ nghe được “sớm”.'), at: 'co-ruben-6' }, 6: { why: t('Promised it in time without knowing.', 'Hứa đến kịp dù chưa biết chắc.'), at: 'co-ruben-4' } }, { seen: undefined })
  look(nadia, 'lucas', 'echo', at(-2, 20), talk, { 5: { unsure: true, why: undefined } }, { seen: undefined })
  look(tess, 'mina', 'rosa', at(-4, 10), talk, { 4: { why: t('She does not know when it will be sung.', 'Khách không biết khi nào sẽ hát.'), at: 'co-tess-4' } }, { better: { talk4: t('I will ask for it on Thursday, a little after eight.', 'Mình sẽ nhờ hát bài đó tối thứ Năm, sau tám giờ một chút.') } })
  look(tess, 'mina', 'iris', at(-4, 15), talk, { 3: { why: t('One question, but not about her.', 'Có hỏi, nhưng không phải về khách.'), at: 'co-tess-2' }, 4: { why: t('No day.', 'Chưa có ngày.'), at: 'co-tess-4' } }, { how: 'twice', by: 'rosa', seen: undefined })
  SEEN.forEach(([days, who, judge, missed], n) => { const when = at(-days, 17), day = DAYS[new Date(when).getUTCDay()]!; look({ of: 'seen', id: `co-seen-${n + 1}`, name: t(`${day[0]}, at the desk`, `${day[1]}, ở bàn trả lời`) }, who, judge, when, talk, Object.fromEntries(missed.map((one) => [one, {}]))) })
  ;([[4, 'june', [2]], [12, 'kofi', []], [20, 'june', [4]], [27, 'kofi', [2]]] as [number, string, number[]][]).forEach(([days, who, missed], n) => look({ of: 'seen', id: `co-show-${n + 1}`, name: t('The evening show', 'Buổi diễn tối') }, who, 'mateo', at(-days, 21), show, Object.fromEntries(missed.map((one) => [one, {}]))))
  const four = talk.lines[3]!, three = talk.lines[2]!
  const focus: Focus[] = [
    { id: 'co-focus-lucas', who: 'lucas', rubric: talk.id, line: four.id, words: t('You are lovely to read. Now give them a day or an hour, every time.', 'Đọc tin của bạn rất dễ chịu. Giờ hãy nói rõ ngày hay giờ, lần nào cũng vậy.'), until: on(4), by: 'rosa', at: at(-3) },
    { id: 'co-focus-mina', who: 'mina', rubric: talk.id, line: three.id, words: t('Ask one small question back. You are good with people, so let them talk.', 'Hãy hỏi lại một câu nhỏ. Bạn nói chuyện rất khéo, để khách kể thêm nhé.'), until: on(0), by: 'rosa', at: at(-7) },
  ]
  const door = PARTS.find((one) => one.id === 'door')!, at_ = (id: number, by: PracticeSaid['by'], words: string): PracticeSaid => ({ id: `co-said-${id}`, by, words, at: id * 9_000 })
  const filmAt = Math.min(now - MINUTE, at(0, 8))
  const practice: Practice[] = [
    { id: 'co-practice-sami', who: 'sami', rubric: guest.id, name: say(door.title, lang), how: 'talk', long: 54_000, by: 'sami', at: at(-1, 23), said: [at_(0, 'them', say(door.first, lang)), at_(1, 'me', t('Hello, and welcome! Yes, you are right here. What brings you to us?', 'Chào bạn! Đúng chỗ này rồi ạ. Hôm nay bạn cần gì ạ?')), at_(2, 'them', say(door.facts[0]!, lang)), at_(3, 'me', t('Three o’clock it is. Come with me, it takes about five minutes.', 'Đúng ba giờ ạ. Bạn đi cùng mình nhé, chừng năm phút thôi.')), at_(4, 'them', say(door.worry, lang)), at_(5, 'me', t('Nothing at all. I will bring you some tea.', 'Không cần gì đâu ạ. Để mình mang trà cho bạn.')), at_(6, 'them', say(door.glad, lang))] },
    { id: 'co-practice-june', who: 'june', rubric: show.id, name: t('Showing the paper lantern', 'Giới thiệu chiếc đèn giấy'), how: 'film', film: 'co-film', long: 16_000, by: 'june', at: filmAt, marks: [{ id: 'co-m1', at: 0, words: t('Say hello and what you show today.', 'Chào và nói hôm nay giới thiệu gì.') }, { id: 'co-m2', at: 4_000, words: t('Hold it close to the camera.', 'Đưa lại gần máy quay.') }, { id: 'co-m3', at: 8_000, words: t('Say how big it is.', 'Nói nó to cỡ nào.') }, { id: 'co-m4', at: 12_000, words: t('Say how to get one.', 'Nói cách mua.') }] },
  ]
  // Hosted online the server has no address of its own to work one out from: there the film is left out, and the rest still opens.
  let film: string | undefined
  try { film = new URL('./practice.webm', import.meta.url).href } catch { film = undefined }
  const file: Kept[] = [{ id: 'co-film', name: t('The paper lantern', 'Chiếc đèn giấy'), folder: null, type: 'video/webm', size: 61_029, by: 'june', at: filmAt, of: 'practice/co-practice-june', ...(film ? { url: film } : {}) } as Kept]
  return { rubric: [talk, show, guest], score: score.filter((one) => one.done! < now), focus, practice, thread, turn, file }
}
