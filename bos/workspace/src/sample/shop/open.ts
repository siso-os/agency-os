// origin: siso build. The made-up home shop as a whole workspace to look around in: what it sells, who works there and the year behind it. Fetched
// when it is asked for, never with the first page.
import { withCrew } from '../../deck/public.ts'
import { PEOPLE } from '@siso-blocks/bos'
import { configureRegion, setLocale } from '@siso-blocks/ui'
import { bare, zone } from '../../bare.ts'
import type { Box } from '../../base/box.ts'
import { worldOf } from '../../base/browser.ts'
import { headOf, morningOf, wordsOf } from '../../daily/morning.ts'
import type { Change, Day, Deed, Doc, Gate, Held, House, Kind, Kinds, Message, Room, Row, Start, Rate } from '../../base/model.ts'
import { write } from '../../docs/write.ts'
import { appsShop } from './apps.ts'
import { aroundOf } from './around.ts'
import { foundOf, thirdOf } from './found.ts'
import { frontOf, logoAt, OWN } from './front.ts'
import { helpOf } from './help.ts'
import { hiringOf } from './hiring.ts'
import { newsOf } from './news.ts'
import { banked } from './bank.ts'
import { comers, comingsOf } from './comings.ts'
import { crewOf } from './crew.ts'
import { paidOf } from './pay.ts'
import { weeksOf } from './weeks.ts'
import { dailyOf } from './daily.ts'
import { webshopOf } from './webshop.ts'
import { waysHere } from './ways.ts'
import { coins, shown, tableOf, taxOf, type Family } from './goods.ts'
import { cameShop } from './came.ts'
import { eveningShop } from './evening.ts'
import { marketedShop, thinned } from './marketing.ts'
import { budgetsFor } from './budgets.ts'
import { ledgerOf } from './ledger.ts'
import { repeating } from '../common/repeats.ts'
import { lentTo } from './repeats.ts'
import { afterOf } from './after.ts'
import { makingOf } from './making.ts'
import { deliverOf } from './deliver.ts'
import { lifeOf } from './life.ts'
import { countedSafe, moneyOf } from './money.ts'
import { papersOf } from './papers.ts'
import { questsOf } from './quests.ts'
import { coachOf } from './coach.ts'
import { trainingShop } from './training.ts'
import { departmentsShop } from './departments.ts'
import { buyerTable, makerTable, team } from './people.ts'
import type { Around } from './shapes.ts'
import { askedOf, unpricedIn, waitingOf } from './waiting.ts'
import { provedOf } from './proof.ts'
import { hatchesOf } from './hatches.ts'
import { loginsOf } from './logins.ts'
import { MAKES } from './makes.ts'
import { lateOf, posted, talked } from './talk.ts'
import { landedIn, newIn, nightIn, pricedOf, tagsIn, theirsIn, twiceIn } from './shelves.ts'
import { othersIn } from './supply.ts'
import { tradeOf } from './trade.ts'
import { STORES, say } from './words.ts'
import { dayOf, midnight, yearOf, type Year } from './year.ts'

export interface ShopAsked { house?: Partial<House>; /** Where the pictures lie. Left out: none. */ pictures?: string; /** Other goods than its own, for the example of one business: the same rooms and the same twelve kinds (`goods.json`). */ goods?: Family[]; seed?: number; orders?: number; now?: number }
const HOUR = 3_600_000, MINUTE = 60_000

