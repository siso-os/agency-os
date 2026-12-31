// origin: siso build. Who the made-up agency works for, its account at the bank, and what is done for each client: the sales somebody claims, our share of
// what they sold, their drive, their posts and their room. One file and one set: every client is one of the roster (talent.ts), every person one of the
// agency, and every sum also stands where it is paid (pay.ts, Money). Nothing here exists. parts.ts says in which order it is laid.
import type { Bill, Held, Kept, Kinds, Message, Payment, Room, Row, Table } from '../../base/model.ts'
import { pick } from '../../bare.ts'
import { dayAfter } from '../../calendar/times.ts'
import { pathOf } from '../../client-drive/names.ts'
import { minor } from '../../money/sums.ts'
import { billFor, madeInvoice } from '../../revshare/index.ts'
import { filled } from '../../room-automations/filled.ts'
import type { Agency } from './open.ts'

type Account = Kinds['account']
type Entry = Kinds['entry']
type Habit = Kinds['habit']
type Statement = Kinds['statement']
type Claim = Kinds['saleclaim']
type Rate = Kinds['fxrate']
type Sale = Kinds['sharesale']
type Invoice = Kinds['shareinvoice']
type Item = Kinds['driveitem']
type Mark = Kinds['drivemark']
type Watched = Kinds['viewaccount']
type Snap = Kinds['viewsnap']
type Post = Kinds['clientpost']
type Target = Kinds['posttarget']
type RoomOf = Kinds['clientroom']
type Rule = Kinds['roomrule']
type Run = Kinds['roomrun']

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** Who the agency works for: the roster, as customer rows, so every page that keeps something for one client can pick them. */
export const CLIENTS: [id: string, name: string, mail: string, keeper: string, state: string, due: number][] = [
  ['cl-juno', 'Juno Ash', 'juno', 'oscar', 'active', 6],
  ['cl-vela', 'Vela Noor', 'vela', 'oscar', 'active', 9],
  ['cl-kit', 'Kit Marlow', 'kit', 'grace', 'active', 3],
  ['cl-theo', 'Theo Lark', 'theo', 'grace', 'new', 1],
]

export const clientworkOf = ({ t, at, on, now, currency }: Agency): Held => {
  const coins = (n: number) => (['VND', 'JPY', 'KRW'].includes(currency) ? n * 25_000 : n * 100)
  /** A moment that has passed, `days` back. */
  const ago = (days: number, hour = 10) => Math.min(at(-days, hour), now - HOUR / 4)

  const clients: Table = {
    id: 'clients', name: t('Clients', 'Khách hàng'), one: t('Client', 'Khách hàng'), icon: 'Users:info', order: 2, by: 'iris', at: ago(90),
    fields: [
      { id: 'name', name: t('Client', 'Khách hàng'), type: 'text' },
      { id: 'inbox', name: t('Shared inbox', 'Hộp thư chung'), type: 'email' },
      { id: 'state', name: t('Status', 'Trạng thái'), type: 'choice', options: pick(['new', t('Onboarding', 'Tiếp nhận'), 'warn'], ['active', t('Active', 'Đang làm việc'), 'ok'], ['paused', t('Paused', 'Tạm dừng'), 'neutral']) },
      { id: 'who', name: t('Owner', 'Phụ trách'), type: 'person' },
      { id: 'due', name: t('Due', 'Hạn'), type: 'date', due: true },
    ],
    views: [{ id: 'all', name: t('All', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] }],
  }
  const row: Row[] = CLIENTS.map(([id, stage, mail, keeper, state, due], n) => ({ id, table: clients.id, order: n + 1, by: 'iris', at: ago(60), made: ago(60), values: { name: stage, inbox: `${mail}@papermoon.example`, state, who: [keeper], due: on(due) } }))

  // The agency's account at the bank: what came in and went out lately, each line still waiting for somebody to say what it was.
  const banks: Account[] = [{ id: 'cw-bank', name: t('Agency account', 'Tài khoản công ty'), currency, by: 'bruno', at: ago(40) }]
  const lines: [days: number, n: number, words: string, who?: string][] = [[6, 4200, 'LARKFIELD SPRING FILM', 'Larkfield'], [5, -380, 'STUDIO LAMPS'], [3, 1250, 'HARBOUR RECORDING'], [2, -96, 'TRAIN FARES'], [1, 640, 'THEATRE SCHOOL']]
  const entry: Entry[] = lines.map(([days, n, words, who], i) => ({ id: `cw-bank-${i + 1}`, account: 'cw-bank', statement: 'cw-statement', n: i + 1, on: on(-days), cents: coins(n), words, ...(who ? { who } : {}), by: 'bruno', at: ago(0, 8) }))
  const statement: Statement[] = [{ id: 'cw-statement', account: 'cw-bank', name: 'agency-account.csv', format: 'csv', from: on(-6), until: on(-1), many: entry.length, twice: 0, by: 'bruno', at: ago(0, 8) }]
  const habit: Habit[] = [{ id: 'cw-habit', words: 'TRAIN FARES', way: 'out', heap: t('Travel', 'Đi lại'), by: 'bruno', at: ago(30) }]

  return { account: banks, statement, entry, habit, table: [clients], row }
}

