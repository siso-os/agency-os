// origin: siso build. What a customer reads and answers after a sale: how far the repair of their thing is and what it would cost
// them, the sheet of a visit, and the page on which they write down that something of an order of theirs is wrong. Costs and names of ours are never here.
import { claimStatus, requestedWay, endSays, kindSays, visitSays } from '../after/say.ts'
import { isOpen, newClaim, orderFor, quoteOf, stillTheirs } from '../after/claim.ts'
import { whenOf } from '../after/errand.ts'
import { siteOf } from '../doors/keys.ts'
import { handedOn, today, inCover } from '../after/sold.ts'
import type { Claim, Errand, Order, OrderLine, Step, Thread } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { safe } from '../docs/html.ts'
import { dayAfter, wallOf } from '../calendar/times.ts'
import { minor } from '../money/sums.ts'
import { isFilled } from '../order-rules/order.ts'
import { ICON } from './art.ts'
import { keepFiles, said, tell, type Sent } from '../booking/book.ts'
import { go, houseOf, page, time, top, tr, trap, type Ctx } from './draw.ts'
import { sayIn } from './say.ts'

const DAY = { weekday: 'long', day: 'numeric', month: 'long' } as const
const onDay = (on: Ctx, day: string) => safe(sayIn(houseOf(on).lang, 'UTC', wallOf(day), { day: 'numeric', month: 'long', year: 'numeric' }))
const shots = (on: Ctx, all: string[] | undefined) => { const some = (all ?? []).flatMap((ref) => on.pic(ref) ?? []); return some.length ? `<div class="ws-o-shots">${some.map((url) => `<img src="${safe(url)}" alt="" loading="lazy">`).join('')}</div>` : '' }
const post = (on: Ctx, path: string, inside: string) => `<form class="ws-o-form" method="post" action="${safe(on.href(path))}" data-to="${safe(path)}">${inside}</form>`
const over = (on: Ctx, title: string, line: string) => page(on, `<main class="ws-o-gone"><h1>${safe(title)}</h1><p>${safe(line)}</p></main>`)
/** The talk it belongs to: the one the order came with, or the one they already have with us. */
const talk = (on: Ctx, one: Pick<Claim, 'order' | 'row'>): Thread | undefined => on.box.one('thread', on.box.one('order', one.order)?.placed?.thread) ?? (one.row ? on.box.all('thread').find((each) => each.row === one.row) : undefined)
function heard(on: Ctx, one: Pick<Claim, 'id' | 'order' | 'row' | 'whose'>, words: string, ours: boolean) {
  const thread = talk(on, one); if (thread) { said(on.box, thread, words, on.now, { ours }); tell(on.box, one.whose ?? thread.whose, words, thread.id, on.now) }
}

// ---- their thing is with us

