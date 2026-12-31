// Journey 3: A return is recorded by the seller and waits: whoever wrote the sale cannot let its money or goods go back alone
// (`maySecond`). The accountant says yes, stock returns to shelf, and the customer's debt is right straight after, worked out
// from their invoices.
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startJourney } from './lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startJourney('03-return-and-debt')
  try {
    // Starting state: Anh Tuấn Bùi (c-tuan) owes 3,700,000 VND on DH-1001 / HD-1001
    // (2 × Đèn bàn 1,200,000 + 2 × Bình hoa sứ 650,000).
    // 1. Accountant Khoa (1440px) checks customer's initial debt (3,700,000 VND)
    setStep('1.accountant-debt-before-1440')
    const accountant = await j.openAs('khoa', 1440)
    await accountant.page.goto(`${j.url}/#/debts/c-tuan`)
    await settle(accountant.page, 400)
    await accountant.page.getByText('3.700.000').filter({ visible: true }).first().waitFor({ timeout: 20_000 })
    await j.snap(accountant.page, 'j3-01-debt-before-return-1440', accountant.errors)

    // 2. Seller Nam (390px) opens return form on DH-1001 and returns 1 × Bình hoa sứ trắng 30cm (650,000 VND)
    setStep('2.seller-record-return-390')
    const seller = await j.openAs('nam', 390)
    await seller.page.goto(`${j.url}/#/orders/ord-tuan-1/return`)
    await seller.page.locator('.ws-sale-one').waitFor({ timeout: 15_000 })
    await settle(seller.page, 300)

    // Increment Bình hoa sứ trắng 30cm return quantity to 1
    const vaseRow = seller.page.locator('.ws-sale-back li', { hasText: 'Bình hoa sứ trắng 30cm' })
    await vaseRow.locator('button').last().click()
    await settle(seller.page, 200)

    // Pick a return reason (input or chip)
    await seller.page.locator('#ws-sale-why').fill('Khách đổi ý, hàng còn nguyên hộp')
    await settle(seller.page, 200)
    await j.snap(seller.page, 'j3-02-seller-return-form-390', seller.errors)

    // Submit the return
    await seller.page.locator('.ws-sale-one button').last().click()
    await settle(seller.page, 600)
    await j.snap(seller.page, 'j3-03-seller-return-done-390', seller.errors)

    // 3. Nam wrote the sale, so the return only asks: nothing is brought back and nothing is off the debt yet
    setStep('3.return-waits-for-a-second-person')
    const asked = j.readDb()
    const waits = (asked.deed ?? []).filter((one) => one.state === 'asks' && one.gates?.includes('reversal'))
    assert.equal(waits.length, 1, `one return should wait for a second person, ${waits.length} do`)
    assert.equal(waits[0].by, 'nam')
    assert.equal(asked.order.find((o) => o.id === 'ord-tuan-1')?.back?.length ?? 0, 0, 'the return was written before anybody else said yes')

    // 4. Accountant Khoa (1440px) opens what waits and says yes
    setStep('4.accountant-says-yes-1440')
    await accountant.page.goto(`${j.url}/#/yes/${waits[0].id}`)
    const yes = accountant.page.getByRole('button', { name: /^Duyệt 650\.000/ }).filter({ visible: true }).first()
    await yes.waitFor({ timeout: 15_000 })
    await settle(accountant.page, 300)
    await j.snap(accountant.page, 'j3-04-return-waits-1440', accountant.errors)
    await yes.click()
    await settle(accountant.page, 600)

    // 5. Khoa opens Anh Tuấn Bùi's debt page -> must show 3.050.000 ₫ from HD-1001
    setStep('5.accountant-debt-after-1440')
    await accountant.page.goto(`${j.url}/#/debts/c-tuan`)
    await accountant.page.getByText('3.050.000').filter({ visible: true }).first().waitFor({ timeout: 15_000 })
    await settle(accountant.page, 300)
    await j.snap(accountant.page, 'j3-05-debt-after-return-1440', accountant.errors)

    const debtText = await accountant.page.locator('body').innerText()
    assert.ok(debtText.includes('3.050.000'), 'debt after return does not show 3.050.000')
    assert.ok(debtText.includes('HD-1001'), 'debt breakdown missing invoice HD-1001')

    // 6. Verify saved return & restocked inventory directly from server SQLite
    setStep('6.verify-server-stock-and-debt')
    const db = j.readDb()
    const ord = db.order.find((o) => o.id === 'ord-tuan-1')
    assert.equal(ord?.back?.length, 1, 'return record not saved on order')
    assert.equal(ord.back[0].lines[0].count, 1)
    const vaseTrips = db.trip.filter((t) => t.row === 'p-vase')
    const vaseNet = vaseTrips.reduce((s, t) => s + (t.do === 'in' ? t.n : t.do === 'out' ? -t.n : 0), 0)
    assert.equal(vaseNet, 9, `expected 9 vases in stock after returning 1 of 2 (had 8), got ${vaseNet}`)

    return { debtBefore: 3_700_000, debtAfter: 3_050_000, vaseStock: vaseNet, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('03-return-and-debt', run)
}
