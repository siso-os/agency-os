// origin: siso build. The morning paper: what the last working day came to, read off what is kept anyway. Whatever would be told first over
// coffee is the headline; a good day and a bad one are told the same way. Everybody's own copy holds what they may see and nothing else.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { hrefOf, rowName } from '../base/links.ts'
import type { Bill, Kept, Lang, Person } from '../base/model.ts'
import { seenBy } from '../base/seen.ts'
import { docSource, type DocSource } from '../docs/door.ts'
import { dayStart } from '../base/words.ts'
import { everyDue, type Due } from '../calls/who.ts'
import { tooLong } from '../inbox/threads.ts'
import { billSum, minor } from '../money/sums.ts'
import { between, bookOf, sumsOf, type Row as Moved } from '../cash/book.ts'
import { comingOf } from '../debts/owed.ts'
import { roomName } from '../talk/rooms.ts'
import { dayAt, dayKey, isDone, money, num } from '../fields/values.ts'
import { awayOn, daysOn } from '../time/hours.ts'
import { timesIn } from '../calendar/times.ts'
import { dayOf, live as lists, fallsOn } from '../checks/rounds.ts'
import { comingOn } from '../wins/road.ts'
import { hrefOn } from '../roles/pages.ts'
import { BOOKS, closedTo } from '../roles/sees.ts'
import type { NewsStory } from '../briefingnews/kinds.ts'
import { outsideOf } from '../briefingnews/view.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
export type Sort = 'money' | 'customer' | 'goal' | 'work' | 'people' | 'day'
export interface Story { id: string; sort: Sort; head: string; body: string; href?: string; who: string[]; worth: number; /** Of the thing itself, or of whom it is about. */ picture?: string; face?: string; figure?: string }
export interface Edition {
  /** The hours it tells of. After a weekend that is all of it. */ from: number; until: number; /** Counted from the first thing there is. */ number: number
  lead: Story; more: Story[]; /** Something somebody took or put here in those hours. */ photo?: Kept
  money?: { in: number; owed: number; late: number; lateMany: number; toPay: number; /** Eight weeks of what came in, this one last. */ weeks: { from: number; sum: number }[] }
  customers?: { wrote: number; answered: number; waiting: number; /** Minutes until the first answer, in the middle. */ wait?: number }
  work: { done: number; late: number; best?: { who: string; many: number } }
  today: { id: string; at: number; all?: boolean; title: string; who: string[]; href?: string }[]
  away: { who: string; until: string }[];
  /** How many things agents did. */ agents: { did: number }
  call?: Due; calls: number
  /** Three stories of the last day from the sources the owner picked (`briefingnews/`), as they came. */ outside: NewsStory[]
  /** Only the caller's own readable Knowledge items saved yesterday. */ savedYesterday: { id: string; title: string; href: string; source: DocSource; at: number }[]
  /** Total count of the caller's own saves yesterday (when more than 6). */ savedYesterdayTotal: number
}
/** The day before, and after days off the first of them. */
export function stretchOf(box: Pick<Box, 'one'>, now = Date.now()): { from: number; until: number } {
  const days = box.one('house', 'house')?.work?.days ?? [1, 2, 3, 4, 5], until = dayStart(now)
  let from = daysOn(until, -1)
  for (let n = 0; n < 6 && !days.includes((new Date(from).getDay() + 6) % 7 + 1); n += 1) from = daysOn(from, -1)
  return { from, until }
}
const middle = (all: number[]) => [...all].sort((a, z) => a - z)[Math.floor((all.length - 1) / 2)]
const first = (one: Person | undefined, lang?: Lang) => called(one, lang) || '…'