export function claimPage(on: Ctx, one: Claim, { shut = false }: { shut?: boolean } = {}): string {
  const t = tr(on), { lang } = houseOf(on), { quote } = one, asks = !!quote && !quote.said && isOpen(one), ours = inCover(one), last = one.steps.at(-1)!, sum = (cents: number) => safe(minor(cents, quote!.currency, quote!.currency === houseOf(on).currency))
  const line = one.requested && one.state === 'asked' ? t('Wait for approval here before sending anything back.', 'Vui lòng chờ duyệt tại đây trước khi gửi trả hàng.')
    : one.requested && one.state === 'in' ? t('Approved. Contact us to arrange the return. We check the items before settling it.', 'Đã duyệt. Hãy liên hệ để gửi trả. Bên mình kiểm tra hàng trước khi xử lý.')
    : one.requested && one.state === 'off' ? t('Declined. Please keep the items and contact us if you need help.', 'Đã từ chối. Vui lòng giữ hàng và liên hệ nếu cần hỗ trợ.')
    : one.state === 'asked' ? t('We have it written down and will answer you.', 'Bên mình đã ghi lại và sẽ trả lời bạn.') : one.state === 'ready' ? t('You can fetch it.', 'Bạn có thể đến nhận.') : one.day && isOpen(one) ? `${t('We expect it to be ready on', 'Dự kiến xong ngày')} ${onDay(on, one.day)}.` : one.state === 'back' && one.end ? endSays(lang, one.end) : ''
  return page(on, `${top(on)}<main class="ws-o-after" data-live="claim"><header><small>${safe(one.number)}</small><h1 data-state="${one.state}">${asks ? t('May we go ahead?', 'Bên mình làm nhé?') : safe(claimStatus(lang, one).label)}</h1><p>${one.requested ? `${requestedWay(lang, one.requested.way)} · ${one.requested.count} × ` : ''}${safe(one.what)}</p>${line && !asks ? `<p class="ws-o-quiet">${safe(line)}</p>` : ''}</header>${
    quote ? `<section><h2>${t('What it costs', 'Chi phí')}</h2><dl>${quote.lines.map((each) => `<div><dt>${safe(each.words)}${each.count === 1 ? '' : ` × ${each.count}`}</dt><dd>${sum(Math.round(each.price * each.count))}</dd></div>`).join('')}<div data-all><dt>${t('In all, tax included', 'Tổng cộng, đã gồm thuế')}</dt><dd>${sum(quoteOf(quote))}</dd></div></dl>${
      asks ? `${shut ? `<p class="ws-o-late" role="alert">${t('The price has changed. This is the new one.', 'Giá đã đổi. Đây là giá mới.')}</p>` : ''}${post(on, `${one.key}/yes`, `<input type="hidden" name="of" value="${quote.at}"><div class="ws-o-acts"><button class="ws-o-btn" type="submit" name="say" value="yes">${t('Yes, go ahead', 'Đồng ý, làm đi')}${ICON.yes}</button><button class="ws-o-btn" data-soft type="submit" name="say" value="no">${t('No, leave it', 'Không, để vậy')}</button></div>`)}`
        : quote.said ? `<p class="ws-o-quiet">${quote.said.yes ? t('You said yes on', 'Bạn đã đồng ý ngày') : t('You said no on', 'Bạn đã từ chối ngày')} ${safe(time(on, quote.said.at, { day: 'numeric', month: 'long' }))}.</p>` : ''}</section>` : ''}<section><h2>${t('What you told us', 'Bạn đã báo')}</h2><p class="ws-o-said">${safe(one.words)}</p>${shots(on, one.photos)}</section>${
    one.requested ? '' : one.fault ? `<section><h2>${t('Not under warranty', 'Không thuộc bảo hành')}</h2><p>${safe(one.fault.why)}</p></section>` : one.cover.until ? `<section><h2>${ours ? t('Under warranty', 'Còn bảo hành') : t('The warranty is over', 'Đã hết bảo hành')}</h2><p>${t('It runs until', 'Thời hạn đến')} ${onDay(on, one.cover.until)}.${ours ? ` ${t('This costs you nothing.', 'Bạn không phải trả tiền.')}` : ''}</p></section>` : ''}<section><h2>${t('So far', 'Đến nay')}</h2><ol class="ws-o-way">${one.steps.map((each) => `<li${each === last ? ' data-now' : ''}><b>${safe(claimStatus(lang, one, each.to).label)}</b><span>${safe(time(on, each.at, { day: 'numeric', month: 'long' }))}</span></li>`).join('')}</ol></section></main>`)
}
/** Yes or no to the price they were shown. A price that changed while they read is shown to them again. */
export function onQuote(on: Ctx, claim: Claim, say: string, of: string): { html: string; status: number } {
  const t = tr(on), one = on.box.one('claim', claim.id)!, { quote } = one
  if (on.staff) return { html: over(on, t('This answer is theirs.', 'Câu trả lời này là của khách.'), t('What they told you is written down on the claim itself.', 'Khách nói gì với bạn thì ghi ngay trên phiếu.')), status: 403 }
  if (!quote || quote.said || !isOpen(one) || (say !== 'yes' && say !== 'no')) return { html: claimPage(on, one), status: 409 }
  if (String(quote.at) !== of) return { html: claimPage(on, one, { shut: true }), status: 409 }
  const yes = say === 'yes'
  on.box.together(() => {
    const order = yes ? orderFor(on.box, one, '', on.now) : undefined; if (order && isFilled(order)) on.box.put('order', order)
    on.box.patch('claim', one.id, { quote: { ...quote, said: { yes, at: on.now } }, ...(order ? { bill: order.id } : {}) })
    heard(on, one, `${yes ? t('Said yes to the price', 'Đã đồng ý giá sửa') : t('Said no to the price', 'Không đồng ý giá sửa')}: ${one.what} (${one.number}), ${minor(quoteOf(quote), quote.currency, true)}`, true)
  })
  return { html: claimPage(on, on.box.one('claim', one.id)!), status: 200 }
}