// Sale claims: sales people made outside the app, each with a photo of its slip. Laid before the pay, which counts the agreed ones into the first month
// agreed after them: a claim is written down once, here, and whether it is paid is read off that month.

// The example's own files: small pictures, films and papers that lie beside this file. The app fetches one when somebody looks at it, never with its
// first page.
/** Where one lies. A server without an address of its own cannot say, and lists it without a preview. */
const laid = (type: string, size: number, sha: string, where: () => URL) => {
  try { return { type, size, sha, url: where().href } } catch { return { type, size, sha, url: undefined } }
}
/** What each is, its bytes and their SHA-256. */
export const SAMPLE_BLOBS = {
  'juno-day.webp': laid('image/webp', 26_288, 'ef0379d31be97436108b5b5eb192523a26103c38a7510cf16a9205cf51eeb601', () => new URL('./drive/juno-day.webp', import.meta.url)),
  'juno-warm-up.webm': laid('video/webm', 32_546, 'd7dfc2c01ca876c3f8a73edd52c204d5509699d9c65fc51bf400f71201fa289f', () => new URL('./drive/juno-warm-up.webm', import.meta.url)),
  'juno-guitar.webp': laid('image/webp', 50_726, '1e4186626d7e77e4162f8fc0250bf3975ecd353a1c29ba482d4e07df92afe45f', () => new URL('./drive/juno-guitar.webp', import.meta.url)),
  'juno-poster.webp': laid('image/webp', 46_010, '5147795a473d544435486dbd25d66fb97bebfb417d5d4d3ea40933d6824afd0d', () => new URL('./drive/juno-poster.webp', import.meta.url)),
  'juno-portrait.webp': laid('image/webp', 29_430, '9fb329ba563df5b4194fe9ab8f13632a207c07f2072f927c09301c73378f2230', () => new URL('./drive/juno-portrait.webp', import.meta.url)),
  'juno-full.webp': laid('image/webp', 14_614, '0cf8bee0949cb0c994e5187fd1ab4a9f01fecb70bb92445300092c8b66636c9c', () => new URL('./drive/juno-full.webp', import.meta.url)),
  'juno-close.webp': laid('image/webp', 34_886, '59e97756d342f8c6e126cf736a0f218bea2a13de427ef7f3eedb8282b5d0026c', () => new URL('./drive/juno-close.webp', import.meta.url)),
  'juno-brief.pdf': laid('application/pdf', 125_153, '6a662477f59f82018f12a035baec14e15346e3f34ef9188befe8e9131f7634e6', () => new URL('./drive/juno-brief.pdf', import.meta.url)),
  'juno-agreement.pdf': laid('application/pdf', 44_668, '1edafc8e9ef7f9774c02afaba3d20e8625adecae22ef182b7338258c3c3adb36', () => new URL('./drive/juno-agreement.pdf', import.meta.url)),
  'vela-trailer.webm': laid('video/webm', 17_721, '7a6add9b130a8e59acf3a1d1e18b915ffb6bfa095fdbbd4176d921d01e48374b', () => new URL('./drive/vela-trailer.webm', import.meta.url)),
  'vela-portrait.webp': laid('image/webp', 26_870, '5f11b9bebde757e478443ae033d93015aa04aa5e56189d5dc3bf93b50596db2d', () => new URL('./drive/vela-portrait.webp', import.meta.url)),
  'kit-portrait.webp': laid('image/webp', 13_746, 'd6b7dfb1f879602d9f0d3c3fe25a60af083bdfef695a374509fa9ca5ae51494b', () => new URL('./drive/kit-portrait.webp', import.meta.url)),
  'kit-lights.webm': laid('video/webm', 20_002, '02ab902cfdf5af6c8e8a1cf54a3382d0ecc43164280722824ad4f56721ba2575', () => new URL('./drive/kit-lights.webm', import.meta.url)),
  'theo-portrait.webp': laid('image/webp', 30_730, '66416ab02346cf8b0828c794803e4ba3fa57cb2ef375a8f9ab9d454963218701', () => new URL('./drive/theo-portrait.webp', import.meta.url)),
  // The slip of each sale claim: a photo, as the rules ask, with the number the claim names and no word of a language or sum of a currency on it.
  'slip-box-2041.webp': laid('image/webp', 5_004, 'cb7806e9098ea63505f456c80807430b2eecd58eb2d726b6405fe74dcb377958', () => new URL('./drive/slip-box-2041.webp', import.meta.url)),
  'slip-stall-188.webp': laid('image/webp', 5_632, '312f9fb8ff7413bad323a8127632b71ccdd30d47f633d6aecb4383bd5bfecfa9', () => new URL('./drive/slip-stall-188.webp', import.meta.url)),
  'slip-tel-71.webp': laid('image/webp', 4_804, 'a6e27e991ced08da3b3f58a20e916025d1ee6d9e164d0b862fb9779007049b5d', () => new URL('./drive/slip-tel-71.webp', import.meta.url)),
  'slip-tel-77.webp': laid('image/webp', 4_628, '8c2d974bee8f0d25d5cb58f7cd26c60f64c8263e862fa0fd6d9f58a7bcc787c8', () => new URL('./drive/slip-tel-77.webp', import.meta.url)),
  'slip-box-2017.webp': laid('image/webp', 5_014, 'e15fde3f9ce39fd270d18b87b62b7d9c2375a502b462748bb0b92452873f6deb', () => new URL('./drive/slip-box-2017.webp', import.meta.url)),
  'slip-box-1993.webp': laid('image/webp', 5_154, 'a36d9252453d0cd780901cc4a10feb8c07097e340b9ac1d069fb9a8ac6ce6857', () => new URL('./drive/slip-box-1993.webp', import.meta.url)),
  'slip-web-5520.webp': laid('image/webp', 6_894, 'b2040bfa3ee0288ac1d8345c944e505dfbaaa44937796ff21d86e6465d3280a0', () => new URL('./drive/slip-web-5520.webp', import.meta.url)),
  'slip-stall-164.webp': laid('image/webp', 5_958, 'e40e4a6b4f4536451fecb47522f705318567396fa1697a6a55ebd33575033643', () => new URL('./drive/slip-stall-164.webp', import.meta.url)),
  'slip-web-5387.webp': laid('image/webp', 6_168, '7b51ac172b230638b63ae6905267d5724e380f81c24e1f9cc149e6b1ba8e83b3', () => new URL('./drive/slip-web-5387.webp', import.meta.url)),
}

