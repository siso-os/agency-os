// origin: siso build. The lists that come round in the made-up home shop, with three weeks and more of them behind it, and what runs by itself. What the drawer
// held is what the drawer says, and whoever ticked it stood at that till that day.
import type { Answer, Checklist, Did, Held, Lang, Order, Ran, Round, Rule } from '../../base/model.ts'
import { stepsOf } from '../../checks/ready.ts'
import { daysOf, roundId } from '../../checks/rounds.ts'
import { shown } from './goods.ts'
import { TILLS, calendarOf } from './availability.ts'
import { STORES, say } from './words.ts'
import { dayOf, dice, midnight, type Year } from './year.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, WEEKS = 3
const at0 = (day: string) => new Date(`${day}T00:00`).getTime()
const OPEN: [string, string] = [`Alarm off, lights on
Till counted [number] // Cash in the drawer before the first sale
Window clean, nothing fallen over
Warm enough? [17..24 °C]
Yesterday's note read
Sign turned, door open`, `Tắt báo động, bật đèn
Đếm tiền trong ngăn kéo [số] // Tiền mặt trước đơn đầu tiên
Tủ kính sạch, không có gì đổ
Đủ ấm chưa? [17..24 °C]
Đọc lời nhắn hôm qua
Lật biển, mở cửa`], CLOSE: [string, string] = [`Last customer out, door locked
Till counted [number]
Lamps off, one by one
Cushions and throws back in their places
Anything the morning should know? [words] ~
Alarm on`, `Khách cuối đã về, khoá cửa
Đếm tiền trong ngăn kéo [số]
Tắt từng chiếc đèn
Xếp lại gối và chăn
Ca sáng cần biết gì không? [ghi] ~
Bật báo động`]

