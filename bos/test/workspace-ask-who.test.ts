// Ask, and whom and when a question is about. The whole shop's figure under one customer's name, or today's under "last month", is a wrong answer that
// looks like a right one: it is either answered for exactly that, or it is said that there is no answer, and who would know.
import { stepSays } from '../workspace/src/ask/say.ts'
import { beforeAll, describe, expect, it } from 'vitest'
import { asksHour, bears, enough, saysHour, tellingOf } from '../workspace/src/ask/bears.ts'
import { firstOf } from '../workspace/src/ask/answer.ts'
import { nameAndSum } from '../workspace/src/ask/answers/needs.ts'
import { namedIn } from '../workspace/src/ask/named.ts'
import { Talk, type Turn } from '../workspace/src/ask/talk.ts'
import { elsewhen, whenIn, type When } from '../workspace/src/ask/when.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { sum } from '../workspace/src/base/money-say.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { worthOf } from '../workspace/src/order-rules/order.ts'
import { missingQuestions } from '../workspace/src/ways/missing.ts'
import { ownMoney, soldAt, takingsOf } from '../workspace/src/today/board.ts'
import { bookOf, both } from '../workspace/src/cash/book.ts'
import { payables } from '../workspace/src/cash/payables.ts'
import { buyersOf } from '../workspace/src/customers/who.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const near = { found: [], rows: new Set<string>() }, day = '2026-12-30' // a Wednesday
const span = (at: When | undefined) => (!at ? '' : at.is === 'day' ? at.day : at.is === 'week' ? `${at.from}..${at.until}` : at.one.id)

describe('the time a question names', () => {
  it.each([
    ['how did we do today', day], ['yesterday', '2026-12-29'], ['how much did we sell last month', '2026-11'], ['this month', '2026-12'], ['sales in november', '2026-11'], ['our profit in march', '2026-03'], ['this year', '2026'], ['last year', '2025'], ['what did we sell in 2025', '2025'], ['takings last week', '2026-12-17..2026-12-23'], ['this week', '2026-12-24..2026-12-30'],
    ['last quarter', '2026-Q3'], ['next month', '2027-01'], ['thang sau', '2027-01'], ['next week', '2026-12-31..2027-01-06'], ['q1', '2026-Q1'], ['last saturday', '2026-12-26'], ['on monday', '2026-12-28'],
    ['doanh thu thang truoc', '2026-11'], ['doanh thu thang 10', '2026-10'], ['loi nhuan nam nay', '2026'], ['nam ngoai', '2025'], ['tuan truoc', '2026-12-17..2026-12-23'], ['hom qua', '2026-12-29'], ['quy 3', '2026-Q3'],
    // What it is held against is not what was asked for.
    ['how is this month compared with last month', '2026-12'], ['today vs last week', day], ['hom nay so voi tuan truoc', day],
    ['who owes us money', ''], ['who may cancel an order', ''], ['are we open 24/7', ''], ['order w1530', ''],
    // A day as people write it, the day first; the last one there was, for a sale.
    ['sales on 5/12', '2026-12-05'], ['ngay 5/1 ban duoc bao nhieu', '2026-01-05'], ['12/25', '2026-12-25'], ['5/1/2025', '2025-01-05'], ['sales on 5 december', '2026-12-05'], ['december 5th', '2026-12-05'], ['the 5th of november 2025', '2025-11-05'], ['on the 28th', '2026-12-28'], ['ngay 5 thang 11', '2026-11-05'], ['ngay 5 thang 11 nam 2025', '2025-11-05'], ['mung 3', '2026-12-03'], ['mai ai lam', '2026-12-31'], ['petra mai co di lam khong', '2026-12-31'], ['sang mai ai lam', '2026-12-31'], ['khuyen mai co gi', ''], ['chi mai co di lam khong', ''], ['mai co di lam khong', ''], ['31/2', ''], ['november 2025', '2025-11'],
  ])('%s: %s', (words, is) => { expect(span(whenIn(words, day))).toBe(is) })
  it('a shift is on the next Friday, a sale was on the last one', () => { expect(span(whenIn('who is on on friday', day, { ahead: true }))).toBe('2027-01-01'); expect(span(whenIn('sales on friday', day))).toBe('2026-12-25') })
  it('a shift is on the nearest such day', () => { expect(['ngay 5/1 ai nghi', 'who is off on 5 january', 'who is on on the 5th', 'who was on on 28 december'].map((words) => span(whenIn(words, day, { ahead: true })))).toEqual(['2027-01-05', '2027-01-05', '2027-01-05', '2026-12-28']) })
  it('knows what is not now', () => { const at = (words: string) => elsewhen(whenIn(words, day), day); expect([at('last month'), at('yesterday'), at('tomorrow'), at('this month'), at('today'), at('')]).toEqual([true, true, true, false, false, false]) })
})

