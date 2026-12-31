// origin: siso build. Asking for something made to order, and the page of it afterwards: what there is and what it costs, how far theirs is, a version to
// say yes to or to send back with what should change, and what is left to pay. What we say among ourselves about it is never here.
import { called } from '../base/called.ts'
import { newId, type Commission, type CommissionState, type Made } from '../base/model.ts'
import { addressOk, EMAIL, keepFiles, said, talkOf, unknown, type Sent } from '../booking/book.ts'
import { heard, isOpen, lastTry, marksIn, maySay, moneyOf, newPiece } from '../bespoke/piece.ts'
import { dayFor } from '../bespoke/price.ts'
import { dayIn, wallOf, zoneOf } from '../calendar/times.ts'
import { safe } from '../docs/html.ts'
import { minor } from '../money/sums.ts'
import { bring } from '../order-rules/acts.ts'
import { ICON } from './art.ts'
import { field, houseOf, page, time, top, tr, trap, type Ctx } from './draw.ts'
import { sayIn } from './say.ts'

export const WISH_PICTURES = 3
const onDay = (on: Ctx, day: string) => safe(sayIn(houseOf(on).lang, 'UTC', wallOf(day), { weekday: 'short', day: 'numeric', month: 'long' }))
const sumOn = (on: Ctx, currency = houseOf(on).currency) => (cents: number) => safe(minor(cents, currency, currency === houseOf(on).currency))
const post = (on: Ctx, path: string, inside: string) => `<form class="ws-o-form" method="post" action="${safe(on.href(path))}" data-to="${safe(path)}">${inside}</form>`
const pics = (on: Ctx, all: string[] | undefined) => { const some = (all ?? []).flatMap((ref) => on.pic(ref) ?? []); return some.length ? `<div class="ws-o-shots">${some.map((url) => `<img src="${safe(url)}" alt="" loading="lazy">`).join('')}</div>` : '' }
/** Each letter by itself: a wrong one is seen where a whole word is only read. */
export const tiles = (words: string) => `<p class="ws-o-tiles" role="img" aria-label="${safe(words)}">${words.split(/\s+/).filter(Boolean).map((word) => `<span>${[...word.normalize('NFC')].map((letter) => `<b>${safe(letter)}</b>`).join('')}</span>`).join('')}</p>`

// ---- asking for one

