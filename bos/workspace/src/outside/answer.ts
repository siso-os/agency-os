// origin: siso build. One question from outside, one answer: which page an address is, and what is done with what was sent. No server in
// here and no page: both ask this, so what works in the window of a workspace works at the door of the world.
import type { Field, Letter, Site, Thread, Visit } from '../base/model.ts'
import { digits, numberOf } from '../base/phones.ts'
import { rowName } from '../base/links.ts'
import { dayAfter, dayIn } from '../calendar/times.ts'
import { readNumber } from '../base/number.ts'
import { addressOk, EMAIL, ask, book, callOff, fillIn, holdsMany, move, runLate, take, waitFor, wasSigned, write, type Contact, type Sent } from '../booking/book.ts'
import { askForm, front, goodsOf, page, partsOf, sorry, tooMuch, top, tr, type Ctx } from './draw.ts'
import { isLive, standing } from './asks.ts'
import { feedFile } from '../booking/feeds.ts'
import { chosen, mayChange, offered, offerOf, slotAt } from '../booking/free.ts'
import { how, howCase, said, saidCase } from './how.ts'
import { handIn, hatchPage } from '../hatch/door.ts'
import { answerList, listPage, picturesOf as facesOf } from '../talent/door.ts'
import { calendarOf } from '../booking/ical.ts'
import { behind, newKey, siteOf } from '../doors/keys.ts'
import { opened, signLetter } from '../print/letters.ts'
import { claimPage, returnPage, maySay, onQuote, sayWrong, sheetPage, wrongPage } from './after.ts'
import { askPage, filmOf, onPiece, onWish, picturesOf, piecePage, sawPiece, sentFor } from './bespoke.ts'
import { manage } from './plans.ts'
import { dealPage, onAsk, manageDeal } from './retainer.ts'
import { asLetter } from '../print/older.ts'
import { picturesOn, reader, shut } from '../print/reader.ts'
import { choose, counts, details, followed, form, formOf, gate, gone, list, mine, moving, needs, talkFor, thanks, visit, wait, type Had, type Query } from './pages.ts'
import { safe } from '../docs/html.ts'

export interface Form { values: Record<string, string[]>; files: Record<string, Sent[]> }
export interface Answer { html: string; status: number; title: string
  /** Where they stand now, when that is another address than the one asked for. */
  to?: string; /** Whose page this device may open from now on. */ knows?: string
  /** An event for their own calendar. */ ics?: string }
const one = (sent: Form | undefined, name: string, most = 160) => (sent?.values[name]?.[0] ?? '').replace(/\p{Cc}/gu, (each) => (each === '\n' ? each : ' ')).trim().slice(0, most)
/** What an address may ask: a day, a month and an hour that are some, or nothing. */
const DAYS = /^2\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, MONTHS = /^2\d{3}-(0[1-9]|1[0-2])$/
const selection = (sent: Form) => ({ plan: one(sent, 'plan'), version: one(sent, 'version'), action: one(sent, 'action'), amount: one(sent, 'amount'), line: one(sent, 'line') })
const moment = (said: unknown, now: number) => { const at = typeof said === 'string' && /^\d{12,14}$/.test(said) ? Number(said) : NaN; return Math.abs(at - now) < 1000 * 86_400_000 ? at : NaN }
const cleaned = (q: Query, now: number): Query => ({ ...q, d: DAYS.test(q.d ?? '') ? q.d : undefined, m: MONTHS.test(q.m ?? '') ? q.m : undefined, at: moment(q.at, now) ? q.at : undefined })
export const MOST_FILES = 3, FILE_BYTES = 10 * 1024 * 1024
/** Pictures and papers. A page or a program is not taken from a stranger. */
export const TAKEN = /^(image\/(png|jpeg|gif|webp|avif|heic)|application\/(pdf|zip|msword|vnd\.openxmlformats[\w.-]+|vnd\.oasis[\w.-]+)|text\/(plain|csv)|audio\/[\w.+-]+|video\/(mp4|webm|quicktime))$/