export const claimsOf = ({ t, at, on, now, currency }: Agency): Held => {
  const coins = (n: number) => (['VND', 'JPY', 'KRW'].includes(currency) ? n * 25_000 : n * 100)
  const ago = (days: number, hour = 10) => Math.min(at(-days, hour), now - HOUR / 4)
  const file: Kept[] = [], saleclaim: Claim[] = []
  const claim = (id: string, by: string, channel: string, ref: string, pounds: number, days: number, words: string, more: Partial<Claim> = {}) => {
    const sent = ago(days, 11), sold = ago(days + 1, 15), amount = coins(pounds)
    // It hangs on the claim, so it is not one more file in the agency's folders.
    const { url, ...slip } = SAMPLE_BLOBS[`slip-${ref.toLowerCase()}.webp` as keyof typeof SAMPLE_BLOBS], proof: Kept = { id: `cw-proof-${id}`, name: `${ref}.webp`, folder: null, type: slip.type, size: slip.size, by, at: sent, of: `saleclaim/cw-claim-${id}`, ...(url ? { url } : {}) }
    file.push(proof)
    saleclaim.push({ id: `cw-claim-${id}`, channel, ref, soldAt: sold, amount, currency, words, proofs: [{ file: proof.id, name: proof.name, type: proof.type, size: proof.size, sha: slip.sha }], state: 'submitted', changed: sent, by, at: sent, ...more })
  }
  const yes = (by: string, days: number, note?: string): Partial<Claim> => ({ state: 'approved', changed: ago(days), yes: { by, at: ago(days), ...(note ? { note } : {}) } })
  // The last day of the month before this one, and of the one before that: the days the pay went out. Agreed four days before, so it went out with it.
  const today = Number(on(0).slice(8, 10)), before = today + Number(on(-today).slice(8, 10))
  const door = t('Ticket desk', 'Quầy vé'), stall = t('Partner stall', 'Gian đối tác'), phone = t('Phone order', 'Đặt qua điện thoại'), web = t('Online shop', 'Cửa hàng trực tuyến')

  claim('1', 'kofi', door, 'BOX-2041', 240, 0, t('Six seats, spring evening', 'Sáu vé, đêm diễn mùa xuân'))
  claim('2', 'nils', stall, 'STALL-188', 96, 1, t('Signed prints, Vela Noor', 'Ảnh có chữ ký, Vela Noor'))
  // Nobody has said a word about this one for nine days.
  claim('6', 'mina', phone, 'TEL-71', 150, 9, t('Table of ten, Theo Lark', 'Bàn mười người, Theo Lark'))
  claim('3', 'june', phone, 'TEL-77', 420, 4, t('Private set, Kit Marlow', 'Diễn riêng, Kit Marlow'), yes('mateo', 3, t('Matches the booking. Goes with this month’s pay.', 'Khớp với lịch đặt. Trả cùng kỳ lương này.')))
  claim('7', 'elsa', door, 'BOX-2017', 135, 6, t('Three seats, balcony', 'Ba vé ban công'), yes('mateo', 5))
  claim('4', 'amina', door, 'BOX-1993', 60, 6, t('Two seats, winter showcase', 'Hai vé, đêm diễn mùa đông'), { state: 'rejected', changed: ago(5), no: { by: 'dara', at: ago(5), why: t('The receipt shows another date. Send the right one.', 'Biên nhận ghi ngày khác. Hãy gửi đúng biên nhận.') } })
  claim('5', 'leila', web, 'WEB-5520', 180, today + 9, t('Cookery bundle, Theo Lark', 'Gói nấu ăn, Theo Lark'), yes('clara', today + 4))
  claim('8', 'kofi', stall, 'STALL-164', 88, today + 15, t('Programmes and badges', 'Sách và huy hiệu'), yes('mateo', today + 4))
  claim('9', 'grace', web, 'WEB-5387', 210, before + 11, t('Skating class, four places', 'Lớp patin, bốn suất'), yes('oscar', before + 4))
  return { saleclaim, file }
}

