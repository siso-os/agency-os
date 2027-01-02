// Journey 12: "Xin bán" in a real browser, three people, and two colours of one supplier line reading one buying price. Made-up shop and made-up goods only.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isMain, runStandalone, searchIn, settle, startJourney, SHOP } from './lib.mjs'

const SHOTS = process.env.JOURNEY_SHOTS ?? '/tmp/xin-check/shots'
const BUSINESS = { ...SHOP, seed: 'seed-xin.ts', pictures: SHOTS }

/** Somebody other than the one who brought a list in lets its held prices through, with a reason. */
const letPricesIn = async (page) => {
  for (let n = 0; n < 4 && await page.getByRole('button', { name: 'Nhận giá mới' }).count(); n += 1) {
    await page.getByLabel('Lý do').first().fill('Đã hỏi lại nhà cung cấp')
    const all = page.getByLabel('Chọn tất cả').first(); if (await all.count()) await all.check()
    await page.getByRole('button', { name: 'Nhận giá mới' }).first().click(); await settle(page, 900)
  }
}

export async function run(setStep = () => {}) {
  const j = await startJourney('12-xin-ban-and-colours', BUSINESS)
  const out = {}
  try {
    // A made-up supplier file with a lamp nothing of ours is like, and a kettle in two colours on one line.
    const product = await j.openAs('thu', 1440)
    const csvPath = join(j.dataDir, 'gom-song-hong-xin.csv')
    writeFileSync(csvPath, ['Code,Name,Colour,Stock,Price,RRP', 'XB-SAN01,Den san Aria tre,,12,400000,900000', 'XB-KHAY02,Khay nhua Dalat,,5,10000,20000', 'ZOR-10,Ấm Zorix,"Đen, Đỏ",9,100000,200000'].join('\n') + '\n', 'utf8')
    setStep('0.upload')
    await product.page.goto(`${j.url}/#/supply/sources/new`)
    await settle(product.page, 400)
    const form = product.page.locator('.ws-sup-form')
    await form.waitFor({ timeout: 20_000 })
    await searchIn(product.page, form.getByRole('combobox', { name: 'Nhà cung cấp' }), 'Gốm Sông Hồng')
    await settle(product.page, 250)
    await product.page.getByText('Xưởng Gốm Sông Hồng').last().click()
    await form.locator('input[type="file"]').setInputFiles(csvPath)
    await settle(product.page, 700)
    await j.snap(product.page, '00-upload-preview', product.errors)
    await form.locator('button').last().click()
    await settle(product.page, 900)
    const supplied = (j.readDb().supply ?? []).find((s) => s.seller === 'sup-gom' && s.lines.some((l) => l.code === 'XB-SAN01'))
    assert.ok(supplied, 'the made-up file was not saved')

    // 1. The product staffer sends a Xin bán.
    setStep('1.product-asks')
    await product.page.goto(`${j.url}/#/supply/codes/none`)
    await product.page.getByText('XB-SAN01').filter({ visible: true }).first().waitFor({ timeout: 20_000 })
    await settle(product.page, 300)
    await j.snap(product.page, '01a-product-sees-xin-ban-1440', product.errors)
    const rowOf = product.page.locator('tr, [role="row"], li').filter({ hasText: 'XB-SAN01' }).first()
    await rowOf.getByRole('button', { name: 'Xin bán' }).click()
    await settle(product.page, 700)
    await product.page.locator('tr, [role="row"], li').filter({ hasText: 'XB-KHAY02' }).first().getByRole('button', { name: 'Xin bán' }).click()
    await settle(product.page, 700)
    await j.snap(product.page, '01b-product-asked-1440', product.errors)
    const asks = j.readDb().sellAsk ?? []
    assert.equal(asks.length, 2, `expected two Xin bán, got ${asks.length}`)
    assert.ok(asks.every((one) => one.state === 'open' && one.by === 'thu' && !JSON.stringify(one).match(/400000|900000|10000|20000/)), 'a request is not open, not his, or has a price')
    out.asked = asks.map((one) => one.id)
    await product.page.locator('body').getByText('Đã xin bán').first().waitFor({ timeout: 5000 })

    // Asking again is not a second request.
    await product.page.reload(); await settle(product.page, 500)
    assert.equal((j.readDb().sellAsk ?? []).length, 2)

    // 3. A seller at the till does not see Xin bán (and a seller who opens supplier stock does: said as it is).
    setStep('3.till-seller-none')
    const till = await j.openAs('cai', 390)
    await till.page.goto(`${j.url}/#/supply/codes/none`)
    await settle(till.page, 900)
    await j.snap(till.page, '03a-till-seller-supply-390', till.errors)
    out.tillSeesButton = await till.page.getByRole('button', { name: 'Xin bán' }).count()
    out.tillSeesPage = await till.page.getByText('XB-SAN01').count()
    assert.equal(out.tillSeesButton, 0)
    const seller = await j.openAs('my', 390)
    await seller.page.goto(`${j.url}/#/supply/codes/none`)
    await settle(seller.page, 900)
    await j.snap(seller.page, '03b-seller-with-supply-390', seller.errors)
    out.sellerWithSupplySeesButton = await seller.page.getByRole('button', { name: 'Xin bán' }).count()

    // 2. The deputy sees both in Duyệt, says yes to one and no, with a reason, to the other.
    setStep('2.deputy-answers')
    const deputy = await j.openAs('phu', 1440)
    await deputy.page.goto(`${j.url}/#/yes`)
    await settle(deputy.page, 1200)
    await j.snap(deputy.page, '02a-deputy-duyet-1440', deputy.errors)
    await deputy.page.getByRole('button', { name: 'Tạo sản phẩm' }).first().click()
    await settle(deputy.page, 1500)
    await j.snap(deputy.page, '02b-deputy-said-yes-1440', deputy.errors)
    const made = j.readDb()
    const lamp = (made.sellAsk ?? []).find((one) => one.code === 'XB-SAN01')
    assert.equal(lamp?.state, 'made', `the lamp request is ${lamp?.state}`); assert.equal(lamp?.decidedBy, 'phu')
    const newOne = made.row.find((one) => one.id === lamp.row)
    out.madeProduct = newOne?.values?.name
    assert.ok(newOne, 'no product was made'); assert.equal(made.row.filter((one) => one.values?.name === 'Den san Aria tre').length, 1)
    await deputy.page.getByText('Bán Khay nhua Dalat?').first().click()
    await settle(deputy.page, 500)
    await deputy.page.getByRole('button', { name: 'Từ chối' }).first().click()
    await settle(deputy.page, 600)
    await j.snap(deputy.page, '02c-deputy-refuse-asks-reason-1440', deputy.errors)
    await deputy.page.locator('textarea, input[type="text"]:visible').last().fill('Hàng này đã ngừng bán')
    await deputy.page.getByRole('button', { name: /^(Từ chối|Gửi|Xác nhận)/ }).last().click()
    await settle(deputy.page, 1200)
    await j.snap(deputy.page, '02d-deputy-refused-1440', deputy.errors)
    const tray = (j.readDb().sellAsk ?? []).find((one) => one.code === 'XB-KHAY02')
    assert.equal(tray?.state, 'refused'); assert.equal(tray?.note, 'Hàng này đã ngừng bán')
    out.refusedWith = tray.note

    // 4. Colours: the owner makes the kettle in two colours from its one line.
    setStep('4.colours')
    const owner = await j.openAs('linh', 1440)
    await owner.page.goto(`${j.url}/#/supply/codes/none`)
    await owner.page.getByText('ZOR-10').filter({ visible: true }).first().waitFor({ timeout: 20_000 })
    await settle(owner.page, 400)
    await owner.page.locator('tr, [role="row"], li').filter({ hasText: 'ZOR-10' }).first().getByRole('checkbox').check()
    await owner.page.getByRole('button', { name: /^Tạo mới/ }).first().click()
    await settle(owner.page, 900)
    await j.snap(owner.page, '04a-owner-make-two-colours-1440', owner.errors)
    await owner.page.getByRole('button', { name: 'Tạo 2 mã' }).click()
    await settle(owner.page, 1500)
    const db = j.readDb(), zor = db.row.filter((one) => /Zorix/.test(one.values?.name ?? ''))
    assert.equal(zor.length, 2, `expected two Zorix products, got ${zor.length}`)
    const holders = (db.pair ?? []).filter((one) => one.code === 'ZOR-10' || one.code.startsWith('ZOR-10'))
    out.zorixProducts = zor.map((one) => [one.values.name, one.values.colour ?? '', one.colourOf ?? 'holder'])
    out.colourPages = []
    for (const one of zor) {
      await owner.page.goto(`${j.url}/#/goods/${one.id}`)
      await settle(owner.page, 1500)
      await j.snap(owner.page, `04b-colour-${one.values.name.endsWith('Đen') ? 'den' : 'do'}-1440`, owner.errors)
      const text = await owner.page.locator('body').innerText()
      const near = text.split('\n').map((l) => l.trim()).filter(Boolean); const at = near.findIndex((l) => l.includes('Xưởng Gốm Sông Hồng')); out.colourText = [...(out.colourText ?? []), near.slice(Math.max(0, at - 3), at + 6)]
      out.colourPages.push({ name: one.values.name, supplier: text.includes('Xưởng Gốm Sông Hồng'), price: text.includes('100.000'), ask: /hỏi lại/i.test(text) })
    }
    await owner.page.goto(`${j.url}/#/goods`)
    await settle(owner.page, 1500)
    await searchIn(owner.page, owner.page.getByRole('searchbox').first(), 'Zorix').catch(() => {})
    await settle(owner.page, 1200)
    await j.snap(owner.page, '04c-goods-list-zorix-1440', owner.errors)
    const said = await (await owner.context.request.get(`${j.url}/api/modules/supply/availability`)).json()
    out.offerOfEach = zor.map((one) => { const entry = said.rows?.[one.id]; return { colour: one.values.name, offers: (entry?.offers ?? []).map((o) => ({ seller: o.seller, code: o.code, cents: o.cents, left: o.left ?? 'ask' })), stock: entry?.orderable ?? null } })

    // 5. The supplier raises the price on the one line: both colours wait for the same new price.
    setStep('5.price-rise')
    const csv2 = join(j.dataDir, 'gom-song-hong-tang-gia.csv')
    writeFileSync(csv2, ['Code,Name,Colour,Stock,Price,RRP', 'XB-SAN01,Den san Aria tre,,12,400000,900000', 'XB-KHAY02,Khay nhua Dalat,,5,10000,20000', 'ZOR-10,Ấm Zorix,"Đen, Đỏ",9,105000,230000'].join('\n') + '\n', 'utf8')
    await owner.page.goto(`${j.url}/#/supply/sources`)
    await settle(owner.page, 1200)
    await owner.page.getByText('Xưởng Gốm Sông Hồng').filter({ visible: true }).first().click()
    await settle(owner.page, 1000)
    await owner.page.getByText('Giá cần kiểm tra').first().scrollIntoViewIfNeeded()
    await settle(owner.page, 500)
    await j.snap(owner.page, '05a-sources-1440', owner.errors)
    await letPricesIn(owner.page)
    await j.snap(owner.page, '05b-first-prices-accepted-1440', owner.errors)
    const nowSaid = await (await owner.context.request.get(`${j.url}/api/modules/supply/availability`)).json()
    out.priceOfEach = zor.map((one) => ({ colour: one.values.name, offers: (nowSaid.rows?.[one.id]?.offers ?? []).map((o) => ({ code: o.code, cents: o.cents, left: o.left ?? 'hỏi lại' })) }))
    assert.deepEqual(out.priceOfEach.map((one) => one.offers.map((o) => o.cents)), [[100000], [100000]], 'both colours read the one buying price of their line')
    await owner.page.getByRole('button', { name: 'Tải file mới' }).first().click()
    await settle(owner.page, 800)
    await owner.page.locator('input[type="file"]').last().setInputFiles(csv2)
    await settle(owner.page, 900)
    await j.snap(owner.page, '05c-new-file-preview-1440', owner.errors)
    await owner.page.locator('.ws-sup-form button, [role="dialog"] button, aside button').filter({ hasText: /Lưu|Đọc|Thêm|Tải lên|Xong|Cập nhật/ }).last().click().catch(() => {})
    await settle(owner.page, 1500)
    const dep2 = await j.openAs('phu', 1440)
    await dep2.page.goto(`${j.url}/#/supply/sources`)
    await settle(dep2.page, 1000)
    await dep2.page.getByText('Xưởng Gốm Sông Hồng').filter({ visible: true }).first().click()
    await settle(dep2.page, 1000)
    await letPricesIn(dep2.page)
    await dep2.page.goto(`${j.url}/#/goods/approve`)
    await settle(dep2.page, 1500)
    await j.snap(dep2.page, '05d-waiting-prices-both-colours-1440', dep2.errors)
    const boss = await j.openAs('linh', 1440)
    await boss.page.goto(`${j.url}/#/goods/approve`)
    await settle(boss.page, 1500)
    await j.snap(boss.page, '05e-owner-waiting-prices-1440', boss.errors)
    out.waiting = (await boss.page.locator('body').innerText()).split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 60)
    const listed = out.waiting.join('\n')
    assert.equal((listed.match(/Giá nhập: 100\.000/g) ?? []).length, 2, 'the approval list shows the same buying price on both colours')
    assert.ok(!listed.includes('Chưa có giá nhập'), 'no product waits without the buying price its line has')
    return { ...out, holders: holders.length, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) await runStandalone('12-xin-ban-and-colours', run)