/** Each form gets a key of its own as it opens, so the same press twice is one (`server/once.ts`). */
const keyed = (html: string) => html.replace(/<form\b[^>]*method="post"[^>]*>/g, (form) => `${form}<input type="hidden" name="once" value="${newKey()}">`)
export function answer(on: Ctx, path: string[], asks: Query, sent?: Form): Answer {
  const q = cleaned(asks, on.now), t = tr(on), [key = '', ...rest] = path, found = behind(on.box, key), front_ = siteOf(on.box, 'front'), name = front_?.title || on.box.one('house', 'house')!.name
  const say = (html: string, title = name, more: Partial<Answer> = {}): Answer => ({ html: keyed(html), title: title === name ? name : `${title}, ${name}`, status: 200, ...more })
  const none = () => say(gone(on), name, { status: 404 })
  if (!found) return none()
  // The box nobody sees was filled in: a machine. It is told that all went well.
  if (sent && one(sent, 'website')) return say(thanks(on, 'site' in found ? found.site : undefined))
  if (sent && rest[0] !== 'in' && rest[0] !== 'seen' && on.slow('send')) return say(sorry(on, tooMuch(on), key), name, { status: 429 })
  if ('feed' in found) return sent ? none() : say('', name, { ics: feedFile(on.box, found.feed, on.now) })
  if ('letter' in found) return onLetter(on, found.letter, rest, sent, say, none)
  if ('visit' in found) return onVisit(on, found.visit, rest, q, sent, say, none)
  if ('thread' in found) return onMine(on, found.thread, key, rest, sent, say, none)
  if ('claim' in found) {
    if (!sent) return rest[0] ? none() : say(claimPage(on, found.claim), found.claim.what)
    if (rest[0] !== 'yes') return none()
    const { html, status } = onQuote(on, found.claim, one(sent, 'say', 3), one(sent, 'of', 20)); return say(html, found.claim.what, { status, to: key })
  }
  if ('made' in found) {
    const title = t('Have one made', 'Đặt làm riêng'); if (rest[0] && (rest[0] !== 'send' || !sent)) return none()
    if (!sent) return say(askPage(on, found.made), title)
    const { html, status, piece } = onWish(on, found.made, { sort: one(sent, 'sort', 80), fast: one(sent, 'fast', 3), words: one(sent, 'words', 2000), exact: one(sent, 'exact', 160), avoid: one(sent, 'avoid', 160), wants: one(sent, 'wants', 10), name: one(sent, 'name', 80), reach: one(sent, 'reach', 120), pics: sent.files.pics ?? [] }); return say(html, title, { status, ...(piece ? { to: piece.key } : {}) })
  }
  if ('commission' in found) {
    const { commission } = found, { title } = commission
    if (!sent) return rest[0] ? none() : say(piecePage(on, commission), title)
    if (rest[0] === 'seen') { sawPiece(on, commission); return say(piecePage(on, on.box.one('commission', commission.id)!), title, { to: key }) }
    if (rest[0] !== 'say' && rest[0] !== 'sent') return none()
    const { html, status } = rest[0] === 'sent' ? sentFor(on, commission) : onPiece(on, commission, { say: one(sent, 'say', 3), of: one(sent, 'of', 40), why: one(sent, 'why', 2000) }); return say(html, title, { status, to: key })
  }
  if ('deal' in found) {
    const { deal } = found; if (!sent) return rest[0] ? none() : say(dealPage(on, deal), deal.who)
    if (rest[0] === 'manage' && !rest[1]) {
      const { html, status } = manageDeal(on, deal, selection(sent))
      return say(html, deal.who, { status, to: key })
    }
    if (rest[0] !== 'ask') return none()
    const { html, status } = onAsk(on, deal, { words: one(sent, 'words', 1000), many: one(sent, 'many', 6) }); return say(html, deal.who, { status, to: key })
  }
  if ('errand' in found) return sent || rest[0] ? none() : say(sheetPage(on, found.errand), found.errand.about || found.errand.number)
  if ('bought' in found) {
    if (rest[0] === 'return' && !rest[1] && found.bought.state === 'over') {
      const { html, status } = returnPage(on, found.bought, sent && { lines: sent.values.line ?? [], way: one(sent, 'way'), words: one(sent, 'words', 1500), counts: sent.values })
      return say(html, t('Return or swap items', 'Trả hoặc đổi hàng'), { status, to: `${key}/return` })
    }
    const title = t('Something is wrong', 'Báo hỏng'); if (rest[0] !== 'wrong' || rest[1] || !maySay(found.bought)) return none()
    if (!sent) return say(wrongPage(on, found.bought), title)
    const { html, status, claim } = sayWrong(on, found.bought, { line: one(sent, 'line', 60), words: one(sent, 'words', 1500), photos: sent.files.photos ?? [] }); return say(html, title, { status, ...(claim ? { to: claim.key } : {}) })
  }
  if ('asked' in found) {
    const title = t('How is it?', 'Bạn thấy thế nào?'); if (rest[0] && (rest[0] !== 'how' || !sent)) return none()
    if (!sent) return say(how(on, found.asked), title)
    const { html, status } = said(on, found.asked, { score: one(sent, 'score', 1), words: one(sent, 'words', 1000), photos: sent.files.photos ?? [], may: one(sent, 'may', 3) === 'yes' }); return say(html, title, { status, to: key })
  }
  if ('askedCase' in found) {
    const title = t('How is it?', 'Bạn thấy thế nào?'); if (rest[0] && (rest[0] !== 'how' || !sent)) return none()
    if (!sent) return say(howCase(on, found.askedCase), title)
    const { html, status } = saidCase(on, found.askedCase, { score: one(sent, 'score', 1), words: one(sent, 'words', 1000) }); return say(html, title, { status, to: key })
  }
  if ('hatch' in found) {
    const { hatch } = found, title = t('Send files', 'Gửi tệp'), given = (sent?.files.files ?? []).slice(0, MOST_FILES).map(({ id, name, type, size, odd }) => ({ id, name, type, size, ...(odd ? { odd } : {}) }))
    if (rest[0] && (rest[0] !== 'send' || !sent)) return none()
    if (!sent) return say(hatchPage(on, hatch), title)
    if (!given.length) return say(hatchPage(on, hatch, { wrong: t('Choose a file first.', 'Hãy chọn tệp trước.') }), title, { status: 422 })
    const had = hatch.came?.length ?? 0, now = handIn(on, hatch, given)
    return say(hatchPage(on, now, { sent: now.came!.slice(had).map((each) => each.name) }), title, { to: key })
  }
  if ('shortlist' in found) {
    const { shortlist } = found; if (rest[0] && (rest[0] !== 'like' || !sent)) return none()
    return sent ? say(listPage(on, answerList(on, shortlist, (sent.values.like ?? []).slice(0, 40), one(sent, 'words', 1000)), true), shortlist.title, { to: key }) : say(listPage(on, shortlist), shortlist.title)
  }
  const { site } = found
  if (site.kind === 'form') return onForm(on, site, rest, sent, say, none)
  const [a, b] = site.kind === 'book' ? ['book', rest[0]] : rest
  if (!a) return say(front(on, site))
  if (a === 'ask' && !partsOf(site).find((each) => each.id === 'ask')?.off) return asking(on, site, b, sent, say, none)
  if (a !== 'book') return none()
  if (!b) return say(list(on, site, q.who), t('Book', 'Đặt lịch'))
  const base = offered(on.box).find((each) => each.id === b), here = `${key}${site.kind === 'front' ? '/book' : ''}/${b}`, more = (sent ? one(sent, 'w', 400) : q.w ?? '').split(',').filter(Boolean).slice(0, 8)
  if (!base) return none()
  // What was added goes only when all of it can be had together.
  const both = chosen(on.box, base, more), offer = both ?? base, asks_ = both ? q : { ...q, w: undefined }, reads = (): Had => ({ name: one(sent, 'name'), phone: one(sent, 'phone', 40), email: one(sent, 'email') })
  const lacks = (had: Had) => { const wrong: Record<string, string> = {}
    if (!had.name) wrong.name = t('Your name, please.', 'Xin cho biết tên.')
    if (had.phone && !addressOk(had.phone)) wrong.phone = t('That is not a whole number.', 'Số này chưa đủ.')
    if (had.email && !EMAIL.test(had.email)) wrong.email = t('That address is not complete.', 'Địa chỉ này chưa đúng.')
    if (!had.phone && !had.email) wrong.phone = t('One of the two, so we can reach you.', 'Cần một trong hai để liên lạc.')
    return wrong }
  const reachOf = (had: Had) => ({ ...(had.phone ? { phone: numberOf(on.box, had.phone) } : {}), ...(had.email ? { email: had.email } : {}), ...(on.came ? { came: on.came } : {}) })
  const wait_ = site.kind === 'book' ? rest[1] : rest[2]
  if (wait_) {
    const day = sent ? one(sent, 'day', 10) : q.d ?? '', who = (sent ? one(sent, 'who') : q.who) || undefined, today = dayIn(on.now, on.box.one('house', 'house')!.zone)
    if (wait_ !== 'wait' || !base.waits || !DAYS.test(day) || day < today || day > dayAfter(today, base.ahead)) return none()
    const path_ = `${here}/wait`, asked = { ...q, d: day, who: who && base.who.includes(who) ? who : undefined }
    if (!sent) return say(wait(on, site, base, path_, asked), base.name)
    const had = reads(), wrong = lacks(had), reach = reachOf(had)
    if (Object.keys(wrong).length) return say(wait(on, site, base, path_, asked, had, wrong), base.name, { status: 422 })
    if (on.slow('book') || holdsMany(on.box, reach, on.now, on.mine)) return say(sorry(on, tooMuch(on), here), base.name, { status: 429 })
    const visit_ = waitFor(on.box, base, { day, zone: on.zone, name: had.name!, ...reach, ...(asked.who ? { who: asked.who } : {}), site: site.id }, on.now)
    return say(visit(on, visit_), base.name, { to: visit_.key })
  }
  if (!sent) return q.at ? (slotAt(on.box, offer, Number(q.at), { now: on.now, who: q.who }) ? say(details(on, site, offer, here, asks_), offer.name) : say(choose(on, site, offer, here, { ...asks_, at: undefined }, base), offer.name)) : say(choose(on, site, offer, here, asks_, base), offer.name)
  const asked_ = (offer.questions ?? []).filter((each) => each.words.trim()), had: Had = { ...reads(), note: one(sent, 'note', 1000), times: one(sent, 'times', 3) || '1', answers: Object.fromEntries(asked_.map((each) => [each.id, one(sent, `q-${each.id}`, 300)])) }, wrong = lacks(had), at = moment(one(sent, 'at'), on.now), who = one(sent, 'who') || undefined, asked: Query = { at: String(at), who, w: more.join(','), zone: q.zone }
  for (const each of asked_) {
    const said = had.answers![each.id]!, may = each.kind === 'yes' ? [t('Yes', 'Có'), t('No', 'Không')] : each.kind === 'pick' ? each.options ?? [] : undefined
    if (each.need && !said) wrong[`q-${each.id}`] = t('This one is needed.', 'Mục này bắt buộc.')
    else if (said && may && !may.includes(said)) wrong[`q-${each.id}`] = t('That does not look right.', 'Nội dung này chưa đúng.')
  }
  if (!Number.isFinite(at)) return none()
  // What they added cannot be had together any more: they see what they get before they book it.
  if (more.length && !both) return say(details(on, site, offer, here, { ...asked, w: undefined }, had, wrong), offer.name, { status: 409 })
  if (Object.keys(wrong).length) return say(details(on, site, offer, here, asked, had, wrong), offer.name, { status: 422 })
  const reach = reachOf(had), answers = asked_.flatMap((each) => (had.answers![each.id] ? [{ words: each.words, said: had.answers![each.id]! }] : []))
  // An hour taken by somebody who does not come is an hour lost, so there are only so many for one.
  // Whoever fills up a number that is not theirs has used up their own, and the owner of the number still gets one: a person looks at it first.
  if (on.slow('book') || holdsMany(on.box, reach, on.now, on.mine)) return say(sorry(on, tooMuch(on), here), offer.name, { status: 429 })
  const done = book(on.box, base, { at, zone: on.zone, name: had.name!, ...reach, ...(had.note ? { note: had.note } : {}), who, site: site.id, ...(more.length ? { more } : {}), times: Number(had.times) || 1, ...(answers.length ? { answers } : {}), ...(holdsMany(on.box, reach, on.now) ? { asks: true } : {}) }, on.now)
  if ('near' in done) return say(details(on, site, offer, here, asked, had, {}, done.near), offer.name, { status: 409 })
  return say(visit(on, done.visit), offer.name, { to: done.visit.key })
}
type Say = (html: string, title?: string, more?: Partial<Answer>) => Answer
/** A paper that was sent: read, and signed once. Looking is counted when somebody has it before them, so a chat that fetches a preview is nobody. */
function onLetter(on: Ctx, letter: Letter, [a]: string[], sent: Form | undefined, say: Say, none: () => Answer): Answer {
  const { title } = letter.sheet, now = () => on.box.one('letter', letter.id)!
  if (!sent) return a ? none() : say(reader(on, letter), title)
  if (a === 'seen') { if (!on.staff) opened(on.box, letter, on.now); return say(reader(on, now()), title, { to: on.key }) }
  if (a !== 'sign') return none()
  if (letter.signed) return say(reader(on, letter), title, { to: on.key })
  const name = one(sent, 'name', 120), drawn = one(sent, 'drawn', 20_000), wrong = name.length < 2 ? 'name' as const : one(sent, 'agree') ? undefined : 'agree' as const
  if (wrong) return say(reader(on, letter, { name, drawn, wrong }), title, { status: 422, to: on.key })
  const done = signLetter(on.box, letter, { name, ...(drawn ? { drawn } : {}), from: on.from ?? '', ...(on.device ? { on: on.device } : {}) }, on.now)
  if (done) wasSigned(on.box, done, on.now)
  return done ? say(reader(on, done), title, { to: on.key }) : say(sorry(on, shut(on), on.key), title, { status: 409 })
}
function onVisit(on: Ctx, was: Visit, [a]: string[], q: Query, sent: Form | undefined, say: Say, none: () => Answer): Answer {
  const one_ = standing(on.box, was), offer = offerOf(on.box, one_), may = mayChange(offer, one_, on.now), title = offer?.name
  if (a === 'ics') return one_.state === 'yes' ? say('', title, { ics: calendarFile(on, one_) }) : none()
  if (one_.state === 'waits') {
    if (a && a !== 'off' && a !== 'take') return none()
    if (sent && a === 'off') callOff(on.box, one_, on.now)
    const got = sent && a === 'take' ? take(on.box, one_, on.now) : undefined
    return say(visit(on, on.box.one('visit', one_.id)!), title, { ...(a ? { to: one_.key } : {}), status: got === null ? 409 : 200 })
  }
  if (a === 'late' && sent) { const minutes = Number(one(sent, 'minutes', 3)); if (one_.state === 'yes' && [5, 10, 20].includes(minutes) && one_.end > on.now && one_.start - on.now < 3 * 3_600_000) runLate(on.box, one_, minutes, 'them', on.now); return say(visit(on, on.box.one('visit', one_.id)!), title, { to: one_.key }) }
  if (a === 'take' && isLive(one_)) return say(visit(on, one_), title, { to: one_.key })
  if (a !== 'move' && a !== 'off') return a ? none() : say(visit(on, one_), title)
  if (!may || !offer) return say(visit(on, one_, { shut: true }), title, { status: sent ? 409 : 200, to: one_.key })
  if (a === 'off') { if (sent) callOff(on.box, one_, on.now, { rest: one(sent, 'rest') === 'yes' }); return say(visit(on, on.box.one('visit', one_.id)!), title, { to: one_.key }) }
  if (!sent) return say(moving(on, one_, offer, q), title)
  const at = moment(one(sent, 'at'), on.now), done = Number.isFinite(at) ? move(on.box, one_, at, on.now, one(sent, 'who') || undefined) : { near: [] }
  return 'near' in done ? say(moving(on, one_, offer, { at: String(at) }, done.near), title, { status: 409 }) : say(visit(on, done.visit), title, { to: one_.key })
}
function onMine(on: Ctx, thread: Thread, key: string, [a, extra]: string[], sent: Form | undefined, say: Say, none: () => Answer): Answer {
  const t = tr(on), { phone, handle } = thread.who, title = t('Your page', 'Trang của bạn')
  if (!phone && !handle?.includes('@')) return none()
  if (a === 'in' && sent) {
    if (on.slow('gate')) return say(gate(on, thread, key, t('Too many tries. Wait a while.', 'Thử quá nhiều lần. Hãy đợi một lúc.')), title, { status: 429 })
    const last = one(sent, 'last')
    if (phone ? digits(last) === digits(phone).slice(-4) : last.toLowerCase() === handle!.toLowerCase()) return say(mine(on, thread, key), title, { knows: thread.id, to: key })
    return say(gate(on, thread, key, phone ? t('Those are not the digits we have.', 'Không khớp với số chúng tôi có.') : t('That is not the address we have.', 'Không khớp với địa chỉ chúng tôi có.')), title, { status: 403 })
  }
  if (!on.known(thread.id)) return say(gate(on, thread, key), title, sent ? { status: 403, to: key } : {})
  if (!a) return say(mine(on, thread, key), title)
  if (!sent) return none()
  if (a === 'manage' && !extra) {
    const status = manage(on, thread, selection(sent))
    if (status === 404) return none()
    const message = status === 200 ? t('Saved. See the latest details below.', 'Đã lưu. Xem thông tin mới bên dưới.') : status === 422 ? t('Enter a different positive amount in the currency shown, or a whole quantity.', 'Nhập số tiền dương khác theo loại tiền ghi trên trang hoặc số lượng nguyên.') : t('This option has changed. Check your plan below.', 'Lựa chọn này đã thay đổi. Vui lòng kiểm tra gói bên dưới.')
    return say(mine(on, on.box.one('thread', thread.id)!, key, message), title, { status, to: key })
  }
  if (a === 'write') { const words = one(sent, 'words', 4000), files = (sent.files.files ?? []).slice(0, MOST_FILES); if (words || files.length) write(on.box, thread, words, files, on.now) }
  else if (a === 'paper') { const letter = asLetter(on.box, thread, one(sent, 'paper'), on.now); return letter ? say(reader({ ...on, key: letter.key }, letter), letter.sheet.title, { to: letter.key }) : none() }
  else return none()
  return say(mine(on, on.box.one('thread', thread.id)!, key), title, { to: key })
}
function asking(on: Ctx, site: Site, of: string | undefined, sent: Form | undefined, say: Say, none: () => Answer): Answer {
  const t = tr(on), row = of ? goodsOf(on, site).find((each) => each.id === of) : undefined, title = row ? rowName(on.box, row.id) : t('Write to us', 'Nhắn cho chúng tôi')
  if (of && (!row || partsOf(site).find((each) => each.id === 'goods')?.off)) return none()
  const draw = (had: Record<string, string> = {}, wrong: Record<string, string> = {}) => page(on, `${top(on, site.key)}<main class="ws-o-list"><h1>${safe(title)}</h1>${askForm(on, site, had, wrong, of)}</main>`, { site })
  if (!sent) return say(draw(), title)
  const had = { name: one(sent, 'name'), reach: one(sent, 'reach'), words: one(sent, 'words', 4000) }, mail = EMAIL.test(had.reach), wrong: Record<string, string> = {}
  if (!had.name) wrong.name = t('Your name, please.', 'Xin cho biết tên.')
  if (!mail && !addressOk(had.reach)) wrong.reach = t('A phone number or an email address.', 'Một số điện thoại hoặc địa chỉ email.')
  if (!had.words) wrong.words = t('A few words, please.', 'Xin viết vài lời.')
  if (Object.keys(wrong).length) return say(draw(had, wrong), title, { status: 422 })
  const who: Contact = { name: had.name, ...(mail ? { email: had.reach } : { phone: numberOf(on.box, had.reach) }), ...(on.came ? { came: on.came } : {}) }
  ask(on.box, who, row ? `${title}: ${had.words}` : had.words, site, on.now)
  return say(thanks(on, undefined), title)
}
function valueOf(field: Field, all: string[]): unknown {
  const words = all[0]?.trim() ?? '', options = new Set(field.options?.map((each) => each.id))
  switch (field.type) {
    case 'choice': return options.has(words) ? words : undefined
    case 'choices': { const some = all.filter((each) => options.has(each)); return some.length ? some : undefined }
    case 'check': return words === 'yes' || undefined
    case 'rating': return /^[1-5]$/.test(words) ? Number(words) : undefined
    case 'number': case 'money': case 'percent': { const n = words ? readNumber(words) : NaN; return Number.isFinite(n) ? n : words ? null : undefined }
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(words) && !Number.isNaN(Date.parse(words)) ? words : words ? null : undefined
    case 'email': return !words ? undefined : EMAIL.test(words) ? words : null
    case 'phone': return !words ? undefined : addressOk(words) ? words : null
    case 'url': return !words ? undefined : /^https?:\/\/[^\s<>"']+$/i.test(words) ? words : /^[\w-]+(\.[\w-]+)+(\/[^\s<>"']*)?$/.test(words) ? `https://${words}` : null
    default: return words.slice(0, 4000) || undefined
  }
}
function onForm(on: Ctx, site: Site, [a]: string[], sent: Form | undefined, say: Say, none: () => Answer): Answer {
  const t = tr(on), found = formOf(on, site)
  if (!found) return none()
  const title = site.title || found.view.name
  if (!sent) return a ? none() : say(form(on, site), title)
  if (a !== 'send') return none()
  const had: Record<string, string[]> = Object.fromEntries(found.fields.map((each) => [each.id, (sent.values[`f-${each.id}`] ?? []).slice(0, 60).map((words) => words.slice(0, 4000))])), values: Record<string, unknown> = {}, files: Record<string, Sent[]> = {}, wrong: Record<string, string> = {}
  for (const field of found.fields) {
    // What was hidden from them does not count, whatever was sent.
    if (!counts(site, field.id, (id) => had[id] ?? [])) continue
    if (field.type === 'file' || field.type === 'picture') { const some = (sent.files[`f-${field.id}`] ?? []).filter((each) => field.type === 'file' || /^image\/(png|jpeg|webp)$/.test(each.type)).slice(0, field.type === 'file' ? MOST_FILES : 1); if (some.length) files[field.id] = some; else if (sent.files[`f-${field.id}`]?.length) wrong[field.id] = t('We cannot open that one. Send a PNG or a JPEG.', 'Không mở được tệp này. Hãy gửi ảnh PNG hoặc JPEG.'); else if (needs(site, found.fields, field.id)) wrong[field.id] = t('This one is needed.', 'Mục này bắt buộc.'); continue }
    const value = valueOf(field, had[field.id]!)
    if (value === null) wrong[field.id] = t('That does not look right.', 'Nội dung này chưa đúng.')
    else if (value !== undefined) values[field.id] = value
    else if (needs(site, found.fields, field.id)) wrong[field.id] = t('This one is needed.', 'Mục này bắt buộc.')
  }
  if (Object.keys(wrong).length) return say(form(on, site, had, wrong), title, { status: 422 })
  fillIn(on.box, site, found.table, values, files, on.now, on.came)
  return say(thanks(on, site), title)
}
/** The pictures a page shows, and no others: only these can be fetched through its address. */
export function pictures(on: Ctx, key: string): Set<string> {
  const found = behind(on.box, key), out = new Set<string>(), add = (ref: unknown) => { if (typeof ref === 'string' && ref) out.add(ref) }, faceOf = (id: string | undefined) => add(on.box.one('person', id)?.photo)
  if (!found) return out
  if ('letter' in found) picturesOn(found.letter.sheet).forEach(add)
  else if ('shortlist' in found) facesOf(on, found.shortlist).forEach(add)
  else if ('claim' in found) found.claim.photos?.forEach(add)
  else if ('commission' in found) picturesOf(found.commission).forEach(add)
  else if ('errand' in found) { if (found.errand.state === 'done') Object.values(found.errand.shots ?? {}).flat().forEach(add); add(found.errand.sign?.ink) }
  else if ('visit' in found) { faceOf(found.visit.who); add(on.box.one('offer', found.visit.offer)?.picture); if (on.box.one('offer', found.visit.offer)) on.box.one('offer', found.visit.offer)!.who.forEach(faceOf) }
  else if ('site' in found) {
    const { site } = found
    add(site.cover); site.photos?.forEach(add); site.faces?.forEach(faceOf)
    if (site.kind === 'form') add(formOf(on, site)?.view.cover); else for (const each of offered(on.box)) { add(each.picture); each.who.forEach(faceOf) }
    if (site.kind === 'front') { const table = on.box.one('table', site.table), at = table?.fields.filter((each) => each.type === 'picture' && site.fields?.includes(each.id)) ?? []; for (const row of goodsOf(on, site)) for (const each of at) add(row.values[each.id]) }
  } else if ('thread' in found && on.known(found.thread.id)) {
    const site = siteOf(on.box, 'mine'), table = on.box.one('table', site?.table)
    for (const row of followed(on, found.thread)) for (const each of table?.fields ?? []) if (site?.fields?.includes(each.id)) { if (each.type === 'picture') add(row.values[each.id]); if (each.type === 'person') (row.values[each.id] as string[] | undefined)?.forEach(faceOf) }
    for (const turn of talkFor(on, found.thread)) faceOf(turn.by)
  }
  return out
}
/** Files that went between us in this talk, and only on a device that knows whose page it is. */
export function mayOpen(on: Ctx, key: string, file: string): boolean { const found = behind(on.box, key); if (found && 'commission' in found) return filmOf(found.commission) === file; return !!found && 'thread' in found && on.known(found.thread.id) && talkFor(on, found.thread).some((each) => each.files?.includes(file)) }

function calendarFile(on: Ctx, visit: Visit): string {
  const site = siteOf(on.box, 'front'), house = on.box.one('house', 'house')!
  return calendarOf([{ id: visit.id, title: `${offerOf(on.box, visit)?.name ?? ''}, ${site?.title || house.name}`, start: visit.start, end: visit.end, ...(site?.place ? { place: site.place } : {}) }], on.now)
}