describe('what bears on a question', () => {
  it('one everyday word in common is no answer, and marks make another word', () => {
    expect(enough(tellingOf('What is the wifi password of the shop?'), 'Shop assistant for the weekend, about this shop')).toBe(false)
    expect(enough(tellingOf('Mật khẩu wifi của cửa hàng là gì?'), 'Mặt hàng mới của cửa hàng')).toBe(false)
    expect(enough(tellingOf('How do we handle returns?'), 'Returns within thirty days')).toBe(true)
    expect(bears(tellingOf('Trả hàng thế nào?'), 'Khách trả hàng trong 30 ngày')).toBe(1)
    expect(tellingOf('Có chỗ đậu xe không?').map((one) => one.typed)).toEqual(['chỗ', 'đậu', 'xe']); expect(enough(tellingOf('Có chỗ đậu xe không?'), 'Xe rời kho lúc tám giờ')).toBe(false)
  })
  it('the same thing said with another word, or written the other way, is the same thing', () => {
    expect(bears(tellingOf('Đơn bị bể'), 'Đơn hỏng khi nhận')).toBe(1); expect(bears(tellingOf('hủy đơn'), 'Huỷ đơn')).toBe(1); expect(bears(tellingOf('Do we ship overseas?'), 'We send abroad')).toBe(1)
    expect(bears(tellingOf('Cái bè'), 'Đơn bể')).toBe(0)
  })
})

describe('an hour of the day, asked for and said', () => {
  it.each(['what time does the shop open', 'when do we close', 'what are our opening hours', 'opening hours', 'shop mo cua may gio', 'khi nao dong cua', 'gio mo cua'])('asks for one: %s', (words) => { expect(asksHour(words)).toBe(true) })
  it.each(['how do i open the shop', 'what should i do before opening time', 'truoc gio mo cua phai lam gi', 'when a customer wants to open a box what then', 'how long does delivery take', 'mo cua the nao'])('does not: %s', (words) => { expect(asksHour(words)).toBe(false) })
  it.each(['Open 9:00 to 18:00', 'We open at nine.', 'From nine to six', 'Mon–Sat 9–18', 'until 6 pm', 'nine o’clock sharp', 'Mở cửa lúc 8h30', 'Tám giờ sáng', 'Mở cửa 8 đến 21', 'từ 9 giờ đến 18 giờ', 'Open 24/7'])('says one: %s', (words) => { expect(saysHour(words)).toBe(true) })
  it.each(['Be there fifteen minutes before opening.', 'Có mặt trước giờ mở cửa mười lăm phút.', 'Mở cửa đúng giờ.', 'Answer within 24 hours', 'Trả lời trong 24 giờ', 'Within two hours', 'Open on time', 'Returns within 30 days', 'At one of our shops', 'Open 2 to 3 days later'])('says none: %s', (words) => { expect(saysHour(words)).toBe(false) })
})