// ---- somebody was there

const answerOf = (on: Ctx, step: Step, value: unknown) => (step.ask === 'tick' || step.ask === 'photo' ? '' : `${safe(String(value ?? ''))}${step.unit ? ` ${safe(step.unit)}` : ''}`)
/** What was done at their place: to keep, or to print. */
export function sheetPage(on: Ctx, one: Errand): string {
  const t = tr(on), { lang } = houseOf(on), day = whenOf(on.box, one), done = one.state === 'done', steps = one.steps.filter((each) => one.answers[each.id]), used = (one.parts ?? []).filter((each) => !each.back), end = one.trail.findLast((each) => each.to === 'done')
  return page(on, `${top(on)}<main class="ws-o-after" data-live="visit"><header><small>${safe(one.number)}</small><h1 data-state="${one.state}">${done ? t('What we did', 'Việc đã làm') : safe(visitSays(lang, one.state).label)}</h1><p>${safe(one.about || kindSays(lang, one.what))}</p><p class="ws-o-quiet">${day && !done ? `${safe(time(on, day.start, DAY))}, ${time(on, day.start)}–${time(on, day.end)}` : end ? safe(time(on, end.at, { ...DAY, year: 'numeric' })) : ''}<br>${safe(one.place)}</p></header>${
    one.did ? `<section><p class="ws-o-said">${safe(one.did)}</p></section>` : ''}${done && steps.length ? `<section><h2>${t('Step by step', 'Từng bước')}</h2><ol class="ws-o-way">${steps.map((each) => `<li><b>${safe(each.words)}</b><span>${answerOf(on, each, one.answers[each.id]!.value) || ICON.yes}</span>${shots(on, one.shots?.[each.id])}</li>`).join('')}</ol></section>` : ''}${
    done && used.length ? `<section><h2>${t('Parts used', 'Linh kiện đã dùng')}</h2><dl>${used.map((each) => `<div><dt>${safe(rowName(on.box, each.row))}</dt><dd>${each.n}</dd></div>`).join('')}</dl></section>` : ''}${
    one.sign ? `<section class="ws-o-ink"><h2>${t('Signed', 'Đã ký')}</h2>${on.pic(one.sign.ink) ? `<img src="${safe(on.pic(one.sign.ink))}" alt="">` : ''}<p>${safe(one.sign.name)}, ${safe(time(on, one.sign.at, { day: 'numeric', month: 'long', year: 'numeric' }))}</p></section>` : ''}</main>`)
}

// ---- something is wrong with what they bought

