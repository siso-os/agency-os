// origin: siso build. Sample Outreach data for the made-up Paper Moon talent agency: 26 leads over six weeks, 3 calls, 2 wins, 1 handover, 1 opt-out, and two sources/openers past ten messages.
import type { Day, Held, Optout, ReachLead, Row, Table, Thread, Turn } from '../../base/model.ts'
import { readyChases } from '../../reach/steps.ts'
import type { Agency } from './open.ts'

interface Seed {
  id: string
  name: string
  phone: string
  email: string
  roleEn: string
  roleVi: string
  srcEn: string
  srcVi: string
  zone: string
  confirmed: boolean
  whose: string
  finder?: string
  daysAgo: number
  chase?: 0 | 1 | null
  stepAt?: number
  state?: ReachLead['state']
  paused?: ReachLead['paused']
  opener?: 'A' | 'B' | 'C' | 'none'
  replied?: boolean
  replyEn?: string
  replyVi?: string
  replyDaysAgo?: number
  pitchSent?: boolean
  pitchWatched?: boolean
  sender?: string
}

export const reachOf = (a: Agency): Held => {
  const { t, at, house } = a
  const lang = house.lang ?? 'en'
  const chases = readyChases(lang, 'dara', at(-42))
  const c0 = chases[0]!
  const c1 = chases[1]!

  const leadsTable: Table = {
    id: 'ag-leads',
    name: t('Leads', 'Người tiềm năng'),
    one: t('lead', 'người'),
    icon: 'Contact',
    order: 2,
    by: 'dara',
    at: at(-42),
    fields: [
      { id: 'name', name: t('Name', 'Tên'), type: 'text' },
      { id: 'phone', name: t('Phone', 'Điện thoại'), type: 'phone' },
      { id: 'email', name: t('Email', 'Thư điện tử'), type: 'email' },
      { id: 'role', name: t('About', 'Giới thiệu'), type: 'long' },
    ],
    views: [{ id: 'all', name: t('All', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }],
  }

  const OPENER_A = t('Saw your spring showcase and wanted to say hello.', 'Mình thấy chương trình mùa xuân của bạn nên nhắn chào.')
  const OPENER_B = t('Quick hello from Paper Moon.', 'Lời chào nhanh từ Paper Moon.')
  const OPENER_C = t('Loved your recent live session.', 'Rất thích buổi diễn trực tiếp vừa rồi của bạn.')
  const SRC_PARTNER = ['Partner referral', 'Đối tác giới thiệu'] as const
  const SRC_EVENT = ['Showcase event', 'Sự kiện giới thiệu'] as const
  const SRC_DIR = ['Directory', 'Danh bạ'] as const
  const SRC_WEB = ['Website', 'Trang web'] as const

  const seeds: Seed[] = [
    // 2 replied waiting on us right now
    { id: 'rc-maya', name: 'Maya Okafor', phone: '+1 212 555 0141', email: 'maya@harborfilm.example', roleEn: 'Indie producer in Brooklyn', roleVi: 'Nhà sản xuất phim độc lập', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'America/New_York', confirmed: true, whose: 'dara', finder: 'nils', daysAgo: 4, chase: 0, stepAt: 1, paused: 'replied', opener: 'A', replied: true, replyEn: 'Sounds great — can we speak Thursday afternoon my time?', replyVi: 'Nghe ổn lắm — chiều thứ Năm giờ bên mình nói chuyện được không?', replyDaysAgo: 0, pitchSent: true, pitchWatched: true, sender: 'nils' },
    { id: 'rc-kenji', name: 'Kenji Watanabe', phone: '+81 90 5555 0108', email: 'kenji@nightline.example', roleEn: 'Late-night music host', roleVi: 'Người dẫn nhạc tối', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'Asia/Tokyo', confirmed: true, whose: 'amina', daysAgo: 2, chase: 1, stepAt: 1, paused: 'replied', opener: 'C', replied: true, replyEn: 'Yes, send me two times that fit next week.', replyVi: 'Có, gửi mình hai khung giờ tiện tuần sau nhé.', replyDaysAgo: 0, sender: 'amina' },
    // 3 calls (1 needs outcome + handover, 1 ahead tomorrow, 1 completed & won)
    { id: 'rc-chloe', name: 'Chloe Laurent', phone: '+33 6 55 55 01 78', email: 'chloe@lumiere.example', roleEn: 'Brand partnerships lead', roleVi: 'Phụ trách hợp tác nhãn hàng', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'Europe/Paris', confirmed: true, whose: 'viktor', finder: 'dara', daysAgo: 6, chase: 0, stepAt: 2, state: 'booked', paused: 'booked', opener: 'A', replied: true, replyEn: 'Let us jump on a quick call.', replyVi: 'Mình gọi trao đổi nhanh nhé.', replyDaysAgo: 2, pitchSent: true, pitchWatched: true, sender: 'dara' },
    { id: 'rc-priya', name: 'Priya Nair', phone: '+91 90000 55015', email: 'priya@monsoonstage.example', roleEn: 'Festival curator', roleVi: 'Người tuyển chọn lễ hội', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'Asia/Kolkata', confirmed: true, whose: 'amina', daysAgo: 8, chase: 0, stepAt: 2, state: 'booked', paused: 'booked', opener: 'A', replied: true, replyEn: 'Tomorrow afternoon works well for me.', replyVi: 'Chiều mai mình rảnh nhé.', replyDaysAgo: 1, pitchSent: true, sender: 'amina' },
    // 2 wins
    { id: 'rc-elena', name: 'Elena Costa', phone: '+351 91 555 0178', email: 'elena@lisbonlive.example', roleEn: 'Stage director', roleVi: 'Đạo diễn sân khấu', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'Europe/Lisbon', confirmed: true, whose: 'dara', daysAgo: 35, chase: 0, stepAt: 3, state: 'won', paused: 'won', opener: 'A', replied: true, replyEn: 'Ready to sign on for spring dates.', replyVi: 'Sẵn sàng chốt lịch mùa xuân.', replyDaysAgo: 21, pitchSent: true, pitchWatched: true, sender: 'dara' },
    { id: 'rc-rafael', name: 'Rafael Diaz', phone: '+34 600 555 0122', email: 'rafael@solroom.example', roleEn: 'Venue booker', roleVi: 'Phụ trách đặt sảnh diễn', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'Europe/Madrid', confirmed: true, whose: 'viktor', daysAgo: 39, chase: 1, stepAt: 2, state: 'won', paused: 'won', opener: 'B', replied: true, replyEn: 'Count us in for Q1.', replyVi: 'Bên mình chốt tham gia quý 1.', replyDaysAgo: 25, pitchSent: true, pitchWatched: true, sender: 'viktor' },
    // 1 opt-out
    { id: 'rc-omar', name: 'Omar Haddad', phone: '+44 20 7946 0112', email: 'omar@lantern.example', roleEn: 'Asked to stop outreach', roleVi: 'Đã xin ngừng liên hệ', srcEn: SRC_WEB[0], srcVi: SRC_WEB[1], zone: 'Europe/London', confirmed: true, whose: 'amina', daysAgo: 14, chase: 0, stepAt: 1, state: 'stopped', paused: 'stopped', opener: 'B', sender: 'amina' },
    // 1 not written yet (due immediately)
    { id: 'rc-sofia', name: 'Sofia Lind', phone: '+46 70 555 0167', email: 'sofia@nordiccast.example', roleEn: 'Voice coach & speaker', roleVi: 'Huấn luyện viên giọng nói', srcEn: SRC_WEB[0], srcVi: SRC_WEB[1], zone: 'Europe/Stockholm', confirmed: true, whose: 'nils', daysAgo: 2, chase: 0, stepAt: 0, opener: 'none' },
    // Remaining 18 leads spread over 6 weeks
    { id: 'rc-tomas', name: 'Tomas Novak', phone: '+49 170 555 0182', email: 'tomas@berlinroom.example', roleEn: 'Event promoter', roleVi: 'Người tổ chức sự kiện', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'Europe/Berlin', confirmed: true, whose: 'viktor', daysAgo: 1, chase: 0, stepAt: 1, opener: 'B', sender: 'viktor' },
    { id: 'rc-linh', name: 'Linh Nguyen', phone: '+84 90 555 0199', email: 'linh@saigonstage.example', roleEn: 'Dance studio founder', roleVi: 'Chủ phòng tập nhảy', srcEn: SRC_DIR[0], srcVi: SRC_DIR[1], zone: 'Asia/Ho_Chi_Minh', confirmed: true, whose: 'amina', daysAgo: 4, chase: 0, stepAt: 1, opener: 'B', sender: 'amina' },
    { id: 'rc-david', name: 'David Morales', phone: '+1 310 555 0123', email: 'david@westcast.example', roleEn: 'Podcast network buyer', roleVi: 'Đại diện mạng podcast', srcEn: SRC_DIR[0], srcVi: SRC_DIR[1], zone: 'America/Los_Angeles', confirmed: false, whose: 'nils', daysAgo: 9, chase: 0, stepAt: 1, opener: 'B', sender: 'nils' },
    { id: 'rc-hannah', name: 'Hannah Cho', phone: '+82 10 5555 0133', email: 'hannah@seoulbeat.example', roleEn: 'Studio manager', roleVi: 'Quản lý phòng thu', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'Asia/Seoul', confirmed: true, whose: 'nils', daysAgo: 12, chase: 0, stepAt: 2, opener: 'A', replied: true, replyEn: 'Send your deck and I will share it Friday.', replyVi: 'Gửi tài liệu nhé, thứ Sáu mình chuyển nhóm.', replyDaysAgo: 10, sender: 'nils' },
    { id: 'rc-lucas', name: 'Lucas Weber', phone: '+41 79 555 0144', email: 'lucas@zurichhall.example', roleEn: 'Concert host', roleVi: 'Người dẫn chương trình', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'Europe/Zurich', confirmed: true, whose: 'viktor', daysAgo: 15, chase: 0, stepAt: 2, opener: 'A', replied: true, replyEn: 'Happy to review next month.', replyVi: 'Tháng sau mình xem kỹ nhé.', replyDaysAgo: 13, sender: 'viktor' },
    { id: 'rc-amara', name: 'Amara Mensah', phone: '+44 20 7946 0111', email: 'amara@thameslive.example', roleEn: 'Talent scout', roleVi: 'Người tìm tài năng', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'Europe/London', confirmed: true, whose: 'dara', daysAgo: 17, chase: 0, stepAt: 1, opener: 'A', sender: 'dara' },
    { id: 'rc-ben', name: 'Ben Carter', phone: '+1 312 555 0177', email: 'ben@lakefront.example', roleEn: 'Comedy booker', roleVi: 'Phụ trách đặt lịch hài', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'America/Chicago', confirmed: true, whose: 'nils', daysAgo: 19, chase: 0, stepAt: 1, opener: 'A', sender: 'nils' },
    { id: 'rc-claire', name: 'Claire Dubois', phone: '+32 470 555 0123', email: 'claire@brusselsshow.example', roleEn: 'Arts producer', roleVi: 'Nhà sản xuất nghệ thuật', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'Europe/Brussels', confirmed: true, whose: 'viktor', daysAgo: 22, chase: 0, stepAt: 2, opener: 'A', sender: 'viktor' },
    { id: 'rc-fiona', name: 'Fiona Walsh', phone: '+353 87 555 0144', email: 'fiona@dublinnights.example', roleEn: 'Venue director', roleVi: 'Giám đốc sân khấu', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'Europe/Dublin', confirmed: true, whose: 'dara', daysAgo: 24, chase: 0, stepAt: 1, opener: 'A', sender: 'dara' },
    { id: 'rc-theo', name: 'Theo Martin', phone: '+1 416 555 0188', email: 'theo@northsound.example', roleEn: 'Radio producer', roleVi: 'Nhà sản xuất phát thanh', srcEn: SRC_PARTNER[0], srcVi: SRC_PARTNER[1], zone: 'America/Toronto', confirmed: true, whose: 'amina', daysAgo: 27, chase: 0, stepAt: 2, opener: 'A', sender: 'amina' },
    { id: 'rc-mei', name: 'Mei Tan', phone: '+65 5555 0167', email: 'mei@marinastage.example', roleEn: 'Show organiser', roleVi: 'Người tổ chức biểu diễn', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'Asia/Singapore', confirmed: true, whose: 'amina', daysAgo: 11, chase: 1, stepAt: 1, opener: 'B', sender: 'amina' },
    { id: 'rc-jonas', name: 'Jonas Berg', phone: '+47 555 0145', email: 'jonas@oslosound.example', roleEn: 'Audio host', roleVi: 'Người dẫn âm thanh', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'Europe/Oslo', confirmed: true, whose: 'nils', daysAgo: 16, chase: 1, stepAt: 2, opener: 'B', sender: 'nils' },
    { id: 'rc-sara', name: 'Sara Conti', phone: '+39 340 555 0199', email: 'sara@milanoroom.example', roleEn: 'Creative buyer', roleVi: 'Người đặt sáng tạo', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'Europe/Rome', confirmed: true, whose: 'viktor', daysAgo: 20, chase: 1, stepAt: 1, opener: 'B', sender: 'viktor' },
    { id: 'rc-daniel', name: 'Daniel Osei', phone: '+1 404 555 0162', email: 'daniel@peachtree.example', roleEn: 'Live host', roleVi: 'Người dẫn sự kiện', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'America/New_York', confirmed: true, whose: 'nils', daysAgo: 26, chase: 1, stepAt: 1, opener: 'B', sender: 'nils' },
    { id: 'rc-nina', name: 'Nina Patel', phone: '+61 400 555 0133', email: 'nina@harborcast.example', roleEn: 'Podcast host', roleVi: 'Người dẫn podcast', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'Australia/Sydney', confirmed: true, whose: 'amina', daysAgo: 31, chase: 1, stepAt: 2, opener: 'B', replied: true, replyEn: 'Interesting — ping me after our tour.', replyVi: 'Hay đó — nhắn lại sau chuyến lưu diễn nhé.', replyDaysAgo: 28, sender: 'amina' },
    { id: 'rc-yuki', name: 'Yuki Sato', phone: '+81 80 5555 0101', email: 'yuki@osakalive.example', roleEn: 'Stage manager', roleVi: 'Quản lý sân khấu', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'Asia/Tokyo', confirmed: true, whose: 'dara', daysAgo: 34, chase: 1, stepAt: 1, opener: 'C', sender: 'dara' },
    { id: 'rc-leo', name: 'Leo Fernandez', phone: '+52 55 5555 0190', email: 'leo@cdmxstage.example', roleEn: 'Event lead', roleVi: 'Trưởng nhóm sự kiện', srcEn: SRC_EVENT[0], srcVi: SRC_EVENT[1], zone: 'America/Mexico_City', confirmed: true, whose: 'viktor', daysAgo: 38, chase: 1, stepAt: 1, opener: 'C', sender: 'viktor' },
    { id: 'rc-grace', name: 'Grace Kim', phone: '+1 206 555 0155', email: 'grace@rainroom.example', roleEn: 'Independent curator', roleVi: 'Người tuyển chọn độc lập', srcEn: SRC_DIR[0], srcVi: SRC_DIR[1], zone: 'America/Los_Angeles', confirmed: true, whose: 'nils', daysAgo: 41, chase: 1, stepAt: 1, opener: 'C', sender: 'nils' },
  ]

  const rows: Row[] = seeds.map((s, idx) => ({
    id: s.id,
    table: 'ag-leads',
    order: idx + 1,
    by: s.sender ?? s.whose,
    at: at(-s.daysAgo),
    made: at(-s.daysAgo),
    values: { name: s.name, phone: s.phone, email: s.email, role: t(s.roleEn, s.roleVi) },
  }))

  // 3 calls: Chloe (needs outcome), Priya (ahead tomorrow), Elena (completed & won)
  const chloeStart = at(0, 8, 0)
  const chloeEnd = at(0, 8, 30)
  const priyaStart = at(1, 14, 0)
  const priyaEnd = at(1, 14, 30)
  const elenaStart = at(-22, 11, 0)
  const elenaEnd = at(-22, 11, 30)

  const callDays: Day[] = [
    { id: 'rc-day-chloe', title: t('Call: Chloe Laurent', 'Gọi: Chloe Laurent'), start: chloeStart, end: chloeEnd, people: ['dara', 'viktor'], tone: 'action', by: 'viktor' },
    { id: 'rc-day-priya', title: t('Call: Priya Nair', 'Gọi: Priya Nair'), start: priyaStart, end: priyaEnd, people: ['amina'], tone: 'action', by: 'amina' },
    { id: 'rc-day-elena', title: t('Call: Elena Costa', 'Gọi: Elena Costa'), start: elenaStart, end: elenaEnd, people: ['dara'], tone: 'ok', by: 'dara' },
  ]

  const reaches: ReachLead[] = seeds.map((s) => {
    const chaseObj = s.chase === 0 ? c0 : s.chase === 1 ? c1 : undefined
    const opener = s.opener === 'A' ? OPENER_A : s.opener === 'B' ? OPENER_B : s.opener === 'C' ? OPENER_C : ''
    const log: ReachLead['log'] = []
    if (opener && s.sender) {
      log.push({
        id: `${s.id}-s1`,
        at: at(-s.daysAgo, 10, 0),
        by: s.sender,
        channel: chaseObj?.channel ?? 'email',
        step: chaseObj?.steps[0]?.id,
        opener,
        words: `${opener} ${t('Open to a quick 15-minute chat?', 'Bạn rảnh 15 phút để trao đổi không?')}`,
        status: 'sent',
        ...(s.pitchWatched ? { watched: at(-Math.max(0, s.daysAgo - 1)) } : {}),
      })
    }
    if (s.replied) {
      log.push({
        id: `${s.id}-r1`,
        at: at(-(s.replyDaysAgo ?? 0), 7, 15),
        by: '',
        channel: chaseObj?.channel ?? 'email',
        opener: '',
        words: t(s.replyEn ?? 'Interested — tell me more.', s.replyVi ?? 'Mình quan tâm — chia sẻ thêm nhé.'),
        status: 'reply',
      })
    }
    const base: ReachLead = {
      id: s.id,
      state: s.state ?? 'open',
      whose: s.whose,
      finder: s.finder ?? s.whose,
      source: t(s.srcEn, s.srcVi),
      zone: s.zone,
      zoneConfirmed: s.confirmed,
      ...(chaseObj ? { chase: chaseObj.id, stepAt: s.stepAt ?? 0 } : {}),
      ...(s.paused ? { paused: s.paused } : {}),
      ...(s.pitchSent ? { pitchSent: at(-Math.max(0, s.daysAgo - 1)) } : {}),
      ...(s.pitchWatched ? { pitchWatched: at(-Math.max(0, s.daysAgo - 2)) } : {}),
      log,
      ver: 2,
      by: s.sender ?? s.whose,
      at: at(-(s.replyDaysAgo ?? s.daysAgo), 7, 15),
    }
    if (s.id === 'rc-chloe') {
      base.callDay = 'rc-day-chloe'
      base.callAt = chloeStart
      base.callEnd = chloeEnd
      base.handed = { from: 'dara', to: 'viktor', at: at(-1), note: t('Ready to discuss Q1 brand dates.', 'Sẵn sàng bàn ngày hợp tác quý 1.') }
    } else if (s.id === 'rc-priya') {
      base.callDay = 'rc-day-priya'
      base.callAt = priyaStart
      base.callEnd = priyaEnd
    } else if (s.id === 'rc-elena') {
      base.callDay = 'rc-day-elena'
      base.callAt = elenaStart
      base.callEnd = elenaEnd
      base.callDone = { at: elenaEnd, by: 'dara', outcome: 'good', note: t('Signed spring dates.', 'Đã chốt lịch mùa xuân.') }
      base.won = { as: 'customer', at: at(-20), by: 'dara', refId: 'rc-elena' }
    } else if (s.id === 'rc-rafael') {
      base.won = { as: 'customer', at: at(-24), by: 'viktor', refId: 'rc-rafael' }
    }
    return base
  })

  const optouts: Optout[] = [
    { id: 'rc-oo-omar', keys: ['row:rc-omar', 'email:omar@lantern.example', 'phone:447700900412', 'tail:7700900412'], row: 'rc-omar', name: 'Omar Haddad', channel: 'any', reason: t('Asked to stop', 'Đã xin ngừng'), by: 'amina', at: at(-12) },
  ]

  const thread: Thread = { id: 'rc-th-kenji', wire: 'whatsapp', who: { name: 'Kenji Watanabe', phone: '819012345678', zone: 'Asia/Tokyo' }, row: 'rc-kenji', state: 'open', whose: 'amina', read: {}, at: at(0, 6, 40), made: at(-2) }
  const turn: Turn = { id: 'rc-tu-kenji', thread: thread.id, way: 'in', by: '', at: at(0, 6, 40), words: t('Yes, send me two times that fit next week.', 'Có, gửi mình hai khung giờ tiện tuần sau nhé.') }

  return {
    table: [leadsTable],
    row: rows,
    chase: chases,
    reach: reaches,
    optout: optouts,
    day: callDays,
    thread: [thread],
    turn: [turn],
  }
}