// Revenue share: what the clients sold, the rate of the day, and our share of it. Every invoice is worked out by the app's own rules, and the same sum
// stands in Money under the number it was sent with. Laid before the pay, so the month it is counted in knows of it.
const BPS = 2000
export const shareOf = ({ t, at, on, now, currency, held }: Agency): Held => {
  const coins = (n: number) => (['VND', 'JPY', 'KRW'].includes(currency) ? n * 25_000 : n * 100)
  const ago = (days: number, hour = 10) => Math.min(at(-days, hour), now - HOUR / 4)
  // A rate may be a day old at most: Juno's is fresh, so theirs is worked out; Vela's is three days old, so the page refuses it.
  const first = currency === 'USD' ? 'EUR' : 'USD', second = currency === 'EUR' ? 'GBP' : currency === 'USD' ? 'GBP' : 'EUR'
  const perDollar: Record<string, number> = { USD: 1, GBP: 0.79, EUR: 0.92, VND: 25_400, JPY: 148, KRW: 1_380, AUD: 1.52, SGD: 1.34, THB: 35 }
  const rate = (id: string, from: string, asOf: number): Rate => ({ id, from, into: currency, rate: ((perDollar[currency] ?? 1.1) / (perDollar[from] ?? 1)).toFixed(4), asOf, source: t('Made-up sample rate', 'Tỷ giá mẫu tự đặt'), by: 'bruno', at: asOf })
  const fxrate = [rate('cw-fx-old', first, ago(31, 9)), rate('cw-fx-old-2', second, ago(31, 9)), rate('cw-fx-stale', second, ago(3, 9)), rate('cw-fx-today', first, now - 2 * HOUR)]

  const sale = (id: string, client: string, when: number, money: string, net: number, words: string, more: Partial<Sale> = {}): Sale => ({ id: `cw-sale-${id}`, client, on: when, currency: money, net, words, state: 'settled', by: 'bruno', at: Math.min(when + HOUR, now - HOUR / 4), ...more })
  const sharesale: Sale[] = [
    sale('7', 'cl-juno', ago(51), first, 190_000, t('Streaming of the first single', 'Lượt nghe đĩa đơn đầu tiên')),
    sale('8', 'cl-juno', ago(40), first, 62_000, t('Songbook, first print', 'Tập bài hát, in lần đầu')),
    sale('9', 'cl-vela', ago(45), second, 280_000, t('Audio book, first half', 'Sách nói, nửa đầu')),
    sale('10', 'cl-kit', ago(47), currency, coins(1600), t('Skating class, four evenings', 'Lớp trượt patin, bốn buổi tối')),
    sale('11', 'cl-kit', ago(36), currency, coins(750), t('Licence for a dance number', 'Bản quyền một tiết mục múa')),
    sale('1', 'cl-juno', ago(21), first, 125_000, t('Streaming of the harbour recording', 'Lượt nghe bản thu bến cảng')),
    sale('2', 'cl-juno', ago(2), first, 340_000, t('Spring brand fee', 'Phí nhãn hàng mùa xuân')),
    sale('3', 'cl-juno', ago(1), first, 88_000, t('Ticket share, spring evening', 'Phần vé đêm diễn mùa xuân')),
    sale('4', 'cl-juno', ago(1, 16), first, 45_000, t('Merchandise, still to clear', 'Đồ lưu niệm, chờ về tiền'), { state: 'pending' }),
    sale('5', 'cl-vela', ago(5), second, 210_000, t('Fee for the short film', 'Cát-xê phim ngắn')),
    sale('6', 'cl-vela', ago(2, 14), second, 64_000, t('Workshop for a theatre school', 'Lớp ngắn cho trường sân khấu')),
    sale('12', 'cl-kit', ago(8), currency, coins(240), t('Afternoon workshop, called off', 'Lớp buổi chiều, đã huỷ'), { state: 'refunded' }),
    // A claim somebody agreed to counts here too: the sale was Kit's.
    ...(held.saleclaim ?? []).filter((one) => one.id === 'cw-claim-3').map((one) => sale('13', 'cl-kit', one.soldAt, one.currency, one.amount, one.words, { claim: one.id })),
  ]

  const had = (held.bill ?? []) as Bill[], bill: Bill[] = [], payment: Payment[] = [], shareinvoice: Invoice[] = [], file: Kept[] = []
  const billed = (client: string, who: string, from: number, until: number, sent: number, paid?: number) => {
    const n = shareinvoice.length + 1, id = `cw-inv-${n}`, when = sent ? ago(sent, 12) : Math.max(at(0, 0), now - HOUR), day = on(-sent)
    const one = madeInvoice(sharesale, fxrate.filter((each) => each.asOf <= when), { id, client, from: at(-from, 0), until: at(-until, 0), currency, bps: BPS, by: 'bruno', at: when })
    shareinvoice.push(paid === undefined ? one : { ...one, state: 'paid', closed: { by: 'bruno', at: ago(paid) } })
    const its = billFor(one, who, t(`Our share, ${BPS / 100}% of what was sold`, `Phần của chúng tôi, ${BPS / 100}% doanh số`), [...had, ...bill], day, dayAfter(day, 14))
    if (paid === undefined) { bill.push(its); return }
    // What came for it, so Money has it among what came in and not only as a bill that is called paid, and the bank's word for it on both.
    const got = ago(paid), papers = [{ id: `${id}-paper`, how: 'file' as const, by: 'bruno', at: got }], lines = [who, `${t('Paid in', 'Đã nhận')} ${on(-paid)}`, its.number, minor(one.share, currency, true, true)]
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220"><rect width="320" height="220" fill="#faf8f5"/><rect x="16" y="16" width="288" height="188" fill="none" stroke="#d8d2c7" stroke-width="1.5"/>${lines.map((line, n) => `<text x="32" y="${58 + n * 38}" font-family="sans-serif" font-size="${n % 3 ? 14 : 19}" font-weight="${n % 3 ? 400 : 700}" fill="#2b2f36">${line}</text>`).join('')}</svg>`
    file.push({ id: `${id}-paper`, name: `${who}, ${on(-paid)}.svg`, folder: null, type: 'image/svg+xml', size: new TextEncoder().encode(svg).length, by: 'bruno', at: got, of: `payment/${id}-paid`, url: `data:image/svg+xml,${encodeURIComponent(svg)}` })
    bill.push({ ...its, state: 'paid', paid: on(-paid), papers })
    payment.push({ id: `${id}-paid`, dir: 'in', way: 'transfer', for: 'rest', amount: one.share, currency, bill: its.id, papers, by: 'bruno', at: got })
  }
  billed('cl-juno', 'Juno Ash', 62, 32, 31, 16)
  billed('cl-vela', 'Vela Noor', 62, 32, 31, 20)
  // Sent a month ago with two weeks to pay, and nothing came.
  billed('cl-kit', 'Kit Marlow', 62, 32, 31)
  billed('cl-juno', 'Juno Ash', 32, 0, 0)
  return { fxrate, sharesale, shareinvoice, bill, payment, file }
}

