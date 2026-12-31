// Journey 10: one whole day in one shop. The journeys before this one each open a shop of their own; here they go through the same one
// after another, so what the morning wrote is there in the evening. In the evening the day is added up from the records alone, and what the
// owner reads on a phone has to say the same: sold, brought back, owed and earned.
import assert from 'node:assert/strict'
import { isMain, openDay, runStandalone, settle } from './lib.mjs'
import { run as publish } from './07-publish-and-web-order.mjs'
import { run as chatOrder } from './01-chat-order-to-paid.mjs'
import { run as belowCost } from './02-below-cost-block.mjs'
import { run as fromSupplier } from './09-sell-from-supplier.mjs'
import { run as supplierSheet } from './05-supplier-sheet-bulk-undo.mjs'
import { run as giveBack } from './03-return-and-debt.mjs'
import { run as stockCount } from './06-stock-count-approval.mjs'
import { run as accounts } from './04-accountant-day-close.mjs'

const DAY = { publish, chatOrder, belowCost, fromSupplier, supplierSheet, giveBack, stockCount, accounts }
const PAGES = { channel: 'profit/sales/channel', seller: 'profit/sales/seller', profit: 'profit', owed: 'debts' }
const sum = (list, of) => list.reduce((n, one) => n + of(one), 0)

/** The day in the shop's own zone ("2026-12-30"), of a moment. */
const dayOf = (at) => new Date(at + 7 * 3_600_000).toISOString().slice(0, 10)
export const thisMonth = () => dayOf(Date.now()).slice(0, 7)
/** The shop's figures from its records, with none of the app's own sums: what this month sold and earned, as the pages show it, and what is owed from
 *  any time. Only what was handed over counts as sold. */
export function addUp({ order = [], payment = [], bill = [], trip = [], batch = [] }, month = thisMonth()) {
  const all = order.filter((one) => one.state === 'over'), over = all.filter((one) => dayOf(one.steps.findLast((step) => step.to === 'over').at).startsWith(month)), ids = new Set(over.map((one) => one.id)), cost = new Map(batch.map((one) => [one.id, one.cents]))
  const off = (one) => { if (!one) return 0; assert.ok(Number.isSafeInteger(one.cents), `a discount this check cannot add up: ${JSON.stringify(one)}`); return one.cents }
  const soldIn = (list) => sum(list, (one) => sum(one.lines, (line) => line.count * line.price - off(line.off)) - off(one.off))
  const backIn = (list) => sum(list, (one) => sum(one.back ?? [], (each) => sum(each.lines, ({ line, count }) => count * one.lines.find((of) => of.id === line).price)))
  const orderOf = (one) => one.order ?? bill.find((of) => of.id === one.bill)?.order
  const every = new Set(all.map((one) => one.id)), sold = soldIn(over), back = backIn(over)
  const paid = sum(payment.filter((one) => every.has(orderOf(one))), (one) => (one.back ? -one.amount : one.amount))
  const worth = (list) => sum(list, (one) => one.n * (cost.get(one.batch) ?? 0)), ofOrder = trip.filter((one) => ids.has(one.order))
  const goods = worth(ofOrder.filter((one) => one.do === 'out')) - worth(ofOrder.filter((one) => one.do === 'in')), missing = -worth(trip.filter((one) => one.do === 'count' && one.on.startsWith(month)))
  return { sold, back, owed: soldIn(all) - backIn(all) - paid, earned: sold - back - goods - missing }
}

/** The same four, as they stand on the owner's screen. */
function asRead(said) {
  const cents = (page, words) => { const hit = words.exec(said[page]); assert.ok(hit, `${page} does not say ${words}: ${said[page].slice(0, 400)}`); return Number(hit[1].replace(/\./g, '')) }
  const sold = cents('channel', /Đã bán ([\d.]+) ₫ chưa gồm thuế/), back = cents('channel', /Khách trả lại ([\d.]+) ₫/)
  assert.equal(cents('seller', /Tổng cộng \d+ đơn ([\d.]+) ₫/), sold - back, 'the sellers together sold something else than the channels together')
  return { sold, back, owed: cents('owed', /([\d.]+) ₫ \d+ khách còn nợ bạn/), earned: cents('profit', /Lãi gộp ([\d.]+) ₫/) }
}

export async function run(setStep = () => {}) {
  const shop = await openDay('10-one-day'), stopped = [], took = {}
  try {
    const agree = async (when) => {
      setStep(when)
      const owner = await shop.openAs('linh', 390), said = {}
      for (const [name, at] of Object.entries(PAGES)) {
        await owner.page.goto(`${shop.url}/#/${at}`); await settle(owner.page, 500)
        // The sellers open on this week, the other pages on this month.
        if (name === 'seller') { await owner.page.getByRole('radio', { name: 'Tháng', exact: true }).or(owner.page.getByRole('button', { name: 'Tháng', exact: true })).or(owner.page.getByRole('tab', { name: 'Tháng', exact: true })).filter({ visible: true }).first().click(); await settle(owner.page, 300) }
        said[name] = (await owner.page.locator(name === 'owed' ? 'body' : '.ws-profit').first().innerText()).replace(/\s+/g, ' ')
        if (name === 'channel') await owner.page.locator('.ws-profit-list li').last().scrollIntoViewIfNeeded()
        await shop.snap(owner.page, `day-${when}-${name}`, owner.errors)
      }
      await shop.goHome()
      const read = asRead(said); assert.deepEqual(read, addUp(shop.readDb()), `in the ${when} the owner reads other figures than the records hold`)
      return read
    }
    const morning = await agree('morning')
    for (const [name, go] of Object.entries(DAY)) {
      let step = 'start'; const from = Date.now()
      try { await go((one) => { step = one; setStep(`${name}: ${one}`) }); took[name] = Date.now() - from }
      // The day goes on after a stop, so one run says everything that is wrong with it.
      catch (error) { stopped.push(`${name} at ${step}: ${String(error?.message ?? error).split('\n').slice(0, 6).join(' / ')}`); await shop.goHome() }
    }
    const evening = await agree('evening').catch((error) => { stopped.push(`evening: ${error.message}`) })
    if (stopped.length) throw new Error(`${stopped.length} stops in one day: ${stopped.join(' || ')}`)
    assert.ok(evening.sold > morning.sold && evening.owed < morning.owed, `a day of selling and collecting left the figures where they were: ${JSON.stringify({ morning, evening })}`)
    return { morning, evening, took, audits: shop.audits }
  } finally { await shop.close() }
}

if (isMain(import.meta.url)) await runStandalone('10-one-day', run)
