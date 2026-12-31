// origin: siso build. Customer controls are drawn and accepted from the same list, after the page's identity check.
import { parseMajorToMinor } from '@siso-blocks/bos'
import { newId, type Monthly, type Order, type Thread } from '../base/model.ts'
import { siteOf } from '../doors/keys.ts'
import { safe } from '../docs/html.ts'
import { minor, billSum } from '../money/sums.ts'
import { billsOf, endRepeat, linesOn, restRepeat, skipRepeat, todayIn, wakeRepeat } from '../repeats/acts.ts'
import type { Repeat } from '../repeats/kinds.ts'
import { nextFrom } from '../repeats/terms.ts'
import { tillOf } from '../order-rules/pay.ts'
import { isOver } from '../retainer/deal.ts'
import { goesOn, nextDay, skipAgain, stopAgain } from '../shop/perks.ts'
import { write } from '../booking/book.ts'
import { go, tr, trap, type Ctx } from './draw.ts'

type Action = 'pause' | 'resume' | 'skip' | 'amount' | 'stop'
export interface Selection { plan: string; action: string; version: string; amount: string; line: string }
export function permissions(on: Ctx) {
  const site = siteOf(on.box, 'mine')
  return site?.on ? site.manage ?? {} : {}
}
export function amountOf(input: string, currency: string) {
  if (!/^\d+(?:[.,]\d+)?$/.test(input)) return
  try {
    const n = parseMajorToMinor(input.replace(',', '.'), currency)
    if (n > 0 && n <= 1e12) return n
  } catch { /* A fraction too small for this currency. */ }
}

export function controls(on: Ctx, path: string, plan: string, version: string, actions: Action[], prices: { id: string; words: string }[], currency: string) {
  const t = tr(on)
  const labels = { pause: t('Pause', 'Tạm dừng'), resume: t('Resume', 'Tiếp tục'), skip: t('Skip next', 'Bỏ qua kỳ tới'), amount: t('Request change', 'Gửi đề nghị'), stop: t('Stop', 'Dừng') }
  const hidden = (name: string, value: string) => `<input type="hidden" name="${name}" value="${safe(value)}">`
  const form = (action: Action, body = '') => `<form class="ws-o-form" method="post" action="${safe(on.href(path))}" data-to="${safe(path)}">
    ${trap}${hidden('plan', plan)}${hidden('version', version)}${hidden('action', action)}${body}
    <button class="ws-o-btn" type="submit" data-soft>${action === 'stop' ? t('Confirm stop', 'Xác nhận dừng') : labels[action]}</button></form>`
  const buttons = actions.map((action) => {
    if (action === 'amount') return ''
    if (action === 'stop') return `<details class="ws-o-sure"><summary class="ws-o-btn" data-soft>${labels.stop}</summary>${form('stop', `<p>${t('Stop future renewals? Existing bills are still due.', 'Dừng các kỳ sau? Bạn vẫn cần thanh toán hoá đơn đã có.')}</p>`)}</details>`
    return form(action)
  }).join('')
  return `<div class="ws-o-acts">${buttons}${actions.includes('amount') ? prices.map((line) =>
    `<details class="ws-o-sure"><summary class="ws-o-btn" data-soft>${t('Change amount', 'Đổi số tiền')}${prices.length > 1 ? ` · ${safe(line.words)}` : ''}</summary>
      ${form('amount', `${hidden('line', line.id)}<label class="ws-o-field"><span>${safe(line.words)} · ${safe(currency)}</span><input name="amount" inputmode="decimal" required maxlength="18"></label>
        <p class="ws-o-quiet">${t('The current amount stays until we approve your request.', 'Số tiền giữ nguyên đến khi bên mình duyệt yêu cầu.')}</p>`)}</details>`).join('') : ''}</div>`
}

