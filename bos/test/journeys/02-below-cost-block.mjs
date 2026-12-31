// Journey 2: Seller tries to sell below cost and is stopped by the server; owner may sell below cost.
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startJourney } from './lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startJourney('02-below-cost')
  try {
    const had = new Set((j.readDb().order ?? []).map((o) => o.id))
    // 1. Seller My (390px) attempts to sell Đèn bàn gốm Bát Tràng (price 1,200,000, cost 720,000)
    // with a 600,000 VND discount (net 600,000 < 720,000 cost)
    setStep('1.seller-attempt-below-cost-390')
    const seller = await j.openAs('my', 390)
    await seller.page.goto(`${j.url}/#/orders/chat`)
    await seller.page.locator('.ws-co').waitFor({ timeout: 15_000 })
    await settle(seller.page, 300)

    // Pick customer Chị Hoa Đặng
    const buyerInput = seller.page.locator('.ws-co-who input').first()
    await buyerInput.fill('Hoa Đặng')
    await settle(seller.page, 250)
    await seller.page.getByText('Chị Hoa Đặng').filter({ visible: true }).first().click()
    await settle(seller.page, 200)

    // Pick product Đèn bàn gốm Bát Tràng
    const prodInput = seller.page.locator('.ws-co-what input').first()
    await prodInput.fill('Đèn bàn')
    await settle(seller.page, 250)
    await seller.page.getByText('Đèn bàn gốm Bát Tràng').filter({ visible: true }).first().click()
    await settle(seller.page, 250)

    // Apply 600,000 VND discount with a reason (net 600,000 < cost 720,000)
    await seller.page.locator('details.ws-co-fold summary', { hasText: 'Giảm giá' }).click()
    await settle(seller.page, 200)
    const discountFold = seller.page.locator('details.ws-co-fold', { hasText: 'Giảm giá' })
    await discountFold.locator('input').first().fill('600000')
    await discountFold.locator('input').first().press('Enter')
    await settle(seller.page, 200)
    await discountFold.getByLabel('Lý do giảm giá').fill('Khách quen xin giảm sâu')
    await settle(seller.page, 200)

    // Click Lên đơn -> must be blocked by server
    const ordersBefore = (j.readDb().order ?? []).length
    await seller.page.locator('.ws-co-bar').getByRole('button', { name: 'Lên đơn' }).click()
    await settle(seller.page, 600)
    await j.snap(seller.page, 'j2-01-seller-blocked-below-cost-390', seller.errors)

    // Verify server refused and did NOT leak the exact cost (720,000)
    const sellerBody = await seller.page.locator('body').innerText()
    assert.ok(sellerBody.includes('Dưới giá vốn') || sellerBody.includes('Chưa lưu được'), 'expected below-cost stop notice for seller')
    assert.ok(!sellerBody.includes('720.000') && !sellerBody.includes('720,000'), 'cost leaked to seller on below-cost refusal')
    assert.equal((j.readDb().order ?? []).length, ordersBefore, 'seller below-cost order should NOT be saved on server')

    // 2. Owner Linh (1440px) sells the exact same item at the exact same below-cost price (net 600,000)
    setStep('2.owner-override-below-cost-1440')
    const owner = await j.openAs('linh', 1440)
    await owner.page.goto(`${j.url}/#/orders/chat`)
    await owner.page.locator('.ws-co').waitFor({ timeout: 15_000 })
    await settle(owner.page, 300)

    await owner.page.locator('.ws-co-who input').first().fill('Hoa Đặng')
    await settle(owner.page, 250)
    await owner.page.getByText('Chị Hoa Đặng').filter({ visible: true }).first().click()
    await settle(owner.page, 200)

    await owner.page.locator('.ws-co-what input').first().fill('Đèn bàn')
    await settle(owner.page, 250)
    await owner.page.getByText('Đèn bàn gốm Bát Tràng').filter({ visible: true }).first().click()
    await settle(owner.page, 250)

    await owner.page.locator('details.ws-co-fold summary', { hasText: 'Giảm giá' }).click()
    await settle(owner.page, 200)
    const ownerDiscount = owner.page.locator('details.ws-co-fold', { hasText: 'Giảm giá' })
    await ownerDiscount.locator('input').first().fill('600000')
    await ownerDiscount.locator('input').first().press('Enter')
    await settle(owner.page, 200)
    await ownerDiscount.getByLabel('Lý do giảm giá').fill('Chủ duyệt xả hàng trưng bày')
    await settle(owner.page, 200)
    await j.snap(owner.page, 'j2-02-owner-below-cost-draft-1440', owner.errors)

    await owner.page.locator('.ws-co-bar').getByRole('button', { name: 'Lên đơn' }).click()
    await settle(owner.page, 600)
    await j.snap(owner.page, 'j2-03-owner-below-cost-saved-1440', owner.errors)

    // Verify owner's order persisted on server with net 600,000 VND
    setStep('3.verify-server-records')
    const finalDb = j.readDb()
    const created = (finalDb.order ?? []).filter((o) => o.who === 'Chị Hoa Đặng' && !had.has(o.id))
    assert.equal(created.length, 1, 'owner below-cost order was not saved')
    assert.equal(created[0].state, 'confirmed')
    assert.equal(created[0].off?.cents, 600_000)

    return { sellerBlocked: true, ownerOrder: created[0].number, netPrice: 600_000, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('02-below-cost-block', run)
}
