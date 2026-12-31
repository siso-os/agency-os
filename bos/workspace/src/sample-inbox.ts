// origin: siso build. The made-up company's customers: ten talks, each in the voice of its trade, with what waits for a yes, the answers
// that are kept, and the messages that may go out at any time. The voice note was spoken by Kokoro (see PROVENANCE.md).
import { GROUNDS, PEOPLE } from '@siso-blocks/bos'
import type { Deed, Folder, Held, Kept, Saying, Thread, Turn, Wire } from './base/model.ts'
import { HEAP } from './inbox/mail.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE
const ground = (name: string) => GROUNDS.find((one) => one.name === name)?.url
type Said = [ago: number, by: string, words: string, more?: Partial<Turn>]
export function inbox(): Pick<Held, 'thread' | 'turn' | 'saying'> & { folder: Folder[]; file: Kept[]; deed: Deed[] } {
  const now = Date.now(), thread: Thread[] = [], turn: Turn[] = [], file: Kept[] = []
  const keep = (id: string, name: string, type: string, size: number, ago: number, url?: string, by = '') => { file.push({ id, name, type, size, folder: HEAP, by, at: now - ago * MINUTE, ...(url ? { url } : {}) }); return id }
  /** `by` "" is the customer, "+hana" is a note by Hana. */
  const talk = (id: string, wire: Wire, who: Thread['who'], part: Partial<Thread>, said: Said[]) => {
    const all = said.map(([ago, by, words, more], n): Turn => ({ id: `${id}-${n + 1}`, thread: id, way: by === '' ? 'in' : by.startsWith('+') ? 'note' : 'out', by: by.replace('+', ''), at: now - ago * MINUTE, words, ...(by && !by.startsWith('+') ? { state: 'read' } : {}), from: `${id}.${n + 1}`, ...more })), heard = all.findLast((one) => one.way === 'in')?.at, ours = all.findLast((one) => one.way === 'out')?.at ?? 0
    turn.push(...all)
    thread.push({ id, wire, who, state: 'open', read: {}, at: all.at(-1)!.at, made: all[0]!.at, ...(heard ? { heard } : {}), ...((part.state ?? 'open') === 'open' ? { since: all.find((one) => one.way === 'in' && one.at > ours)?.at } : {}), ...part })
  }
  const read = (who: string, ago = 0) => ({ read: { [who]: now - ago * MINUTE } })

  talk('c-sofia', 'whatsapp', { name: 'Sofia Lind', phone: '442079460110' }, { row: 'northline', whose: 'hana', ...read('hana', 90) }, [
    [1540, '', 'Hello Hana. The new signs are up in both shops, people stop and look. Thank you.'], [1531, 'hana', 'That makes my day, Sofia. Please send a picture when the sun is out.'],
    [96, '', 'Here it is. Quick one: invoice INV-0054 says 40 signs, we took 38. Can you change it before I pay? Our bookkeeper closes the month today.', { files: [keep('ci-sign', 'Shop front.webp', 'image/webp', 214_000, 96, ground('print workshop'))] }]])
  talk('c-karim', 'whatsapp', { name: 'Karim Haddad', phone: '442079460119' }, { row: 'bluebird', whose: 'ines', ...read('ines', 52) }, [
    [1660, 'hana', 'Hello Karim, we see you on Tuesday at 5. Bring what you need, we bring the light.', { ready: { id: 's-soon', blanks: ['Karim', 'Tuesday', '5'] } }], [1641, '', 'Perfect. Two of us, and the dog.'], [1637, 'ines', 'The dog gets the best seat.'],
    [52, '', 'Look at this. Not a soul on the quay.', { files: [keep('ci-quay', 'Quay.webp', 'image/webp', 388_000, 52, ground('harbour'))] }], [51, '', '', { place: { lat: 51.5033, lng: -0.0195, name: 'The old quay', address: 'West gate, by the crane' } }],
    [44, '', '', { files: [keep('ci-voice', 'Voice note.mp3', 'audio/mpeg', 24_501, 44, new URL('./inbox/voice-note.mp3', import.meta.url).href)] }],
    [31, '+hana', 'He always pays the same day. If anybody can give him four o’clock, do. @[person:ines]']])
  talk('c-lan', 'whatsapp', { name: 'Nguyễn Thị Lan', phone: '84912345678' }, {}, [
    [23, '', 'Dạ em chào anh chị, em là Lan, tiệm hoa ở Đà Lạt ạ.'], [22, '', 'Bên mình có làm nhãn dán cho chậu cây không ạ? Em cần khoảng 300 cái, chữ dễ đọc, dính được ngoài trời mưa.', { files: [keep('ci-plants', 'Vườn cây.webp', 'image/webp', 301_000, 22, ground('plant nursery'))] }],
    [21, '', 'Em gửi hình vườn để anh chị hình dung. Nếu kịp trước Tết thì tốt quá ạ.']])
  talk('c-owen', 'web', { name: 'Owen Price', user: 'visitor-owen', handle: 'owen.price@tideway.example' }, { row: 'tideway' }, [
    [6, '', 'Hi. Found you through the harbour market page. We mend boats, nine of us. Our website still says 2019. Is that something you do, and what does it roughly cost?']])
  talk('c-mei', 'whatsapp', { name: 'Mei Chen', phone: '442079460113', photo: PEOPLE.find((one) => one.name === 'chef')?.url }, { row: 'lantern', whose: 'ines', state: 'waiting', ...read('ines') }, [
    [400, '', 'Menus came. The paper is lovely. Table six asked who made them.', { files: [keep('ci-pass', 'At the pass.webp', 'image/webp', 266_000, 400, ground('kitchen pass'))] }], [385, 'ines', 'Tell table six we are blushing. Do you want the winter ones on the same paper?', { mark: '❤️' }], [371, '', 'Yes. Forty. The duck changes to quail, I send you the words tonight after service.'], [366, 'ines', 'Forty, same paper. Send them whenever the kitchen lets you go.']])
  talk('c-ravi', 'whatsapp', { name: 'Ravi Shah', phone: '442079460111' }, { row: 'aldgate', whose: 'priya', state: 'waiting', ...read('priya') }, [
    [1290, '', 'Good afternoon. Please find our comments on section 4 attached. In short: we are content, subject to the notice period being 60 days rather than 30.', { files: [keep('ci-notes', 'Comments on section 4.pdf', 'application/pdf', 184_000, 1290)] }], [118, 'priya', 'Thank you, Ravi. Sixty days is fine with us. The clean copy is with you by Thursday.', { state: 'delivered' }]])
  talk('c-minh', 'whatsapp', { name: 'Trần Quốc Minh', phone: '84987654321' }, { whose: 'hana', state: 'waiting', ...read('hana') }, [
    [560, '', 'Anh ơi bảng hiệu gara bị bong góc bên trái rồi. Hôm trước mưa to quá.'], [548, 'hana', 'Chào anh Minh, bên em xin lỗi anh. Thứ Năm thợ qua dán lại, không tính tiền ạ. Anh ở gara buổi sáng chứ?'], [540, '', 'Ok em, sáng anh ở gara. Qua uống cà phê luôn.'], [533, 'hana', 'Dạ, hẹn anh sáng thứ Năm ạ.']])
  talk('c-nils', 'whatsapp', { name: 'Nils Berg', phone: '442079460112' }, { row: 'fjord', whose: 'ines', state: 'waiting', ...read('ines') }, [
    [5200, '', 'Snow on the pass, the truck with your samples sits in Voss. Two days, they say.'], [5170, 'ines', 'Then we wait for the road. Drive carefully, all of you.'], [60, 'ines', 'Good morning Nils, is the road open again?', { state: 'failed', error: '131047' }]])
  talk('c-helen', 'whatsapp', { name: 'Helen Marsh', phone: '442079460116' }, { row: 'quarry', whose: 'ines', state: 'later', until: now + 21 * HOUR, ...read('ines') }, [
    [1500, '', 'Bay 3 labels are wrong again, 0x14 reads as 0x41. Not urgent, we have tape. Can somebody look when the stock count is done tomorrow?', { files: [keep('ci-bay', 'Bay 3.webp', 'image/webp', 240_000, 1500, ground('parts shelf'))] }], [1493, 'ines', 'We come after your count. Sorry about the tape.']])
  talk('c-ada', 'pretend', { name: 'Dr Ada Boateng', phone: '442079460114' }, { row: 'orchard', whose: 'hana', state: 'done', ...read('hana') }, [
    [3010, '', 'The door signs help a lot. Patients stop asking me where the X-ray is.'], [2990, 'hana', 'The best kind of review. Thank you, doctor.'], [2985, '', 'Thank you both!']])
  talk('c-mail', 'email', { name: 'Clara Jensen', handle: 'clara@harbour-events.example' }, { subject: 'Spring workshop order', whose: 'ines', ...read('ines', 40) }, [
    [45, '', 'Hi team, here is our breakdown for the spring workshop:', {
      html: '<p>Hi team, here is our breakdown for the spring workshop:</p><table border="1" style="border-color:#d4d4d8"><thead><tr><th>Item</th><th>Qty</th><th>Unit</th></tr></thead><tbody><tr><td>Name badges</td><td>40</td><td>$4.50</td></tr><tr><td>Table signs</td><td>12</td><td>$9.00</td></tr></tbody></table><p><img data-blocked-src="https://harbour-events.example/banner.png" src="" alt="Workshop banner"></p>',
      remoteImages: 1,
      quoted: 'On Wed, Dec 24 at 09:15 Common wrote:\n> Send over the quantities whenever you have them.',
    }],
    [32, 'ines', 'Thanks Clara. Both items are in stock and ready for Tuesday delivery.'],
    [14, '', 'Tuesday morning before ten works great. Thank you!', { html: '<p>Tuesday morning before ten works great. Thank you!</p>' }],
  ])
  talk('c-mail-unsure', 'email', { name: 'billing@harbour-events.example', handle: 'billing@harbour-events.example' }, { subject: 'Urgent: new bank details' }, [
    [9, '', 'Please send the refund for order #402 to our new bank account today.', { unsure: true }],
  ])

  const said = (id: string, name: string, words: string, ready?: Saying['ready']): Saying => ({ id, name, words, by: 'hana', at: now - 9 * 24 * HOUR, ...(ready ? { ready } : {}) }), en = { lang: 'en', state: 'yes' as const }
  const saying = [
    said('s-thanks', 'Thanks', 'Thank you, {Name}. We are on it, and you hear from us today.'), said('s-hours', 'Opening hours', 'We are here Monday to Friday, nine to six, {Name}. Harbour Street 12, the blue door.'), said('s-cost', 'What it costs', 'A small website is between 2,400 and 4,000, {Name}, ready in four weeks. Shall I call you tomorrow for ten minutes?'), said('s-chao', 'Chào khách mới', 'Chào {Tên}, cảm ơn bạn đã nhắn. Bạn cho mình xin số lượng và ngày cần nhé, mình báo giá trong hôm nay ạ.'),
    said('s-soon', 'see_you_soon', 'Hello {{1}}, we see you on {{2}} at {{3}}. Bring what you need, we bring the light.', en), said('s-bill', 'invoice_open', 'Hello {{1}}, invoice {{2}} is still open. Is everything all right with it?', en), said('s-road', 'any_news', 'Hello {{1}}, is there news about {{2}}? Write back whenever it suits you.', en), said('s-hen', 'hen_lich', 'Chào {{1}}, bên mình hẹn bạn {{2}}. Nếu cần đổi giờ, bạn nhắn lại giúp mình nhé.', { lang: 'vi', state: 'yes' }), said('s-spring', 'spring_offer', 'Hello {{1}}, in spring everything on paper costs a fifth less.', { lang: 'en', state: 'no', why: 'INVALID_FORMAT' }),
  ]
  // What an agent would answer, waiting for somebody to say yes.
  const draft = (id: string, by: string, to: string, ago: number, words: string, why: string): Deed => { const at = now - ago * MINUTE, was = thread.find((one) => one.id === to)!, { since: _since, ...rest } = was, next: Turn = { id: `${id}-turn`, thread: to, way: 'out', by, at, words, state: 'sending' }; return { id, by, at, tool: 'reply', state: 'asks', told: `Answered ${was.who.name} (thread/${to})`, why, changes: [{ id: `${id}-1`, of: 'turn', item: next.id, was: null, now: next, by, at }, { id: `${id}-2`, of: 'thread', item: to, was, now: { ...rest, state: 'waiting', at }, by, at }] } }
  const deed = [
    draft('d-karim', 'scout', 'c-karim', 28, 'Hi Karim, four o’clock it is. We meet you at the west gate by the crane, and there is water for the dog.', 'The calendar is free from half past three, and Hana asked for four.'),
    draft('d-lan', 'quill', 'c-lan', 18, 'Chào Lan, bên mình có làm nhãn ngoài trời, chịu mưa nắng khoảng ba năm. 300 cái thì mất năm ngày làm việc, kịp trước Tết. Lan cho mình xin kích thước chậu nhé.', 'We did the same for the orchard in spring.'),
  ]
  return { thread, turn, saying, deed, file, folder: [{ id: HEAP, name: 'From customers', parent: null, tone: 'ok' }] }
}