/** What of an order they still have, and nobody has a word about yet. */
const theirs = (on: Ctx, order: Order): OrderLine[] => { const open = on.box.all('claim').filter((one) => one.order === order.id && isOpen(one)); return order.lines.filter((line) => line.stock && stillTheirs(order, line) > 0 && !open.some((one) => one.line === line.id)) }
/** It was handed over, and they have it still. */
export const maySay = (order: Order) => order.state === 'over' && !!order.web && order.lines.some((line) => line.stock && stillTheirs(order, line) > 0)
export const PHOTOS = 3
export function wrongPage(on: Ctx, order: Order, { line, words = '', wrong }: { line?: string; words?: string; wrong?: 'line' | 'words' } = {}): string {
  const t = tr(on), lines = theirs(on, order), had = on.box.all('claim').filter((one) => one.order === order.id && isOpen(one)), path = `${order.web!.key}/wrong`
  return page(on, `${top(on)}<main class="ws-o-after"><header><small>${safe(order.number)}</small><h1>${t('Something is wrong', 'Có gì đó không ổn')}</h1><p class="ws-o-quiet">${t('Tell us what it does. You see at once whether it is under warranty.', 'Hãy cho biết hỏng thế nào. Bạn thấy ngay còn bảo hành hay không.')}</p></header>${go(on, `${order.web!.key}/return`, t('Return or swap items', 'Trả hoặc đổi hàng'), 'ws-o-btn')}${
    had.length ? `<section>${had.map((one) => `<a class="ws-o-btn" data-soft href="${safe(on.href(one.key))}" data-go="${safe(one.key)}">${safe(one.what)}: ${safe(claimStatus(houseOf(on).lang, one).label)}${ICON.on}</a>`).join('')}</section>` : ''}${
    lines.length ? post(on, path, `${trap}<fieldset data-wrong="${wrong === 'line'}"><legend>${t('What is it about?', 'Món nào?')}</legend>${lines.map((one) => `<label class="ws-o-pickone"><input type="radio" name="line" value="${safe(one.id)}"${one.id === line || lines.length === 1 ? ' checked' : ''} required><span>${safe(one.words)}</span></label>`).join('')}<small role="alert">${wrong === 'line' ? t('Choose one of them.', 'Hãy chọn một món.') : ''}</small></fieldset><label class="ws-o-field"${wrong === 'words' ? ' data-wrong' : ''}><span>${t('What is wrong with it?', 'Hỏng thế nào?')}</span><textarea name="words" rows="4" maxlength="1500" required>${safe(words)}</textarea><small role="alert">${wrong === 'words' ? t('One sentence helps us.', 'Một câu cũng giúp được bên mình.') : ''}</small></label><label class="ws-o-drop">${ICON.clip}<span>${t('Add pictures', 'Thêm ảnh')}</span><input type="file" name="photos" accept="image/png,image/jpeg,image/webp" multiple></label><button class="ws-o-btn" type="submit">${t('Send it', 'Gửi')}${ICON.on}</button>`) : had.length ? '' : `<p>${t('There is nothing left of this order to write about.', 'Đơn này không còn món nào để báo.')}</p>`}</main>`)
}
/** Written down as they said it: of the order whose address they have, and never of another. */
export function sayWrong(on: Ctx, order: Order, given: { line: string; words: string; photos: Sent[] }): { html: string; status: number; claim?: Claim } {
  const line = theirs(on, order).find((one) => one.id === given.line), words = given.words.trim()
  if (!line || words.length < 3) return { html: wrongPage(on, order, { line: given.line, words, wrong: line ? 'words' : 'line' }), status: 422 }
  const made = on.box.together(() => report(on, order, line, words, given.photos))
  return { html: claimPage(on, made), status: 200, claim: made }
}

function report(on: Ctx, order: Order, line: OrderLine, words: string, files: Sent[], requested?: Claim['requested']) {
  const { placed } = order
  const photos = keepFiles(on.box, files.filter((one) => /^image\/(png|jpeg|webp)$/.test(one.type)).slice(0, PHOTOS), on.now).map((id) => `kept:${id}`)
  const one = newClaim(on.box, { who: order.who, order: order.id, line: line.id, words, ...(photos.length ? { photos } : {}), ...(placed?.phone ? { phone: placed.phone } : {}), ...(placed?.email ? { email: placed.email } : {}), ...(order.whose ? { whose: order.whose } : {}) }, on.now)
  const made = on.box.put('claim', { ...one, ...(requested ? { requested } : {}), web: true, by: '', steps: one.steps.map((each) => ({ ...each, by: '' })) })
  const title = requested ? requestedWay(houseOf(on).lang, requested.way) : tr(on)('Something is wrong', 'Báo hỏng')
  heard(on, made, `${title}: ${made.what} (${made.number})\n${words}`, false)
  return made
}