type Given = Partial<Record<'sort' | 'fast' | 'words' | 'exact' | 'avoid' | 'wants' | 'name' | 'reach', string>>
const today = (on: Ctx) => dayIn(on.now, zoneOf(on.box))
export function askPage(on: Ctx, made: Made, had: Given = {}, wrong: Partial<Record<'sort' | 'words' | 'wants' | 'name' | 'reach', string>> = {}): string {
  const t = tr(on), sum = sumOn(on), from = today(on), day = (days: number) => onDay(on, dayFor(on.box, { days, from }).day)
  const pick = (value: string, label: string, cents: number) => `<label class="ws-o-pickone ws-o-sort"><input type="radio" name="sort" value="${safe(value)}"${had.sort === value ? ' checked' : ''} required><span>${safe(label)}</span><b>${cents ? sum(cents) : t('We tell you', 'Bên mình báo giá')}</b></label>`
  return page(on, `${top(on)}<main class="ws-o-after"><header><h1>${t('Have one made', 'Đặt làm riêng')}</h1><p class="ws-o-quiet">${t('Tell us what you have in mind. We answer with a price and a day.', 'Kể cho bên mình bạn muốn gì. Bên mình sẽ báo giá và ngày xong.')}</p></header>${post(on, `${made.key}/send`, `${trap}${
    made.sorts.length ? `<fieldset${wrong.sort ? ' data-wrong' : ''}><legend>${t('What shall it be?', 'Bạn muốn đặt gì?')}</legend>${made.sorts.map((one) => `<div class="ws-o-sorts"><p><b>${safe(one.name)}</b><span>${t('ready from', 'sớm nhất')} ${day(one.days)}</span></p>${pick(one.id, one.sizes?.length ? t('The usual size', 'Cỡ thường') : one.name, one.cents)}${(one.sizes ?? []).map((each) => pick(`${one.id}/${each.id}`, each.name, one.cents ? one.cents + each.cents : 0)).join('')}</div>`).join('')}${wrong.sort ? `<small role="alert">${safe(wrong.sort)}</small>` : ''}</fieldset><label class="ws-o-may"><input type="checkbox" name="fast" value="yes"${had.fast ? ' checked' : ''}><span>${t('I need it faster', 'Tôi cần gấp')}${made.fast ? `, +${made.fast}%` : ''}</span></label>` : ''}${
    field('words', t('What do you wish for?', 'Bạn mong muốn thế nào?'), { long: true, need: true, value: had.words, wrong: wrong.words })}${
    field('exact', t('Words or a name on it, letter by letter', 'Chữ hoặc tên trên đó, đúng từng chữ'), { value: had.exact })}${
    field('avoid', t('What must not be? An allergy, a colour, a subject', 'Điều gì phải tránh? Dị ứng, màu sắc, chủ đề'), { value: had.avoid })}<label class="ws-o-drop">${ICON.clip}<span>${t('Add pictures', 'Thêm ảnh')}</span><input type="file" name="pics" accept="image/png,image/jpeg,image/webp" multiple></label>${
    field('wants', t('By which day?', 'Bạn cần vào ngày nào?'), { type: 'date', value: had.wants, wrong: wrong.wants })}<div class="ws-o-pair">${field('name', t('Your name', 'Tên của bạn'), { need: true, auto: 'name', value: had.name, wrong: wrong.name })}${field('reach', t('Phone or email', 'Điện thoại hoặc email'), { need: true, value: had.reach, wrong: wrong.reach })}</div><button class="ws-o-btn" type="submit">${t('Send my wish', 'Gửi yêu cầu')}${ICON.on}</button>`)}</main>`)
}
const tellOf = (on: Ctx, one: Commission, to: string | undefined, words: string) => { if (to && on.box.one('person', to)) on.box.put('notice', { id: newId(), to, by: '', at: on.now, words, on: { of: 'commission', id: one.id } }) }
/** What is said in their talk with us, and to whoever looks after it. */
function told(on: Ctx, one: Commission, words: string, ours: boolean, also?: string) {
  const thread = on.box.one('thread', one.thread) ?? (one.row ? on.box.all('thread').find((each) => each.row === one.row) : undefined); if (thread) said(on.box, thread, words, on.now, { ours })
  for (const who of new Set([one.whose ?? thread?.whose, also])) tellOf(on, one, who, words)
}
export function onWish(on: Ctx, made: Made, given: Given & { pics: Sent[] }): { html: string; status: number; piece?: Commission } {
  const t = tr(on), [sortId, sizeId] = (given.sort ?? '').split('/'), sort = made.sorts.find((one) => one.id === sortId), size = sort?.sizes?.find((one) => one.id === sizeId), reach = given.reach ?? '', email = EMAIL.test(reach) ? reach : undefined, phone = !email && addressOk(reach) ? reach : undefined
  const wrong = { ...(made.sorts.length && (!sort || (sizeId && !size)) ? { sort: t('Choose one of them.', 'Hãy chọn một mục.') } : {}), ...((given.words ?? '').length < 3 ? { words: t('One sentence helps us.', 'Một câu cũng giúp được bên mình.') } : {}), ...(given.wants && (!/^\d{4}-\d{2}-\d{2}$/.test(given.wants) || given.wants < today(on)) ? { wants: t('That day is over.', 'Ngày đó đã qua.') } : {}), ...(given.name ? {} : { name: t('This one is needed.', 'Mục này bắt buộc.') }), ...(email || phone ? {} : { reach: t('A phone number or an email.', 'Số điện thoại hoặc email.') }) }
  if (Object.keys(wrong).length) return { html: askPage(on, made, given, wrong), status: 422 }
  let piece!: Commission
  on.box.together(() => {
    const contact = { name: given.name!, ...(phone ? { phone } : {}), ...(email ? { email } : {}) }, thread = talkOf(on.box, { ...contact, ...(on.came ? { came: on.came } : {}) }, on.now), kept = keepFiles(on.box, given.pics.filter((one) => /^image\/(png|jpeg|webp)$/.test(one.type)).slice(0, WISH_PICTURES), on.now).map((id) => `kept:${id}`)
    const title = [sort?.name ?? t('A wish', 'Một yêu cầu'), size?.name].filter(Boolean).join(', ')
    piece = on.box.put('commission', { ...newPiece(on.box, { who: given.name!, ...contact, ...(thread.row ? { row: thread.row } : {}), thread: thread.id, title, words: given.words!, exact: given.exact, avoid: given.avoid, pics: kept, sort: sort?.id, size: size?.id, fast: !!given.fast, wants: given.wants, ...(thread.whose ? { whose: thread.whose } : {}) }, on.now, ''), web: true })
    told(on, piece, [`${t('Wishes for', 'Muốn đặt')}: ${title} (${piece.number})`, given.words, unknown(thread, contact)].filter(Boolean).join('\n'), false)
  })
  return { html: piecePage(on, piece, { done: true }), status: 200, piece }
}

