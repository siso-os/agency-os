// origin: siso build. The page of a customer whose work is agreed by the month: what is left, what is under way, what waits for their yes, the months they were sent, and a way
// to ask for something new that says before it is sent what it would use up. What we say among ourselves, who works how much and what does not count is never here.
import { newId } from '../base/model.ts'
import type { Monthly, MonthlySent, MonthlyTerm } from '../retainer/kinds.ts'
import { wallOf } from '../base/clock.ts'
import { safe } from '../docs/html.ts'
import { minor } from '../money/sums.ts'
import { controls, permissions, amountOf, type Selection } from './plans.ts'
import { endOn, soonestEnd, newAsk, waiting } from '../retainer/acts.ts'
import { extraOf, isOver, monthOf, startOf, tallyOf, termOn, todayOf, type Tally } from '../retainer/deal.ts'
import { amount, daySays, monthSays } from '../retainer/say.ts'
import { linesOf, underWay, workFor } from '../retainer/work.ts'
import { ICON } from './art.ts'
import { said } from '../booking/book.ts'
import { field, go, houseOf, page, time, top, tr, trap, type Ctx } from './draw.ts'
import { sayIn } from './say.ts'

/** So many wishes wait for an answer at most. */
export const MOST_WAITING = 8
const lang = (on: Ctx) => (houseOf(on).lang === 'vi' ? 'vi' : 'en'), onDay = (on: Ctx, day: string) => safe(sayIn(houseOf(on).lang, 'UTC', wallOf(day), { day: 'numeric', month: 'long' })), says = (on: Ctx, term: Pick<MonthlyTerm, 'unit' | 'word'>, n: number) => safe(amount(lang(on), term, n))
const bar = (part: number) => `<span class="ws-o-month-bar" aria-hidden="true"><i style="inline-size:${Math.max(0, Math.min(100, part * 100)).toFixed(1)}%"></i></span>`
/** What one can ask for: roughly how much it is, in what is counted. The last one leaves it to us. */
export const SIZES: Record<MonthlyTerm['unit'], number[]> = { hours: [60, 180, 480], pieces: [1, 3], visits: [1, 2], care: [] }
/** What it would do to this month, said before it is asked. */
export function wouldBe(on: Ctx, { term, had, used }: Pick<Tally, 'term' | 'had' | 'used'>, many: number): string {
  const t = tr(on), left = had - used - many; if (left >= 0) return `${t('leaves', 'còn lại')} ${says(on, term, left)}`
  const over = Math.min(many, -left), cost = extraOf(term, over), { currency } = houseOf(on)
  return `${says(on, term, over)} ${t('more than agreed', 'ngoài thỏa thuận')}, ${cost ? safe(minor(cost, currency, true)) : t('we ask you first', 'bên mình hỏi lại bạn trước')}`
}
function month(on: Ctx, one: Monthly, sent: MonthlySent, open: boolean): string {
  const t = tr(on), term = { unit: sent.unit, word: termOn(one, `${sent.month}-28`).word }, had = sent.base + sent.came, counted = sent.unit !== 'care'
  return `<details class="ws-o-month"${open ? ' open' : ''}><summary><b>${safe(monthSays(lang(on), sent.month, true))}</b><span>${counted ? `${says(on, term, sent.used)} ${t('of', 'trên')} ${says(on, term, had)}` : ''}</span></summary>${sent.note ? `<p class="ws-o-said">${safe(sent.note)}</p>` : ''}${sent.did.length ? `<dl>${sent.did.map((each) => `<div><dt>${safe(each.words || t('Work for you', 'Việc cho bạn'))}</dt><dd>${counted && each.many ? says(on, term, each.many) : onDay(on, each.day)}</dd></div>`).join('')}</dl>` : ''}${counted && sent.left ? `<p class="ws-o-quiet">${says(on, term, sent.left)} ${t('stayed for the next month.', 'chuyển sang tháng sau.')}</p>` : ''}</details>`
}
export function dealPage(on: Ctx, one: Monthly, { done = false, wrong, had = {} }: { done?: boolean; wrong?: string; had?: { words?: string | undefined; many?: string | undefined } } = {}): string {
  const t = tr(on), today = todayOf(on.box, on.now), term = termOn(one, today), work = workFor(on.box, one, term.unit, on.now), tally = tallyOf(one, work, monthOf(today)), counted = term.unit !== 'care', way = underWay(on.box, one), yours = way.filter((each) => each.key), ours = way.filter((each) => !each.key), did = linesOf(tally?.work ?? []), wishes = waiting(one), over = isOver(one, today), lead = on.box.one('person', one.whose), name = monthSays(lang(on), monthOf(today))
  const head = over || !tally ? `<h1>${safe(one.who)}</h1><p>${over ? `${t('We worked for you until', 'Bên mình đã làm cho bạn đến')} ${onDay(on, one.ends!.day)}.` : `${t('We begin on', 'Bên mình bắt đầu ngày')} ${onDay(on, startOf(one))}.`}</p>`
    : counted ? `<small>${safe(one.who)}, ${safe(name)}</small><h1>${tally.over ? `${says(on, term, tally.over)} ${t('over', 'vượt mức')}` : `${says(on, term, tally.left)} ${t('left', 'còn lại')}`}</h1>${bar(tally.had ? tally.used / tally.had : 1)}<p class="ws-o-quiet">${says(on, term, tally.used)} ${t('used of', 'đã dùng trên')} ${says(on, term, tally.had)}${tally.came ? `, ${says(on, term, tally.came)} ${t('of it from before', 'từ trước chuyển sang')}` : ''}.</p>` : `<small>${safe(one.who)}, ${safe(name)}</small><h1>${t('We look after you', 'Bên mình đang chăm sóc bạn')}</h1>`
  const sizes = [...(tally && counted ? SIZES[term.unit].map((many) => ({ many, label: says(on, term, many), line: wouldBe(on, tally, many) })) : []), ...(counted ? [{ many: 0, label: t('I do not know', 'Tôi chưa rõ'), line: t('we tell you before we begin', 'bên mình báo trước khi làm') }] : [])]
  const form = over || wishes.length >= MOST_WAITING ? '' : `<section id="ask"><h2>${t('Ask for something new', 'Yêu cầu việc mới')}</h2><form class="ws-o-form" method="post" action="${safe(on.href(`${one.key}/ask`))}" data-to="${safe(`${one.key}/ask`)}">${trap}${field('words', t('What would you like?', 'Bạn muốn gì?'), { long: true, need: true, most: 1000, ...(had.words ? { value: had.words } : {}), ...(wrong ? { wrong } : {}) })}${sizes.length ? `<fieldset><legend>${t('How large is it, roughly?', 'Việc này lớn cỡ nào?')}</legend>${sizes.map((each) => `<label class="ws-o-pickone ws-o-sort"><input type="radio" name="many" value="${each.many}"${(had.many ?? '0') === String(each.many) ? ' checked' : ''}><span>${each.label}</span><b>${each.line}</b></label>`).join('')}</fieldset>` : ''}<button class="ws-o-btn" type="submit">${t('Ask for it', 'Gửi yêu cầu')}${ICON.on}</button></form></section>`
  const row = (left: string, right: string) => `<div><dt>${left}</dt><dd>${right}</dd></div>`, answered = one.asks.filter((each) => each.said && !each.said.yes && on.now - each.said.at < 30 * 86_400_000)
  return page(on, `${top(on)}<main class="ws-o-after" data-live="deal"><header>${done ? `<p role="status" data-done tabindex="-1"><b>${t('We have it, and answer here.', 'Đã nhận. Bên mình sẽ trả lời tại đây.')}</b></p>` : ''}${head}</header>${dealControls(on, one)}${
    yours.length ? `<section><h2>${t('Waits for your yes', 'Chờ bạn đồng ý')}</h2>${yours.map((each) => go(on, each.key!, `${safe(each.words)}${ICON.on}`, 'ws-o-btn')).join('')}</section>` : ''}${
    ours.length || wishes.length ? `<section><h2>${t('Under way', 'Đang làm')}</h2><dl>${ours.map((each) => row(safe(each.words), each.due && each.due >= today ? `${t('until', 'trước')} ${safe(daySays(lang(on), each.due))}` : '')).join('')}${wishes.map((each) => row(safe(each.words), t('We answer soon', 'Sắp trả lời'))).join('')}</dl></section>` : ''}${
    answered.length ? `<section><h2>${t('Not now', 'Để sau')}</h2><dl>${answered.map((each) => row(safe(each.words), safe(each.said!.why))).join('')}</dl></section>` : ''}${
    did.length && !over ? `<section><h2>${t('Done this month', 'Đã làm tháng này')}</h2><dl>${did.map((each) => row(safe(each.words || t('Work for you', 'Việc cho bạn')), counted && each.many ? says(on, term, each.many) : onDay(on, each.day))).join('')}</dl></section>` : ''}${form}${
    one.months.length ? `<section><h2>${t('The months before', 'Các tháng trước')}</h2>${[...one.months].reverse().slice(0, 24).map((sent, n) => month(on, one, sent, n === 0)).join('')}</section>` : ''}${lead && !lead.left ? `<p class="ws-o-quiet">${t('Looked after by', 'Người phụ trách:')} ${safe(lead.name)}. ${one.months.length ? `${t('Last sent on', 'Gửi lần cuối')} ${safe(time(on, one.months.at(-1)!.at, { day: 'numeric', month: 'long' }))}.` : ''}</p>` : ''}</main>`)
}
/** Something new. It is written down with roughly what it takes, and whoever leads it is told; nothing is begun by it. */
export function onAsk(on: Ctx, deal: Monthly, given: { words: string; many: string }): { html: string; status: number } {
  const t = tr(on), one = on.box.one('deal', deal.id)!, today = todayOf(on.box, on.now), { unit } = termOn(one, today), many = SIZES[unit].find((each) => String(each) === given.many) ?? 0, words = given.words.trim()
  if (on.staff) return { html: page(on, `<main class="ws-o-gone"><h1>${t('Only they can ask here.', 'Chỉ khách mới gửi được ở đây.')}</h1></main>`), status: 403 }
  if (isOver(one, today) || waiting(one).length >= MOST_WAITING) return { html: dealPage(on, one), status: 409 }
  if (words.length < 3) return { html: dealPage(on, one, { wrong: t('One sentence helps us.', 'Một câu cũng giúp được bên mình.'), had: given }), status: 422 }
  on.box.together(() => {
    on.box.patch('deal', one.id, { asks: [...one.asks, newAsk(words, many, '', on.now)] })
    const thread = one.row ? on.box.all('thread').find((each) => each.row === one.row) : undefined; if (thread) said(on.box, thread, `${t('Asks for something new', 'Muốn thêm việc mới')}: ${words}`, on.now)
    if (on.box.one('person', one.whose)) on.box.put('notice', { id: newId(), to: one.whose, by: '', at: on.now, words: `${one.who}: ${words}`.slice(0, 200), on: { of: 'deal', id: one.id } })
  })
  return { html: dealPage(on, on.box.one('deal', one.id)!, { done: true }), status: 200 }
}