function actions(on: Ctx, one: Repeat): Action[] {
  const allowed = permissions(on), choices: Action[] = [], today = todayIn(on.box, on.now)
  if (one.state === 'end' || (one.until && today > one.until)) return []
  if (one.state === 'on') {
    if (allowed.pause === true && one.next >= today) choices.push('pause')
    if (allowed.skip === true && one.next >= today) choices.push('skip')
    if (allowed.amount === true && (!one.proposal || one.proposal.answer)) choices.push('amount')
  } else if (allowed.pause === true && one.steps.at(-1)?.customer && (!one.until || nextFrom(one.from, one.every, today) <= one.until)) choices.push('resume')
  if (allowed.stop === true) choices.push('stop')
  return choices
}

const versionOf = (one: Repeat) => [one.state, one.next, one.steps.length, one.proposal?.id].join('/')
const plansFor = (on: Ctx, thread: Thread) => {
  const site = siteOf(on.box, 'mine')
  if (!thread.row || !site?.on || site.bills === false || !Object.values(site.manage ?? {}).includes(true)) return []
  return on.box.all('repeat').filter((one) => one.row === thread.row)
}

function recurring(on: Ctx, one: Repeat) {
  const t = tr(on), money = (n: number) => safe(minor(n, one.currency)), ask = one.proposal?.row === one.row ? one.proposal : undefined
  const next = one.state === 'on' ? `${t('Next bill', 'Hoá đơn tới')} · ${safe(one.next)} · ${money(billSum({ ...one, lines: linesOn(one, one.next) }).all)}` :
    one.state === 'rest' ? t('Paused', 'Đã tạm dừng') : t('Stopped', 'Đã dừng')
  const unpaid = billsOf(on.box, one.id).some((bill) => bill.row === one.row && bill.state === 'sent' && tillOf(on.box).bill(bill).owes > 0)
  const prices = one.lines.map((line) => ({ id: line.id, words: `${line.words} · ${t('New unit price', 'Đơn giá mới')}` }))
  return `<section><h2>${t('Recurring bill', 'Hoá đơn định kỳ')}</h2>
    <p>${one.lines.map((line) => `${safe(line.words)} · ${line.count} × ${money(line.price)}`).join('<br>')}</p><p><b>${next}</b></p>
    ${unpaid ? `<p class="ws-o-quiet">${t('An earlier bill is still due. You can pay it below.', 'Vẫn còn hoá đơn chưa trả. Bạn có thể thanh toán bên dưới.')}</p>` : ''}
    ${ask && one.state !== 'end' ? `<p role="status">${money(ask.price)} · ${!ask.answer ? t('Waiting for approval', 'Chờ duyệt') : ask.answer.yes ? t('Approved', 'Đã duyệt') : t('Declined', 'Đã từ chối')}</p>` : ''}
    ${controls(on, `${on.key}/manage`, one.id, versionOf(one), actions(on, one), prices, one.currency)}</section>`
}

export function manage(on: Ctx, thread: Thread, given: Selection): number {
  if (on.staff || !on.known(thread.id)) return 403
  if (given.plan.startsWith('delivery/')) return changeDelivery(on, thread, given)
  const one = plansFor(on, thread).find((each) => each.id === given.plan)
  if (!one?.row) return 404
  if (versionOf(one) !== given.version) return 409
  const action = actions(on, one).find((each) => each === given.action)
  if (!action) return 403
  const why = tr(on)('From your customer page', 'Từ trang của khách')
  switch (action) {
    case 'pause': restRepeat(on.box, one.id, why, on.now, true); break
    case 'resume': wakeRepeat(on.box, one.id, on.now, true); break
    case 'skip': skipRepeat(on.box, one.id); break
    case 'stop': endRepeat(on.box, one.id, why, on.now, true); break
    case 'amount': {
      const line = one.lines.find((each) => each.id === given.line), price = amountOf(given.amount, one.currency)
      if (!line || !price || price === line.price || !Number.isSafeInteger(Math.round(price * line.count))) return 422
      on.box.patch('repeat', one.id, { proposal: { id: newId(), row: one.row, at: on.now, line: line.id, was: line.price, price } })
    }
  }
  return 200
}

