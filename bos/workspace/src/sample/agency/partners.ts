// origin: siso build. Sample partners laid into the made-up Paper Moon talent agency:
// four months of sales by five partners (one new, one steady, the best, one whose sale came back after it was paid, one paused), each paid on
// the pay days that are over; three people they told us of, two who ask to join, one sale somebody asks about, one new account, and a pay day four days from today.
import type { Accord, Bill, Buyer, Held, House, KitPiece, Known, Order, Payment, Route, Row, ShareQuery, Table } from '../../base/model.ts'
import { dayKey } from '../../fields/values.ts'
import { sealOf } from '../../trade/accord.ts'

const HOLD = 30
export const partnersOf = (a: Agency): Held => {
  const { t, at, on, currency, house } = a
  const payDayDate = new Date(at(4, 12))
  const payDay = Math.min(28, Math.max(1, payDayDate.getUTCDate()))
  const custTableId = 'ag-partners-people'
  const custTable: Table = {
    id: custTableId,
    name: t('Contacts', 'Liên hệ'),
    one: t('contact', 'liên hệ'),
    icon: 'Users',
    order: 20,
    by: 'iris',
    at: at(-90),
    fields: [
      { id: 'name', name: t('Name', 'Tên'), type: 'text' },
      { id: 'phone', name: t('Phone', 'Điện thoại'), type: 'phone' },
      { id: 'email', name: 'Email', type: 'email' },
    ],
    views: [],
  }

  const levels = [
    { id: 'seed', name: t('Starter', 'Khởi đầu'), bps: 1000, opens: [t('Links and spoken code', 'Đường dẫn và mã đọc miệng')] },
    { id: 'steady', name: t('Steady', 'Ổn định'), bps: 1200, opens: [t('Extra material', 'Tài liệu nâng cao')], need: { customers: 2, sold: 100_000, months: 2, course: true as const } },
    { id: 'lead', name: t('Circle', 'Đồng hành'), bps: 1500, opens: [t('Early access to launches', 'Xem trước sản phẩm mới')], need: { customers: 6, sold: 400_000, months: 6, course: true as const } },
  ]

  const updatedHouse: House = {
    ...house,
    partners: {
      bps: 1000,
      holdDays: HOLD,
      payDay,
      minPay: 5_000,
      holdLeadDays: 60,
      codeOffBps: 500,
      needTax: true,
      levelNoticeDays: 30,
      levels,
      board: true,
      apply: { open: true, avgOrder: 60_000 },
    },
  }

  const phone = (n: number) => `+44 20 7946 0${n}`
  const row = (id: string, name: string, n: number, where: string, order: number, days = 100): Row => ({
    id, table: custTableId, order, by: 'iris', at: at(-days), made: at(-days), values: { name, phone: phone(n), email: `${name.split(' ')[0]!.toLowerCase()}@${where}.example` },
  })
  const partners: [id: string, name: string][] = [['pt-mei', 'Mei Tran'], ['pt-devon', 'Devon Blake'], ['pt-leo', 'Leo Gomez'], ['pt-nora', 'Nora Chen'], ['pt-sara', 'Sara Novak'], ['pt-owen', 'Owen Reid'], ['pt-hannah', 'Hannah Park']]
  const customers: [id: string, name: string][] = [['cu-1', 'Tessa Ward'], ['cu-2', 'Ben Hartwell'], ['cu-3', 'Priya Nair'], ['cu-4', 'Jonas Lind'], ['cu-5', 'Mila Forde'], ['cu-6', 'Rosa Quill'], ['cu-7', 'Theo Marsh'], ['cu-8', 'Ines Holt'], ['cu-9', 'Omar Dane'], ['cu-10', 'Kit Farrow'], ['cu-11', 'Lucy Penn'], ['cu-12', 'Nils Aaberg'], ['cu-13', 'Ada Finch'], ['cu-14', 'Joel Sterne'], ['cu-15', 'Freya Vale'], ['cu-16', 'Hugo Lamb']]
  const nameOf = new Map([...partners, ...customers])
  const rows: Row[] = [
    ...partners.map(([id, name], n) => row(id, name, 201 + n, 'partner', 1 + n, 170)),
    ...customers.map(([id, name], n) => row(id, name, 301 + n, 'buyer', 10 + n, 130)),
    row('ld-1', 'Gabe Ortiz', 401, 'lead', 31, 12), row('ld-2', 'Lina Cho', 402, 'lead', 32, 25), row('ld-3', 'Sam Patel', 403, 'lead', 33, 5),
  ]

  const taps = (...some: [ago: number, n: number][]) => Object.fromEntries(some.map(([ago, n]) => [on(-ago), n]))
  const routes: Route[] = [
    { id: 'rt-mei-1', code: 'meit345', name: t('Main link', 'Đường dẫn chính'), to: '/s/', for: 'person', partner: 'pt-mei', taps: taps([110, 26], [80, 34], [48, 41], [21, 37], [9, 29], [2, 18]), by: 'iris', at: at(-160) },
    { id: 'rt-mei-2', code: 'meit678', name: t('Cooking channel', 'Kênh nấu ăn'), to: '/s/', for: 'post', partner: 'pt-mei', taps: taps([40, 52], [12, 63]), by: 'iris', at: at(-60) },
    { id: 'rt-devon-1', code: 'devn567', name: t('Newsletter', 'Bản tin'), to: '/s/', for: 'person', partner: 'pt-devon', taps: taps([82, 22], [44, 31], [16, 18]), by: 'iris', at: at(-95) },
    { id: 'rt-devon-2', code: 'devn892', name: t('Autumn talk', 'Buổi chia sẻ mùa thu'), to: '/s/', for: 'post', partner: 'pt-devon', taps: taps([36, 11], [6, 9]), by: 'iris', at: at(-45) },
    { id: 'rt-leo-1', code: 'leog678', name: t('Cafe flyer', 'Tờ rơi quán cà phê'), to: '/s/', for: 'paper', partner: 'pt-leo', taps: taps([75, 14], [12, 8]), by: 'iris', at: at(-80) },
    { id: 'rt-nora-1', code: 'nora234', name: t('Studio window', 'Cửa kính studio'), to: '/s/', for: 'window', partner: 'pt-nora', taps: taps([7, 9], [3, 15]), by: 'iris', at: at(-9) },
    { id: 'rt-sara-1', code: 'sara912', name: t('Profile page', 'Trang cá nhân'), to: '/s/', for: 'post', partner: 'pt-sara', taps: taps([88, 19]), by: 'iris', at: at(-120) },
  ]

  const SOLD = { film: t('Product film, one day', 'Phim sản phẩm, một ngày'), live: t('Live evening with a host', 'Buổi trực tiếp có người dẫn'), studio: t('Studio, half a day', 'Phòng quay, nửa ngày'), photo: t('Photo day', 'Một ngày chụp ảnh'), launch: t('Launch evening', 'Buổi ra mắt') }
  /** Who bought what, so many days ago, and whose customer it is. By a code somebody said, the sender is not written down. */
  const sales: { by: string; who: string; ago: number; price: number; what: keyof typeof SOLD; code?: string; back?: number; open?: true }[] = [
    { by: 'pt-mei', who: 'cu-2', ago: 118, price: 160_000, what: 'launch' }, { by: 'pt-mei', who: 'cu-6', ago: 96, price: 90_000, what: 'photo' }, { by: 'pt-mei', who: 'cu-7', ago: 74, price: 120_000, what: 'film' }, { by: 'pt-mei', who: 'cu-2', ago: 64, price: 75_000, what: 'studio' },
    { by: 'pt-mei', who: 'cu-8', ago: 47, price: 140_000, what: 'live' }, { by: 'pt-mei', who: 'cu-3', ago: 38, price: 120_000, what: 'film', code: 'MEI15' }, { by: 'pt-mei', who: 'cu-9', ago: 19, price: 95_000, what: 'photo' }, { by: 'pt-mei', who: 'cu-6', ago: 9, price: 160_000, what: 'launch' }, { by: 'pt-mei', who: 'cu-10', ago: 4, price: 60_000, what: 'studio' }, { by: 'pt-mei', who: 'cu-11', ago: 2, price: 88_000, what: 'photo', open: true },
    { by: 'pt-devon', who: 'cu-1', ago: 82, price: 80_000, what: 'photo' }, { by: 'pt-devon', who: 'cu-5', ago: 66, price: 50_000, what: 'studio' }, { by: 'pt-devon', who: 'cu-12', ago: 44, price: 110_000, what: 'live' }, { by: 'pt-devon', who: 'cu-1', ago: 36, price: 64_000, what: 'studio' }, { by: 'pt-devon', who: 'cu-13', ago: 16, price: 72_000, what: 'photo' }, { by: 'pt-devon', who: 'cu-5', ago: 6, price: 45_000, what: 'studio' },
    { by: 'pt-leo', who: 'cu-4', ago: 75, price: 100_000, what: 'live', back: 20 }, { by: 'pt-leo', who: 'cu-14', ago: 12, price: 42_000, what: 'studio' },
    { by: 'pt-nora', who: 'cu-15', ago: 3, price: 36_000, what: 'studio' },
    { by: 'pt-sara', who: 'cu-16', ago: 88, price: 52_000, what: 'photo' },
  ]
  /** Sold by somebody's own word to us; everybody else came over a link, or said a code. */
  const TOLD = new Set(['cu-6', 'cu-12', 'cu-14'])
  const over = (by: string, ago: number) => { const own = routes.filter((one) => one.partner === by && one.at <= at(-ago)); return own[ago % own.length]!.id }
  const RATE: Record<string, number> = { 'pt-mei': 1500, 'pt-devon': 1200, 'pt-leo': 1000, 'pt-nora': 1000, 'pt-sara': 1000 }
  const inTurn = [...sales].sort((a, z) => z.ago - a.ago).map((one, n) => ({ ...one, id: `po-${n + 1}`, number: String(7401 + n) }))
  const order: Order[] = inTurn.map(({ id, number, by, who, ago, price, what, code, back, open }): Order => ({
    id, number, row: who, who: nameOf.get(who)!, currency, state: open ? 'confirmed' : 'over', lines: [{ id: `${id}-l1`, words: SOLD[what], count: 1, price, tax: '0' }],
    steps: [{ id: `${id}-s1`, to: 'confirmed', by: 'iris', at: at(-ago) }, ...(open ? [] : [{ id: `${id}-s2`, to: 'over' as const, by: 'iris', at: at(-ago + 1) }])],
    ...(code ? { partnerCode: code } : TOLD.has(who) ? {} : { came: { first: { at: at(-ago) - 3_600_000, route: over(by, ago) } } }), ...(back ? { back: [{ id: `${id}-b`, by: 'iris', at: at(-back), why: t('The event was called off', 'Sự kiện bị huỷ'), lines: [{ line: `${id}-l1`, count: 1 }] }] } : {}), by: 'iris', at: at(-ago),
  }))
  const payment: Payment[] = inTurn.flatMap(({ id, ago, price, back, open }): Payment[] => (open ? [] : [
    { id: `${id}-in`, order: id, dir: 'in', way: 'transfer', for: 'rest', amount: price, currency, on: on(-ago + 2), by: 'iris', at: at(-ago + 2) },
    ...(back ? [{ id: `${id}-out`, order: id, dir: 'back' as const, way: 'transfer' as const, for: 'rest' as const, amount: price, currency, on: on(-back), by: 'iris', at: at(-back) }] : []),
  ]))
  // Each of the last pay days paid what was free by then.
  const paid = new Set<string>()
  const bill: Bill[] = [87, 57, 27].flatMap((ago) => Object.keys(RATE).flatMap((who): Bill[] => {
    const some = inTurn.filter((one) => one.by === who && !one.open && one.ago - 2 - HOLD >= ago && !paid.has(one.id)); if (!some.length) return []
    for (const one of some) paid.add(one.id)
    const month = on(-ago).slice(0, 7), id = `pb-${who}-${ago}`
    return [{ id, way: 'out', number: `PAY-${month.replace('-', '')}-${Object.keys(RATE).indexOf(who) + 1}`, who: nameOf.get(who)!, row: who, shares: true, lines: [{ id: `${id}-l`, words: t('Partner share', 'Phần chia đối tác'), count: 1, price: some.reduce((n, one) => n + (one.price * RATE[who]!) / 10_000, 0) }], tax: '0', currency, sent: on(-ago), due: on(-ago), state: 'paid', paid: on(-ago), by: 'iris', at: at(-ago) }]
  }))

  const senders = customers.flatMap(([id]): Buyer[] => { const first = inTurn.find((one) => one.who === id); return !first || !TOLD.has(id) ? [] : [{ id, code: `C${id.replace('-', '').toUpperCase()}`, by: 'iris', at: at(-first.ago - 1), sent: [{ id: `sd-${id}`, row: first.by, by: 'iris', at: at(-first.ago - 1) }] }] })
  const buyer: Buyer[] = [
    { id: 'pt-mei', code: 'PMEI', page: true, by: 'iris', at: at(-160), partner: { bps: 1500, state: 'active', level: 'lead', code: 'MEI15', route: 'rt-mei-1', firstAt: at(-160), tax: { id: 'GB-TAX-3309', at: at(-140), verified: { by: 'iris', at: at(-139) } }, course: { read: {}, picks: {}, done: at(-120) }, board: { on: true, alias: 'Mei T.' }, payout: { how: 'bank', holder: 'Mei Tran', bank: 'River Bank', account: '****8820', at: at(-140) } } },
    { id: 'pt-devon', code: 'PDEVON', page: true, by: 'iris', at: at(-95), partner: { bps: 1200, state: 'active', level: 'steady', code: 'DEVON12', route: 'rt-devon-1', firstAt: at(-95), tax: { id: 'GB-TAX-2201', at: at(-80), verified: { by: 'iris', at: at(-79) } }, board: { on: true }, payout: { how: 'bank', holder: 'Devon Blake', bank: 'North Bank', account: '****4419', at: at(-80), pending: { how: 'bank', holder: 'Devon Blake', bank: 'Harbour Bank', account: '****7302', at: at(-1) } } } },
    { id: 'pt-leo', code: 'PLEO', page: true, by: 'iris', at: at(-80), partner: { bps: 1000, state: 'active', level: 'seed', code: 'LEO10', route: 'rt-leo-1', firstAt: at(-80), board: { on: true }, tax: { id: 'GB-TAX-4405', at: at(-70), verified: { by: 'iris', at: at(-69) } }, payout: { how: 'bank', holder: 'Leo Gomez', bank: 'North Bank', account: '****1186', at: at(-70) } } },
    { id: 'pt-nora', code: 'PNORA', page: true, by: 'iris', at: at(-9), partner: { bps: 1000, state: 'active', level: 'seed', code: 'NORA10', route: 'rt-nora-1', firstAt: at(-9), notices: [{ id: 'nt-1', kind: 'joined', at: at(-9), text: t('Welcome. Your code is NORA10.', 'Chào mừng bạn. Mã của bạn là NORA10.') }] } },
    { id: 'pt-sara', code: 'PSARA', page: true, by: 'iris', at: at(-120), partner: { bps: 1000, state: 'paused', stateBefore: [{ state: 'active', until: at(-40) }], level: 'seed', code: 'SARA10', route: 'rt-sara-1', firstAt: at(-120), tax: { id: 'GB-TAX-5120', at: at(-90), verified: { by: 'iris', at: at(-89) } } } },
    { id: 'pt-owen', code: 'POWEN', by: 'iris', at: at(-2), partner: { bps: 1000, state: 'asked', asked: { at: at(-2), email: 'owen@partner.example', why: t('I run a rehearsal room with 40 regulars. Most of them film their own sets and ask me who could do it better.', 'Tôi quản lý phòng tập có 40 khách quen. Nhiều người tự quay và hay hỏi tôi ai làm tốt hơn.') } } },
    { id: 'pt-hannah', code: 'PHANNAH', by: 'iris', at: at(-1), partner: { bps: 1000, state: 'asked', asked: { at: at(-1), phone: phone(207), why: t('I write a weekly letter for people who sell at markets.', 'Tôi viết bản tin hằng tuần cho những người bán ở chợ phiên.') } } },
    ...senders,
  ]

  const known: Known[] = [
    { id: 'kn-1', partner: 'pt-devon', lead: 'ld-1', name: 'Gabe Ortiz', contact: phone(401), need: t('A crew for a summer launch', 'Ê-kíp ra mắt mùa hè'), knows: true, step: 'received', until: at(48), steps: [{ to: 'received', by: 'iris', at: at(-12) }], by: 'iris', at: at(-12) },
    { id: 'kn-2', partner: 'pt-mei', lead: 'ld-2', name: 'Lina Cho', contact: 'lina@lead.example', need: t('Two live hosts', 'Hai người dẫn trực tiếp'), knows: true, step: 'talking', until: at(35), steps: [{ to: 'received', by: 'iris', at: at(-25) }, { to: 'talking', by: 'iris', at: at(-10) }], by: 'iris', at: at(-25) },
    { id: 'kn-3', partner: 'pt-devon', lead: 'ld-3', name: 'Sam Patel', contact: phone(403), need: t('A day in a podcast studio', 'Thuê phòng thu podcast một ngày'), knows: false, textOnly: true, step: 'received', until: at(55), steps: [{ to: 'received', by: 'iris', at: at(-5) }], by: 'iris', at: at(-5) },
  ]
  const query: ShareQuery[] = [
    { id: 'qr-1', partner: 'pt-mei', order: inTurn.find((one) => one.code)!.id, why: t('She paid extra to have it in three days. Is that counted?', 'Khách trả thêm để lấy trong ba ngày. Phần đó đã tính chưa?'), state: 'open', due: dayKey(at(4, 12)), by: 'iris', at: at(-1) },
  ]
  const kit: KitPiece[] = [
    { id: 'kt-1', title: t('A first word', 'Lời mở đầu'), moment: 'before', kind: 'text', body: t('You said you want to film your next launch. These people did ours and it was easy: {link}. Say {code} and they know I sent you. {disclosure}', 'Bạn nói muốn quay buổi ra mắt tới. Bên này làm cho mình rất gọn: {link}. Đọc mã {code} là họ biết mình giới thiệu. {disclosure}'), until: on(120), order: 1, by: 'iris', at: at(-30) },
    { id: 'kt-5', title: t('To somebody who sells online', 'Gửi người bán hàng trên mạng'), moment: 'before', kind: 'text', body: t('One live evening with a good host sold more for us than a month of posts. Have a look: {link}. My code is {code}. {disclosure}', 'Một buổi trực tiếp có người dẫn tốt bán được hơn cả tháng đăng bài. Bạn xem thử: {link}. Mã của mình là {code}. {disclosure}'), until: on(120), order: 2, by: 'iris', at: at(-12) },
    { id: 'kt-2', title: t('A post of your own', 'Bài đăng của bạn'), moment: 'at', kind: 'post', body: t('Behind the scenes of our last launch with Paper Moon. If you plan one, use {code} at {link}. {disclosure}', 'Hậu trường buổi ra mắt vừa rồi cùng Paper Moon. Nếu bạn cũng định làm, dùng mã {code} tại {link}. {disclosure}'), until: on(90), order: 2, by: 'iris', at: at(-25) },
    { id: 'kt-3', title: t('After you talked', 'Sau khi nói chuyện'), moment: 'after', kind: 'paper', body: t('Here is the link I promised: {link}. Say {code} and you get 5% off the first booking. {disclosure}', 'Gửi bạn đường dẫn như đã hẹn: {link}. Đọc mã {code} để được giảm 5% lần đầu. {disclosure}'), until: on(90), order: 3, by: 'iris', at: at(-20) },
    { id: 'kt-4', title: t('When it costs too much', 'Khi khách thấy đắt'), moment: 'price', kind: 'objections', body: t('Start with half a day in the studio and see. With {code} it is 5% less: {link}. {disclosure}', 'Bắt đầu bằng nửa ngày ở phòng quay rồi xem sao. Có mã {code} thì bớt 5%: {link}. {disclosure}'), until: on(60), order: 4, by: 'iris', at: at(-15) },
  ]
  /** What each of them put their name to when they began, with what they get of a sale in it. */
  const accord: Accord[] = ([['pt-mei', 160], ['pt-devon', 95], ['pt-leo', 80], ['pt-nora', 9], ['pt-sara', 120]] as const).map(([id, ago], n) => {
    const base: Accord = { id: `ac-${id}`, number: `A-${210 + n}`, row: id, who: nameOf.get(id)!, share: RATE[id]!, currency, from: on(-ago), until: on(365 - ago), state: 'signed', by: 'iris', at: at(-ago) }, seal = sealOf(base)
    return { ...base, yes: { by: 'iris', at: at(-ago), seal }, signed: { name: nameOf.get(id)!, at: at(-ago) + 7_200_000, from: '198.51.100.7', seal } }
  })
  return { accord, house: [updatedHouse], table: [custTable], row: rows, route: routes, buyer, order, payment, bill, known, query, kit }
}

type Agency = import('./open.ts').Agency