export function rounds(year: Year, held: Held, { lang, currency, table }: { lang: Lang; currency: string; table: string }): Required<Pick<Held, 'list' | 'round' | 'rule' | 'ran'>> {
  const { now } = year, crew = calendarOf(now), t = (en: string, vi: string) => say(lang, [en, vi]), begun = dayOf(midnight(now, -((new Date(now).getDay() + 6) % 7) - 7 * WEEKS)), today = dayOf(now), shops = [say(lang, STORES.shop), say(lang, STORES.second)], drawers = new Map(year.held.drawer.map((one) => [`${one.till} ${dayOf(one.at)}`, one])), float = year.held.drawer[0]!.float
  const list = (id: string, order: number, name: string, icon: string, days: number[], time: string, who: string[], steps: string): Checklist => ({ id, name, icon, order, steps: stepsOf(steps), repeat: { every: 'week', days }, start: begun, time, who, by: 'idris', at: midnight(now, -90) })
  const mill = [1, 2, 3, 4, 5, 6], quay = [2, 3, 4, 5, 6], lists = [
    list('l-open-1', 1, t('Opening Mill Lane', 'Mở cửa Mill Lane'), 'Sun:warn', mill, '09:15', TILLS, say(lang, OPEN)), list('l-open-2', 2, t('Opening Quayside', 'Mở cửa Quayside'), 'Sun:info', quay, '09:15', TILLS, say(lang, OPEN)),
    list('l-van', 3, t('Before the van leaves', 'Trước khi xe chạy'), 'Truck:warn', [1, 4], '08:15', ['kofi', 'mai'], t('Papers for both shops on the seat\nHeavy things at the bottom\nBlankets round the glass\nTyres and lights looked at\nBack door locked', 'Phiếu cho hai cửa hàng để ở ghế\nHàng nặng xếp dưới\nQuấn chăn quanh đồ thuỷ tinh\nXem lốp và đèn xe\nKhoá cửa sau')),
    list('l-back', 4, t('Back store, end of the day', 'Kho, cuối ngày'), 'Package:ok', [1, 2, 3, 4, 5], '16:00', ['mai', 'finn', 'rosa'], t('Every parcel of today is out\nReturns looked at and put away\nWays between the shelves are free\nCardboard flat and outside\nWhat ran out today? [words] ~\nDoor and gate locked', 'Đã gửi hết kiện hàng hôm nay\nĐã xem và cất hàng trả\nLối đi giữa các kệ thông thoáng\nGấp thùng giấy, để ra ngoài\nHôm nay hết thứ gì? [ghi] ~\nKhoá cửa và cổng')),
    list('l-close-1', 5, t('Closing Mill Lane', 'Đóng cửa Mill Lane'), 'Moon:info', mill, '18:30', TILLS, say(lang, CLOSE)), list('l-close-2', 6, t('Closing Quayside', 'Đóng cửa Quayside'), 'Moon:action', quay, '18:30', TILLS, say(lang, CLOSE)),
    list('l-week', 7, t('Friday, look at the money', 'Thứ sáu xem lại tiền'), 'Banknote:ok', [5], '17:00', ['nora', 'owen'], t('Who owes us, and since when\nWhat we have to pay next week\nBoth drawers of the week agree\nOne thing we buy less of [words] ~', 'Ai nợ mình, từ bao giờ\nTuần sau phải trả những gì\nHai ngăn kéo trong tuần đều khớp\nMột thứ nên mua ít lại [ghi] ~')),
    list('l-safe', 8, t('Weekly safety walk', 'Kiểm tra an toàn hằng tuần'), 'ShieldCheck:ok', [1], '11:00', ['mai'], t('Ways out are clear in all three houses\nFire extinguishers in the green\nLadder and trolley in good order\nFirst aid box full', 'Lối thoát ở cả ba nơi đều thông\nBình chữa cháy còn trong vạch xanh\nThang và xe đẩy còn tốt\nHộp sơ cứu đủ đồ')),
  ]
  /** When a round begins, and who does it. */
  const hand = (one: Checklist, day: string): [begin: number, who: string | undefined] => {
    const shop = one.id.endsWith('2') ? 1 : 0, drawer = drawers.get(`${shops[shop]} ${day}`), luck = dice(at0(day) / HOUR + one.order), { mill, quay: second } = crew.tills(at0(day)), till = drawer?.by ?? (shop ? second : mill), stays = crew.packs(at0(day)), minute = Math.floor(luck() * 7) * MINUTE
    return one.id.startsWith('l-open') ? [at0(day) + 9 * HOUR + minute, till] : one.id.startsWith('l-close') ? [at0(day) + 18 * HOUR + minute / 2, till] : one.id === 'l-van' ? [at0(day) + 7.8 * HOUR + minute, crew.van(at0(day))] : one.id === 'l-back' ? [at0(day) + 15.5 * HOUR + minute, stays[Math.floor(luck() * stays.length)]] : one.id === 'l-week' ? [at0(day) + 15.75 * HOUR + minute, 'nora'] : [at0(day) + 10 * HOUR + minute, 'mai']
  }
  const falls = lists.flatMap((one) => daysOf(one, begun, today).map((day) => ({ one, day }))).flatMap(({ one, day }) => { const [begin, by] = hand(one, day); return by && begin < now ? [{ one, day, begin, by }] : [] })
  // The one that was left undone: the last evening before today, and of two that fell on it the one that is further away.
  const missed = falls.filter(({ one, day }) => day < today && (one.id.startsWith('l-close') || one.id === 'l-back')).sort((a, z) => (a.day === z.day ? z.one.id.localeCompare(a.one.id) : a.day < z.day ? 1 : -1))[0]!
  const round = falls.filter((one) => one !== missed && (one.day === today || one.one.id !== 'l-back' || dice(at0(one.day) / HOUR)() > .07)).map(({ one, day, begin, by }): Round => {
    const shop = one.id.endsWith('2') ? 1 : 0, drawer = drawers.get(`${shops[shop]} ${day}`), luck = dice(at0(day) / MINUTE + one.order), closing = one.id.startsWith('l-close')
    // The end of today at the back is still being done, however late somebody looks.
    const half = day === today && (one.id === 'l-back' || begin + one.steps.length * 2 * MINUTE > now), some = half ? one.steps.slice(0, Math.min(3, Math.max(1, Math.ceil((now - begin) / (2 * MINUTE))))) : one.steps
    const answers = Object.fromEntries(some.map((step, n): [string, Answer] => {
      const at = Math.min(now, begin + (n + 1) * 2 * MINUTE), warm = Math.round((18 + luck() * 4) * 2) / 2, cold = one.id === 'l-open-2' && step.unit === '°C' && luck() < .12, value = step.ask === 'number' ? (step.unit === '°C' ? (cold ? 15.5 : warm) : shown(closing ? drawer?.closed?.count ?? float : float, currency)) : step.ask === 'words' ? (luck() < .5 ? null : [t('Nothing to say.', 'Không có gì.'), t('Paper rolls are nearly out.', 'Sắp hết cuộn giấy.'), t('Two people asked for the oak table again.', 'Lại có hai người hỏi bàn gỗ sồi.')][Math.floor(luck() * 3)]!) : true
      return [step.id, { by, at, value, ...(cold ? { note: t('The door stood open for the van. Warm again by ten.', 'Mở cửa cho xe dỡ hàng. Mười giờ đã ấm lại.') } : {}) }]
    }).filter(([, answer]) => answer.value !== null))
    return { id: roundId(one.id, day), list: one.id, day, steps: one.steps, answers, at: begin, ...(half ? {} : { done: begin + (one.steps.length + 1) * 2 * MINUTE, by }) }
  })

  const quoteActs: Rule['then'] = [{
    id: 'w',
    do: 'wait',
    for: {
      is: 'until',
      event: { is: 'answer' },
      count: 3,
      unit: 'days',
      met: [{ id: 'm1', do: 'tell', who: ['*owners'], words: t('{Who} answered quote {Number} ({Amount}).', '{Ai} đã trả lời báo giá {Số} ({Số tiền}).') }],
      else: [
        { id: 'e1', do: 'write', words: t('Hello {Who}, just checking in on quote {Number}. Any questions we can help with?', 'Chào {Ai}, bên mình hỏi thăm về báo giá {Số}. Có điều gì cần trao đổi thêm không ạ?'), onFail: { is: 'retry', times: 2, wait: 300_000, then: 'stop', who: ['*owners'] } },
        { id: 'e2', do: 'tell', who: ['*owners'], words: t('No answer to quote {Number} from {Who} after 3 days. Follow-up sent.', 'Chưa thấy {Ai} trả lời báo giá {Số} sau 3 ngày. Đã gửi lời hỏi thăm.') },
      ],
    },
  }]
  const askedActs: Rule['then'] = [{
    id: 'c',
    do: 'if',
    checks: [{ on: 'fact', key: 'score', is: 'under', value: 3 }],
    yes: [
      { id: 'y1', do: 'tell', who: ['*owners'], words: t('{Who} gave {Score}/5 on {Number}: “{Words}”. Call them today.', '{Ai} chấm {Điểm}/5 cho {Số}: “{Lời}”. Gọi lại trong hôm nay.') },
      { id: 'y2', do: 'add', table, words: t('Follow up with {Who} ({Score}/5 on {Number})', 'Liên hệ lại {Ai} ({Điểm}/5 cho {Số})') },
    ],
    no: [
      { id: 'n1', do: 'say', room: 'shops', words: t('{Who} gave {Score}/5 on {Number}: “{Words}”.', '{Ai} chấm {Điểm}/5 cho {Số}: “{Lời}”.') },
    ],
  }]
  const lowActs: Rule['then'] = [{
    id: 'c',
    do: 'if',
    checks: [{ on: 'fact', key: 'times', is: 'over', value: 2 }],
    yes: [
      { id: 'y1', do: 'tell', who: ['*owners'], words: t('{Name} is under its minimum for time {Times}. Raise the minimum or check the supplier.', '{Tên} đã xuống dưới mức tối thiểu lần thứ {Số lần}. Nên nâng mức tối thiểu hoặc xem lại nhà cung cấp.') },
      { id: 'y2', do: 'job', agent: 'atlas', words: t('{Name} dropped under its minimum {Times} times. Suggest a higher minimum from recent sales.', '{Tên} đã dưới mức tối thiểu {Số lần} lần. Đề xuất mức tối thiểu cao hơn theo doanh số gần đây.') },
    ],
    no: [
      { id: 'n1', do: 'tell', who: ['*owners'], words: t('{Name} dropped under its minimum (time {Times}).', '{Tên} vừa xuống dưới mức tối thiểu (lần {Số lần}).') },
    ],
  }]

  const rule = ([
    ['r-quote', t('No answer to a quote in 3 days', 'Báo giá không có hồi âm sau 3 ngày'), true, { is: 'quote' }, quoteActs],
    ['r-asked', t('A bad answer to “how was it?”', 'Khách chấm điểm thấp cho “trải nghiệm thế nào?”'), true, { is: 'asked' }, askedActs],
    ['r-low3', t('A product under its minimum for the third time', 'Sản phẩm dưới mức tối thiểu lần thứ ba'), true, { is: 'low', table: 'products' }, lowActs],
    ['r-late', t('Late tasks: tell whoever has them', 'Việc trễ: nhắc người đang làm'), true, { is: 'day', table, field: 'due', days: 1 }, [{ id: 'a', do: 'tell', who: ['@who'], words: t('{Name} was due {Due}. What does it need?', '{Name} hạn {Due}. Còn vướng gì không?') }]],
    ['r-bill', t('An invoice is late: write a reminder', 'Hoá đơn trễ: soạn lời nhắc'), true, { is: 'late' }, [{ id: 'a', do: 'job', agent: 'ledger', words: t('Write a friendly reminder to {Who} about {Number}, {Amount}. Show it to Bram before it goes out.', 'Soạn lời nhắc thân thiện cho {Who} về {Number}, {Amount}. Đưa Bram xem trước khi gửi.') }]],
    ['r-monday', t('Monday, what is new in both shops', 'Thứ hai, hàng mới ở hai cửa hàng'), true, { is: 'round', repeat: { every: 'week', days: [1] }, start: begun, time: '08:30' }, [{ id: 'a', do: 'say', room: 'shops', words: t('Good morning. The van is on its way: please make room by the door.', 'Chào buổi sáng. Xe đang tới: nhớ dọn chỗ cạnh cửa.') }]],
    ['r-starts', t('Somebody new: say hello', 'Người mới: chào mừng'), false, { is: 'joins' }, [{ id: 'a', do: 'say', room: 'everyone', words: t('Say hello to {Who}: {Role}.', 'Chào mừng {Who}: {Role}.') }]],
  ] as [string, string, boolean, Rule['when'], Rule['then']][]).map(([id, name, on, when, then], n): Rule => ({ id, name, on, when, tests: [], then, by: 'nora', at: midnight(now, -60 + n), since: now }))
  const ran: Ran[] = [], went = (of: string, what: string, at: number, did: Did[], on?: Ran['on']) => { if (at <= now) ran.push({ id: `${of}.${what}`, rule: of, at, ...(on ? { on } : {}), did }) }
  // Flow runs: one waiting, one failed (retryable), and one done on real quotes.
  const quotes = (held.order ?? []).filter((one) => one.quote)
  const sentQuote = quotes.find((one) => one.quote?.step === 'sent') ?? quotes[0]
  const doneQuote = quotes.find((one) => one.id !== sentQuote?.id && one.quote?.step === 'yes') ?? quotes[1]
  const failQuote = quotes.find((one) => one.id !== sentQuote?.id && one.id !== doneQuote?.id) ?? quotes[2]
  if (sentQuote) {
    const since = now - 34 * HOUR, until = now + 38 * HOUR
    ran.push({
      id: `r-quote.${sentQuote.id}`,
      rule: 'r-quote',
      at: since,
      on: { of: 'order', id: sentQuote.id },
      state: 'waiting',
      steps: quoteActs,
      fire: { facts: { who: sentQuote.who, number: sentQuote.number, title: sentQuote.quote?.title ?? '' }, chain: ['r-quote'] },
      cursor: [{ kind: 'seq', path: '', acts: quoteActs, at: 0 }],
      wait: { step: '0', is: 'event', event: { is: 'answer' }, until, since },
      did: [{ id: 'w', do: 'wait', path: '0', at: since, state: 'waiting', until }],
      updated: since,
    })
  }
  if (failQuote) {
    const startAt = now - 4 * 24 * HOUR, failAt = now - 20 * HOUR
    const elseActs = (quoteActs[0] as Extract<Rule['then'][number], { do: 'wait' }>).for.is === 'until'
      ? ((quoteActs[0] as Extract<Rule['then'][number], { do: 'wait' }>).for as { else?: Rule['then'] }).else ?? []
      : []
    ran.push({
      id: `r-quote.${failQuote.id}`,
      rule: 'r-quote',
      at: startAt,
      on: { of: 'order', id: failQuote.id },
      state: 'failed',
      why: 'no_contact',
      failedAt: '0.else.0',
      steps: quoteActs,
      fire: { facts: { who: failQuote.who, number: failQuote.number, title: failQuote.quote?.title ?? '' }, chain: ['r-quote'], waited: true },
      cursor: [{ kind: 'seq', path: '', acts: quoteActs, at: 1 }, { kind: 'seq', path: '0.else', acts: elseActs, at: 0 }],
      did: [
        { id: 'w', do: 'wait', path: '0', at: failAt - MINUTE, state: 'done', outcome: 'timeout' },
        { id: 'e1', do: 'write', path: '0.else.0', at: failAt, state: 'failed', wrong: true, why: 'no_contact', tries: 2 },
      ],
      updated: failAt,
    })
  }
  if (doneQuote) {
    const at = Math.min(now - 2 * HOUR, doneQuote.at + 6 * HOUR)
    ran.push({
      id: `r-quote.${doneQuote.id}`,
      rule: 'r-quote',
      at,
      on: { of: 'order', id: doneQuote.id },
      state: 'done',
      did: [
        { id: 'w', do: 'wait', path: '0', at: at + 2 * HOUR, state: 'done', outcome: 'met' },
        { id: 'm1', do: 'tell', path: '0.met.0', at: at + 2 * HOUR, state: 'done', who: ['nora'], words: t(`${doneQuote.who} answered quote ${doneQuote.number}.`, `${doneQuote.who} đã trả lời báo giá ${doneQuote.number}.`) },
      ],
      updated: at + 2 * HOUR,
    })
  }
  // It runs when the answer comes, not when it was asked for.
  const heard = (one: Order) => one.asked?.got ?? one.asked?.at ?? one.at
  for (const order of (held.order ?? []).filter((one) => one.asked?.score !== undefined).sort((a, z) => heard(a) - heard(z)).slice(-4)) {
    const got = heard(order)
    const low = (order.asked?.score ?? 5) < 3
    ran.push({
      id: `r-asked.${order.id}`,
      rule: 'r-asked',
      at: Math.min(now - HOUR, got),
      on: { of: 'order', id: order.id },
      state: 'done',
      did: [
        { id: 'c', do: 'if', path: '0', at: got, state: 'done', outcome: low ? 'yes' : 'no' },
        ...(low
          ? [{ id: 'y1', do: 'tell' as const, path: '0.yes.0', at: got, state: 'done' as const, who: ['nora'] }, { id: 'y2', do: 'add' as const, path: '0.yes.1', at: got, state: 'done' as const }]
          : [{ id: 'n1', do: 'say' as const, path: '0.no.0', at: got, state: 'done' as const }]),
      ],
    })
  }
  const lowProduct = (held.row ?? []).find((one) => one.table === 'products')
  if (lowProduct) {
    ran.push({
      id: `r-low3.${lowProduct.id}.1`,
      rule: 'r-low3',
      at: midnight(now, -2) + 10 * HOUR,
      on: { of: 'row', id: lowProduct.id },
      state: 'done',
      did: [
        { id: 'c', do: 'if', path: '0', at: midnight(now, -2) + 10 * HOUR, state: 'done', outcome: 'yes' },
        { id: 'y1', do: 'tell', path: '0.yes.0', at: midnight(now, -2) + 10 * HOUR, state: 'done', who: ['nora'] },
        { id: 'y2', do: 'job', path: '0.yes.1', at: midnight(now, -2) + 10 * HOUR, state: 'done', who: ['atlas'] },
      ],
    })
  }
  // Those that are done by now were late as well.
  for (const row of (held.row ?? []).filter((one) => one.table === table && String(one.values.due) < today)) went('r-late', `${row.id}.${dayOf(midnight(at0(String(row.values.due)), 1))}`, midnight(at0(String(row.values.due)), 1) + 8 * HOUR, [{ id: 'a', do: 'tell', who: row.values.who as string[] }], { of: 'row', id: row.id })
  // Each invoice that was not paid on its day, whether it has been since or not.
  for (const bill of (held.bill ?? []).filter((one) => one.way === 'in' && one.due < today && one.due > dayOf(midnight(now, -75)) && (one.state === 'sent' || (one.state === 'paid' && !!one.paid && one.paid > one.due)))) went('r-bill', bill.id, midnight(at0(bill.due), 1) + 8 * HOUR, [{ id: 'a', do: 'job' }], { of: 'bill', id: bill.id })
  for (const day of daysOf({ ...lists[7]!, start: begun }, begun, today)) went('r-monday', day, at0(day) + 8.5 * HOUR, [{ id: 'a', do: 'say' }], { of: 'room', id: 'shops' })
  return { list: lists, round, rule, ran }
}
