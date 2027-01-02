// Journey 9: a seller sells what only a supplier has, with a product we do not know yet -> below cost is refused ->
// the order and one draft per supplier exist together -> the owner says yes to the new product -> the buyer's details are put right.
import assert from 'node:assert/strict'
import { isMain, runStandalone, searchIn, settle, startJourney } from './lib.mjs'

async function choose(page, card, label, find) {
  await searchIn(page, card.getByRole('combobox', { name: label }), find)
  await page.getByRole('option', { name: new RegExp(find) }).first().click()
  await settle(page, 200)
}

export async function run(setStep = () => {}) {
  const j = await startJourney('09-sell-from-supplier')
  try {
    const before = j.readDb()
    setStep('1.seller-fills-in-390')
    const { page, errors } = await j.openAs('my', 390)
    await page.goto(`${j.url}/#/orders/supplier`)
    const cards = page.locator('.ws-ord-bfs-card')
    await cards.first().waitFor()
    // A customer of the shop is found by the number they call from, and the sale is theirs
    const buyer = before.row.find((one) => one.id === 'c-hoa')
    await page.getByLabel(/^Tên, số điện thoại/).fill(String(buyer.values.phone).replace(/\D/g, ''))
    await page.getByRole('option', { name: new RegExp(buyer.values.name) }).click()
    await page.getByRole('button', { name: 'Đổi khách' }).waitFor()
    await choose(page, cards.nth(0), 'Sản phẩm', 'Nồi gang')
    await choose(page, cards.nth(0), 'Nhà cung cấp', 'Phương Nam')
    await cards.nth(0).getByLabel('Số lượng').fill('3')
    await cards.nth(0).getByLabel('Giá một cái').fill('1000000')
    assert.ok(!/1[.,]500[.,]000/.test(await page.locator('.ws-ord-bfs-list').innerText()), 'a seller must not see what the supplier asks')

    setStep('2.below-cost-refused-390')
    await page.getByRole('button', { name: 'Tạo đơn' }).click()
    await page.getByText(/(Thấp hơn|Dưới) giá vốn/).first().waitFor()
    assert.equal(j.readDb().order.length, before.order.length, 'an order below cost was saved')

    setStep('3.new-product-and-make-390')
    await cards.nth(0).getByLabel('Giá một cái').fill('2400000')
    await page.getByRole('button', { name: 'Sản phẩm mình chưa có' }).click()
    await cards.nth(1).getByLabel('Tên sản phẩm mới').fill('Ấm đun gang 1,2 lít')
    await choose(page, cards.nth(1), 'Nhà cung cấp', 'Bếp Việt')
    await cards.nth(1).getByLabel('Giá một cái').fill('900000')
    await j.snap(page, 'j9-01-supplier-sale-390', errors)
    await page.getByRole('button', { name: 'Tạo đơn' }).click()
    await page.getByText('Đã tạo đơn').first().waitFor()
    await page.getByRole('button', { name: 'Mở đơn' }).waitFor()
    await settle(page, 500)

    const made = j.readDb()
    const had = new Set(before.order.map((one) => one.id)), order = made.order.find((one) => !had.has(one.id))
    assert.ok(order, 'the order was not saved')
    assert.deepEqual([order.who, order.row], [buyer.values.name, buyer.id], 'the order is not on the page of the customer who was picked')
    assert.deepEqual(order.lines.map((line) => [line.count, line.price]), [[3, 2_400_000], [1, 900_000]])
    const known = new Set((before.buy ?? []).map((one) => one.id))
    const buys = made.buy.filter((one) => !known.has(one.id))
    assert.deepEqual(buys.map((one) => one.state), ['draft', 'draft'], 'one draft for each supplier')
    const asked = made.productProposal.find((one) => one.name === 'Ấm đun gang 1,2 lít')
    assert.equal(asked?.state, 'pending')
    assert.equal(made.row.length, before.row.length, 'the new product waits for a yes')

    setStep('4.seller-cannot-approve-390')
    await page.getByRole('button', { name: 'Tạo đơn khác' }).click()
    await page.getByText('Ấm đun gang 1,2 lít').waitFor()
    assert.equal(await page.getByRole('button', { name: 'Duyệt' }).count(), 0, 'a seller must not approve a product')

    setStep('5.owner-approves-product-1440')
    const owner = await j.openAs('linh', 1440)
    await owner.page.goto(`${j.url}/#/orders/supplier`)
    await owner.page.getByRole('button', { name: 'Duyệt' }).click()
    await owner.page.getByText('Đã thêm vào sản phẩm').first().waitFor()
    await settle(owner.page, 400)
    await j.snap(owner.page, 'j9-02-product-approved-1440', owner.errors)
    const after = j.readDb()
    assert.equal(after.productProposal.find((one) => one.id === asked.id).state, 'approved')
    const product = after.row.find((one) => one.values?.name === asked.name)
    assert.ok(product, 'the product was not added')
    assert.ok(after.order.find((one) => one.id === order.id).lines.some((line) => line.stock === product.id), 'the order line does not lead to the new product')
    assert.ok(after.buy.some((one) => one.state === 'draft' && one.lines.some((line) => line.stock === product.id)), 'the draft purchase does not lead to the new product')

    setStep('6.owner-fixes-buyer-1440')
    await owner.page.goto(`${j.url}/#/orders/ord-tuan-1`)
    await settle(owner.page, 500)
    for (const button of await owner.page.getByRole('button', { name: /^(Thêm|Khác|Việc khác)/ }).all()) {
      if (!(await button.isVisible())) continue
      await button.click()
      await settle(owner.page, 250)
      if (await owner.page.getByRole('menuitem', { name: 'Sửa thông tin khách' }).count()) break
      await owner.page.keyboard.press('Escape')
    }
    await owner.page.getByRole('menuitem', { name: 'Sửa thông tin khách' }).click()
    const sheet = owner.page.getByRole('dialog')
    await sheet.getByLabel('Địa chỉ').fill('99 Nguyễn Trãi, Quận 5')
    await sheet.getByLabel(/Lý do sửa/).fill('Khách đổi nơi nhận')
    await settle(owner.page, 500)
    await j.snap(owner.page, 'j9-03-buyer-fix-1440', owner.errors)
    await sheet.getByRole('button', { name: 'Lưu' }).click()
    await owner.page.getByText('Đã sửa trên đơn và hoá đơn').first().waitFor()
    await settle(owner.page, 400)
    const was = before.order.find((one) => one.id === 'ord-tuan-1'), fixed = j.readDb().order.find((one) => one.id === 'ord-tuan-1')
    assert.equal(fixed.place, '99 Nguyễn Trãi, Quận 5')
    assert.deepEqual(fixed.lines, was.lines, 'goods and prices must stay as they were')
    assert.equal(fixed.buyerFixes?.length, 1, 'the fix is not kept in the history')

    return { order: order.number, drafts: buys.length, product: product.id, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('09-sell-from-supplier', run)
}
