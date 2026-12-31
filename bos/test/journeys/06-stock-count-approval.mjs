// Journey 6: A stock count with a difference that needs the owner's yes.
// Warehouse staff counts two fewer and hands it in, which moves nothing; the owner says yes where questions wait, and the stock is put right.
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startJourney } from './lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startJourney('06-stock-count-approval')
  try {
    // What lies on the shelf before the count: the count finds two fewer, however many that is.
    const shelf = (db) => (db.trip ?? []).filter((t) => t.row === 'p-lamp').reduce((s, t) => s + (t.do === 'in' || t.do === 'count' ? t.n : t.do === 'out' ? -t.n : 0), 0)
    const found = shelf(j.readDb()) - 2
    // 1. Warehouse Hùng (1440px) opens #/stock/count, starts a count, enters two fewer than there are for Đèn bàn gốm Bát Tràng
    setStep('1.warehouse-create-count-draft-1440')
    const warehouse = await j.openAs('hung', 1440)
    await warehouse.page.goto(`${j.url}/#/stock/count`)
    await warehouse.page.locator('.so-page').waitFor({ timeout: 15_000 })
    await settle(warehouse.page, 300)

    await warehouse.page.getByRole('button', { name: /Kiểm kho mới|Tạo phiếu kiểm/i }).filter({ visible: true }).first().click()
    await settle(warehouse.page, 400)
    const form = warehouse.page.locator('.so-form').filter({ visible: true }).first()
    await form.waitFor({ timeout: 15_000 })

    // Pick Đèn bàn gốm Bát Tràng
    await form.locator('.so-find input').first().fill('Đèn bàn')
    await settle(warehouse.page, 250)
    await warehouse.page.getByText('Đèn bàn gốm Bát Tràng').filter({ visible: true }).first().click()
    await settle(warehouse.page, 250)

    await form.locator('.so-lines input').first().fill(String(found))
    await settle(warehouse.page, 250)
    await j.snap(warehouse.page, 'j6-01-warehouse-count-variance-1440', warehouse.errors)

    // Whoever is no owner hands it in: there is nothing to finish it with.
    assert.equal(await form.getByRole('button', { name: 'Hoàn thành', exact: true }).count(), 0, 'warehouse staff should not be offered to finish a stock count')
    await form.getByRole('button', { name: 'Gửi duyệt', exact: true }).click()
    await settle(warehouse.page, 600)
    await j.snap(warehouse.page, 'j6-02-warehouse-handed-in', warehouse.errors)

    const dbDraft = j.readDb()
    const slip = (dbDraft.slip ?? []).find((s) => s.do === 'count')
    assert.ok(slip, 'the count was not saved')
    assert.equal(slip.state, 'draft')
    assert.equal(slip.handed?.by, 'hung', 'the count was not handed in by whoever counted')
    assert.equal(shelf(dbDraft), found + 2, 'a count that was only handed in moved the stock')

    // 2. Owner Linh finds it among the questions that wait, sees the difference and says yes there
    setStep('2.owner-says-yes-1440')
    const owner = await j.openAs('linh', 1440)
    await owner.page.goto(`${j.url}/#/yes`)
    const asked = owner.page.getByText(`Phiếu kiểm kho ${slip.number}`).filter({ visible: true }).first()
    await asked.waitFor({ timeout: 15_000 })
    await asked.click()
    await settle(owner.page, 400)
    await owner.page.getByText('Đèn bàn gốm Bát Tràng').filter({ visible: true }).first().waitFor({ timeout: 15_000 })
    await j.snap(owner.page, 'j6-03-owner-question', owner.errors)
    await owner.page.getByRole('button', { name: 'Duyệt', exact: true }).filter({ visible: true }).last().click()
    await settle(owner.page, 600)
    await owner.page.goto(`${j.url}/#/stock/slip/${slip.id}`)
    await settle(owner.page, 500)
    await j.snap(owner.page, 'j6-04-owner-count-approved', owner.errors)

    // 3. Verify in server SQLite: slip is 'done', count trip of -2 posted, and that is what the shelf holds
    setStep('3.verify-server-count-and-stock')
    const finalDb = j.readDb()
    const finalSlip = finalDb.slip.find((s) => s.id === slip.id)
    assert.equal(finalSlip?.state, 'done', `expected slip state done, got ${finalSlip?.state}`)
    const countTrips = (finalDb.trip ?? []).filter((t) => t.row === 'p-lamp' && t.do === 'count')
    assert.equal(countTrips.length, 1, 'count adjustment trip was not written')
    assert.equal(countTrips[0].n, -2, `expected -2 count trip, got ${countTrips[0].n}`)
    const lampNet = shelf(finalDb)
    assert.equal(lampNet, found, `expected lamp stock ${found} after count, got ${lampNet}`)

    return { slipNumber: finalSlip.number, variance: -2, lampStockAfter: lampNet, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('06-stock-count-approval', run)
}