// Deliveries use the last order in the series. A pause turns off generation until this customer resumes it.
type Schedule = NonNullable<NonNullable<Order['placed']>['again']> & { paused?: true; quantity?: number }
const deliveries = (on: Ctx, thread: Thread) => on.box.all('order').filter((one) =>
  one.placed?.thread === thread.id && (!one.row || one.row === thread.row) && one.placed.again && !one.placed.again.then && one.state !== 'cancelled')
function deliveryOptions(on: Ctx, one: Order, schedule: Schedule) {
  const allowed = permissions(on), actions: Action[] = []
  if (goesOn(one)) {
    if (allowed.pause === true) actions.push('pause')
    if (allowed.skip === true) actions.push('skip')
    if (allowed.amount === true && !schedule.quantity) actions.push('amount')
  } else if (schedule.paused && allowed.pause === true) actions.push('resume')
  if (allowed.stop === true && (schedule.paused || goesOn(one))) actions.push('stop')
  return { actions, version: `${schedule.next}/${!!schedule.off}/${!!schedule.paused}/${schedule.quantity ?? ''}` }
}
function changeDelivery(on: Ctx, thread: Thread, given: Selection) {
  const order = deliveries(on, thread).find((one) => `delivery/${one.id}` === given.plan)
  if (!order?.placed?.again) return 404
  const schedule: Schedule = order.placed.again, { actions, version } = deliveryOptions(on, order, schedule)
  if (version !== given.version) return 409
  const action = actions.find((one) => one === given.action)
  if (!action) return 403
  const patch = (again: Schedule) => on.box.patch('order', order.id, { placed: { ...order.placed!, again } })
  switch (action) {
    case 'pause': patch({ ...schedule, off: true, paused: true }); break
    case 'resume': {
      const today = todayIn(on.box, on.now)
      patch({ ...schedule, off: undefined, paused: undefined, next: schedule.next >= today ? schedule.next : nextDay(schedule.next, schedule.weeks, today) })
      break
    }
    case 'skip': skipAgain(on.box, order); break
    case 'stop': if (schedule.paused) patch({ ...schedule, paused: undefined }); else stopAgain(on.box, order); break
    case 'amount': {
      const line = order.lines.find((one) => one.stock && one.id === given.line), quantity = Number(given.amount)
      if (!line || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999 || quantity === line.count) return 422
      patch({ ...schedule, quantity })
      write(on.box, thread, `${tr(on)('Request to change next delivery', 'Đề nghị đổi kỳ giao tới')} · ${order.number} · ${quantity} × ${line.words}`, [], on.now)
    }
  }
  return 200
}
function delivery(on: Ctx, order: Order) {
  const schedule: Schedule = order.placed!.again!, { actions, version } = deliveryOptions(on, order, schedule), t = tr(on)
  const lines = order.lines.filter((line) => line.stock)
  return `<section><h2>${t('Repeat delivery', 'Giao định kỳ')} · ${safe(order.number)}</h2>
    <p>${lines.map((line) => `${line.count} × ${safe(line.words)}`).join('<br>')}</p>
    <p>${schedule.paused ? t('Paused', 'Đã tạm dừng') : schedule.off ? t('Stopped', 'Đã dừng') : `${t('Next delivery', 'Lần giao tới')} · ${safe(schedule.next)}`}</p>
    ${schedule.quantity ? `<p>${t('Quantity requested', 'Số lượng đề nghị')} · ${schedule.quantity}</p>` : ''}
    ${controls(on, `${on.key}/manage`, `delivery/${order.id}`, version, actions, lines, t('New quantity', 'Số lượng mới'))}</section>`
}

export function plans(on: Ctx, thread: Thread) {
  if (!Object.values(permissions(on)).includes(true)) return ''
  const deals = !thread.row || siteOf(on.box, 'mine')?.bills === false ? [] : on.box.all('deal').filter((one: Monthly) => one.row === thread.row && one.open && !isOver(one, todayIn(on.box, on.now)))
  return plansFor(on, thread).map((one) => recurring(on, one)).join('') +
    deliveries(on, thread).map((one) => delivery(on, one)).join('') +
    deals.map((one) => go(on, one.key, tr(on)('Manage monthly work', 'Quản lý dịch vụ tháng'), 'ws-o-btn')).join('')
}
