// origin: siso build. What customers of the made-up home shop asked in the last four weeks and got an answer to: each about a parcel of their own
// that was on its way at the time.
import type { Held, Lang, Row, Thread, Turn } from '../../base/model.ts'
import { calendarOf } from './availability.ts'
import { say, type Both } from './words.ts'
import { dayOf, dice, midnight, type Year } from './year.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE
const ASKED: [asks: Both, says: Both, then?: Both][] = [
  [['Hello, when does {n} come?', 'Chào shop, đơn {n} khi nào tới?'], ['It is being packed. The van brings it on {d}.', 'Đơn đang được đóng gói. Xe giao {d}.'], ['Perfect, thank you.', 'Tuyệt, cảm ơn shop.']], [['Can I still change the address of {n}?', 'Đơn {n} còn đổi địa chỉ được không?'], ['Yes, until it is on the van. Which address is it?', 'Được, trước khi hàng lên xe. Địa chỉ mới là gì ạ?'], ['The same street, number 18 and not 16.', 'Cùng phố đó, số 18 chứ không phải 16.']],
  [['Does the {t} need putting together?', '{t} có cần lắp không?'], ['A little. The tools are in the box, and it takes ten minutes.', 'Lắp chút thôi. Dụng cụ có sẵn trong hộp, chừng mười phút.']], [['How do I clean the {t}?', 'Vệ sinh {t} thế nào?'], ['A soft cloth, a little water, and nothing sharp.', 'Khăn mềm, chút nước, đừng dùng chất tẩy mạnh.'], ['Good to know!', 'Hay quá!']],
  [['Could {n} come in the evening?', 'Đơn {n} giao buổi tối được không?'], ['Our driver is out until six. Shall Kofi ring you before he comes?', 'Tài xế chạy đến sáu giờ. Để Kofi gọi trước khi tới nhé?'], ['Yes please.', 'Vâng, nhờ shop.']], [['Is it one box or two? I am on the third floor.', 'Hàng một hay hai thùng? Nhà mình ở tầng ba.'], ['One, and Kofi carries it up for you.', 'Một thùng, Kofi sẽ mang lên giúp bạn.']],
  [['Do you have more of the {t}?', 'Shop còn {t} không?'], ['We do. Shall I put one aside for you?', 'Còn ạ. Bên mình để riêng cho bạn một cái nhé?'], ['Not yet, I ask at home first.', 'Khoan đã, để mình hỏi người nhà.']], [['Could you put a card in {n}? It is a present.', 'Cho mình kèm thiệp vào đơn {n} nhé? Quà tặng ạ.'], ['Gladly. What should be on it?', 'Được chứ. Thiệp ghi gì ạ?'], ['Happy new home, from all of us.', 'Mừng nhà mới, từ cả nhà mình.']],
]
export function asked(year: Year, held: Held, lang: Lang): Required<Pick<Held, 'thread' | 'turn'>> {
  const { now } = year, crew = calendarOf(now), rows = new Map((held.row ?? []).map((one): [string, Row] => [one.id, one])), thread: Thread[] = [], turn: Turn[] = [], had = new Set((held.thread ?? []).map((one) => one.row)), day = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'long' }), names = new Map(year.items.map((one) => [one.id, say(lang, one.family.name).toLowerCase()]))
  for (const order of year.held.order) {
    const row = rows.get(order.row ?? ''), over = order.steps.find((one) => one.to === 'over'), way = year.ways.get(order.id)
    if (!row || had.has(row.id) || !over || (way !== 'web' && way !== 'market') || order.at < midnight(now, -28)) continue
    const n = thread.length, luck = dice(order.at / MINUTE), [asks, says, then] = ASKED[n % ASKED.length]!, id = `t-was-${n + 1}`, first = midnight(order.at, dayOf(order.at) === dayOf(over.at) ? 0 : 1) + (8.5 + luck() * 8) * HOUR, begin = Math.max(order.at + 20 * MINUTE, first), wait = (4 + Math.floor(luck() ** 2 * 70)) * MINUTE, by = luck() < .7 ? 'echo' : crew.stands(luck() < .5 ? 'suki' : 'idris', begin + wait)
    if (begin + wait > over.at || begin + wait + 2 * HOUR > now) continue
    const words = (both: Both) => { const text = say(lang, both).replace('{n}', order.number).replace('{t}', names.get(order.lines[0]!.stock!) ?? '').replace('{d}', day.format(over.at)); return text[0]!.toUpperCase() + text.slice(1) }
    const said: Turn[] = [{ id: `${id}-1`, thread: id, way: 'in', by: '', at: begin, words: words(asks), from: `${id}.1` }, { id: `${id}-2`, thread: id, way: 'out', by, at: begin + wait, words: words(says), state: 'read', from: `${id}.2` }, ...(then ? [{ id: `${id}-3`, thread: id, way: 'in' as const, by: '', at: begin + wait + (3 + Math.floor(luck() * 40)) * MINUTE, words: words(then), from: `${id}.3` }] : [])]
    const heard = said.findLast((one) => one.way === 'in')!, last = said.at(-1)!
    had.add(row.id); turn.push(...said); thread.push({ id, wire: 'whatsapp', who: { name: String(row.values.name), phone: String(row.values.phone).replace(/\D/g, '') }, row: row.id, state: 'done', read: { nora: now }, at: last.at, made: begin, heard: heard.at, whose: by === 'echo' ? 'suki' : by })
  }
  return { thread, turn }
}