// ---- how far theirs is

const SAYS: Record<CommissionState, [en: string, vi: string]> = { asked: ['We have your wish', 'Đã nhận yêu cầu'], agreed: ['Agreed', 'Đã chốt'], making: ['We are making it', 'Đang làm'], check: ['Have a look', 'Mời bạn xem'], ready: ['It is ready', 'Đã xong'], over: ['It is yours', 'Đã giao cho bạn'], off: ['Called off', 'Đã huỷ'] }
const WAY: CommissionState[] = ['asked', 'agreed', 'making', 'check', 'ready', 'over']
function proof(on: Ctx, one: Commission, asks: boolean, wrong: boolean): string {
  const t = tr(on), last = lastTry(one); if (!last || one.state === 'off') return ''
  const url = last.film ? on.file(last.file) : on.pic(`kept:${last.file}`), shown = !url ? '' : last.film ? `<video class="ws-o-piece" src="${safe(url)}" controls playsinline preload="metadata"></video>` : `<img class="ws-o-piece" src="${safe(url)}" alt="">`
  return `<section${asks ? ` data-seen="${safe(`${one.key}/seen`)}"` : ''}>${shown}${last.words ? `<p>${safe(last.words)}</p>` : ''}${one.exact && asks ? `<h2>${t('Is every letter right?', 'Từng chữ đã đúng chưa?')}</h2>${tiles(one.exact)}` : ''}${
    asks ? `${post(on, `${one.key}/say`, `<input type="hidden" name="of" value="${safe(last.id)}"><button class="ws-o-btn" type="submit" name="say" value="yes">${t('Yes, just like that', 'Đúng ý tôi rồi')}${ICON.yes}</button>`)}<details class="ws-o-change" id="change"${wrong ? ' open' : ''}><summary>${t('Something should change', 'Cần sửa một chút')}</summary>${post(on, `${one.key}/say`, `<input type="hidden" name="of" value="${safe(last.id)}"><input type="hidden" name="say" value="no">${field('why', last.film ? t('What, and at which moment? One line each: 0:12, spell it with K', 'Sửa gì, ở giây nào? Mỗi ý một dòng: 0:12, viết bằng chữ K') : t('What should change?', 'Cần sửa gì?'), { long: true, need: true, wrong: wrong ? t('One sentence helps us.', 'Một câu cũng giúp được bên mình.') : undefined })}<button class="ws-o-btn" data-soft type="submit">${t('Send it back', 'Gửi lại cho bên mình')}</button>`)}</details>`
      : last.said?.yes ? `<p class="ws-o-quiet">${t('You said yes on', 'Bạn đã đồng ý ngày')} ${safe(time(on, last.said.at, { day: 'numeric', month: 'long' }))}.</p>` : last.said ? `<p class="ws-o-quiet">${t('You asked us to change it:', 'Bạn muốn sửa:')} ${safe(last.said.why)}</p>` : ''}</section>`
}
function toPay(on: Ctx, one: Commission): string {
  const t = tr(on), money = moneyOf(on.box, one); if (money.is !== 'known' || one.state === 'off') return ''
  const sum = sumOn(on, money.pot.currency), { payto } = houseOf(on), order = money.pot.order!, now = money.first || (one.state === 'agreed' ? 0 : money.owes), sent = on.box.all('transit').some((each) => each.order === order.id && !each.off && each.how === 'transfer' && !money.pot.entries.some((paid) => paid.at > each.at)), row = (left: string, right: string) => `<div><dt>${left}</dt><dd>${right}</dd></div>`
  const how = !now || on.edit ? '' : payto && payto !== 'cash' ? `<h2>${money.first ? t('Pay this so we can begin', 'Trả phần này để bên mình bắt đầu') : t('Pay the rest', 'Trả phần còn lại')}</h2><dl>${row(t('Amount', 'Số tiền'), sum(now))}${row(t('Write with it', 'Nội dung chuyển khoản'), safe(order.number))}${row(t('To', 'Chuyển đến'), [payto.holder, payto.bank, payto.number].filter(Boolean).map((each) => safe(each)).join('<br>'))}</dl>${sent ? `<p class="ws-o-quiet">${t('Thank you. We look for it at the bank.', 'Cảm ơn bạn. Bên mình đang kiểm tra ngân hàng.')}</p>` : post(on, `${one.key}/sent`, `<button class="ws-o-btn"${one.state === 'check' ? ' data-soft' : ''} type="submit">${t('I have sent it', 'Tôi đã chuyển')}${ICON.yes}</button>`)}` : `<p>${money.first ? t('We begin once', 'Bên mình bắt đầu khi nhận được') : t('Still to pay:', 'Còn phải trả:')} <b>${sum(now)}</b>${money.first ? t(' is here.', '.') : ''} ${t('You can pay it with us, or ask us how.', 'Bạn có thể trả trực tiếp, hoặc hỏi bên mình cách trả.')}</p>`
  return `<section><h2>${t('What it costs', 'Chi phí')}</h2><dl>${row(t('In all, tax included', 'Tổng cộng, đã gồm thuế'), sum(money.worth))}${money.paid ? row(t('Paid', 'Đã trả'), sum(money.paid)) : ''}${money.owes && money.paid ? row(t('Still to pay', 'Còn lại'), sum(money.owes)) : ''}</dl>${money.owes ? how : `<p class="ws-o-quiet">${t('It is all paid. Thank you.', 'Đã trả đủ. Cảm ơn bạn.')}</p>`}</section>`
}
export function piecePage(on: Ctx, one: Commission, { wrong = false, done = false }: { wrong?: boolean; done?: boolean } = {}): string {
  const t = tr(on), says = (state: CommissionState) => SAYS[state][houseOf(on).lang === 'vi' ? 1 : 0], asks = !maySay(one), step = WAY.indexOf(one.state), maker = called(on.box.one('person', one.maker))
  const line = one.state === 'asked' ? t('We answer with a price and a day. This page tells you.', 'Bên mình sẽ báo giá và ngày xong ngay trên trang này.') : one.state === 'off' ? one.steps.at(-1)?.by === '' ? '' : t('Write to us if that is not right.', 'Nếu chưa đúng, hãy nhắn cho bên mình.') : one.state === 'over' ? t('Thank you. We hope it is just what you wished for.', 'Cảm ơn bạn. Mong là đúng như ý bạn.') : one.day ? `${t('Promised for', 'Hẹn xong')} ${onDay(on, one.day)}${maker && one.state !== 'ready' ? `, ${t('made by', 'người làm:')} ${safe(maker)}` : ''}.` : ''
  return page(on, `${top(on)}<main class="ws-o-after" data-live="piece"><header><small>${safe(one.number)}</small><h1 data-state="${one.state}"${done ? ' data-done tabindex="-1"' : ''}>${safe(says(one.state))}</h1><p>${safe(one.title)}</p>${line ? `<p class="ws-o-quiet">${line}</p>` : ''}${step < 0 ? '' : `<ol class="ws-o-far-on" aria-label="${safe(`${step + 1} / ${WAY.length}: ${says(one.state)}`)}">${WAY.map((each, n) => `<li${n <= step ? ' data-on' : ''}>${n === step ? '' : `<span class="ws-o-off">${safe(says(each))}</span>`}</li>`).join('')}</ol>`}</header>${proof(on, one, asks, wrong)}${toPay(on, one)}<section><h2>${t('What you told us', 'Bạn đã dặn')}</h2><p class="ws-o-said">${safe(one.words)}</p>${one.exact && !asks ? tiles(one.exact) : ''}${one.avoid ? `<p><b>${t('Not:', 'Tránh:')}</b> ${safe(one.avoid)}</p>` : ''}${pics(on, one.pics)}</section></main>`)
}
/** Their word on the version they were shown. When a newer one stands there by now they see that one first. */
export function onPiece(on: Ctx, piece: Commission, given: { say: string; of: string; why: string }): { html: string; status: number } {
  const t = tr(on), one = on.box.one('commission', piece.id)!, last = lastTry(one), yes = given.say === 'yes', why = given.why.trim()
  if (on.staff) return { html: page(on, `<main class="ws-o-gone"><h1>${t('This answer is theirs.', 'Câu trả lời này là của khách.')}</h1></main>`), status: 403 }
  if (maySay(one) || last!.id !== given.of) return { html: piecePage(on, one), status: 409 }
  if (!yes && why.length < 2) return { html: piecePage(on, one, { wrong: true }), status: 422 }
  on.box.together(() => {
    const order = on.box.one('order', one.order); if (yes && order?.state === 'confirmed') bring(on.box, order.id, 'ready')
    on.box.patch('commission', one.id, { ...heard(one, yes, why, '', on.now), ...(yes ? {} : { marks: [...one.marks, ...marksIn(why, last!, '', on.now)] }) })
    told(on, one, `${yes ? t('Said yes', 'Đã đồng ý') : t('Wants a change', 'Muốn sửa')}: ${one.title} (${one.number})${why ? `\n${why}` : ''}`, yes, one.maker)
  })
  return { html: piecePage(on, on.box.one('commission', one.id)!, { done: true }), status: 200 }
}
/** They looked at the version that waits for them. */
export function sawPiece(on: Ctx, piece: Commission): void {
  const one = on.box.one('commission', piece.id)!, last = lastTry(one); if (on.staff || !last || last.seen || one.state !== 'check') return
  on.box.patch('commission', one.id, { tries: one.tries.map((each) => (each === last ? { ...each, seen: on.now } : each)) })
}
/** "I have sent it": on its way until somebody finds it at the bank. It counts for nothing before that. */
export function sentFor(on: Ctx, piece: Commission): { html: string; status: number } {
  const one = on.box.one('commission', piece.id)!, money = moneyOf(on.box, one), t = tr(on)
  if (on.staff || money.is !== 'known' || !isOpen(one) || !money.owes) return { html: piecePage(on, one), status: 409 }
  const cents = money.first || money.owes, order = money.pot.order!
  if (!on.box.all('transit').some((each) => each.order === order.id && !each.off && !money.pot.entries.some((paid) => paid.at > each.at))) on.box.together(() => {
    on.box.put('transit', { id: newId(), how: 'transfer', cents, currency: order.currency, order: order.id, on: today(on), by: '', at: on.now })
    told(on, one, `${t('Says it is sent', 'Báo đã chuyển')}: ${minor(cents, order.currency, true)}, ${one.title} (${one.number})`, true)
  })
  return { html: piecePage(on, one), status: 200 }
}
/** The pictures of it that may be fetched through its address: what they sent, and the version they are shown. */
export const picturesOf = (one: Commission): string[] => { const last = lastTry(one); return [...(one.pics ?? []), ...(last && !last.film ? [`kept:${last.file}`] : [])] }
export const filmOf = (one: Commission): string | undefined => { const last = lastTry(one); return last?.film ? last.file : undefined }