// Client drive: what each client was sent, and who has looked at it.
export const driveOf = ({ t, at, now }: Agency): Held => {
  const ago = (days: number, hour = 10) => Math.min(at(-days, hour), now - HOUR / 4)
  const file: Kept[] = [], driveitem: Item[] = []
  const photos = t('Photos', 'Ảnh'), films = t('Films', 'Phim'), posters = t('Posters', 'Áp phích'), papers = t('Papers', 'Giấy tờ')
  /** `seen`: who looked at it, the day after. `why`: it was put away then, and for this. */
  const put = (id: string, client: string, folder: string, name: string, from: keyof typeof SAMPLE_BLOBS, by: string, days: number, hour: number, seen?: string, why?: string) => {
    const { type, size, sha, url } = SAMPLE_BLOBS[from], when = ago(days, hour), looked = seen ? ago(Math.max(0, days - 1), 17) : 0, called = `${name}.${from.split('.').at(-1)}`
    // The kept file has the id of the drive's own row and hangs on the client, so nobody opens it who may not see them.
    file.push({ id: `cw-file-${id}`, name: called, folder: null, type, size, by, at: when, of: `row/${client}`, ...(url ? { url } : {}) })
    driveitem.push({
      id: `cw-file-${id}`, client, path: pathOf(folder, called), type, size, sha, state: why ? 'archived' : seen ? 'reviewed' : 'new',
      changed: looked || when, seen: seen ? [{ by: seen, at: looked }] : [], ...(why ? { away: { by: seen!, at: looked, why } } : {}), by, at: when,
    })
  }
  put('juno-day', 'cl-juno', photos, t('Recording day', 'Ngày thu âm'), 'juno-day.webp', 'hugo', 0, 9)
  put('juno-warm-up', 'cl-juno', films, t('Warm-up, second cut', 'Khởi động, bản dựng hai'), 'juno-warm-up.webm', 'hugo', 0, 8)
  // Came a week ago, and nobody has looked at it.
  put('juno-guitar', 'cl-juno', photos, t('Guitar for the cover', 'Đàn cho ảnh bìa'), 'juno-guitar.webp', 'leila', 7, 9)
  put('juno-poster', 'cl-juno', posters, t('Winter showcase', 'Đêm diễn mùa đông'), 'juno-poster.webp', 'leila', 4, 15, 'oscar')
  put('juno-portrait', 'cl-juno', photos, t('Portrait', 'Chân dung'), 'juno-portrait.webp', 'leila', 12, 11, 'oscar')
  put('juno-full', 'cl-juno', photos, t('Full length', 'Toàn thân'), 'juno-full.webp', 'leila', 12, 12, 'oscar')
  put('juno-brief', 'cl-juno', papers, t('Brief, spring evening', 'Yêu cầu, đêm diễn mùa xuân'), 'juno-brief.pdf', 'clara', 10, 14, 'oscar')
  put('juno-agreement', 'cl-juno', papers, t('Artist agreement, signed', 'Hợp đồng nghệ sĩ, đã ký'), 'juno-agreement.pdf', 'bruno', 38, 14, 'oscar')
  put('juno-close', 'cl-juno', photos, t('Portrait, too close', 'Chân dung, quá gần'), 'juno-close.webp', 'leila', 12, 13, 'oscar', t('Cut too tight for the cover. The first one is the one we use.', 'Cắt quá sát cho ảnh bìa. Dùng tấm đầu tiên.'))
  put('vela-trailer', 'cl-vela', films, t('Tonight, trailer', 'Tối nay, giới thiệu'), 'vela-trailer.webm', 'hugo', 1, 14)
  put('vela-portrait', 'cl-vela', photos, t('Portrait', 'Chân dung'), 'vela-portrait.webp', 'leila', 20, 11, 'oscar')
  put('kit-portrait', 'cl-kit', photos, t('Portrait, second choice', 'Chân dung, phương án hai'), 'kit-portrait.webp', 'leila', 2, 13)
  put('kit-lights', 'cl-kit', films, t('Lights for the skating number', 'Ánh sáng cho tiết mục trượt patin'), 'kit-lights.webm', 'elsa', 5, 10, 'grace')
  put('theo-portrait', 'cl-theo', photos, t('Portrait', 'Chân dung'), 'theo-portrait.webp', 'leila', 3, 13)

  const drivemark: Mark[] = ['iris', 'oscar'].flatMap((who) => ['cl-juno', 'cl-vela'].map((client) => ({ id: `${client}~${who}`, client, who, upTo: ago(1, 18), at: ago(1, 18) })))
  return { file, driveitem, drivemark }
}