export async function shopYear({ house = {}, seed, orders, now = Date.now(), goods: others }: ShopAsked = {}): Promise<{ year: Year; around: Around; rate: Rate[] }> {
  const goods = others ?? (await import('./goods.json')).default as unknown as Family[], lang = house.lang ?? 'en', currency = house.currency ?? 'USD', sold = yearOf({ now, currency, lang, goods, ...(seed === undefined ? {} : { seed }), ...(orders === undefined ? {} : { orders }) })
  const { rate = [], ...landed } = landedIn(sold.held, { now, lang, currency }), full = { ...sold.held, ...landed }, year: Year = { ...sold, held: { ...full, buy: [...full.buy!, ...nightIn({ held: full, levels: sold.levels }, now)] } }
  return { year, rate, around: aroundOf(year, { lang, currency }) }
}
/** What the workspace opens with. */
export async function shop(options: ShopAsked = {}): Promise<Start> {
  const asked: ShopAsked = { ...options, house: {
    transferWaitDays: 5,
    collections: {
      outcomes: ['answered', 'silent', 'promised', 'says'],
      carrierChannels: ['phone', 'other'], restDays: 2, deferPromises: true,
    },
    ...options.house,
  } }
  const { year, around, rate } = await shopYear(asked), { now, start, held } = year, lang = asked.house?.lang ?? 'en', currency = asked.house?.currency ?? 'USD', t = (en: string, vi: string) => say(lang, [en, vi]), name = asked.house?.name ?? OWN.name, dressed = name === OWN.name && (asked.house?.look ?? OWN.look) === OWN.look && !asked.goods, by = 'nora', at = (day: number, hour: number, minute = 0) => Math.min(now, midnight(now, day) + hour * HOUR + minute * MINUTE)
  const products = tableOf(year.items, { lang, currency, pictures: asked.pictures ?? '', by: 'mai', start, place: say(lang, STORES.back), levels: year.levels, coming: year.coming, lots: { on: dayOf(start), at: start } }), customers = buyerTable(year.buyers, { lang, currency, by, start }), suppliers = makerTable({ lang, by, start }), people = [...team(lang, (job) => PEOPLE.find((one) => one.name === job)?.url), ...comers(lang, now)], empty = bare({ lang, currency }), tasks = empty.table![0]!
  // A customer was last touched when they last bought something.
  const lately = new Map(held.order.map((one) => [one.row, one.steps.at(-1)!.at] as const)), row = [...newIn(thinned(products.rows, year.items), now, lang), ...twiceIn(products.rows, year.now, lang), ...customers.rows.map((one) => ({ ...one, at: lately.get(one.id) ?? one.at })), ...suppliers.rows]
  const gate: Gate[] = [{ id: 'g-price', on: 'row', table: products.table.id, does: 'change', fields: ['price', 'was'], who: 'owner', by, at: start }, { id: 'g-off', on: 'off', who: ['idris'], by, at: start }, { id: 'g-refund', on: 'refund', over: coins(150, currency), who: ['idris', '@g-office'], by, at: start }, { id: 'g-send', on: 'send', over: coins(2000, currency), who: 'above', by, at: start }]
  const deed: Deed[] = [], ask = <K extends Kind>(id: string, who: string, when: number, gates: string, of: K, was: Kinds[K] | null | undefined, next: (is: Kinds[K]) => Kinds[K], why: string) => { if (!was) return; const change: Change = { id: `${id}-1`, of, item: was.id, was, now: next(was), by: who, at: when }; deed.push({ id, by: who, at: when, tool: 'step', state: 'asks', told: '', changes: [change], gates: [gates], needs: 1, why }) }
  const slow = year.items.filter((item) => !item.was && item.family.price > 60 && !held.order.some((each) => each.at > midnight(now, -90) && each.lines.some((line) => line.stock === item.id))), priced = (percent: number) => (is: Row): Row => { const old = is.values.price as number, cut = shown(coins(Math.round(year.items.find((item) => item.id === is.id)!.family.price * (1 - percent / 100)), currency), currency); return { ...is, values: { ...is.values, price: cut, was: old } } }
  ask('y-slow', 'petra', at(0, 8, 10), 'g-price', 'row', row.find((each) => each.id === slow[0]?.id), priced(15), t('Nobody has bought one in three months.', 'Ba tháng rồi không ai mua.'))
  ask('y-sale', 'pip', at(-1, 16, 40), 'g-price', 'row', row.find((each) => each.id === slow[4]?.id), priced(10), t('Two other shops sell theirs for less.', 'Hai tiệm khác đang bán rẻ hơn.'))
  ask('y-off', 'bram', at(0, 7, 55), 'g-off', 'order', held.order.findLast((each) => each.state === 'confirmed' && year.ways.get(each.id) === 'trade') ?? held.order.findLast((each) => each.state === 'confirmed'), (is) => ({ ...is, state: 'cancelled', steps: [...is.steps, { id: `${is.id}-off`, to: 'cancelled', by: 'bram', at: at(0, 7, 55), why: t('They wrote that the opening is moved', 'Khách báo dời ngày khai trương') }] }), t('They wrote that the opening is moved to spring.', 'Khách báo dời ngày khai trương sang mùa xuân.'))
  const quote = around.quotes.find((each) => each.state === 'sent')!, draft = { id: 'i-first', way: 'in' as const, number: 'INV-1990', who: quote.who, row: quote.row, lines: quote.lines.map(({ words, count, price }, n) => ({ id: `l${n + 1}`, words, count: count + 10, price })), tax: taxOf(currency), taxIn: true, currency, sent: dayOf(now), due: dayOf(midnight(now, 14)), state: 'draft' as const, by: 'bram', at: at(-1, 15) }
  const struck = { ...draft, id: 'i-twice', number: 'INV-1989', sent: dayOf(midnight(now, -4)), due: dayOf(midnight(now, 10)), state: 'void' as const, at: at(-4, 11) }
  ask('y-send', 'bram', at(-1, 15, 5), 'g-send', 'bill', draft, (is) => ({ ...is, state: 'sent' }), t('They pay the whole of it before we order.', 'Khách trả đủ trước khi mình đặt hàng.'))

  const all = people.filter((one) => !one.left).map((one) => one.id), room = (id: string, title: string, about: string, who: string[], order: number, read: number): Room => ({ id, name: title, kind: 'room', about, people: who, order, read: { nora: read } }), said = (n: number, where: string, who: string, when: number, words: string, part: Partial<Message> = {}): Message => ({ id: `m${n}`, room: where, by: who, at: when, words, marks: {}, ...part })
  const rooms = [room('everyone', t('Everyone', 'Mọi người'), t('News for all of us', 'Tin cho cả nhà'), all, 1, at(-1, 20)), room('shops', t('Shops', 'Cửa hàng'), t('Both counters', 'Hai quầy'), ['nora', 'idris', 'lena', 'tomas', 'ayla', 'duc', 'mai'], 2, at(-1, 12)), room('back', t('Back store', 'Kho'), t('What comes, what goes', 'Hàng vào, hàng ra'), ['nora', 'mai', 'finn', 'rosa', 'kofi', 'petra', 'atlas'], 3, now), room('online', t('Online', 'Trực tuyến'), t('Web shop, posts, adverts', 'Web, bài đăng, quảng cáo'), ['nora', 'suki', 'pip', 'ink'], 4, now), room('office', t('Office', 'Văn phòng'), t('Money and papers', 'Tiền và giấy tờ'), ['nora', 'owen'], 5, now)]
  const message = [
    said(1, 'everyone', 'nora', at(-1, 17, 30), t('Best week of the year, and nobody dropped a vase. Thank you.', 'Tuần bán chạy nhất năm, và không ai làm vỡ chiếc bình nào. Cảm ơn mọi người.'), { marks: { hooray: ['idris', 'mai', 'lena', 'kofi'] } }), said(2, 'everyone', 'idris', at(0, 7, 40), t('Quayside opens an hour later today. The street is closed until ten.', 'Hôm nay Quayside mở trễ một tiếng. Đường bị chặn đến mười giờ.')),
    said(3, 'shops', 'lena', at(-1, 15, 10), t('Third person today who asks for the round table in oak.', 'Hôm nay đã có ba người hỏi bàn tròn gỗ sồi.')), said(4, 'shops', 'mai', at(-1, 15, 22), t('It comes with the next van.', 'Chuyến xe tới sẽ có.'), { marks: { yes: ['lena'] } }), said(5, 'shops', 'duc', at(0, 8, 5), t('The card reader at the second till is slow again.', 'Máy quẹt thẻ ở quầy hai lại chậm.')),
    said(6, 'back', 'finn', at(-2, 14), t('One box from Longtable was open. I counted twice, nothing is missing.', 'Một thùng của Longtable bị hở. Tôi đếm hai lần, không thiếu gì.')), said(7, 'back', 'petra', at(-1, 9, 20), t('I am calling them about the late one today.', 'Hôm nay tôi gọi hỏi về đơn trễ.')), said(8, 'online', 'ink', at(-1, 11), t('Two posts are ready for your yes.', 'Có hai bài đăng chờ bạn duyệt.')), said(9, 'online', 'nora', at(-1, 11, 12), t('The one with the chair is good. The other sounds like a recipe.', 'Bài về chiếc ghế hay đấy. Bài kia nghe như công thức nấu ăn.')),
  ]
  const plan = (id: string, title: string, day: number, hour: number, long: number, who: string[], tone: Day['tone'], more: Partial<Day> = {}): Day => ({ id, title, start: midnight(now, day) + hour * HOUR, end: midnight(now, day) + (hour + long) * HOUR, people: who, tone, by, ...more })
  const monday = -((new Date(now).getDay() + 6) % 7), day = [plan('e-week', t('The week ahead', 'Tuần này làm gì'), monday - 28, 9, .5, ['nora', 'idris', 'mai', 'petra', 'owen', 'suki', 'bram'], 'info', { repeat: { every: 'week', days: [1] } }), plan('e-van', t('Van to both shops', 'Xe đi hai cửa hàng'), monday - 28, 8, 1.5, ['kofi', 'mai'], 'warn', { repeat: { every: 'week', days: [1, 4] } }), plan('e-window', t('New window at Quayside', 'Trưng bày mới ở Quayside'), 1, 15, 2, ['idris', 'ayla', 'nora'], 'action'), plan('e-lamps', t('Wick & Wire ring about the new prices', 'Wick & Wire gọi về bảng giá mới'), 0, 11, .5, ['nora', 'petra'], 'neutral'), plan('e-books', t('Last week’s money, with Owen', 'Xem tiền tuần trước với Owen'), 0, 16, .75, ['nora', 'owen'], 'ok'), plan('e-hotel', t('The hotel by the sea: what they still need', 'Khách sạn bên biển: họ còn cần gì'), 1, 18, 1, ['nora', 'bram'], 'info', { place: t('Video call', 'Gọi video') }), plan('e-photos', t('Photos of the new rugs', 'Chụp ảnh thảm mới'), 3, 10, 3, ['suki'], 'ok'), ...around.purchases.filter((each) => each.state === 'open').slice(0, 5).map((each, n) => ({ ...plan(`e-in-${n}`, t(`${each.number} comes`, `${each.number} về`), 0, 0, 0, ['mai', 'petra'], 'neutral'), start: new Date(`${each.due}T08:00`).getTime(), end: new Date(`${each.due}T09:00`).getTime() }))]
  const doc: Doc[] = [{ id: 'welcome', parent: null, order: 1, title: t('About this shop', 'Về cửa hàng này'), icon: 'Store:action', by, at: now, made: start, star: true, body: write(t(`! action Lightbulb | ${name} is made up. Look around, change things, break something: it is yours to try.
## What is here
- Two shops, a back store and a web shop, with a year behind them
- 900 orders over the counter, on the web, through a marketplace and from trade customers
- Every piece in stock came in with a batch, and every order took it out of one
## Things to try
[ ] Sell something at the till
[ ] Open an order and take one thing back
[ ] See what has to be ordered
## Where the pictures are from
The photos are from the Amazon Berkeley Objects dataset, licence CC BY 4.0. Credit for the images: Amazon.com. We trimmed them, set them on white and made them smaller. The kitchen in the web shop and its newest things were drawn for this example. The names, prices and lines beside them are made up.`, `! action Lightbulb | ${name} là cửa hàng giả định. Cứ xem, sửa, thử thoải mái.
## Ở đây có gì
- Hai cửa hàng, một kho và một trang web, cùng một năm hoạt động
- 900 đơn hàng tại quầy, trên web, qua sàn và từ khách sỉ
- Món nào trong kho cũng thuộc một lô, và đơn nào cũng lấy hàng từ một lô
## Thử vài việc
[ ] Bán một món ở quầy
[ ] Mở một đơn hàng và nhận trả lại một món
[ ] Xem món nào cần đặt thêm
## Hình ảnh lấy từ đâu
Ảnh lấy từ bộ dữ liệu Amazon Berkeley Objects, giấy phép CC BY 4.0. Nguồn ảnh: Amazon.com. Chúng tôi đã cắt gọn, đặt lên nền trắng và thu nhỏ. Căn bếp trong cửa hàng web và các món mới nhất được vẽ riêng cho ví dụ này. Tên, giá và dòng hàng đi kèm đều là giả định.`)) }]
  /** The stores by the name their goods lie under. */
  const stores = { stores: [{ id: say(lang, STORES.back), name: say(lang, STORES.back), main: true as const, line: '9 Foundry Yard, Wexmoor' }, { id: say(lang, STORES.shop), name: say(lang, STORES.shop), line: '4 Mill Lane, Wexmoor' }, { id: say(lang, STORES.second), name: say(lang, STORES.second), line: '21 Quayside, Wexmoor' }] }
  const base: House = { ...empty.house![0]!, name, mark: 'Store', ground: 'first-light-harbour', line: t('Things for the home', 'Đồ dùng cho ngôi nhà'), look: OWN.look, ...(dressed ? { second: OWN.second } : {}), ...(asked.pictures && dressed ? { logo: logoAt(asked.pictures) } : {}), places: [...empty.house![0]!.places, '+making', '+repeats', '+help', '+hiring', '+news', '+quests', '+coach'], asks: { days: 2 }, sellsTheirs: true, nightBuys: { by, last: dayOf(year.now) }, points: { per: 1000, months: 12, gifts: [{ id: 'ten', name: t('10 off', 'Giảm 10'), points: 50, off: { cents: 1000 }, least: 5000 }, { id: 'tenth', name: t('10% off, up to 150', 'Giảm 10%, tối đa 150'), points: 300, off: { percent: '10' }, most: 15_000, least: 20_000 }] }, zone: zone(), hours: { days: [1, 2, 3, 4, 5, 6], from: '09:00', until: '18:00', soon: 60 }, off: { days: 12, per: 5, part: true }, daily: { from: dayOf(midnight(now, -60)), who: [], until: 33 * 60 }, work: { from: 9, until: 18, days: [1, 2, 3, 4, 5, 6] }, head: `${name}\n4 Mill Lane, Wexmoor\n+44 20 7946 0100`, till: { names: [say(lang, STORES.shop), say(lang, STORES.second)], tax: taxOf(currency), taxIn: true, foot: t('Thank you, and mind the step', 'Cảm ơn, và nhớ coi chừng bậc thềm') }, ...asked.house, currency, lang, me: by, ...stores }
  const out: Held = { house: [{
    callRestDays: { fresh: 2, pending: 4, interested: 7, retry: 2, winBack: 28 },
    survey: { responseDays: 7, gapDays: 28, minimum: 10 },
    makes: MAKES, liveSale: { minutes: 15, most: 5 }, contactReasons: ['talking/back', 'no/refused', 'no/wrong'],
    ...base,
  }], person: people, table: [products.table, customers.table, suppliers.table, { ...tasks, order: 4 }], row, ...held, order: askedOf(waitingOf(year, around, { lang, currency }), (id) => row.some((one) => one.id === id && one.values.asks === true), { lang, now: year.now }), bill: [...held.bill, draft, struck], ...unpricedIn(held), gate, deed, room: rooms, message, day, doc, ...marketedShop(year, around, { lang, currency }), site: [frontOf({ lang, currency, name, by, start, dressed, ...(asked.pictures && !asked.goods ? { pictures: asked.pictures } : {}) })] }
  // The bank reads the same bills and payments, and says on which of its days each one came.
  const lent = repeating(lentTo((name) => { const at = row.find((one) => one.table === 'customers' && one.values.name === name); return at && { id: at.id, email: String(at.values.email ?? '') } }, { lang, coins: (dollars) => coins(dollars, currency) }), { house: base, by: 'nora', now, bill: [...held.bill, draft, struck] })
  const bank = banked({ ...year.held, bill: [...year.held.bill, ...lent.bill] }, { now, currency, t }), half = bank.entry.find((one) => one.words.endsWith('FIRST HALF')), owes = half && lateOf(year).find((one) => one.who === half.who), talk = talked(year, row, owes?.id, lang)
  const more: Held = { ...bank, rate, bill: [...bank.bill, draft, struck], ...talk, deed: [...deed, ...talk.deed], supply: around.supply, pair: around.pair, rival: othersIn(year, currency), slip: around.slip, invoice: papersOf({ now, currency, supply: around.supply, pair: around.pair, buy: held.buy }) }
  // What a count put right, and what a load carried, says on which paper it stands.
  const counted = new Map([...around.counts.flatMap((one) => one.lines.flatMap((line) => (line.trip ? [[line.trip, one.id] as const] : []))), ...around.carries.flatMap((one) => one.trips.map((trip) => [trip, one.id] as const))]), trip = held.trip.map((one) => (counted.has(one.id) ? { ...one, order: counted.get(one.id)! } : one)), untraded: Start = { ...out, ...more, trip }, full: Start = { ...untraded, ...tradeOf(untraded, { now, lang, currency }) }
  const trade = { ...full, repeat: lent.repeat }
  const paid = countedSafe({ ...trade, ...moneyOf(full, { now, lang, currency }), budget: budgetsFor(full, { now, asks: 'owen' }) }, { now, currency }), booked = { ...paid, ...ledgerOf(paid, { now, lang, currency }) }
  const most: Start = { ...booked, ...deliverOf(booked, { now, lang, currency, ways: year.ways, buyers: year.buyers, coins: (dollars) => coins(dollars, currency) }), ...crewOf({ now, lang, currency }), ...paidOf(full, { now, lang, currency }), letter: posted(full, year) }, whole: Start = { ...most, ...webshopOf(most as Held, { now, lang, buyers: year.buyers }) }
  // This morning files did not go up, for three of them: one thing that is wrong, with one cause.
  const upload = (who: string, page: string, title: string, hour: number, minute: number, many = 1) => ({ id: `sn-${who}`, how: 'broke' as const, by: who, at: at(0, hour, minute), last: at(0, hour, minute + (many - 1) * 4), many, state: 'new' as const, words: '', page, title, error: 'Upload 413', version: 'h7Kq2mXa' })
  /** Three customers on the web met the same thing this morning: their form did not get through. */
  const met = { id: 'sn-form', how: 'outside' as const, by: '', at: at(0, 8, 42), last: at(0, 9, 31), many: 5, people: 3, sent: true as const, state: 'new' as const, words: '', page: '/o', error: 'Form 502' }
  const snag = [upload('mai', `#/tables/${products.table.id}`, t('Products', 'Sản phẩm'), 9, 0, 3), upload('tomas', '#/files', t('Files', 'Tệp'), 9, 26), upload('petra', '#/rooms', t('Rooms', 'Phòng'), 10, 5, 2), met]
  const living = { ...whole, ...lifeOf(whole, year, { lang, currency, pictures: asked.pictures ?? '', tasks, by }), daily: dailyOf(whole, { now, lang }) }, life = { ...living, ...afterOf(living, { now, lang, currency }) }, proved = provedOf(life, { now, lang, currency }), guides = waysHere(whole.person ?? [], { now, lang })
  const alive = { ...life, snag, ...proved, file: [...(life.file ?? []), ...proved.file!, ...(whole.file ?? []).filter((one) => one.shows)], doc: [...(life.doc ?? []), ...guides.doc], amend: guides.amend }
  const outside = hatchesOf(alive, { now, lang }), filled: Start = { ...alive, ...comingsOf(alive, { now, lang }), ...loginsOf({ now, lang }), hatch: outside.hatch, file: [...(alive.file ?? []), ...outside.file!], notice: [...(alive.notice ?? []), ...outside.notice!] }
  const { found, ...links } = cameShop(filled.order ?? [], filled.advert ?? [], filled.row ?? [], year, { lang, talks: filled.thread ?? [] })
  const from = { ...links, route: [...links.route, ...(filled.route ?? [])] }
  const there = { ...filled, ...eveningShop({ ...filled, ...from, house: filled.house!.map((one) => ({ ...one, found })) }, { now, lang }) }
  const seen = { ...there, ...foundOf(there, { now, lang }) }, known = { ...seen, ...helpOf(seen as Held, { now, lang }) }, weekly = { ...known, ...weeksOf(known, whole.shift ?? [], { now, lang, currency }) }, reckoned = { ...weekly, ...theirsIn(weekly as Held, now) }
  const helped = { ...reckoned, ...appsShop(reckoned, { now, lang }) }
  const sought = { ...helped, ...hiringOf(helped as Held, { now, lang, currency }) }
  const lettered = { ...sought, ...newsOf(sought as Held, { now, lang }) }
  const made = { ...lettered, ...makingOf(lettered as Held, { now, start: year.start, lang, currency }) }
  const crewed = withCrew({ ...made, ...greeted(made, now), tag: tagsIn(made.row ?? [], now, currency), steps: [...pricedOf(reckoned, year, currency), ...again(alive, now, lang)].sort((a, z) => a.at - z.at) }, now, { weeks: 51, room: 'office' })
  const played = questsOf(crewed, now, lang), coached = coachOf(crewed, now, lang)
  return { ...crewed, ...played, ...coached, ...trainingShop(crewed, now, lang), ...departmentsShop(crewed, now, lang), ...thirdOf(crewed, { now, lang }), file: [...(crewed.file ?? []), ...played.file!] }
}