/** Skipping or pausing agreed work changes the agreement. The lead receives the same ask as for any other change of scope. */
function dealOptions(on: Ctx, one: Monthly) {
  const today = todayOf(on.box, on.now), allowed = permissions(on), end = soonestEnd(one, today)
  const actions: Parameters<typeof controls>[4] = []
  if (!isOver(one, today) && startOf(one) <= today) {
    if (waiting(one).length < MOST_WAITING) {
      if (allowed.pause === true) actions.push('pause')
      if (allowed.skip === true) actions.push('skip')
      if (allowed.amount === true) actions.push('amount')
    }
    if (allowed.stop === true && (!one.ends || one.ends.day > end)) actions.push('stop')
  }
  return { actions, end, version: [one.terms.length, one.asks.length, one.ends?.day, end].join('/') }
}
function dealControls(on: Ctx, one: Monthly) {
  const { actions, version, end } = dealOptions(on, one), t = tr(on)
  if (!actions.length && !one.ends) return ''
  return `<section><h2>${t('Monthly agreement', 'Thoả thuận tháng')}</h2>
    ${one.ends ? `<p>${t('Ends on', 'Kết thúc ngày')} ${onDay(on, one.ends.day)}</p>` : ''}
    ${actions.some((action) => action !== 'stop') ? `<p>${t('Pauses, skipped months and fee changes need approval. We answer here.', 'Tạm dừng, bỏ qua một tháng và đổi phí cần được duyệt. Bên mình trả lời tại đây.')}</p>` : ''}
    ${actions.includes('stop') ? `<p>${t('If you stop today, your last day is', 'Nếu dừng hôm nay, ngày cuối là')} ${onDay(on, end)}.</p>` : ''}
    ${controls(on, `${one.key}/manage`, one.id, version, actions, [{ id: 'fee', words: t('New monthly fee', 'Phí tháng mới') }], houseOf(on).currency)}</section>`
}
export function manageDeal(on: Ctx, one: Monthly, given: Selection) {
  const { actions, version, end } = dealOptions(on, one), t = tr(on)
  const action = actions.find((each) => each === given.action)
  const no = (status: number) => ({ status, html: dealPage(on, one, { wrong: t('Check the current terms and amount.', 'Vui lòng kiểm tra điều khoản và số tiền.') }) })
  if (on.staff || !one.open || given.plan !== one.id) return no(403)
  if (!action || version !== given.version) return no(409)
  if (action === 'stop') {
    const stop = endOn(on.box, one.id, end, t('From the customer page', 'Từ trang khách'))
    return stop ? no(409) : { status: 200, html: dealPage(on, on.box.one('deal', one.id)!) }
  }
  const currency = houseOf(on).currency, amount = amountOf(given.amount, currency)
  if (action === 'amount' && (!amount || amount === termOn(one, todayOf(on.box, on.now)).cents)) return no(422)
  const words = action === 'pause' ? t('Please pause my monthly agreement.', 'Xin tạm dừng thoả thuận tháng.') :
    action === 'skip' ? t('Please skip next month.', 'Xin bỏ qua tháng sau.') :
      `${t('Requested monthly fee', 'Phí tháng đề nghị')} · ${minor(amount!, currency)}`
  if (waiting(one).some((ask) => ask.words === words)) return no(409)
  return onAsk(on, one, { words, many: '0' })
}
