// Journey 7: A product is written, its papers/readiness checked, and it is published to the web shop;
// a web order comes in from the public storefront and keeps the exact delivery fee the buyer agreed to.
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startJourney } from './lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startJourney('07-publish-and-web-order')
  try {
    const product = await j.openAs('thu', 1440)

    // 1. The product person writes a new product in #/goods (with price + stock, missing description & size first)
    setStep('1.product-create-product-1440')
    await product.page.goto(`${j.url}/#/goods`)
    await product.page.locator('.gd-page').waitFor({ timeout: 15_000 })
    await settle(product.page, 300)

    await product.page.getByRole('button', { name: /Thêm sản phẩm|Sản phẩm mới/i }).filter({ visible: true }).first().click()
    await settle(product.page, 400)

    // Fill name, code, price (850,000), cost (480,000)
    const nameInput = product.page.locator('input[placeholder*="Tên"], input[aria-label*="Sản phẩm"], .gd-sheet input').first()
    await nameInput.fill('Ấm trà đất nung 600ml')
    await nameInput.press('Enter')
    await settle(product.page, 500)

    // Check created row id from server
    const dbAfterCreate = j.readDb()
    const newProd = dbAfterCreate.row.find((r) => r.table === 'products' && String(r.values?.name ?? '').includes('Ấm trà đất nung'))
    assert.ok(newProd, 'new product row was not created')

    // Open the product card: verify readiness blocks publishing ("Trước đó cần: giá, Mô tả, Kích thước.")
    setStep('2.product-fill-product-and-check-papers-1440')
    await product.page.goto(`${j.url}/#/goods/${newProd.id}`)
    await settle(product.page, 500)
    await j.snap(product.page, 'j7-01-product-draft-1440', product.errors)
    const draftText = await product.page.locator('.gt-page').innerText()
    assert.ok(draftText.includes('Trước đó cần:'), 'expected readiness check message before publishing')
    const onlineSwitchBefore = product.page.getByRole('switch', { name: /Trên web/i })
    assert.equal(await onlineSwitchBefore.isDisabled(), true, 'publish switch should be disabled while required papers/facts are missing')

    // Fill Price (+ Giá bán -> click button inside .gt-price -> opens .gd-write input -> Enter)
    await product.page.locator('.gt-price button').first().click()
    await settle(product.page, 250)
    const priceInput = product.page.locator('.pr-edit input').first()
    await priceInput.fill('850000')
    await priceInput.press('Enter')
    await settle(product.page, 300)

    // Fill Description (.gt-words button "Viết" -> opens .gd-write textarea -> click Save)
    await product.page.locator('.gt-words button').first().click()
    await settle(product.page, 250)
    const descBox = product.page.locator('.gd-write textarea').first()
    await descBox.fill('Ấm trà gốm đất nung giữ nhiệt tốt, lọc trà mịn cho phòng khách.')
    await product.page.locator('.gd-write button[aria-label="Lưu"]').first().click()
    await settle(product.page, 300)

    // Fill Size (.gt-lacking button "Kích thước" -> opens .gd-write input -> Enter)
    await product.page.locator('.gt-lacking button', { hasText: 'Kích thước' }).first().click()
    await settle(product.page, 250)
    const sizeInput = product.page.locator('.gt-lacking .gd-write input, .gd-write input').first()
    await sizeInput.fill('18 × 12 × 14 cm')
    await sizeInput.press('Enter')
    await settle(product.page, 400)
    await j.snap(product.page, 'j7-02-product-filled-1440', product.errors)

    // 2. The product person opens #/goods/online (web shelf readiness), sees Ấm trà đất nung 600ml ready, and publishes it
    setStep('3.product-publish-to-webshop-1440')
    await product.page.goto(`${j.url}/#/goods/online`)
    await settle(product.page, 400)
    await product.page.locator('.gd-page').waitFor({ timeout: 15_000 })

    // Switch to "Chưa đăng" / off tab
    await product.page.locator('.gl-shop [role="radio"], .gl-shop button').nth(1).click()
    await settle(product.page, 300)
    await j.snap(product.page, 'j7-03-webshop-readiness-1440', product.errors)

    // Click publish button ("Đăng lên web: Ấm trà đất nung 600ml")
    await product.page.locator('button[aria-label*="Ấm trà đất nung 600ml"]').first().click()
    await settle(product.page, 600)

    const dbAfterPub = j.readDb()
    assert.equal(dbAfterPub.row.find((r) => r.id === newProd.id)?.values?.online, true, 'product was not published (online !== true)')

    // 3. Public buyer (390px, NOT signed in) opens /s/, adds product to cart, chooses Giao nhanh (65,000 VND fee), and checks out
    setStep('4.buyer-webshop-checkout-390')
    const buyer = await j.openPublic(390)
    await buyer.page.goto(`${j.url}/s/`)
    await buyer.page.getByText('Ấm trà đất nung 600ml').filter({ visible: true }).first().waitFor({ timeout: 15_000 })
    await settle(buyer.page, 300)
    await j.snap(buyer.page, 'j7-04-webshop-storefront-390', buyer.errors)

    await buyer.page.getByText('Ấm trà đất nung 600ml').filter({ visible: true }).first().click()
    await settle(buyer.page, 400)
    await buyer.page.locator('button[type="submit"], button').filter({ hasText: /Thêm vào giỏ|Mua ngay|Đặt mua/i }).first().click()
    await settle(buyer.page, 400)

    // Navigate to checkout
    await buyer.page.goto(`${j.url}/s/checkout`)
    await settle(buyer.page, 500)

    // Fill buyer details and choose Giao nhanh trong ngày (65,000 VND)
    const expressOption = buyer.page.getByText('Giao nhanh trong ngày').filter({ visible: true }).first()
    if (await expressOption.isVisible().catch(() => false)) {
      await expressOption.click()
      await settle(buyer.page, 250)
    }
    const fillByName = async (sel, val) => {
      const el = buyer.page.locator(sel).first()
      if (await el.isVisible().catch(() => false)) await el.fill(val)
    }
    await fillByName('input[name="name"]', 'Chị Thảo Ngô')
    await fillByName('input[name="phone"]', '0909888777')
    await fillByName('input[name="street"], textarea[name="street"]', '15 Hai Bà Trưng, Quận 1')
    await fillByName('input[name="city"]', 'TP.HCM')
    await buyer.page.getByText('Thanh toán khi nhận hàng').filter({ visible: true }).first().click()
    await settle(buyer.page, 250)
    await j.snap(buyer.page, 'j7-05-webshop-checkout-390', buyer.errors)

    await buyer.page.locator('button[type="submit"]').last().click()
    await settle(buyer.page, 700)
    // The buyer looks it over once more, with the fee in the total, and only then orders
    await buyer.page.getByText('915.000').filter({ visible: true }).first().waitFor({ timeout: 10_000 })
    await buyer.page.getByRole('button', { name: 'Đặt hàng', exact: true }).filter({ visible: true }).last().click()
    await buyer.page.waitForURL((url) => !url.pathname.endsWith('/checkout'), { timeout: 15_000 })
    await settle(buyer.page, 700)
    await j.snap(buyer.page, 'j7-06-webshop-order-placed-390', buyer.errors)

    // 4. Verify in server SQLite: web order persisted with 850,000 item + 65,000 delivery fee intact!
    setStep('5.verify-server-web-order-and-fee')
    const finalDb = j.readDb()
    const webOrder = (finalDb.order ?? []).find((o) => o.who === 'Chị Thảo Ngô')
    assert.ok(webOrder, 'web order was not saved on server')
    const feeLine = webOrder.lines.find((l) => l.price === 65_000) ?? (webOrder.placed?.fee === 65_000 ? { price: 65_000 } : undefined)
    assert.ok(feeLine, `agreed delivery fee 65,000 not preserved on web order: ${JSON.stringify({ lines: webOrder.lines, placed: webOrder.placed })}`)

    return { productId: newProd.id, webOrder: webOrder.number, deliveryFee: 65_000, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('07-publish-and-web-order', run)
}