export function editionOf(box: Box, now = Date.now()): Edition {
  const house = box.one('house', 'house')!, lang: Lang = house.lang, t = (en: string, vi: string) => (lang === 'vi' ? vi : en), { from, until } = stretchOf(box, now), inside = (at: number | undefined): at is number => at !== undefined && at >= from && at < until
  const today = dayKey(now), onDay = (day: string | undefined) => !!day && inside(dayAt(day)), people = box.all('person'), me = box.one('person', box.me), human = people.filter((one) => !one.agent && !one.left), /** Whole money: nobody reads cents over coffee. */ cash = (sum: number, currency = house.currency) => minor(sum, currency, currency === house.currency).replace(/[.,]\d\d(?=\D*$)/, '')
  const stories: Story[] = [], add = (one: Omit<Story, 'who'> & { who?: string[] }) => stories.push({ ...one, ...(one.href && !hrefOn(box, one.href) ? { href: undefined } : {}), who: one.who ?? [] }), names = (all: string[]) => { const list = [...new Set(all)], some = list.slice(0, 3); return list.length > 3 ? t(`${some.join(', ')} and ${list.length - 3} more`, `${some.join(', ')} và ${list.length - 3} người nữa`) : new Intl.ListFormat(lang === 'vi' ? 'vi-VN' : 'en-GB').format(some) }

  // Money: only in the money of the house, and only for whoever sees all of it, for a sum of what one person took is not what came in. It is the
  // cash book's own sum, so a sale at the till is told like an invoice that was paid.
  const bills = box.all('bill').filter((one) => one.currency === house.currency), ours = bills.filter((one) => one.way === 'in'), sum = (all: Bill[]) => all.reduce((n, one) => n + billSum(one).all, 0), paid = ours.filter((one) => one.state === 'paid' && onDay(one.paid)), open = ours.filter((one) => one.state === 'sent')
  const standing = comingOf(box, house.currency, today)
  /** What is left to pay on these invoices, an order with two of them once: never the whole of a paper that is paid in part. */
  const left = (all: Bill[]) => { const ids = new Set(all.map((one) => one.id)); return standing.pieces.reduce((n, one) => (one.of === 'bill' && one.pot.bills.some((bill) => ids.has(bill.id)) ? n + one.owes : n), 0) }
  /** What is late of these invoices, by the same rule as "Who owes": money the customer has sent already is on its way, and not late. */
  const lateIn = (all: Bill[]) => { const ids = new Set(all.map((one) => one.id)); return standing.pieces.reduce((n, one) => (one.in === 'late' && one.of === 'bill' && one.pot.bills.some((bill) => ids.has(bill.id)) ? n + one.owes : n), 0) }, late = open.filter((one) => one.due < today && lateIn([one]) > 0)
  const shown = !closedTo(box, box.me, BOOKS, 'money'), rows = shown ? bookOf(box).rows : [], cameIn = (start: number, end: number) => sumsOf(between(rows, dayKey(start), dayKey(daysOn(end, -1)))).in
  const monday = daysOn(until, -((new Date(until).getDay() + 6) % 7)), weeks = Array.from({ length: 8 }, (_, n) => { const start = daysOn(monday, (n - 7) * 7); return { from: start, sum: cameIn(start, daysOn(start, 7)) } })
  const all = cameIn(from, until)
  if (all) {
    const told = between(rows, dayKey(from), dayKey(daysOn(until, -1))), keys = new Set(told.map((one) => one.key)), came = told.filter((one) => one.cents > 0 && !one.to && !keys.has(one.taken ?? one.takes ?? ''))
    const sale = (one: Moved) => { const pay = one.of === 'payment' ? box.one('payment', one.id) : undefined; return pay?.drawer && !pay.bill ? pay.order ?? pay.id : undefined }, till = came.filter(sale), sales = new Set(till.map(sale)).size, taken = sumsOf(till).in
    const rest = [...new Set(came.filter((one) => !sale(one) && one.of !== 'drawer' && one.of !== 'count').map((one) => one.who).filter(Boolean))]
    const best = paid.length === 1 && all === sum(paid) && came.every((one) => one.who === paid[0]!.who) ? paid[0] : undefined, still = !bills.length ? '' : open.length ? t(`${cash(left(open))} is still open.`, `Còn ${cash(left(open))} chưa về.`) : t('Nothing else is open.', 'Không còn khoản nào chưa trả.')
    const atTill = sales ? (sales === 1 ? t(`One sale at the till${taken === all ? '' : `: ${cash(taken)}`}.`, `Một lượt bán tại quầy${taken === all ? '' : `: ${cash(taken)}`}.`) : t(`${sales} sales at the till${taken === all ? '' : `: ${cash(taken)}`}.`, `${sales} lượt bán tại quầy${taken === all ? '' : `: ${cash(taken)}`}.`)) : ''
    add({ id: 'paid', sort: 'money', worth: 58 + Math.min(14, Math.log10(1 + all / 100) * 3), figure: cash(all),
      head: best ? t(`${best.who} paid ${cash(all)}`, `${best.who} đã trả ${cash(all)}`) : taken === all ? t(`The till took ${cash(all)}`, `Quầy thu ${cash(all)}`) : t(`${cash(all)} came in`, `${cash(all)} đã về`),
      body: [best ? t(`Invoice ${best.number} is settled${best.paid && best.paid <= best.due ? ', and on time' : ''}.`, `Hoá đơn ${best.number} đã thanh toán${best.paid && best.paid <= best.due ? ' đúng hạn' : ''}.`) : atTill, !best && rest.length ? t(`From ${names(rest)}.`, `Từ ${names(rest)}.`) : '', still].filter(Boolean).join(' '),
      href: best ? hrefOf(box, { of: 'bill', id: best.id }) : '#/cash' })
  }
  const missed = late.filter((one) => onDay(one.due))
  if (missed.length) { const [one] = missed; add({ id: 'missed', sort: 'money', worth: 47 + Math.min(12, Math.log10(1 + lateIn(missed) / 100) * 2.4), figure: cash(lateIn(missed)), head: missed.length === 1 ? t(`${one!.who} did not pay on time`, `${one!.who} chưa trả đúng hạn`) : t(`${missed.length} invoices went past their day`, `${missed.length} hoá đơn đã quá hạn`), body: t(`${cash(lateIn(missed))} was due. ${standing.late > lateIn(missed) ? `Together ${cash(standing.late)} is late now.` : 'It is the only one that is late.'}`, `${cash(lateIn(missed))} đã đến hạn. ${standing.late > lateIn(missed) ? `Tổng cộng ${cash(standing.late)} đang trễ.` : 'Đây là khoản trễ duy nhất.'}`), href: '#/calls' }) }

  // Goals, and work that is done.
  for (const one of box.all('goal')) if (inside(one.won?.at)) add({ id: one.id, sort: 'goal', worth: 92, head: t(`Reached: ${one.name}`, `Đã đạt: ${one.name}`), body: t(`Everybody who had a hand in it can be proud of this one. It took ${Math.max(1, Math.round((one.won!.at - dayAt(one.from)) / DAY))} days.`, `Mọi người góp sức đều có thể tự hào. Mất ${Math.max(1, Math.round((one.won!.at - dayAt(one.from)) / DAY))} ngày.`), who: one.won!.who, href: hrefOf(box, { of: 'goal', id: one.id }) })
  const tables = new Map(box.all('table').map((one) => [one.id, one])), done = box.all('row').filter((one) => !one.bin && inside(one.done)), by = new Map<string, number>()
  for (const one of done) for (const field of tables.get(one.table)?.fields ?? []) if (field.type === 'person') for (const who of [one.values[field.id]].flat()) if (typeof who === 'string') by.set(who, (by.get(who) ?? 0) + 1)
  const best = [...by].filter(([who]) => human.some((one) => one.id === who)).sort((a, z) => z[1] - a[1])[0]
  for (const row of done) {
    const table = tables.get(row.table)!, price = table.fields.find((one) => one.type === 'money'), worth = price ? num(row.values[price.id]) : 0, cover = table.fields.find((one) => one.type === 'picture'), who = table.fields.filter((one) => one.type === 'person').flatMap((one) => [row.values[one.id]].flat()).filter((one): one is string => typeof one === 'string')
    if (worth || cover) add({ id: row.id, sort: 'work', worth: 40 + Math.min(20, Math.log10(1 + worth) * 4), head: t(`${rowName(box, row.id)} is done`, `${rowName(box, row.id)} đã xong`), body: t(`${worth ? `Worth ${money(Math.round(worth), price?.currency ?? house.currency, true)}. ` : ''}${who.length ? `${names(who.map((id) => first(box.one('person', id))))} saw it through.` : ''}`, `${worth ? `Trị giá ${money(Math.round(worth), price?.currency ?? house.currency, true)}. ` : ''}${who.length ? `${names(who.map((id) => first(box.one('person', id), lang)))} đã hoàn thành.` : ''}`), who, href: hrefOf(box, { of: 'row', id: row.id }), picture: cover ? String([row.values[cover.id] ?? ''].flat()[0] ?? '') || undefined : undefined })
  }
  if (done.length > 2 && !stories.some((one) => one.sort === 'work')) add({ id: 'work', sort: 'work', worth: 34 + Math.min(10, done.length), head: t(`${done.length} things got finished`, `${done.length} việc đã xong`), body: best ? t(`${first(box.one('person', best[0]))} did ${best[1]} of them.`, `${first(box.one('person', best[0]), lang)} làm ${best[1]} việc trong số đó.`) : '', who: best ? [best[0]] : [], href: '#/tables' })

  // Customers: who wrote, how fast somebody answered, who booked and who called off.
  const guest = me?.access === 'guest', threads = guest ? [] : box.all('thread'), turns = guest ? [] : box.all('turn').filter((one) => inside(one.at)), waiting = threads.filter((one) => tooLong(one, house, now)), waits = threads.flatMap((one) => { const heard = turns.find((turn) => turn.thread === one.id && turn.way === 'in'), said = heard && box.all('turn').find((turn) => turn.thread === one.id && turn.way === 'out' && turn.at > heard.at); return heard && said ? [(said.at - heard.at) / 60_000] : [] })
  const wrote = new Set(turns.filter((one) => one.way === 'in').map((one) => one.thread)), fresh = threads.filter((one) => !one.unwanted && inside(one.made) && wrote.has(one.id))
  if (waiting.length) { const [one] = [...waiting].sort((a, z) => (a.since ?? 0) - (z.since ?? 0)); add({ id: 'waits', sort: 'customer', worth: 44 + Math.min(16, waiting.length * 4), head: waiting.length === 1 ? t(`${one!.who.name} waits for an answer`, `${one!.who.name} đang chờ trả lời`) : t(`${waiting.length} customers wait for an answer`, `${waiting.length} khách đang chờ trả lời`), body: waiting.length === 1 ? t('Nobody has written back yet.', 'Chưa ai trả lời.') : t(`${one!.who.name} has waited longest.`, `${one!.who.name} chờ lâu nhất.`), href: '#/inbox' }) }
  if (fresh.length) add({ id: 'fresh', sort: 'customer', worth: 32 + Math.min(16, fresh.length * 4), head: fresh.length === 1 ? t(`${fresh[0]!.who.name} wrote for the first time`, `${fresh[0]!.who.name} nhắn lần đầu`) : t(`${fresh.length} new people wrote to us`, `${fresh.length} khách mới nhắn cho mình`), body: names(fresh.map((one) => one.who.name)), href: hrefOf(box, { of: 'thread', id: fresh[0]!.id }) })
  const booked = guest ? [] : box.all('visit').filter((one) => inside(one.at) && one.state !== 'no' && one.state !== 'off')
  if (booked.length) add({ id: 'booked', sort: 'customer', worth: 36 + Math.min(16, booked.length * 4), head: booked.length === 1 ? t(`${booked[0]!.name} booked a time`, `${booked[0]!.name} đã đặt lịch`) : t(`${booked.length} people booked a time`, `${booked.length} người đã đặt lịch`), body: names(booked.map((one) => box.one('offer', one.offer)?.name ?? '').filter(Boolean)), href: '#/outside' })

  // People: whoever begins, whoever has been here so long today, whoever is back.
  for (const one of human) if (one.since === today && one.id !== box.me) add({ id: `new ${one.id}`, sort: 'people', worth: 74, head: t(`${first(one)} starts today`, `Hôm nay ${first(one, lang)} bắt đầu`), body: one.role ? t(`${one.role}. Say hello.`, `${one.role}. Hãy chào một câu.`) : t('Say hello.', 'Hãy chào một câu.'), who: [one.id], href: hrefOf(box, { of: 'person', id: one.id }), face: one.id })
  for (const { person, step } of comingOn(box, 0, 0, now)) add({ id: `road ${person.id}`, sort: 'people', worth: 52, head: t(`${first(person)} has been here for ${step.name}`, `${first(person, lang)} đã gắn bó ${step.name}`), body: t('Today is a good day to say thank you.', 'Hôm nay là dịp tốt để nói lời cảm ơn.'), who: [person.id], href: '#/wins/road', face: person.id })
  const gone = lists(box).filter((one) => !!one.time && fallsOn(one, dayKey(from)) && dayOf(box, one, dayKey(from)).some((round) => !round.done))
  if (gone.length) add({ id: 'undone', sort: 'day', worth: 41, head: gone.length === 1 ? t(`${gone[0]!.name} was not finished`, `${gone[0]!.name} chưa làm xong`) : t(`${gone.length} checklists were not finished`, `${gone.length} danh sách chưa làm xong`), body: gone.length === 1 ? t('Ask what got in the way.', 'Hãy hỏi xem có gì vướng.') : names(gone.map((one) => one.name)), href: '#/checks' })
  const loud = box.all('message').filter((one) => inside(one.at) && Object.values(one.marks).flat().length > 2).sort((a, z) => Object.values(z.marks).flat().length - Object.values(a.marks).flat().length)[0], room = loud && box.one('room', loud.room)
  if (loud && room?.kind === 'room') {
    const said = loud.words.replace(/@\[(\w+):([^\]]+)\]/g, (_, of: string, id: string) => (of === 'person' ? first(box.one('person', id)) : of === 'row' ? rowName(box, id) : '')).replace(/[*`_~#]/g, '').replace(/\s+/g, ' ').trim(), [quote = said] = said.match(/^.{12,90}?[.!?](?=\s|$)/) ?? [], where = roomName(room, box.me, new Map(people.map((one) => [one.id, one]))), many = new Set(Object.values(loud.marks).flat()).size
    add({ id: loud.id, sort: 'people', worth: 26 + Math.min(16, many * 2), head: t(`“${quote.slice(0, 90)}”`, `“${quote.slice(0, 90)}”`), body: t(`${first(box.one('person', loud.by))} in ${where}, and ${many} people had something to say to it.`, `${first(box.one('person', loud.by), lang)} trong ${where}, và ${many} người đã hưởng ứng.`), face: loud.by, href: hrefOf(box, { of: 'room', id: room.id, at: loud.id }) })
  }

  stories.sort((a, z) => z.worth - a.worth || a.id.localeCompare(z.id))
  // One thing of each sort first: three headlines about money are a bank statement.
  const seen = new Set<Sort>(), told = [...stories.filter((one) => !seen.has(one.sort) && !!seen.add(one.sort)), ...stories].filter((one, n, all) => all.indexOf(one) === n)
  const lead = told[0] ?? { id: 'quiet', sort: 'day' as const, worth: 0, who: [], head: t('A quiet day', 'Một ngày yên tĩnh'), body: t('Nothing that has to be told. That is news too.', 'Không có gì phải kể. Đó cũng là tin tốt.') }
  const photo = (box.all('file') as Kept[]).filter((one) => !one.bin && !one.of && inside(one.at) && one.type.startsWith('image/')).at(-1), due = guest ? [] : everyDue(box, now), until1 = daysOn(until, 1)
  const plan = timesIn(box, until, until1).filter((one) => !one.private || one.people.includes(box.me)).sort((a, z) => Number(!!a.all) - Number(!!z.all) || a.start - z.start), deeds = box.all('deed').filter((one) => inside(one.at) && box.one('person', one.by)?.agent), firstEver = Math.min(...box.all('person').map((one) => dayAt(one.since ?? today)), until)
  const absent = human.flatMap((one) => { const leave = awayOn(box.all('leave'), one.id, today); return leave ? [{ who: one.id, until: leave.until }] : one.away && one.away.until >= today ? [{ who: one.id, until: one.away.until }] : [] })
  const mySaves = box.all('doc')
    .filter((doc) => !doc.bin && !doc.space && !doc.selling && doc.by === box.me && inside(doc.made) && seenBy((of, id) => box.one(of, id), box.me, 'doc', doc))
    .sort((a, z) => z.made - a.made)
  const savedYesterday = mySaves.slice(0, 6).map((doc) => ({ id: doc.id, title: doc.title || t('Untitled', 'Chưa đặt tên'), href: `#/docs/${doc.id}`, source: docSource(doc), at: doc.made }))
  return {
    from, until, number: Math.max(1, Math.round((until - firstEver) / DAY) + 1), lead, photo, more: told.slice(1, 5),
    ...(shown && (bills.length || rows.length) ? { money: { in: all, owed: standing.total, late: standing.late, lateMany: late.length, toPay: sum(bills.filter((one) => one.way === 'out' && one.state === 'sent' && one.due <= dayKey(daysOn(until, 7)))), weeks } } : {}),
    ...(threads.length ? { customers: { wrote: wrote.size, answered: new Set(turns.filter((one) => one.way === 'out').map((one) => one.thread)).size, waiting: waiting.length, ...(waits.length ? { wait: Math.round(middle(waits)!) } : {}) } } : {}),
    work: { done: done.length, late: box.all('row').filter((one) => { const table = tables.get(one.table), field = table?.fields.find((each) => each.type === 'date' && each.due); return !one.bin && !!table && !!field && !!one.values[field.id] && String(one.values[field.id]) < today && !isDone(table, one) }).length, ...(best ? { best: { who: best[0], many: best[1] } } : {}) },
    today: plan.map((one) => { const href = hrefOf(box, { of: 'day', id: one.id }); return { id: one.id, at: one.start, all: one.all, title: one.title, who: one.people, ...(hrefOn(box, href) ? { href } : {}) } }), away: absent,
    agents: { did: deeds.filter((one) => one.state === 'done').length }, call: due[0], calls: due.length,
    outside: outsideOf(box, now),
    savedYesterday,
    savedYesterdayTotal: mySaves.length,
  }
}
/** What the phone says at breakfast: the headline, and the two figures one wants to know. */
export function inShort(box: Box, one: Edition): string {
  const lang = box.one('house', 'house')?.lang, vi = lang === 'vi', t = (en: string, viet: string) => (vi ? viet : en), away = one.away.map(({ who }) => first(box.one('person', who), lang))
  return [`${one.lead.head}.`, one.customers?.waiting && one.lead.id !== 'waits' ? t(`${one.customers.waiting} ${one.customers.waiting === 1 ? 'customer waits' : 'customers wait'}.`, `${one.customers.waiting} khách đang chờ.`) : '', one.today.length ? t(`${one.today.length} in the calendar.`, `${one.today.length} việc trong lịch.`) : '', away.length ? t(`Away: ${away.join(', ')}.`, `Vắng: ${away.join(', ')}.`) : ''].filter(Boolean).join(' ')
}
/** All of it as one would read it out. */
export function aloud(box: Box, one: Edition): string {
  const vi = box.one('house', 'house')?.lang === 'vi', end = (text: string) => (/[.!?…]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`)
  return [one.lead, ...one.more].map((story) => [story.head, story.body].filter(Boolean).map(end).join(' ')).concat(one.today.length ? [end(`${vi ? 'Hôm nay' : 'Today'}: ${one.today.slice(0, 4).map((each) => each.title).join(', ')}`)] : []).join('\n')
}