/** What the crew did by hand this week again and again: every new customer marked as a private one, and the same words in a room each morning. */
function again(held: Held, now: number, lang: 'en' | 'vi'): Change[] {
  const homes = (held.row ?? []).filter((one) => one.table === 'customers' && one.values.kind === 'home').slice(-9), room = held.room!.find((one) => one.id === 'shops')!
  const marked = homes.map((row, n): Change => ({ id: `s-kind-${n}`, of: 'row', item: row.id, was: { ...row, values: { ...row.values, kind: undefined } }, now: row, by: n % 3 ? 'bram' : 'lena', at: midnight(now, -1 - Math.floor(n / 2)) + (10 + n % 5) * HOUR + n * MINUTE }))
  const greeted = [-5, -4, -3, -2, -1].map((back): Change => ({ id: `s-open${back}`, of: 'message', item: `s-open${back}`, was: null, now: { id: `s-open${back}`, room: room.id, by: 'lena', marks: {}, at: midnight(now, back) + 9 * HOUR + 40 * MINUTE, words: lang === 'vi' ? 'Quầy đã đếm tiền, cửa đã mở.' : 'Tills are counted, doors are open.' }, by: 'lena', at: midnight(now, back) + 9 * HOUR + 40 * MINUTE }))
  return [...marked, ...greeted].sort((a, z) => a.at - z.at)
}
/** The morning line is switched on and went to the room of the office at half past seven, with the sums as they stood then. */
function greeted(held: Held, now: number): Pick<Held, 'house' | 'message'> {
  const half = midnight(now) + (7 * 60 + 30) * MINUTE, at = half <= now ? half : midnight(now, -1) + (7 * 60 + 30) * MINUTE, house = held.house![0]!, box = worldOf(held) as Box, day = dayOf(at)
  // The sums are words in it, so they are written the way this house writes money.
  setLocale(house.lang); configureRegion({ currency: house.currency, timeZone: house.zone })
  const line: Message = { id: `morning ${day}`, room: 'office', by: 'nora', at, words: `${headOf(house.lang)}\n${wordsOf(morningOf(box, at), house.currency, house.lang)}`, marks: {} }
  return { house: [{ ...house, morning: { on: true, at: 7 * 60 + 30, room: 'office', by: 'nora', last: day } }], message: [...(held.message ?? []), line] }
}