describe('a sum is never cut', () => {
  it.each([['Pay Greengate Garden $3,022.04', 'Pay Greengate Garden', '$3,022.04'], ['Trả Dovetail Row 1.234.000\u00a0₫', 'Trả Dovetail Row', '1.234.000\u00a0₫'], ['Pay 4 suppliers €12.117,07', 'Pay 4 suppliers', '€12.117,07'], ['Trả Greengate Garden 1.417,60\u00a0$', 'Trả Greengate Garden', '1.417,60\u00a0$'], ['Trả 4 nhà cung cấp 12.117,07 $', 'Trả 4 nhà cung cấp', '12.117,07 $'], ['Order 18 things', 'Order 18 things', undefined], ['Pay for November 2026', 'Pay for November 2026', undefined], ['Match T1392', 'Match T1392', undefined]])('%s', (title, name, money) => { const [first, second] = nameAndSum(title); expect(first).toBe(name); expect(second).toBe(money) })
})

describe('on the sample shop', () => {
  let box: Box; const modules = modulesFor('en'), today = dayKey(Date.now())
  const ask = async (words: string, more: object = {}): Promise<Turn> => { const talk = new Talk(box); await talk.ask(words, { modules, near, ...more }); return talk.turns.at(-1)! }
  beforeAll(async () => { box = await Box.open(memorySource(), () => shop({})) }, 60_000)

  it('names a customer, somebody of ours, and nobody by accident', () => {
    const is = (words: string) => namedIn(box, words).map((one) => one.name)
    const owes = debtors(box, today).find((one) => one.row)!, staff = box.all('person').find((one) => one.name.startsWith('Owen'))!
    expect(is(`What does ${owes.name} owe us?`)).toEqual([owes.name]); expect(is(`what does ${owes.name.toLowerCase()} owe us`)).toEqual([owes.name])
    expect(is('How much does Owen earn?')).toEqual([staff.name]); expect(is('how much does owen earn')).toEqual([staff.name])
    expect(is('Ai làm ngày mai?')).toEqual([]); expect(is('Who owes us money right now?')).toEqual([]); expect(is('How did we do today?')).toEqual([])
  })
  it('a customer who is named is answered for alone, on every page and with that customer said above it', async () => {
    const all = debtors(box, today), one = all.find((each) => each.row)!, whole = sum(all.reduce((n, each) => n + each.owes, 0), one.currency), turn = await ask(`How much does ${one.name} owe us?`)
    expect(turn).toMatchObject({ state: 'done', by: 'rows', scope: 'this' }); expect(turn.about?.name).toBe(one.name); expect(turn.say).toContain(sum(one.owes, one.currency)); expect(turn.say).not.toContain(whole)
    const other = all.find((each) => each.row && each.to !== one.to)!, elsewhere = await ask(`How much does ${one.name} owe us?`, { about: { id: other.to, name: other.name, customer: { key: other.to, row: other.to } }, scope: 'all' })
    expect(elsewhere.about?.name).toBe(one.name); expect(elsewhere.say).toBe(turn.say)
  })
  it('what we sold them is their orders and no others', async () => {
    // In the first days of a year nobody who owes has bought yet, so the year before is asked for then.
    const currency = ownMoney(box), sold = (year: number) => debtors(box, today).find((each) => each.row && each.currency === currency && box.all('order').some((order) => order.row === each.to && soldAt(order) && dayKey(soldAt(order)!).startsWith(`${year}`)))
    const now = Number(today.slice(0, 4)), early = !sold(now), year = `${early ? now - 1 : now}`, one = sold(Number(year))!
    const mine = box.all('order').filter((order) => order.row === one.to && order.currency === currency && soldAt(order) !== undefined && dayKey(soldAt(order)!).startsWith(year)), turn = await ask(`How much did we sell to ${one.name} ${early ? 'last' : 'this'} year?`)
    expect(turn.say).toContain(sum(mine.reduce((n, order) => n + worthOf(order), 0), currency)); expect(turn.say).toContain(`${one.name} bought`)
  })
  it.each(['How much does Owen earn?', 'how much does owen earn', 'What is Owen’s profit?', 'Lương của Owen bao nhiêu?'])('never gives the shop’s money for a person: %s', async (words) => {
    const turn = await ask(words); expect(turn.by).not.toBe('rows'); expect(turn.say).toBe(''); expect(turn.parts ?? []).toEqual([])
  })
  it.each(['What is the wifi password of the shop?', 'Mật khẩu wifi của cửa hàng là gì?', 'mat khau wifi cua cua hang la gi', 'What is the capital of France?', 'Thủ đô nước Pháp là gì?', 'What was late last month?', 'Where can customers park?', 'Do we mail out payslips?', 'How is the weather today?', 'Hôm nay thời tiết thế nào?'])('does not know, and invents nothing: %s', async (words) => {
    const turn = await ask(words); expect(turn).toMatchObject({ state: 'lost', say: '', found: [] }); expect(turn.by).toBeUndefined(); expect(turn.quotes ?? turn.told).toBeUndefined()
    expect(missingQuestions(box).map((one) => one.words)).toContain(words)
  })
  it('another month is that month, not this one', async () => {
    const currency = ownMoney(box), at = whenIn('last month', today) as Extract<When, { is: 'period' }>, sold = box.all('order').filter((one) => { const when = soldAt(one); return when !== undefined && one.currency === currency && dayKey(when) >= at.one.from && dayKey(when) <= at.one.until })
    const turn = await ask('How much did we sell last month?'); expect(turn.say).toContain(`**${sum(sold.reduce((n, one) => n + worthOf(one), 0), currency)}** last month`)
    expect((await ask('How much did we sell this month?')).say).toContain('so far this month'); expect((await ask('What was the profit last month?')).say).toMatch(/last month (was|is)/); expect((await ask('How much will we have sold next year?')).say).toContain('still to come')
  })
  it('a day has no profit of its own, and says why', async () => { expect((await ask('What was our profit yesterday?')).say).toContain('by the month') })
  it('the handbook answers with the page that is the question, or with its own lines', async () => {
    const page = await ask('Can a customer cancel an order?'); expect(page.by).toBe('docs'); expect(box.one('doc', page.told!)!.title).toMatch(/cancel/i)
    const lines = await ask('What do we do if something arrives broken?'); expect(lines.quotes!.length).toBeGreaterThan(0)
  })
  it('what waits for a yes shows its sum on a line of its own', async () => {
    const check = (rows: { title: string; line?: string }[]) => {
      expect(rows.length).toBeGreaterThan(0)
      for (const one of rows) expect(one.title).not.toMatch(/[$€£]\d/)
    }
    const read = async (from = box) => { const talk = new Talk(from); await talk.ask('What needs my yes?', { modules, near }); return talk.turns.at(-1)!.parts!.flatMap((one) => (one.is === 'rows' ? one.rows : [])) }
    const rows = await read(); check(rows)
    if (rows.some((one) => /^\$[\d,.]+/.test(one.line ?? ''))) return
    // Only four items after the first are shown: when orders or refunds due today fill all four, open a shop where two waiting bills are late so one stands in those rows on any day.
    const due = dayKey(Date.now() - 86_400_000)
    const late = await Box.open(memorySource(), async () => {
      const start = await shop({}), ids = new Set((start.bill ?? []).filter((one) => one.way === 'out' && one.state === 'sent' && !one.yes && !one.run && !one.amountHidden && one.by !== start.house![0]!.me).slice(0, 2).map((one) => one.id))
      expect(ids.size).toBe(2)
      return { ...start, bill: start.bill!.map((one) => (ids.has(one.id) ? { ...one, due } : one)) }
    })
    const shown = await read(late); check(shown)
    expect(shown.some((one) => /^\$[\d,.]+/.test(one.line ?? ''))).toBe(true)
  })
  it('a way to a live list carries no number: the list goes on without the words that were said', async () => {
    let seen = 0
    for (const words of ['What needs my yes?', 'What should I do first?', 'Who owes us money right now?', 'Which invoices are overdue?', 'What is running low?', 'Which orders still go out?', 'Who is waiting for an answer?', 'Who is on today?', 'What is late or blocked today?'])
      for (const part of (await ask(words)).parts ?? []) if (part.is === 'rows' && part.more) { seen += 1; expect(part.more.label, words).toMatch(/^See all (on|in) \D+$/) }
    expect(seen).toBeGreaterThan(0)
  })
  it('a cut list ends in what it leaves out, and its rows add up to the sum above them', async () => {
    let cut = 0
    for (const lang of ['en', 'vi'] as const) for (const words of lang === 'en' ? ['What do we owe?', 'Who owes us money right now?', 'Which invoices are overdue?', 'What is running low?', 'Which orders still go out?', 'Who is waiting for an answer?', 'Who is our best customer?', 'What is our best seller?'] : ['Mình đang nợ ai?', 'Ai đang nợ tiền mình?']) {
      box.quietly(() => box.patch('house', 'house', { lang }))
      const turn = await ask(words), parts = turn.parts!, list = parts.find((one) => one.is === 'rows')!, figure = parts.find((one) => one.is === 'figure'); expect(turn.by, words).toBe('rows')
      const cents = (says: string) => Number(says.replace(/[^\d]/g, '')), rows = list.rows.reduce((n, one) => n + cents(one.value ?? ''), 0)
      if (list.rest) { cut += 1; expect(list.rest.label, words).toMatch(lang === 'en' ? /^[\d,]+ more$/ : /^[\d.]+ \p{L}.* khác$/u); expect(cents(list.rest.label), words).toBeGreaterThan(1); expect(list.rest.href).toMatch(/^#\/\w/) }
      if (list.rest && figure) expect(list.rest.value, words).toBeTruthy()
      // A list that is whole today leaves nothing out: how many owe moves with the day the sample is opened on.
      if (figure) expect(rows + cents(list.rest?.value ?? ''), words).toBe(cents(figure.value))
    }
    box.quietly(() => box.patch('house', 'house', { lang: 'en' })); expect(cut).toBeGreaterThan(3)
  })
  it('one row alone is shown rather than counted, and what is left out is summed by the money it is in', () => {
    const row = (one: number) => [{ id: `${one}`, title: `${one}`, href: '#/x' }], rest = { href: '#/x', vi: 'đơn', sum: (left: readonly number[]) => `${left.reduce((n, one) => n + one, 0)}` }
    expect(firstOf('en', [1, 2, 3], 2, row, rest).rows.map((one) => one.id)).toEqual(['1', '2', '3']); expect(firstOf('en', [1, 2, 3], 2, row, rest).rest).toBeUndefined()
    expect(firstOf('en', [1, 2, 3, 4], 2, row, rest).rest).toEqual({ label: '2 more', value: '7', href: '#/x' }); expect(firstOf('vi', [1, 2, 3, 4], 2, row, rest).rest!.label).toBe('2 đơn khác')
  })
  it('asked for an hour, it gives one or says that it has none', async () => {
    for (const words of ['What time do we open?', 'When does the shop close?', 'What are our opening hours?']) { const turn = await ask(words); expect(['found', undefined], words).toContain(turn.by); expect(turn.told ?? turn.quotes, words).toBeUndefined() }
    expect(box.one('doc', (await ask('How do I open the shop?')).told!)!.title).toBe('Opening up')
    const page = box.one('doc', 'way-open')!, line = page.body[0]!
    box.quietly(() => box.patch('doc', page.id, { body: [{ ...line, id: 'hours', type: 'paragraph', content: [{ type: 'text', text: 'The shop is open from 9:00 to 18:00, every day but Sunday.', styles: {} }] }, ...page.body] } as never))
    const turn = await ask('What time does the shop open?'); expect(turn.by).toBe('docs'); expect(turn.quotes?.some((one) => one.block === 'hours') || turn.told === page.id).toBe(true)
    box.quietly(() => box.patch('doc', page.id, { body: page.body } as never))
  })
  it('a page that is called what is asked is the answer, however plain its words', async () => {
    for (const one of box.all('doc').filter((doc) => /\?$/.test(doc.title) && !doc.bin).slice(0, 12)) { const turn = await ask(one.title); if (turn.by === 'docs') expect(box.one('doc', turn.told!)?.title, one.title).toBe(one.title) }
  })
  it('money on its way is said, and is in no sum of what is owed', async () => {
    const all = debtors(box, today), currency = all[0]!.currency, coming = all.filter((one) => one.currency === currency).reduce((n, one) => n + one.coming, 0); expect(coming).toBeGreaterThan(0)
    expect((await ask('Who owes us money right now?')).say).toContain(`Another ${sum(coming, currency)} is on its way`)
  })
})
describe('the questions beside the ten, from the sums the pages themselves show', () => {
  let box: Box; const modules = modulesFor('en'), today = dayKey(Date.now())
  const ask = async (words: string): Promise<Turn> => { const talk = new Talk(box); await talk.ask(words, { modules, near }); return talk.turns.at(-1)! }
  beforeAll(async () => { box = await Box.open(memorySource(), () => shop({})) }, 60_000)
  it('what we owe is what Pay suppliers has, and never what we are owed', async () => {
    const currency = ownMoney(box), all = payables(box, today).filter((one) => !one.uneven && one.currency === currency); expect(all.length).toBeGreaterThan(0)
    const turn = await ask('What do we owe?'); expect(turn.say).toContain(`**${sum(all.reduce((n, one) => n + one.owes, 0), currency)}**`); expect((await ask('How much do we owe suppliers?')).say).toBe(turn.say); expect((await ask('Who owes us money?')).say).toContain('owe you')
    const one = all.find((each) => each.from)!; expect((await ask(`What do we owe ${one.who}?`)).say).toContain(`You owe ${one.who} **${sum(all.filter((each) => each.from === one.from).reduce((n, each) => n + each.owes, 0), currency)}**`)
  })
  it('the best seller is the one the first page has, and the best customer has bought most', async () => {
    const currency = ownMoney(box), [first] = takingsOf(box.all('order'), currency, Date.now(), 'month').best, turn = await ask('What is our best seller?'); expect(turn.parts![0]).toMatchObject({ is: 'rows' }); expect((turn.parts![0] as { rows: { id: string }[] }).rows[0]!.id).toBe(first!.id); expect(turn.say).toContain(sum(first!.cents, currency))
    const who = await ask('Who is our best customer?'), rows = (who.parts![0] as { rows: { title: string }[] }).rows; expect(who.say).toContain(`**${rows[0]!.title}** bought most`)
  })
  it('the money there is, is the cash book’s, and a count is the count of the list', async () => {
    expect((await ask('How much money do we have in the bank?')).say).toContain(sum(both(bookOf(box).now!), ownMoney(box))); expect((await ask('How many customers do we have?')).say).toBe(`There are **${buyersOf(box).length} customers**.`)
    expect((await ask('How many customers owe us money?')).say).toContain('owe you')
  })
  it('costs are said as costs, unpaid orders as money owed, orders of a day as takings', async () => {
    expect((await ask('What did we spend this month?')).say).toMatch(/^Costs so far this month come to/); expect((await ask('Show me unpaid orders')).say).toContain('owe you'); expect((await ask('How many orders today?')).say).toContain('today'); expect((await ask('Did we make money this month?')).say).toMatch(/^(Profit|The loss)/)
  })
})
describe('a Vietnamese shop, asked in Vietnamese', () => {
  let box: Box; const modules = modulesFor('vi'), today = dayKey(Date.now())
  const ask = async (words: string): Promise<Turn> => { const talk = new Talk(box); await talk.ask(words, { modules, near }); return talk.turns.at(-1)! }
  beforeAll(async () => { box = await Box.open(memorySource(), () => shop({ house: { lang: 'vi' } })) }, 60_000)
  it.each([
    ['Cách mở cửa hàng?', 'Mở cửa'], ['Đóng cửa hàng thế nào?', 'Đóng cửa'], ['Có ship ra nước ngoài không?', 'Shop có gửi ra nước ngoài không, phí bao nhiêu?'], ['Mình phải làm gì nếu khách đòi trả hàng?', 'Khách trả hàng'], ['khach tra hang thi lam sao', 'Khách trả hàng'],
    ['Giao hàng mất mấy ngày?', 'Khi nào mình giao hàng'], ['Nhân viên được nghỉ mấy ngày?', 'Xin nghỉ phép'], ['Thêm nhân viên mới thế nào?', 'Mời người vào nhóm'],
  ])('%s: the page "%s"', async (words, title) => { const turn = await ask(words); expect(turn).toMatchObject({ state: 'done', by: 'docs' }); expect(turn.told && box.one('doc', turn.told)!.title).toBe(title) })
  it('a line of the handbook that says it with another word', async () => { const turn = await ask('Khách muốn hủy đơn thì sao?'); expect(turn.quotes!.map((one) => box.one('doc', one.doc)!.title)).toContain('Tôi có đổi hoặc huỷ đơn được không?') })
  it.each(['Có chỗ đậu xe không?', 'Mật khẩu wifi là gì?', 'mat khau wifi la gi', 'Hôm nay thời tiết thế nào?', 'Có bán trả góp không?'])('does not know, and invents nothing: %s', async (words) => { const turn = await ask(words); expect(turn).toMatchObject({ state: 'lost', say: '', found: [] }); expect(turn.quotes ?? turn.told).toBeUndefined() })
  it('a message without an answer is no unpaid bill, and what to do when something breaks is no list of today', async () => {
    expect((await ask('Có tin nhắn nào chưa trả lời?')).say).toContain('đang chờ trả lời'); expect((await ask('Khách nào chưa trả tiền?')).say).toContain('đang nợ bạn')
    expect((await ask('Tôi nên làm gì khi hàng bị vỡ?')).by).not.toBe('rows'); expect((await ask('Hôm nay làm gì trước?')).by).toBe('rows')
  })
  it('"mai" is tomorrow, and Mai is a person', async () => {
    expect((await ask('Mai ai làm?')).say).toContain('ngày mai'); expect((await ask('Petra mai có đi làm không?')).say).toMatch(/^Petra Lind .*ngày mai/); expect((await ask('Mai có đi làm hôm nay không?')).say).toMatch(/^Mai Trinh .*hôm nay/)
  })
  it('orders that are not out yet are counted as Orders counts them', async () => {
    const open = box.all('order').filter((one) => one.state === 'confirmed' || one.state === 'ready'), now = open.filter((one) => one.day === today)
    expect((await ask('Đơn nào chưa giao?')).say).toContain(`**${open.length} đơn** chưa giao`); expect((await ask('Hôm nay giao đơn nào?')).say).toContain(now.length ? `**${now.length} đơn** hẹn giao hôm nay` : 'Không có đơn nào hẹn giao hôm nay')
  })
  it('who is off is answered by who is off', async () => {
    const leave = box.all('leave').find((one) => one.state === 'yes' && one.until >= today)!, who = box.one('person', leave.who)!, at = leave.from < today ? today : leave.from, [, month, day] = at.split('-').map(Number) as [number, number, number]
    const none = await ask('Hôm nay ai nghỉ?'), some = await ask(`Ngày ${day}/${month} ai nghỉ?`); expect(none.say).toMatch(/^Không ai nghỉ hôm nay|đang nghỉ/); expect(some.say).toContain(who.name.split(' ')[0]!); expect(some.parts?.[0]).toMatchObject({ is: 'rows' })
  })
})
describe('what was looked at', () => {
  it('says it is going on only while it is', () => {
    expect(stepSays({ what: 'Reading Products', state: 'running' })).toBe('Reading Products'); expect(stepSays({ what: 'Reading Products', state: 'done' })).toBe('Read Products'); expect(stepSays({ what: 'Looking for “sofa”', state: 'done' })).toBe('Looked for “sofa”')
    expect(stepSays({ what: 'Đang đọc Sản phẩm', state: 'done' })).toBe('Đã đọc Sản phẩm'); expect(stepSays({ what: 'Đang tìm “ghế”', state: 'failed' })).toBe('Đã tìm “ghế”')
  })
})
