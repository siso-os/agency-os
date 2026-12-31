// origin: siso build. The shift desk of the made-up agency: five names it answers for, who has them around this hour, the talks that wait, what the shift
// before left, and a few good lines with what came of them. All of it moves with the clock, so somebody waits whenever it is opened.
import type { CoverSlot, Desk, Held, Handover, House, Order, Payment, Saying, ShiftKey, Thread, Turn } from '../../base/model.ts'
import { slotId } from '../../cover/fields.ts'
import { overId } from '../../cover/over.ts'
import { needs, partBefore, partNow, partsOf, type Has } from '../../cover/shifts.ts'
import { dayAfter } from '../../calendar/clock.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, ALL = [1, 2, 3, 4, 5, 6, 7]
const ON: Record<ShiftKey, string[]> = { early: ['mina', 'rosa'], day: ['rosa', 'grace'], late: ['lucas', 'petra'], night: ['tariq', 'sami'] }
/** Left empty on the day that is looked at: what somebody opening the board has to do. */
const EMPTY = new Set(['night.owl', 'late.nova', 'day.lune'])

export const coverOf = (a: Agency): Held => {
  const { t, now, at } = a, base = { by: 'rosa', at: at(-20) }, house: House = { ...a.house, desk: { most: 3, shifts: [{ id: 'early', from: '06:00', until: '12:00' }, { id: 'day', from: '12:00', until: '18:00' }, { id: 'late', from: '18:00', until: '00:00' }, { id: 'night', from: '00:00', until: '06:00' }] } }
  const desk: Desk[] = [
    { ...base, id: 'fern', name: 'Fern & Clay', tone: 'ok', channels: ['web'], voice: t('Warm and short. We talk like a neighbour who knows plants. We say what we do not know.', 'Ấm áp và ngắn gọn. Nói như người hàng xóm rành cây. Điều gì chưa biết thì nói là chưa biết.'), never: [t('cheap', 'rẻ tiền'), t('guaranteed', 'cam kết 100%')], lead: 'rosa', hours: { days: ALL, from: '09:00', until: '21:00', soon: 5 }, knows: ['mina', 'rosa', 'lucas', 'petra', 'iris', 'tariq', 'sami'] },
    { ...base, id: 'nova', name: 'Nova Reyes', tone: 'action', channels: ['web'], voice: t('Bright and curious. She remembers what people told her. Never more than two sentences.', 'Vui tươi, tò mò. Nhớ điều mọi người đã kể. Không quá hai câu.'), never: [t('home address', 'địa chỉ nhà')], lead: 'rosa', hours: { days: ALL, from: '18:00', until: '02:00', soon: 3 }, knows: ['lucas', 'petra', 'tariq', 'sami', 'iris'] },
    { ...base, id: 'owl', name: 'Night Owl Radio', tone: 'info', channels: ['web'], voice: t('Calm, like the voice after midnight. We thank everybody who writes. We read names out only when they said yes.', 'Êm dịu như giọng nói sau nửa đêm. Cảm ơn mọi người viết đến. Chỉ đọc tên khi họ đồng ý.'), never: [], lead: 'tariq', hours: { days: ALL, from: '00:00', until: '00:00', soon: 10 }, link: 'night-owl', words: [t('radio', 'đài phát thanh')], knows: ['mina', 'rosa', 'grace', 'lucas', 'petra', 'tariq', 'sami', 'iris', 'echo'] },
    { ...base, id: 'dance', name: 'Harbour Dance School', tone: 'warn', channels: ['web'], voice: t('Friendly and exact. Times and rooms come first. Children are called by their first name.', 'Thân thiện và chính xác. Giờ và phòng nói trước. Gọi các bé bằng tên.'), never: [t('too old', 'quá tuổi')], lead: 'rosa', hours: { days: ALL, from: '08:00', until: '20:00', soon: 10 }, knows: ['mina', 'rosa', 'grace', 'lucas', 'petra', 'iris'] },
    { ...base, id: 'lune', name: 'Studio Lune', tone: 'neutral', channels: ['web'], voice: t('Quiet and polite. We ask before we suggest.', 'Nhẹ nhàng, lịch sự. Hỏi trước khi gợi ý.'), never: [], lead: 'rosa', hours: { days: ALL, from: '10:00', until: '18:00', soon: 15 }, knows: ['mina', 'grace', 'iris'] },
  ]
  const held: Record<string, unknown[]> = { house: [house], person: a.people }, here = { all: (of: string) => held[of] ?? [], one: (of: string, id: string) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) } as unknown as Has
  const here_ = partNow(here, now), before = partBefore(here, here_), cover: CoverSlot[] = [], today = here_.day
  for (const one of partsOf(here, dayAfter(today, -1), 3)) for (const each of desk) {
    if (!needs(here, each, one)) continue
    const mine = one.day === today && one.shift === here_.shift, crew = ON[one.shift].filter((who) => each.knows.includes(who) || each.lead === who), own = cover.filter((slot) => slot.day === one.day && slot.shift === one.shift), who = mine && each.id === 'owl' ? 'echo' : mine && own.filter((slot) => slot.who === 'iris').length < 2 && each.knows.includes('iris') ? 'iris' : crew.sort((x, z) => own.filter((slot) => slot.who === x).length - own.filter((slot) => slot.who === z).length)[0]
    if (!who || (one.day === today && !mine && EMPTY.has(`${one.shift}.${each.id}`)) || (one.day > today)) continue
    cover.push({ id: slotId(one.day, one.shift, each.id), day: one.day, shift: one.shift, desk: each.id, who, by: 'rosa', at: at(-2) })
  }
  const mine = cover.filter((one) => one.day === here_.day && one.shift === here_.shift && one.who === 'iris').map((one) => one.desk), [first = 'fern', second = first] = mine, held_ = (id: string) => cover.find((one) => one.day === before.day && one.shift === before.shift && one.desk === id)?.who, from = held_(first) ?? held_('owl') ?? 'tariq'

  const thread: Thread[] = [], turn: Turn[] = [], n = { talk: 0 }
  /** `''` is the customer; `who` answered. Minutes ago. */
  const talk = (id: string, name: string, where: string | undefined, part: Partial<Thread>, said: [ago: number, by: string, en: string, vi: string, saying?: string][]) => {
    const all = said.map(([ago, by, en, vi, saying], i): Turn => ({ id: `cv-${id}-${i + 1}`, thread: `cv-${id}`, way: by ? 'out' : 'in', by, at: now - ago * MINUTE, words: t(en, vi), ...(by ? { state: 'read' as const } : {}), ...(saying ? { saying } : {}) })), heard = all.findLast((one) => one.way === 'in')?.at, ours = all.findLast((one) => one.way === 'out')?.at ?? 0
    turn.push(...all); n.talk++
    thread.push({ id: `cv-${id}`, wire: 'web', who: { name }, ...(where ? { desk: where } : {}), state: 'open', read: {}, at: all.at(-1)!.at, made: all[0]!.at, ...(heard ? { heard } : {}), ...((part.state ?? 'open') === 'open' ? { since: all.find((one) => one.way === 'in' && one.at > ours)?.at } : {}), ...part })
  }
  talk('lena', 'Lena Fischer', first, { whose: 'iris' }, [[9 * 24 * 60, '', 'The blue pot arrived, it is lovely!', 'Chậu xanh đã đến, đẹp lắm!'], [9 * 24 * 60 - 4, 'mina', 'So glad! Send us a photo when something grows in it.', 'Vui quá! Khi nào cây lớn, bạn gửi ảnh nhé.'], [2 * 24 * 60, '', 'Do you have the same one in a bigger size?', 'Có chậu giống vậy mà cỡ lớn hơn không?'], [2 * 24 * 60 - 3, from, 'I will ask the workshop and write to you tomorrow.', 'Mình sẽ hỏi xưởng rồi ngày mai nhắn bạn.'], [7, '', 'Any news about the bigger pot?', 'Có tin gì về chậu lớn chưa ạ?']])
  talk('omar', 'Omar Haddad', first, {}, [[3, '', 'Hello! Can I pick up my order on Saturday?', 'Chào bạn! Thứ Bảy mình đến lấy hàng được không?']])
  talk('june', 'Juno Whitlock', second, { state: 'waiting', whose: 'iris' }, [[190, '', 'Is there a place left on Thursday?', 'Thứ Năm còn chỗ không ạ?'], [186, from, 'I am looking. We will tell you by Friday at the latest.', 'Mình đang xem. Chậm nhất thứ Sáu mình sẽ báo bạn.']])
  talk('ada', 'Ada Bright', 'owl', {}, [[14, '', 'Could you play something slow for my grandmother? She is listening.', 'Phát giúp bài nào chậm cho bà tôi được không? Bà đang nghe.']])
  talk('hana', 'Hana Sorel', 'owl', { state: 'waiting' }, [[34, '', 'What was the last song before midnight?', 'Bài cuối trước nửa đêm là bài gì vậy?'], [33, 'echo', 'That was the slow waltz from our own studio. It comes again tonight.', 'Đó là bản valse chậm thu ở phòng của đài. Tối nay sẽ phát lại.']])
  talk('ruben', 'Ruben Falk', 'owl', { whose: 'rosa' }, [[21, '', 'I paid twice for the listener card.', 'Tôi bị trừ tiền thẻ thính giả hai lần.']])
  turn.push({ id: 'cv-ruben-note', thread: 'cv-ruben', way: 'note', by: 'echo', at: now - 20 * MINUTE, words: t('This is about money, so it is for you.', 'Việc này liên quan đến tiền nên để bạn trả lời.'), brief: { to: 'rosa' } } as Turn)
  talk('tom', 'Tom Verhoeven', 'dance', {}, [[2, '', 'Which room is the beginners class in?', 'Lớp mới bắt đầu học phòng nào ạ?']])
  talk('ines', 'Inês Duarte', 'lune', { state: 'waiting' }, [[260, '', 'May I bring my own dress?', 'Tôi mang váy riêng được không?'], [255, 'grace', 'Of course, there is room to change.', 'Dĩ nhiên rồi, có chỗ thay đồ ạ.']])
  talk('paul', 'Paul Stern', undefined, {}, [[5, '', 'Hi, who do I ask about a gift card?', 'Cho hỏi muốn mua thẻ quà tặng thì hỏi ai?']])
  // Put away once, and quiet since: they wrote again three hours ago and nobody was called.
  talk('cold', 'Fast Leads Daily', undefined, { state: 'done', unwanted: { by: 'rosa', at: now - 1500 * MINUTE } }, [[1560, '', 'We sell lists with 50,000 email addresses. Shall I send you a price?', 'Bên mình bán danh sách 50.000 địa chỉ email. Mình gửi báo giá nhé?'], [180, '', 'Last day at half price!', 'Hôm nay là ngày cuối giảm nửa giá!']])
  const NAMES = ['Mara Lindt', 'Ben Osei', 'Kira Novak', 'Leo Marsh', 'Sana Iqbal', 'Otto Kraus', 'Ivy Chen', 'Rui Costa', 'Nell Hardy', 'Yann Petit']
  NAMES.forEach((name, i) => { const ago = i < 4 ? 40 + i * 25 : 1600 + i * 700, two = i % 2 === 1, came = two ? i % 5 !== 0 : i % 4 === 0, who = ['mina', 'lucas', 'petra', 'iris'][i % 4]!; talk(`old${i}`, name, i % 3 ? 'fern' : 'dance', { state: 'done' }, [[ago, '', 'How much is it?', 'Giá bao nhiêu ạ?'], [ago - (i % 5 === 4 ? 12 : 3), who, two ? 'It is all in the list I just sent. Which one do you like best?' : 'Here is our price list.', two ? 'Tất cả ở trong bảng mình vừa gửi. Bạn thích món nào nhất?' : 'Đây là bảng giá của bên mình.', two ? 'cv-price-b' : 'cv-price-a'], ...(came ? [[ago - 8, '', 'The second one, please.', 'Cho mình món thứ hai.'], [ago - 10, who, 'Lovely choice.', 'Bạn chọn khéo quá.']] as [number, string, string, string][] : [])]) })
  const line = (id: string, situation: Saying['situation'], en: [string, string], vi: [string, string], part: Partial<Saying> = {}): Saying => ({ ...base, id: `cv-${id}`, name: t(en[0], vi[0]), words: t(en[1], vi[1]), situation, ...part })
  const saying = [
    line('hello', 'greeting', ['Hello', 'Hello {Name}, it is {Me}. How can I help?'], ['Chào', 'Chào {Tên}, mình là {Tôi}. Mình giúp gì được ạ?']),
    line('moment', 'delay', ['One moment', 'I am looking it up, {Name}. I will write again by {day}.'], ['Chờ chút', 'Mình đang xem, {Tên}. {Ngày} mình nhắn lại nhé.']),
    line('price-a', 'price', ['Prices', 'Here is our price list.'], ['Giá', 'Đây là bảng giá của bên mình.'], { desk: 'fern' }),
    line('price-b', 'price', ['Prices, with a question', 'It is all in the list I just sent. Which one do you like best?'], ['Giá, kèm câu hỏi', 'Tất cả ở trong bảng mình vừa gửi. Bạn thích món nào nhất?'], { desk: 'fern', pair: 'cv-price-a' }),
    line('how', 'follow', ['How is it doing', 'How is the {item} doing, {Name}?'], ['Dùng thế nào', '{Tên} thấy {món} thế nào ạ?'], { desk: 'fern' }),
    line('room', 'booking', ['Time and room', 'See you on {day}. The door opens ten minutes before.'], ['Giờ và phòng', 'Hẹn gặp bạn {ngày}. Cửa mở trước mười phút.'], { desk: 'dance' }),
    line('bye', 'closing', ['Good night', 'Thank you, {Name}. Sleep well!'], ['Chúc ngủ ngon', 'Cảm ơn {Tên}. Ngủ ngon nhé!'], { scope: 'mine', by: 'iris' }),
  ]
  const order: Order[] = [{ id: 'cv-order-1', number: 'A-0141', who: 'Lena Fischer', lines: [{ id: 'l1', words: t('Blue glazed pot', 'Chậu men xanh'), count: 1, price: 3400, tax: '0' }, { id: 'l2', words: t('Potting soil', 'Đất trồng'), count: 2, price: 600, tax: '0' }], currency: a.currency, state: 'over', steps: [{ id: 'cv-order-1-s1', to: 'confirmed', by: 'mina', at: at(-12) }, { id: 'cv-order-1-s2', to: 'over', by: 'mina', at: at(-11) }], day: a.on(-12), thread: 'cv-lena', desk: first, by: 'mina', at: at(-12) }]
  const payment: Payment[] = [{ id: 'cv-order-1-in', order: 'cv-order-1', dir: 'in', way: 'card', for: 'rest', amount: 4600, currency: a.currency, on: a.on(-12), by: 'mina', at: at(-12) }]
  const handover: Handover[] = [{ id: overId(before.day, before.shift, from), day: before.day, shift: before.shift, from, to: ['iris'], accounts: [...new Set(mine)], open: [
    { id: 'cv-lena', thread: 'cv-lena', desk: first, owner: 'iris', promised: t('I will ask the workshop and write to you tomorrow.', 'Mình sẽ hỏi xưởng rồi ngày mai nhắn bạn.'), said: t('Do you have the same one in a bigger size?', 'Có chậu giống vậy mà cỡ lớn hơn không?') },
    { id: 'cv-june', thread: 'cv-june', desk: second, owner: 'iris', promised: t('We will tell you by Friday at the latest.', 'Chậm nhất thứ Sáu mình sẽ báo bạn.'), said: t('Is there a place left on Thursday?', 'Thứ Năm còn chỗ không ạ?') },
  ], note: t('The workshop answers the phone from ten. Ask for the big pots there.', 'Xưởng nghe máy từ mười giờ. Hỏi chậu lớn ở đó.'), sent: here_.from - 6 * MINUTE, by: from, at: here_.from - 6 * MINUTE }]
  return { house: [{ id: 'house', desk: house.desk } as House], desk, cover, thread, turn, saying, order, payment, handover } as Held
}
