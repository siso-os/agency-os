// origin: siso build. Paper Moon's customer-facing side: front page and booking open, four agency offers, three bookings waiting for a yes, and two confirmed.
import { minorDigits } from '@siso-blocks/bos'
import type { Day, Held, Offer, Site, Thread, Turn, Visit } from '../../base/model.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE
const keyOf = (slug: string) => `pm-${slug}-`.padEnd(26, 'k4m8r2w9q5')

export function outsideOf({ at, now, t, house, currency }: Agency): Held {
  const small = minorDigits(currency) === 0
  const money = (cents: number, vnd: number) => (small ? vnd : cents)
  const ago = (hours: number) => now - hours * HOUR
  const zone = house.zone || 'Europe/London'

  /** The next weekday (Mon-Fri), `n` working days ahead, at the given hour. */
  const workday = (n: number, hour: number, minute = 0) => {
    let offset = 0
    for (let left = n; left > 0;) {
      offset += 1
      const d = new Date(at(offset, 12)).getDay()
      if (d >= 1 && d <= 5) left -= 1
    }
    return at(offset, hour, minute)
  }

  const offer: Offer[] = [
    {
      id: 'ag-offer-intro',
      name: t('First talk with an agent', 'Trò chuyện ban đầu cùng đại diện'),
      order: 1,
      on: true,
      by: 'iris',
      at: ago(360),
      minutes: 30,
      price: 0,
      who: ['dara', 'oscar', 'viktor'],
      books: [],
      seats: 1,
      gap: 15,
      soon: 2,
      ahead: 45,
      until: 12,
      asks: true,
      picture: 'long table',
      about: t('Thirty minutes to talk through your project, artist brief, or brand dates.', 'Ba mươi phút trao đổi về dự án, yêu cầu nghệ sĩ hoặc lịch hợp tác nhãn hàng.'),
    },
    {
      id: 'ag-offer-studio',
      name: t('Studio 2 half-day booking', 'Đặt Phòng quay 2 nửa ngày'),
      order: 2,
      on: true,
      by: 'iris',
      at: ago(360),
      minutes: 240,
      price: money(48_000, 14_500_000),
      who: ['elsa', 'mateo'],
      books: [],
      seats: 1,
      gap: 30,
      soon: 24,
      ahead: 60,
      until: 48,
      asks: true,
      picture: 'sound studio',
      about: t('Four hours in our soundproofed live room with three cameras, lighting rig, and floor tech.', 'Bốn giờ trong phòng quay cách âm với ba máy quay, dàn đèn và kỹ thuật sàn.'),
    },
    {
      id: 'ag-offer-audition',
      name: t('New artist soundcheck and visit', 'Thử giọng và gặp mặt nghệ sĩ mới'),
      order: 3,
      on: true,
      by: 'iris',
      at: ago(360),
      minutes: 60,
      price: 0,
      who: ['oscar', 'grace', 'june'],
      books: [],
      seats: 1,
      gap: 15,
      soon: 12,
      ahead: 45,
      until: 24,
      asks: true,
      picture: 'harbour',
      about: t('Bring one song, script, or set to Studio 1 and meet the talent care team.', 'Mang một bài hát hoặc tiết mục tới Phòng quay 1 và gặp nhóm chăm sóc nghệ sĩ.'),
    },
    {
      id: 'ag-offer-brand',
      name: t('Brand live show briefing', 'Trao đổi buổi diễn trực tiếp nhãn hàng'),
      order: 4,
      on: true,
      by: 'iris',
      at: ago(360),
      minutes: 45,
      price: money(12_000, 3_600_000),
      who: ['viktor', 'mateo'],
      books: [],
      seats: 1,
      gap: 15,
      soon: 4,
      ahead: 60,
      until: 24,
      asks: true,
      picture: 'coffee roaster',
      about: t('Plan hosts, run sheet, and clip rights for a sponsored evening showcase.', 'Lên kế hoạch người dẫn, kịch bản và bản quyền clip cho đêm diễn tài trợ.'),
    },
  ]

  const visit: Visit[] = []
  const day: Day[] = []
  const thread: Thread[] = []
  const turn: Turn[] = []

  const addVisit = (
    id: string,
    offerId: string,
    name: string,
    phone: string,
    start: number,
    hoursAgo: number,
    host: string,
    state: Visit['state'],
    note?: string,
  ) => {
    const one = offer.find((each) => each.id === offerId)!
    const end = start + one.minutes * MINUTE
    const bookedAt = ago(hoursAgo)
    const threadId = `ag-out-th-${id}`
    const dayId = `ag-out-day-${id}`
    thread.push({
      id: threadId,
      wire: 'web',
      who: { name, phone },
      state: state === 'asked' ? 'open' : 'waiting',
      read: state === 'asked' ? {} : { iris: now },
      at: bookedAt,
      made: bookedAt,
      ...(state === 'asked' ? { since: bookedAt } : {}),
    })
    // The booking note is what they wrote, so a conversation never opens blank.
    turn.push({ id: `ag-out-tu-${id}`, thread: threadId, way: 'in', by: '', at: bookedAt, words: note ?? one.name })
    day.push({
      id: dayId,
      title: `${one.name}, ${name}`,
      start,
      end,
      people: [host],
      tone: state === 'asked' ? 'warn' : 'action',
      by: host,
      says: { [host]: 'yes' },
    })
    visit.push({
      id,
      key: keyOf(`visit-${id}`),
      offer: offerId,
      day: dayId,
      thread: threadId,
      name,
      start,
      end,
      zone,
      state,
      who: host,
      at: bookedAt,
      ...(note ? { note } : {}),
    })
  }

  // Three bookings waiting for approval (state: 'asked')
  addVisit(
    'ag-v1',
    'ag-offer-studio',
    'Maya Okafor',
    '442079460311',
    workday(2, 10),
    5,
    'elsa',
    'asked',
    t('Filming a three-minute acoustic promo for our spring release.', 'Quay video acoustic ba phút cho đợt ra mắt mùa xuân.'),
  )
  addVisit(
    'ag-v2',
    'ag-offer-audition',
    'Sofia Lindgren',
    '442079460312',
    workday(3, 14),
    14,
    'oscar',
    'asked',
    t('Singer-songwriter based in London, bringing acoustic guitar.', 'Ca sĩ kiêm sáng tác tại London, mang theo đàn guitar acoustic.'),
  )
  addVisit(
    'ag-v3',
    'ag-offer-brand',
    'Lina Ho',
    '442079460313',
    workday(4, 11),
    26,
    'viktor',
    'asked',
    t('Two evening hosts for a Thursday live audio product demo.', 'Cần hai MC ca tối cho buổi giới thiệu sản phẩm âm thanh thứ Năm.'),
  )

  // Two confirmed bookings (state: 'yes')
  addVisit('ag-v4', 'ag-offer-intro', 'Rafael Diaz', '442079460314', workday(1, 15), 52, 'dara', 'yes', t('I would like a first conversation about management for my live act.', 'Tôi muốn trao đổi lần đầu về việc quản lý cho tiết mục biểu diễn của mình.'))
  addVisit('ag-v5', 'ag-offer-studio', 'Chloe Laurent', '442079460315', workday(5, 10), 86, 'mateo', 'yes', t('One morning in the studio to record two short pieces.', 'Một buổi sáng ở phòng thu để ghi hai bản ngắn.'))

  const site: Site[] = [
    {
      id: 'front',
      kind: 'front',
      key: keyOf('front'),
      on: true,
      by: 'iris',
      at: ago(360),
      plan: 'poster',
      title: 'Paper Moon',
      cover: 'sound studio',
      line: t(
        'A talent agency and live studio in East London. Artists, hosts, and shows worth watching.',
        'Công ty quản lý nghệ sĩ và phòng quay trực tiếp tại Đông London. Nghệ sĩ, người dẫn và các buổi diễn đáng xem.',
      ),
      about: t(
        'Twenty-two people, two soundproofed studios at Lantern Yard, and a roster of singers, hosts, dancers and speakers. We handle bookings, live production and brand partnerships.',
        'Hai mươi hai thành viên, hai phòng quay cách âm tại Lantern Yard cùng dàn ca sĩ, người dẫn chương trình, vũ công và diễn giả. Chúng tôi lo đặt lịch, sản xuất trực tiếp và hợp tác nhãn hàng.',
      ),
      place: '12 Lantern Yard, London E2 8AA',
      phone: '+44 20 7946 0140',
      email: 'hello@papermoon.example',
      photos: ['sound studio', 'harbour', 'long table'],
      faces: ['iris', 'mateo', 'dara', 'rosa', 'clara', 'oscar'],
      parts: [{ id: 'about' }, { id: 'book' }, { id: 'photos' }, { id: 'faces' }, { id: 'when' }, { id: 'where' }, { id: 'ask' }, { id: 'goods', off: true }],
      came: { 'thread/ag-thread-outreach': ago(18) },
    },
    {
      id: 'book',
      kind: 'book',
      key: keyOf('book'),
      on: true,
      by: 'iris',
      at: ago(360),
      came: Object.fromEntries(visit.map((one) => [`visit/${one.id}`, one.at])),
    },
    {
      id: 'mine',
      kind: 'mine',
      key: keyOf('mine'),
      on: false,
      by: 'iris',
      at: ago(360),
      bills: true,
    },
  ]

  return { site, offer, visit, day, thread, turn }
}
