// Journey 1: Customer writes in chat -> seller makes order, agrees a price, takes a deposit ->
// purchase is made (and supplier selected on the draft) -> goods come in -> customer pays the rest.
// Gap noted honestly: neither `chatorder/chatorder.tsx` nor `orders/one.tsx` lets a seller pick a supplier line
// inline on the customer order; supplier choice only exists on the purchase draft (`buying/one.tsx`).
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startJourney } from './lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startJourney('01-chat-order')
  try {
    // 1. Seller My (390px) reads customer chat and opens ChatOrder
    setStep('1.seller-inbox-390')
    const seller = await j.openAs('my', 390)
    await seller.page.goto(`${j.url}/#/inbox/th-hoa-1`)
    await seller.page.getByRole('log', { name: 'Chị Hoa Đặng' }).getByText('Nồi gang tráng men 24cm').waitFor({ timeout: 15_000 })
    await j.snap(seller.page, 'j1-01-chat-inbox-390', seller.errors)

    setStep('2.seller-chatorder-proposal-390')
    const chatOrderLink = seller.page.getByRole('link', { name: 'Tạo đơn từ chat này' })
    if (!(await chatOrderLink.isVisible().catch(() => false))) {
      await seller.page.getByRole('button', { name: 'Thao tác khác' }).click()
      await settle(seller.page, 200)
    }
    await chatOrderLink.click()
    await seller.page.waitForURL(/#\/orders\/chat\/th-hoa-1/)
    await settle(seller.page, 400)
    await j.snap(seller.page, 'j1-02-chatorder-proposal-390', seller.errors)

    const propText = await seller.page.locator('.ws-co').innerText()
    assert.ok(propText.includes('Chị Hoa Đặng'), 'proposal missing customer')
    assert.ok(propText.includes('090 123 4501') && !propText.includes('+090'), 'Vietnamese phone formatted with +0')
    assert.ok(propText.includes('45 Lê Văn Sỹ, Quận 3'), 'proposal missing inline Vietnamese address')
    assert.ok(propText.includes('Nồi gang tráng men 24cm') && propText.includes('Đèn bàn gốm Bát Tràng'), 'proposal missing parsed lines')

    await seller.page.getByRole('button', { name: 'Lấy những mục này' }).click()
    await settle(seller.page, 300)

    // 2. Seller agrees a price (100,000 VND discount + reason) and takes 1,000,000 VND transfer deposit
    setStep('3.seller-discount-and-deposit-390')
    await seller.page.locator('details.ws-co-fold summary', { hasText: 'Giảm giá' }).click()
    await settle(seller.page, 200)
    const discountFold = seller.page.locator('details.ws-co-fold', { hasText: 'Giảm giá' })
    await discountFold.locator('input').first().fill('100000')
    await discountFold.locator('input').first().press('Enter')
    await settle(seller.page, 200)
    await discountFold.getByLabel('Lý do giảm giá').fill('Khách đặt trước nồi gang')
    await settle(seller.page, 200)

    await seller.page.locator('.ws-co-pays').getByText('Chia nhiều cách').click()
    await settle(seller.page, 200)
    await seller.page.locator('.ws-co-pays').getByLabel('Chuyển khoản').fill('1000000')
    await settle(seller.page, 200)
    await j.snap(seller.page, 'j1-03-chatorder-deposit-390', seller.errors)

    await seller.page.locator('.ws-co-bar').getByRole('button', { name: 'Lên đơn' }).click()
    await settle(seller.page, 600)

    // Verify order & deposit persisted on server
    const dbAfterOrder = j.readDb()
    const order = (dbAfterOrder.order ?? []).find((o) => o.who === 'Chị Hoa Đặng')
    assert.ok(order, 'order was not saved on server')
    assert.equal(order.state, 'confirmed')
    assert.equal(order.discountReason, 'Khách đặt trước nồi gang')
    const depositPaid = (dbAfterOrder.payment ?? []).filter((p) => p.order === order.id).reduce((s, p) => s + p.amount, 0)
    assert.equal(depositPaid, 1_000_000, 'deposit payment not saved on server')

    // 3. View confirmed order at 390px
    setStep('4.seller-order-shortage-390')
    await seller.page.goto(`${j.url}/#/orders/${order.id}`)
    await seller.page.getByText(`Đơn ${order.number}`).waitFor({ timeout: 10_000 })
    await settle(seller.page, 400)
    await j.snap(seller.page, 'j1-04-order-confirmed-390', seller.errors)

    // 4. Owner Linh (1440px) opens Buying -> Cần đặt, sees the auto-drafted buy-to-sell PO
    // ("rẻ nhất trong 2 nơi") for Chị Hoa Đặng's order, and places it with "Đặt hàng"
    setStep('5.owner-place-purchase-1440')
    const owner = await j.openAs('linh', 1440)
    await owner.page.goto(`${j.url}/#/buying/order`)
    await owner.page.locator('.ws-work').waitFor({ timeout: 15_000 })
    await owner.page.getByText('Chờ bạn duyệt').waitFor({ timeout: 15_000 })
    await settle(owner.page, 300)
    await j.snap(owner.page, 'j1-05-buying-to-order-1440', owner.errors)

    const approvalText = await owner.page.locator('.ws-work').innerText()
    assert.ok(approvalText.includes('Công ty Gia Dụng Phương Nam'), 'auto-drafted PO missing cheapest supplier')
    assert.ok(approvalText.includes('rẻ nhất trong 2 nơi'), 'auto-drafted PO missing 2-supplier comparison')

    await owner.page.getByRole('button', { name: 'Đặt hàng' }).filter({ visible: true }).first().click()
    await settle(owner.page, 500)

    const dbAfterBuy = j.readDb()
    const buy = (dbAfterBuy.buy ?? []).find((b) => b.order === order.id && b.lines.some((l) => l.stock === 'p-pot'))
    assert.ok(buy, 'linked buy-to-sell purchase for Nồi gang was not found')
    assert.ok(buy.placed, 'purchase was not marked placed after clicking Đặt hàng')

    await owner.page.goto(`${j.url}/#/buying/${buy.id}`)
    await owner.page.getByText(buy.who).filter({ visible: true }).first().waitFor({ timeout: 10_000 })
    await settle(owner.page, 300)
    await j.snap(owner.page, 'j1-06-purchase-draft-1440', owner.errors)

    // 5. Warehouse Hùng (1440px) receives goods into stock ("Nhập kho") — without seeing supplier prices
    setStep('6.warehouse-receive-goods-1440')
    const warehouse = await j.openAs('hung', 1440)
    await warehouse.page.goto(`${j.url}/#/buying/${buy.id}`)
    await warehouse.page.getByText(buy.who).filter({ visible: true }).first().waitFor({ timeout: 10_000 })
    await settle(warehouse.page, 300)
    const whText = await warehouse.page.locator('body').innerText()
    assert.ok(!whText.includes('1.500.000'), 'warehouse staff saw hidden supplier purchase cost!')
    await warehouse.page.getByRole('button', { name: 'Nhập kho' }).filter({ visible: true }).first().click()
    await settle(warehouse.page, 600)
    await j.snap(warehouse.page, 'j1-07-goods-received-1440', warehouse.errors)

    // The page is ahead of the server on a slow machine: wait for what it wrote, up to ten seconds.
    let dbAfterRecv = j.readDb()
    for (let i = 0; i < 40 && dbAfterRecv.buy.find((b) => b.id === buy.id)?.state !== 'in'; i++) { await warehouse.page.waitForTimeout(250); dbAfterRecv = j.readDb() }
    assert.equal(dbAfterRecv.buy.find((b) => b.id === buy.id)?.state, 'in', 'purchase not marked received')
    const potInTrips = (dbAfterRecv.trip ?? []).filter((t) => t.row === 'p-pot' && t.do === 'in')
    assert.equal(potInTrips.reduce((s, t) => s + t.n, 0), 1, 'received stock trip for p-pot should be 1')

    // 6. Seller My (390px) collects remaining 2,500,000 VND and hands over the order
    setStep('7.seller-collect-balance-390')
    await seller.page.goto(`${j.url}/#/orders/${order.id}/pay`)
    await settle(seller.page, 500)
    await j.snap(seller.page, 'j1-08-order-pay-balance-390', seller.errors)

    await seller.page.getByText('Chuyển khoản', { exact: true }).filter({ visible: true }).last().click()
    await settle(seller.page, 200)
    await seller.page.getByRole('button', { name: /^Nhận 2\.500\.000/ }).click()
    await settle(seller.page, 600)

    setStep('8.seller-handover-390')
    await seller.page.goto(`${j.url}/#/orders/${order.id}`)
    await settle(seller.page, 400)
    for (const label of [/Đã làm xong/i, /Giao hàng/i]) {
      const btn = seller.page.getByRole('button', { name: label }).filter({ visible: true }).first()
      if (await btn.isVisible().catch(() => false)) {
        await btn.click()
        await settle(seller.page, 500)
      }
    }
    // Handover has an 8s undo grace window (`useHandover`) before committing `over` and stock trips.
    let finalDb = j.readDb()
    for (let i = 0; i < 60 && finalDb.order.find((o) => o.id === order.id)?.state !== 'over'; i++) {
      await seller.page.waitForTimeout(250)
      finalDb = j.readDb()
    }
    await settle(seller.page, 300)
    await j.snap(seller.page, 'j1-09-order-completed-390', seller.errors)

    // Final server-side money & stock verification (read straight back from SQLite)
    setStep('9.verify-server-money-and-stock')
    finalDb = j.readDb()
    const finalOrder = finalDb.order.find((o) => o.id === order.id)
    assert.equal(finalOrder?.state, 'over', `expected order state over, got ${finalOrder?.state}`)
    const totalPaid = finalDb.payment.filter((p) => p.order === order.id).reduce((s, p) => s + p.amount, 0)
    assert.equal(totalPaid, 3_500_000, `expected 3,500,000 paid, got ${totalPaid}`)
    const potTrips = finalDb.trip.filter((t) => t.row === 'p-pot')
    const potNet = potTrips.reduce((s, t) => s + (t.do === 'in' ? t.n : t.do === 'out' ? -t.n : 0), 0)
    assert.equal(potNet, 0, `expected 0 p-pot left after receiving 1 and delivering 1, got ${potNet}`)
    const lampTrips = finalDb.trip.filter((t) => t.row === 'p-lamp')
    const lampNet = lampTrips.reduce((s, t) => s + (t.do === 'in' ? t.n : t.do === 'out' ? -t.n : 0), 0)
    assert.equal(lampNet, 9, `expected 9 lamps left after delivering 1 of 10, got ${lampNet}`)

    return { paid: totalPaid, lampLeft: lampNet, potLeft: potNet, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('01-chat-order-to-paid', run)
}