// Post views and Post targets: how many were agreed for the month, which are out, and what stands under each. One list of posts makes both pages: a post
// that is out carries the readings of its own views.
export const postsOf = ({ t, at, on, now, house }: Agency): Held => {
  const ago = (days: number, hour = 10) => Math.min(at(-days, hour), now - HOUR / 4)
  const account = (id: string, client: string, platform: Watched['platform'], handle: string): Watched => ({ id: `cw-acc-${id}`, client, platform, handle, status: 'connected', since: ago(80), changed: ago(80), by: 'leila', at: ago(80) })
  const viewaccount = [account('juno', 'cl-juno', 'instagram', 'junoash.example'), account('vela', 'cl-vela', 'tiktok', 'velanoor.example'), account('kit', 'cl-kit', 'youtube', 'kitmarlow.example'), account('theo', 'cl-theo', 'instagram', 'theolark.example')]

  const viewsnap: Snap[] = [], clientpost: Post[] = []
  /** Read when it went out, on the mornings after, and this morning (`until` days ago, where nobody has read it since). */
  const read = (acc: Watched, post: string, out: number, most: number, until: number) => {
    const last = ago(until, 8)
    let before = out
    for (const taken of [out + 20 * MINUTE, out + DAY, out + 3 * DAY, out + 7 * DAY, last]) {
      if (taken <= before || taken > Math.min(last, now)) continue
      before = taken
      // Half of all who will see it have seen it after two days.
      const views = Math.round(most * (1 - 0.5 ** ((taken - out) / (2 * DAY)))) + 40
      viewsnap.push({ id: `cw-snap-${post}-${viewsnap.length}`, client: acc.client, account: acc.id, post, link: `https://posts.example/${post}`, taken, published: out, views, likes: Math.round(views * 0.08), comments: Math.round(views * 0.011), shares: Math.round(views * 0.006), by: 'leila', at: taken })
    }
  }
  type Seen = { checked?: boolean; until?: number }
  const post = (acc: Watched, id: string, form: Post['form'], words: string, state: Post['state'], when: number, most = 0, { checked = state === 'published', until = 0 }: Seen = {}) => {
    clientpost.push({
      id: `cw-post-${id}`, client: acc.client, account: acc.id, form, words, state, ...(state === 'published' ? { post: id, link: `https://posts.example/${id}`, on: when } : state === 'scheduled' ? { on: when } : {}),
      ...(checked ? { checked: { by: 'clara', at: Math.min(when + HOUR / 4, now) } } : {}), by: 'leila', at: Math.min(when, now) - HOUR,
    })
    if (state === 'published' && most) read(acc, id, when, most, until)
  }

  // Spread from the first of the month to now, so they are all of this month whatever today is.
  const today = Number(on(0).slice(8, 10)), begun = at(1 - today, 0), soFar = (n: number, of: number) => Math.round(begun + ((now - begun) * n) / (of + 0.2))
  const [juno, vela, kit, theo] = viewaccount as [Watched, Watched, Watched, Watched]
  const old = (days: number) => at(-today - days, 11)

  // Two of last month that are still being watched, so a new month never opens with nothing to add up.
  post(juno, 'juno-harbour', 'video', t('Singing on the harbour wall', 'Hát trên bờ cảng'), 'published', old(1), 64_000)
  post(vela, 'vela-sword', 'video', t('Learning the sword fight', 'Tập đánh kiếm'), 'published', old(3), 71_000)
  const JUNO: [id: string, form: Post['form'], en: string, vi: string, most: number][] = [
    ['juno-one-take', 'video', 'Rehearsal, one take', 'Tập dượt, một lần quay', 21_400], ['juno-set', 'carousel', 'Behind the set', 'Hậu trường', 4_200],
    ['juno-chorus', 'video', 'Thirty seconds of the new chorus', 'Ba mươi giây điệp khúc mới', 15_200], ['juno-question', 'post', 'A question from the audience', 'Một câu hỏi từ khán phòng', 3_100],
    ['juno-strings', 'video', 'New strings, old guitar', 'Dây mới, đàn cũ', 9_800], ['juno-list', 'post', 'What is on the set list', 'Danh sách bài hát tối nay', 2_400], ['juno-doors', 'story', 'Doors at half past seven', 'Mở cửa lúc bảy rưỡi', 1_900],
  ]
  JUNO.forEach(([id, form, en, vi, most], n) => post(juno, id, form, t(en, vi), 'published', soFar(n + 1, JUNO.length), most))
  post(juno, 'juno-closing', 'video', t('Closing clip of the month', 'Clip khép tháng'), 'scheduled', at(1, 17))

  // Vela is behind: twelve were agreed. One is out and waits for a second pair of eyes, one is still a draft.
  post(vela, 'vela-script', 'post', t('The script, page one', 'Kịch bản, trang một'), 'published', soFar(1, 4), 6_300)
  post(vela, 'vela-stairs', 'video', t('Falling down stairs, safely', 'Ngã cầu thang mà không đau'), 'published', soFar(2, 4), 38_000)
  post(vela, 'vela-coat', 'carousel', t('Three coats, one character', 'Ba áo khoác, một nhân vật'), 'published', soFar(3, 4), 5_700)
  post(vela, 'vela-mirror', 'video', t('Lines in the dressing-room mirror', 'Học thoại trước gương'), 'published', soFar(4, 4), 0, { checked: false })
  post(vela, 'vela-practice', 'video', t('Sword practice, rough cut', 'Tập kiếm, bản dựng thô'), 'draft', now)

  // Kit has kept to what was agreed, a film a week.
  const KIT: [id: string, en: string, vi: string, most: number][] = [['kit-skates', 'First turn on new skates', 'Vòng đầu trên đôi giày mới', 8_600], ['kit-floor', 'Why the floor matters', 'Vì sao sàn quan trọng', 3_900], ['kit-count', 'Counting to eight', 'Đếm đến tám', 12_300], ['kit-class', 'A class of beginners', 'Một lớp mới bắt đầu', 5_100]]
  KIT.forEach(([id, en, vi, most], n) => post(kit, id, 'video', t(en, vi), 'published', soFar(n + 1, KIT.length), most))

  // Theo has only begun, and nobody has read their account for nine days.
  post(theo, 'theo-knife', 'video', t('How to hold a knife', 'Cách cầm dao'), 'published', ago(19, 12), 2_700, { until: 9 })
  post(theo, 'theo-bread', 'post', t('Bread that waits for you', 'Bánh mì biết đợi'), 'published', ago(12, 12), 1_800, { until: 9 })
  post(theo, 'theo-stock', 'video', t('Stock from what is left over', 'Nước dùng từ đồ còn lại'), 'scheduled', at(2, 12))

  // What was agreed for this month, and for the next, so the page is not bare when the month turns.
  const month = on(0).slice(0, 7), after = on(32 - today).slice(0, 7)
  const target = (of: Watched, many: number, when: string, words: string, more: Pick<Target, 'week' | 'day'> = {}): Target => ({ ...more, id: `cw-target-${of.id.slice(7)}${when === month ? '' : '-next'}`, client: of.client, account: of.id, month: when, zone: house.zone, many, words, changed: ago(10), by: 'clara', at: ago(30) })
  const posttarget = [
    target(juno, 8, month, t('Two a week', 'Hai bài mỗi tuần'), { week: 2, day: 1 }), target(vela, 12, month, t('Three a week', 'Ba bài mỗi tuần'), { week: 3, day: 1 }),
    target(kit, 4, month, t('One film a week', 'Một phim mỗi tuần'), { week: 1 }), target(theo, 3, month, t('A slow start', 'Bắt đầu chậm')),
    target(juno, 8, after, t('Same pace', 'Giữ nhịp này'), { week: 2, day: 1 }), target(vela, 10, after, t('A little lighter', 'Nhẹ hơn một chút')),
  ]
  return { viewaccount, viewsnap, posttarget, clientpost }
}