interface ReturnForm { lines: string[]; way: string; words: string; counts: Record<string, string[]> }
/** Re-read the handover and remaining quantities for every submission. One claim per line lets the shop decide each separately. */
export function returnPage(on: Ctx, order: Order, given?: ReturnForm) {
  const t = tr(on), { lang } = houseOf(on), days = siteOf(on.box, 'mine')?.returnDays ?? 30
  const from = handedOn(on.box, order), until = from && days > 0 ? dayAfter(from, days) : undefined
  const open = until && today(on.box, on.now) <= until
  const path = `${order.web!.key}/return`, lines = theirs(on, order), ways = ['refund', 'swap', 'credit'] as const
  const way = ways.find((each) => each === given?.way), selected = new Set(given?.lines)
  const count = (one: OrderLine) => Number(given?.counts[`qty-${one.id}`]?.[0] ?? stillTheirs(order, one))
  let status = 200, error = ''
  if (given) {
    const picked = lines.filter((one) => selected.has(one.id))
    if (on.staff) status = 403
    else if (!open) status = 409
    else if (!way || given.words.length < 3 || !picked.length || picked.length !== given.lines.length ||
      picked.some((one) => !Number.isSafeInteger(count(one)) || count(one) < 1 || count(one) > stillTheirs(order, one))) {
      status = 422
      error = t('Check the items and quantities, choose an outcome and tell us why.', 'Kiểm tra món và số lượng, chọn cách xử lý và cho biết lý do.')
    } else on.box.together(() => {
      for (const one of picked) report(on, order, one, given.words, [], { way, count: count(one) })
    })
  }
  const had = on.box.all('claim').filter((one) => one.order === order.id && one.requested && one.web)
  const available = given && status === 200 ? theirs(on, order) : lines
  const rule = until ? `${days} ${t('days after delivery, through', 'ngày sau khi nhận hàng, đến hết')} ${onDay(on, until)}.` : t('Returns are closed for this order.', 'Đơn này không được trả hàng.')
  const html = page(on, `${top(on, `${order.web!.key}/wrong`)}<main class="ws-o-after">
    <header><small>${safe(order.number)}</small><h1>${t('Return or swap items', 'Trả hoặc đổi hàng')}</h1><p>${rule}</p>
    ${until && !open ? `<p role="alert">${t('The last day to return has passed.', 'Đã hết hạn trả hàng.')}</p>` : ''}</header>
    ${had.length ? `<section><h2>${t('Your requests', 'Yêu cầu của bạn')}</h2><p role="status" data-done tabindex="-1">${t('Open each request for the decision. Wait for approval before sending anything back.', 'Mở từng yêu cầu để xem kết quả. Hãy chờ duyệt trước khi gửi trả hàng.')}</p>
      ${had.map((one) => go(on, one.key, `${requestedWay(lang, one.requested!.way)} · ${one.requested!.count} × ${safe(one.what)} · ${safe(claimStatus(lang, one).label)}${ICON.on}`, 'ws-o-btn', ' data-soft')).join('')}</section>` : ''}
    ${open && available.length ? post(on, path, `${trap}${error ? `<p role="alert" data-done tabindex="-1">${error}</p>` : ''}
      <fieldset><legend>${t('Which items?', 'Bạn muốn trả món nào?')}</legend>${available.map((one) => {
        const left = stillTheirs(order, one)
        return `<label class="ws-o-pickone"><input type="checkbox" name="line" value="${safe(one.id)}"${error && selected.has(one.id) ? ' checked' : ''}><span>${safe(one.words)} × ${left}</span></label>
          ${left > 1 ? `<label class="ws-o-field"><span>${t('Quantity', 'Số lượng')} · ${safe(one.words)}</span><input type="number" name="qty-${safe(one.id)}" min="1" max="${left}" value="${error && count(one) > 0 && count(one) <= left ? count(one) : left}" required></label>` : ''}`
      }).join('')}</fieldset>
      <label class="ws-o-field"><span>${t('Why are you returning it?', 'Lý do trả hàng?')}</span><textarea name="words" rows="2" minlength="3" maxlength="1500" required>${error ? safe(given?.words) : ''}</textarea></label>
      <fieldset><legend>${t('What would you like?', 'Bạn muốn xử lý thế nào?')}</legend><div class="ws-o-picks">${ways.map((each) => `<label class="ws-o-pickone"><input type="radio" name="way" value="${each}" required${error && way === each ? ' checked' : ''}><span>${requestedWay(lang, each)}</span></label>`).join('')}</div></fieldset>
      <p class="ws-o-quiet">${t('We review each item first. Check back here for our answer.', 'Bên mình sẽ xem từng món. Bạn quay lại đây để xem trả lời.')}</p>
      <button class="ws-o-btn" type="submit">${t('Send request', 'Gửi yêu cầu')}${ICON.on}</button>`) : ''}
    </main>`)
  return { html, status }
}
