// Journey 8: Owner reads the day — sales by channel and seller, what is owed, and profit only the owner sees.
// Also verifies server-enforced cost/profit wall for Seller My (390px + /api/all payload check).
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startJourney } from './lib.mjs'
import { addUp, thisMonth } from './10-one-day.mjs'

export async function run(setStep = () => {}) {
  const j = await startJourney('08-owner-day-and-profit')
  try {
    const owner = await j.openAs('linh', 1440), db = j.readDb(), { sold, back, owed, earned } = addUp(db), says = (n) => n.toLocaleString('vi-VN')
    // A shop that opened today holds these two sales and nothing else; one that is a month old holds more, added up from its records.
    if (!process.env.JOURNEY_BIG) assert.deepEqual({ sold, owed, earned }, { sold: 8_200_000, owed: 8_200_000, earned: 3_400_000 })
    const direct = addUp({ ...db, order: db.order.filter((one) => !one.from && !one.drawer) }, thisMonth()).sold

    // 1. Owner reads sales by channel (#/profit/sales/channel)
    setStep('1.owner-sales-by-channel-1440')
    await owner.page.goto(`${j.url}/#/profit/sales/channel`)
    await owner.page.locator('.ws-profit').waitFor({ timeout: 15_000 })
    await settle(owner.page, 400)
    await j.snap(owner.page, 'j8-01-sales-by-channel-1440', owner.errors)

    const chText = await owner.page.locator('.ws-profit').innerText()
    assert.ok(chText.includes(says(sold)), `expected total sales ${says(sold)} on channel report, got: ${chText.slice(0, 300)}`)
    assert.ok(chText.includes('3.700.000') && chText.includes(says(direct)), `expected both channel totals (3.700.000 chat & ${says(direct)} direct)`)

    // 2. Owner reads sales by seller (#/profit/sales/seller)
    setStep('2.owner-sales-by-seller-1440')
    await owner.page.goto(`${j.url}/#/profit/sales/seller`)
    await settle(owner.page, 400)
    await owner.page.getByText('Nam Lê').filter({ visible: true }).first().waitFor({ timeout: 20_000 })
    await j.snap(owner.page, 'j8-02-sales-by-seller-1440', owner.errors)

    const sellerText = await owner.page.locator('.ws-profit').innerText()
    assert.ok(sellerText.includes('Nam Lê') && sellerText.includes('My Nguyễn'), 'expected both sellers Nam Lê and My Nguyễn')

    // 3. Owner reads what is owed (#/debts)
    setStep('3.owner-debts-1440')
    await owner.page.goto(`${j.url}/#/debts`)
    await owner.page.getByText(says(owed)).filter({ visible: true }).first().waitFor({ timeout: 15_000 })
    await settle(owner.page, 400)
    await j.snap(owner.page, 'j8-03-owner-debts-1440', owner.errors)

    await owner.page.getByRole('button', { name: /^Tất cả/ }).or(owner.page.getByRole('radio', { name: /^Tất cả/ })).or(owner.page.getByRole('tab', { name: /^Tất cả/ })).filter({ visible: true }).first().click()
    await settle(owner.page, 300)
    const debtText = await owner.page.locator('body').innerText()
    assert.ok(debtText.includes('Khách sạn Mây Trắng') && debtText.includes('Anh Tuấn Bùi'), 'expected both owing customers')

    // 4. Owner reads profit (#/profit) — revenue 8,200,000, COGS 4,800,000, gross profit 3,400,000
    setStep('4.owner-profit-1440')
    await owner.page.goto(`${j.url}/#/profit`)
    await owner.page.locator('.ws-profit').waitFor({ timeout: 15_000 })
    await settle(owner.page, 400)
    await j.snap(owner.page, 'j8-04-owner-profit-1440', owner.errors)

    const profitText = await owner.page.locator('.ws-profit').innerText()
    assert.ok(profitText.includes(says(earned)), `owner profit page missing expected gross profit ${says(earned)}: ${profitText.slice(0, 400)}`)

    // 5. Seller My (390px) opens #/profit -> MUST NOT see what the goods cost or what was earned,
    // AND /api/all for My must strip all cost/batch cents!
    setStep('5.seller-profit-wall-390')
    const seller = await j.openAs('my', 390)
    await seller.page.goto(`${j.url}/#/profit`)
    await seller.page.locator('.ws-profit').waitFor({ timeout: 15_000 })
    await settle(seller.page, 400)
    await j.snap(seller.page, 'j8-05-seller-no-profit-390', seller.errors)

    const sellerProfitText = await seller.page.locator('.ws-profit').innerText()
    assert.ok(!sellerProfitText.includes(says(earned)), `SECURITY LEAK: seller saw gross profit ${says(earned)}`)
    assert.ok(!sellerProfitText.includes(says(sold - back - earned)), `SECURITY LEAK: seller saw COGS ${says(sold - back - earned)}`)

    const sellerApi = await j.readApi(seller.context)
    for (const row of (sellerApi.row ?? []).filter((r) => r.table === 'products')) {
      assert.equal(row.values?.cost, undefined, `SECURITY LEAK: /api/all leaked cost on ${row.id} to seller`)
    }
    for (const batch of sellerApi.batch ?? []) {
      assert.equal(batch.cents, undefined, `SECURITY LEAK: /api/all leaked batch.cents on ${batch.id} to seller`)
    }

    return { revenue: sold, cogs: sold - back - earned, profit: earned, sellerBlockedFromProfit: true, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('08-owner-day-and-profit', run)
}
