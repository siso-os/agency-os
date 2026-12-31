// Journey 11: the counter. A seller sells one thing for cash and gives change, sells another against a transfer, and counts the drawer at
// the end of the shift. It is 10,000 short, so it only closes with a reason, and what it should have held is worked out from the sales.
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startJourney } from './lib.mjs'

/** Sums are written with a space that does not break, so they are looked for by their figures. */
const sum = (figures) => new RegExp(figures.replaceAll('.', '\\.'))

export async function run(setStep = () => {}) {
  const j = await startJourney('11-counter-sale-and-close')
  try {
    // My opened the drawer of the shop this morning with 2,000,000 in it.
    const before = j.readDb(), drawer = before.drawer.find((one) => !one.closed)
    assert.equal(drawer.by, 'my'); assert.equal(drawer.float, 2_000_000)
    const { page, errors } = await j.openAs('my', 390)
    const till = async (product) => {
      await page.goto(`${j.url}/#/till`)
      await page.getByRole('button', { name: product }).first().click()
      await page.getByRole('button', { name: /Xem giỏ/ }).filter({ visible: true }).or(page.getByRole('button', { name: 'Thanh toán', exact: true }).filter({ visible: true })).first().click()
      const pay = page.getByRole('button', { name: 'Thanh toán', exact: true }).filter({ visible: true }).first(), last = page.getByRole('button', { name: /^Thanh toán ·/ })
      await settle(page, 200)
      if (!(await last.isVisible())) await pay.click()
      await last.waitFor()
      return last
    }

    // 1. A lamp for cash: 1,500,000 handed over, 300,000 back
    setStep('1.cash-sale-with-change-390')
    const cash = await till(/^Đèn bàn gốm Bát Tràng/)
    await page.getByText('Khách đưa tiền mặt').filter({ visible: true }).first().click()
    await page.getByRole('button', { name: sum('1.500.000') }).filter({ visible: true }).first().click()
    await j.snap(page, 'j11-01-cash-and-change-390', errors)
    await cash.click()
    await page.getByText(sum('300.000')).filter({ visible: true }).first().waitFor()
    await j.snap(page, 'j11-02-sold-with-change-390', errors)

    // 2. A vase against a transfer: it is no cash, so the drawer does not wait for it
    setStep('2.transfer-sale-390')
    const transfer = await till(/^Bình hoa sứ trắng 30cm/)
    await page.getByRole('button', { name: 'Chuyển khoản', exact: true }).filter({ visible: true }).first().click()
    await settle(page, 200)
    await transfer.click()
    await page.getByRole('button', { name: 'Đơn tiếp theo' }).waitFor()
    await j.snap(page, 'j11-03-sold-by-transfer-390', errors)

    // 3. My counts 3,190,000 where 3,200,000 should be
    setStep('3.count-and-close-390')
    await page.goto(`${j.url}/#/till/drawer/count`)
    const close = page.getByRole('button', { name: 'Kết ca' }), typed = page.getByLabel('Hoặc nhập tổng số')
    await typed.fill('3190000')
    await page.getByText(/Thiếu 10\.000/).filter({ visible: true }).first().waitFor()
    assert.equal(await close.isDisabled(), true, 'a drawer that is short closed without a reason')
    await page.getByLabel('Bạn có biết vì sao không?').fill('Thối nhầm một tờ 10.000')
    await j.snap(page, 'j11-04-count-short-390', errors)
    const over = await page.locator('[data-count] li').evaluateAll((rows) => rows.flatMap((row) => { const at = [...row.children].filter((one) => one.textContent.trim() || one.matches('.ws-till-step')).map((one) => { const words = document.createRange(); words.selectNodeContents(one); return one.matches('.ws-till-step') ? one.getBoundingClientRect() : words.getBoundingClientRect() })
      return at.some((a, i) => at.some((b, k) => k > i && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)) ? [row.textContent.trim()] : [] }))
    assert.deepEqual(over, [], 'a note and its buttons stand on top of each other')
    await close.click()
    await page.getByText('Thối nhầm một tờ 10.000').filter({ visible: true }).first().waitFor()
    await j.snap(page, 'j11-05-drawer-closed-390', errors)

    // 4. The records say the same
    setStep('4.verify-server-sales-and-drawer')
    const db = j.readDb(), had = new Set(before.payment?.map((one) => one.id)), took = db.payment.filter((one) => !had.has(one.id)), end = db.drawer.find((one) => one.id === drawer.id).closed
    assert.deepEqual(took.map((one) => [one.way, one.amount]).sort(), [['cash', 1_200_000], ['transfer', 650_000]])
    assert.deepEqual([end.expected, end.count, end.by], [3_200_000, 3_190_000, 'my'])
    const lamps = db.trip.filter((one) => one.row === 'p-lamp').length - before.trip.filter((one) => one.row === 'p-lamp').length
    assert.equal(lamps, 1, 'the lamp that was sold did not leave the shelf')
    return { cash: 1_200_000, transfer: 650_000, expected: end.expected, counted: end.count, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('11-counter-sale-and-close', run)
}