// Room automations: a room for each client and what is said there by itself. Nothing is told that did not happen: every line is about a file that lies in
// their drive or a post of theirs that is out.
export const clientroomsOf = ({ t, at, now, held }: Agency): Held => {
  const ago = (days: number, hour = 10) => Math.min(at(-days, hour), now - 15 * MINUTE), since = ago(30)
  const people = ['iris', 'oscar', 'grace', 'clara', 'hugo', 'leila']
  const room: Room[] = CLIENTS.map(([id, name], n) => ({ id: `cw-room-${id}`, name, kind: 'room', people, order: 20 + n, read: { iris: ago(1, 18) } }))
  const clientroom: RoomOf[] = room.map((one, n) => ({ id: one.id, client: CLIENTS[n]![0], name: one.name, status: 'active', changed: ago(40), by: 'clara', at: ago(40) }))
  const rule = (id: string, client: string, name: string, when: Rule['when'], words: string, on = true): Rule => ({ id: `cw-rule-${id}`, client, room: `cw-room-${client}`, name, when, words, on, most: 6, changed: since, by: 'clara', at: since })
  const newFile = [t('Tell the room about a new file', 'Báo phòng khi có tệp mới'), t('New in the drive: {name}', 'Mới trong kho tệp: {name}')] as const
  const files = rule('files', 'cl-juno', newFile[0], 'file.new', newFile[1]), posts = rule('posts', 'cl-vela', t('Say when a post is out', 'Báo khi bài đã đăng'), 'post.out', t('Out now: {name} {link}', 'Đã đăng: {name} {link}'))
  const brief = rule('brief', 'cl-kit', t('Ask for the week’s brief', 'Nhắc gửi yêu cầu trong tuần'), 'by.hand', t('What should go out this week?', 'Tuần này đăng gì?'))
  const roomrule = [files, posts, brief, rule('files-theo', 'cl-theo', newFile[0], 'file.new', newFile[1], false)]

  const message: Message[] = [], roomrun: Run[] = []
  const said = (by: Rule, event: string, facts: { name: string; link: string }, who: string, when: number) => {
    const n = roomrun.length + 1, words = filled(by.words, facts), spoke = Math.min(when + MINUTE, now)
    if (when < since) return
    message.push({ id: `cw-msg-run-${n}`, room: by.room, by: who, at: spoke, words, marks: {} })
    roomrun.push({ id: `cw-run-${n}`, rule: by.id, client: by.client, room: by.room, when: by.when, event, words, message: `cw-msg-run-${n}`, by: who, at: spoke })
  }
  for (const one of held.driveitem ?? []) if (one.client === files.client) said(files, one.id, { name: held.file!.find((each) => each.id === one.id)!.name, link: '' }, one.by, one.at)
  for (const one of held.clientpost ?? []) if (one.client === posts.client && one.state === 'published' && one.checked) said(posts, one.id, { name: one.words, link: one.link ?? '' }, one.checked.by, one.checked.at)
  // Pressed every Monday or so. This week nobody has yet.
  for (const days of [23, 16, 9]) said(brief, `cw-press-${days}`, { name: '', link: '' }, 'clara', ago(days, 9))
  return { room, message, clientroom, roomrule, roomrun }
}
