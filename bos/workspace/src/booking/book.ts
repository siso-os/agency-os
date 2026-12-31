// origin: siso build. What a customer does from outside, as edits: books, moves, calls off, writes, agrees, sends in a form. Whoever calls
// this waits their turn (the server's `inTurn`, a page's one box), and every time is looked up once more before it is taken.
import type { Box } from '../base/box.ts'
import { newId, type Came, type Day, type Kept, type Letter, type Offer, type Site, type Table, type Thread, type Turn, type Visit } from '../base/model.ts'
import { HOUR, MINUTE, dayAfter, fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { HEAP, heardFrom } from '../inbox/mail.ts'
import { samePhone, shown } from '../base/phones.ts'
import { rowFor } from '../inbox/threads.ts'
import { bothOf } from '../came/touch.ts'
import { makeRow } from '../fields/values.ts'
import { cleared, isLive, standing } from '../outside/asks.ts'
import { chosen, nearest, offerOf, runOf, slotAt, timesFor, type Slot } from './free.ts'
import { isTheirs, newKey, siteOf } from '../doors/keys.ts'
import { clockIn } from '../outside/say.ts'
import { letGoOf, moveOrder, orderFor } from './ahead.ts'

export interface Contact { name: string; phone?: string; email?: string; /** What brought them (`came/`). */ came?: Came }
const vi = (box: Box) => box.one('house', 'house')?.lang === 'vi'
/** Enough digits to be a phone. */
export const addressOk = (said: string) => { const n = said.replace(/\D/g, '').length; return n >= 7 && n <= 15 && /^[\d\s()+.\/-]+$/.test(said.trim()) }
export const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/
/** A talk in the chat window of our website is read by whoever began it, and any number can be typed there. */
const read = (one: Thread) => one.wire === 'web' && !!one.who.user
/** The talk of whoever has this number and this address: one that says another number is somebody else's. */
export const theirs = (box: Pick<Box, 'all'>, { phone, email }: Omit<Contact, 'name'>) => box.all('thread').filter((one) => { const mail = one.who.handle?.includes('@') ? one.who.handle.toLowerCase() : undefined, same = [phone && one.who.phone && samePhone(one.who.phone, phone), email && mail && mail === email.toLowerCase()].filter((each) => typeof each === 'boolean'); return !read(one) && same.length > 0 && same.every(Boolean) }).sort((a, z) => z.at - a.at)[0]
/** So many at one time for one customer; whoever needs more rings up. */
const MOST_HELD = 8
export const holdsMany = (box: Box, who: Omit<Contact, 'name'>, now: number, mine: (visit: string) => boolean = () => true) => { const thread = theirs(box, who); return !!thread && new Set(box.all('visit').filter((one) => one.thread === thread.id && (isLive(one) || one.state === 'waits') && one.end > now && mine(one.id)).map((one) => one.run ?? one.id)).size >= MOST_HELD }
/** The talk with whoever has this number or address, or a new one. Nothing of what we knew is told to them: anybody can type a number. */
export function talkOf(box: Box, { came, ...who }: Contact, now: number): Thread {
  const thread = talkWith(box, who, now); if (!came) return thread
  box.patch('thread', thread.id, { came: bothOf([thread.came, came]) }); return box.one('thread', thread.id)!
}
function talkWith(box: Box, { name, phone, email }: Contact, now: number): Thread {
  const had = theirs(box, { phone, email })
  if (had) return had
  // Somebody else's address beside a number of one's own makes nobody that somebody.
  const row = rowFor(box, { phone, email }), sure = row && [phone && { phone }, email && { email }].every((one) => !one || rowFor(box, one)?.id === row.id) ? row : undefined, known = sure && box.all('thread').find((one) => one.row === sure.id && !read(one) && !(phone && one.who.phone))
  return known ?? box.put('thread', { id: newId(), wire: 'web', who: { name, ...(phone ? { phone } : {}), ...(email ? { handle: email } : {}) }, state: 'waiting', read: {}, at: now, made: now, ...(sure ? { row: sure.id } : {}) })
}
/** A name, a number or an address they gave that we did not have: said in the talk, changed by nobody but us. */
export const unknown = (thread: Thread, { name, phone, email }: Contact) => [name === thread.who.name ? '' : name, phone && !(thread.who.phone && samePhone(thread.who.phone, phone)) ? shown(phone) : '', email && thread.who.handle?.toLowerCase() !== email.toLowerCase() ? email : ''].filter(Boolean).join(', ')
/** `ours`: it says what they did, and nobody has to answer it. */
export function said(box: Box, thread: Thread, words: string, now: number, { files, ours }: { files?: string[]; ours?: boolean } = {}): Turn {
  const turn: Turn = { id: newId(), thread: thread.id, way: 'in', by: '', at: now, words: words.slice(0, 8_000), ...(files?.length ? { files } : {}) }, last = box.one('thread', thread.id) ?? thread
  if (ours) box.put('thread', { ...last, at: now, knock: now })
  // On our own website there is no last word to count hours from; on WhatsApp only what came over WhatsApp counts.
  else { heardFrom(box, last, turn); box.patch('thread', thread.id, { heard: last.wire === 'web' ? now : last.heard, knock: now }) }
  return box.put('turn', turn)
}
export function cameIn(box: Box, site: Site | undefined, what: string, now: number) {
  if (site) box.patch('site', site.id, { came: { ...Object.fromEntries(Object.entries(site.came ?? {}).sort((a, z) => z[1] - a[1]).slice(0, 199)), [what]: now } })
}
export const tell = (box: Box, to: string | undefined, words: string, thread: string, now: number) => { if (to && box.one('person', to)) box.put('notice', { id: newId(), to, by: '', at: now, words, on: { of: 'thread', id: thread } }) }
const titleOf = (offer: Offer, name: string) => (offer.seats > 1 ? offer.name : `${offer.name}, ${name}`)
/** Its place in the calendar: a new event, or one more in the class that stands there. Until we said yes it waits there in another colour. */
function placed(box: Box, offer: Offer, slot: Slot, visit: Pick<Visit, 'name' | 'note' | 'state'>): string {
  if (slot.day) return slot.day
  const day: Day = { id: newId(), title: titleOf(offer, visit.name), start: slot.at, end: slot.at + offer.minutes * MINUTE, people: slot.who ? [slot.who] : [], tone: visit.state === 'asked' ? 'warn' : 'action', by: slot.who ?? offer.by, ...(slot.who ? { says: { [slot.who]: 'yes' as const } } : {}), ...(slot.book ? { books: [slot.book] } : {}), ...(visit.note && offer.seats < 2 ? { about: visit.note } : {}) }
  return box.put('day', day).id
}

export interface Booking extends Contact { at: number; zone: string; note?: string; who?: string; site?: string; /** A person has to say yes to this one. */ asks?: true; /** Other services in the same visit. */ more?: string[]; /** So many in all, when it comes back. */ times?: number; answers?: Visit['answers'] }
/** `missed`: of one that comes back, the times somebody else has. */
export type Booked = { visit: Visit; missed: number[] } | { near: Slot[] }
export function book(box: Box, one: Offer, { at, zone, note, who, site, more, times = 1, answers, asks, ...contact }: Booking, now = Date.now()): Booked {
  const offer = chosen(box, one, more), again = offer?.again ? Math.max(1, Math.min(MOST_AGAIN, Math.round(times))) : 1
  if (!offer) return { near: [] }
  const all = runOf(box, offer, at, again, { now, who }), first = all[0]?.slot
  if (!first) return { near: nearest(box, offer, at, { now, who }) }
  let visit!: Visit
  const missed: number[] = [], run = again > 1 ? newId() : undefined, about = [note, ...(answers ?? []).map((each) => `${each.words} ${each.said}`)].filter(Boolean).join('\n')
  box.together(() => {
    const thread = talkOf(box, contact, now), state = offer.asks || asks ? 'asked' : 'yes'
    for (const { at, slot } of all) {
      if (!slot) { missed.push(at); continue }
      const made = box.put('visit', { id: newId(), key: newKey(), offer: offer.id, day: placed(box, offer, slot, { name: contact.name, note: about, state }), thread: thread.id, name: contact.name, start: at, end: at + offer.minutes * MINUTE, zone, state, at: now, ...(slot.who ? { who: slot.who } : {}), ...(slot.book ? { book: slot.book } : {}), ...(note ? { note } : {}), ...(more?.length ? { more } : {}), ...(run ? { run } : {}), ...(answers?.length ? { answers } : {}) })
      visit ??= made
    }
    if (missed.length) visit = box.put('visit', { ...visit, missed })
    if (offer.deposit && offer.price) { const order = orderFor(box, offer, visit, thread, now); box.patch('visit', visit.id, { order: order.id }); visit = box.one('visit', visit.id)! }
    const words = `${state === 'asked' ? (vi(box) ? 'Xin đặt' : 'Asks for') : vi(box) ? 'Đã đặt' : 'Booked'}: ${offer.name}, ${all.filter((each) => each.slot).map((each) => clockIn(box, each.at)).join('; ')}`
    said(box, thread, [words, unknown(thread, contact), about].filter(Boolean).join('\n'), now, { ours: !about })
    tell(box, first.who, words, thread.id, now)
    cameIn(box, box.one('site', site) ?? siteOf(box, 'book'), `visit/${visit.id}`, now)
  })
  return { visit, missed }
}
/** Once a month for a year. */
export const MOST_AGAIN = 12

/** A full day: they wait for a time on it, whoever wrote first is asked first. */
export function waitFor(box: Box, offer: Offer, { day, zone, note, who, site, ...contact }: Contact & { day: string; zone: string; note?: string; who?: string; site?: string }, now = Date.now()): Visit {
  const own = zoneOf(box); let visit!: Visit
  box.together(() => {
    const thread = talkOf(box, contact, now), start = fromWall(wallOf(day), own)
    visit = box.put('visit', { id: newId(), key: newKey(), offer: offer.id, day: '', thread: thread.id, name: contact.name, start, end: fromWall(wallOf(dayAfter(day)), own), zone, state: 'waits', at: now, ...(who ? { who } : {}), ...(note ? { note } : {}) })
    const words = `${vi(box) ? 'Chờ chỗ trống' : 'Waits for a free time'}: ${offer.name}, ${clockIn(box, start).replace(/ \d\d:\d\d$/, '')}`
    said(box, thread, [words, unknown(thread, contact), note].filter(Boolean).join('\n'), now, { ours: !note })
    cameIn(box, box.one('site', site) ?? siteOf(box, 'book'), `visit/${visit.id}`, now)
  })
  return visit
}
/** How long a time that came free is kept for whoever was asked. */
export const HOLDS = 2 * HOUR
/** Whatever came free goes to whoever waited longest, one after the other: called off, moved, taken out of the calendar, or let go by the one before. */
export function passOn(box: Box, now = Date.now()): Visit[] {
  const out: Visit[] = [], open = box.all('visit').filter((one) => one.state === 'waits' && one.end > now && !(one.held && one.held.until > now)).sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1))
  for (const one of open) {
    const offer = box.one('offer', one.offer)
    if (!offer?.on || offer.bin) continue
    const slot = timesFor(box, offer, one.start, one.end, { now, who: one.who, not: one.id }).find((each) => each.at !== one.held?.at)
    if (!slot) continue
    const until = Math.min(now + HOLDS, slot.at - offer.soon * HOUR)
    out.push(box.put('visit', { ...one, held: { at: slot.at, until, ...(slot.who ? { who: slot.who } : {}), ...(slot.book ? { book: slot.book } : {}) } }))
  }
  return out
}
/** They take the time that was kept for them. Also a little late, as long as nobody else has it. */
export function take(box: Box, visit: Visit, now = Date.now()): { visit: Visit } | null {
  const offer = box.one('offer', visit.offer), at = visit.held?.at, slot = offer && at && visit.state === 'waits' ? slotAt(box, offer, at, { now, who: visit.who, not: visit.id }) : undefined
  if (!offer || !at || !slot) return null
  box.together(() => {
    const { held: _held, told: _told, ...rest } = visit, state = offer.asks ? 'asked' : 'yes', words = `${vi(box) ? 'Đã nhận giờ trống' : 'Took the free time'}: ${offer.name}, ${clockIn(box, at)}`
    box.put('visit', { ...rest, state, day: placed(box, offer, slot, { ...rest, state }), start: at, end: at + offer.minutes * MINUTE, ...(slot.who ? { who: slot.who } : {}), ...(slot.book ? { book: slot.book } : {}) })
    const thread = box.one('thread', visit.thread), now_ = box.one('visit', visit.id)!
    if (offer.deposit && offer.price && thread) box.patch('visit', visit.id, { order: orderFor(box, offer, now_, thread, now).id })
    if (thread) said(box, thread, words, now, { ours: true })
    tell(box, slot.who, words, visit.thread, now)
  })
  return { visit: box.one('visit', visit.id)! }
}
/** Somebody runs late: said to the other side, and the hour stays as it is. */
export function runLate(box: Box, visit: Visit, minutes: number, by: 'us' | 'them', now = Date.now()) {
  box.together(() => {
    box.patch('visit', visit.id, { late: minutes ? { minutes, by, at: now } : undefined })
    if (by === 'us' || !minutes) return
    const thread = box.one('thread', visit.thread), words = `${vi(box) ? `Đến muộn khoảng ${minutes} phút` : `Comes about ${minutes} minutes late`}: ${offerOf(box, visit)?.name ?? ''}, ${clockIn(box, visit.start)}`
    if (thread) said(box, thread, words, now, { ours: true })
    tell(box, visit.who, words, visit.thread, now)
  })
}
export function move(box: Box, was: Visit, at: number, now = Date.now(), who?: string): { visit: Visit } | { near: Slot[] } {
  const visit = standing(box, was), offer = offerOf(box, visit)!, slot = slotAt(box, offer, at, { now, not: visit.id, who })
  if (!slot) return { near: nearest(box, offer, at, { now, not: visit.id, who }) }
  box.together(() => {
    const day = box.one('day', visit.day), alone = day && !slot.day && !box.all('visit').some((one) => one.id !== visit.id && one.day === visit.day && isLive(one))
    // One that is only theirs keeps what was written into it.
    if (alone) box.put('day', { ...day, start: at, end: at + offer.minutes * MINUTE, people: [...day.people.filter((one) => one !== visit.who), ...(slot.who ? [slot.who] : [])], ...(slot.who ? { says: { ...day.says, [slot.who]: 'yes' } } : {}), ...(slot.book ? { books: [slot.book] } : {}) })
    const { who: _who, book: _book, late: _late, ...rest } = visit, to = alone ? visit.day : placed(box, offer, slot, visit)
    box.put('visit', { ...rest, day: to, start: at, end: at + offer.minutes * MINUTE, ...(slot.who ? { who: slot.who } : {}), ...(slot.book ? { book: slot.book } : {}) })
    if (!alone && to !== visit.day) cleared(box, visit)
    moveOrder(box, visit.order, at)
    const thread = box.one('thread', visit.thread), words = `${vi(box) ? 'Đã đổi giờ' : 'Moved'}: ${offer.name}, ${clockIn(box, visit.start)} → ${clockIn(box, at)}`
    if (thread) said(box, thread, words, now, { ours: true })
    for (const to of new Set([slot.who, visit.who])) tell(box, to, words, visit.thread, now)
    passOn(box, now)
  })
  return { visit: box.one('visit', visit.id)! }
}
/** `rest`: this one and all that come after it in the same row. */
export function callOff(box: Box, was: Visit, now = Date.now(), { rest }: { rest?: boolean } = {}) {
  const visit = standing(box, was), waits = visit.state === 'waits'
  if (!isLive(visit) && !waits) return
  const all = [visit, ...(rest ? restOf(box, visit) : [])]
  box.together(() => {
    let left = 0
    for (const one of all) { box.put('visit', { ...one, state: 'off', gone: 'them' }); if (!waits) cleared(box, one); left += letGoOf(box, one.order, now) }
    const thread = box.one('thread', visit.thread), words = [`${waits ? (vi(box) ? 'Không chờ nữa' : 'Waits no more') : vi(box) ? 'Đã huỷ' : 'Called off'}: ${offerOf(box, visit)?.name ?? ''}, ${all.map((one) => clockIn(box, one.start)).join('; ')}`, left ? (vi(box) ? 'Khách đã đặt cọc: trả lại hay giữ, bạn quyết định.' : 'A deposit was paid: give it back or keep it, that is yours to say.') : ''].filter(Boolean).join('\n')
    if (thread) said(box, thread, words, now, { ours: !left })
    if (!waits) for (const to of new Set(all.map((one) => one.who))) tell(box, to, words, visit.thread, now)
    passOn(box, now)
  })
}
/** Those after it that were booked with it and still stand. */
export const restOf = (box: Pick<Box, 'one' | 'all'>, visit: Visit) => (visit.run ? box.all('visit').filter((one) => one.run === visit.run && one.id !== visit.id && isLive(one)).map((one) => standing(box, one)).filter((one) => isLive(one) && one.start > visit.start).sort((a, z) => a.start - z.start) : [])
export interface Sent { id: string; name: string; type: string; size: number; url?: string; /** It says it is one thing and is another. */ odd?: true }
export function keepFiles(box: Box, files: Sent[], now: number): string[] {
  if (files.length && !box.one('folder', HEAP)) box.put('folder', { id: HEAP, name: vi(box) ? 'Khách gửi' : 'From customers', parent: null, tone: 'info' })
  return files.map((one) => box.put('file', { ...one, folder: HEAP, by: '', at: now } satisfies Kept).id)
}
/** They write on their own page, or from the front page with a name and a way to reach them. */
export function write(box: Box, thread: Thread, words: string, files: Sent[] = [], now = Date.now()) {
  box.together(() => { const last = box.one('thread', thread.id) ?? thread; said(box, last, words, now, { files: keepFiles(box, files, now) }); tell(box, last.whose, words.slice(0, 80), thread.id, now) })
}
export function ask(box: Box, contact: Contact, words: string, site?: Site, now = Date.now()) {
  box.together(() => { const thread = talkOf(box, contact, now), more = unknown(thread, contact); said(box, thread, more ? `${words}\n${more}` : words, now); cameIn(box, site, `thread/${thread.id}`, now); tell(box, thread.whose, words.slice(0, 80), thread.id, now) })
}
/** They put their name to a paper: it stands in the talk with them too. */
export function wasSigned(box: Box, letter: Letter, now = Date.now()) {
  const thread = letter.signed && box.all('thread').find((one) => isTheirs(letter, one))
  if (thread) said(box, thread, `${vi(box) ? 'Đã ký' : 'Signed'}: ${letter.sheet.title} (${letter.signed!.name})`, now, { ours: true })
}
/** Makes the row and, when it says who they are, the customer. */
export function fillIn(box: Box, site: Site, table: Table, values: Record<string, unknown>, files: Record<string, Sent[]>, now = Date.now(), came?: Came) {
  box.together(() => {
    for (const [field, some] of Object.entries(files)) { const ids = keepFiles(box, some, now); values = { ...values, [field]: table.fields.find((one) => one.id === field)?.type === 'picture' ? `kept:${ids[0]}` : ids } }
    const row = makeRow(box, table, values)
    box.patch('row', row.id, { outside: true, ...(came ? { came } : {}) })
    const at = (type: string) => { const field = table.fields.find((one) => one.type === type && values[one.id]); return field && String(values[field.id]) }, phone = at('phone'), email = at('email')
    cameIn(box, site, `row/${row.id}`, now)
    if (!phone && !email) return
    const first = table.fields[0], thread = talkOf(box, { name: String((first && values[first.id]) || phone || email), phone, email, ...(came ? { came } : {}) }, now)
    // A talk that was there before is not given a row by whoever typed its number.
    if (!thread.row && thread.made === now) box.patch('thread', thread.id, { row: row.id })
    said(box, box.one('thread', thread.id)!, `${vi(box) ? 'Đã điền' : 'Filled in'}: ${site.title || table.views.find((one) => one.id === site.view)?.name || table.name}`, now)
  })
}
