// Journey 5: A supplier's price sheet comes in; matches are approved in bulk; one is undone;
// no selling price changes by itself.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isMain, runStandalone, searchIn, settle, startJourney } from './lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startJourney('05-supplier-sheet-bulk-undo')
  try {
    const product = await j.openAs('thu', 1440)

    // Capture initial selling prices from server SQLite
    const initialDb = j.readDb()
    const sellPriceOf = (db, id) => db.row.find((r) => r.id === id)?.values?.price
    const beforePrices = {
      'p-lamp': sellPriceOf(initialDb, 'p-lamp'),
      'p-vase': sellPriceOf(initialDb, 'p-vase'),
      'p-tray': sellPriceOf(initialDb, 'p-tray'),
    }

    // Create a real CSV supplier price sheet for Xưởng Gốm Sông Hồng with different purchase & RRP prices
    const csvPath = join(j.dataDir, 'gom-song-hong-hom-nay.csv')
    writeFileSync(
      csvPath,
      [
        'Code,Barcode,Name,Stock,Price,RRP',
        'SH-DEN01,8936001000010,Den ban gom Bat Trang,20,700000,1500000',
        'SH-BINH02,8936001000027,Binh hoa su trang 30cm,35,390000,750000',
        'SH-KHAY04,8936001000041,Khay tra tre ep thu cong,50,250000,500000',
      ].join('\n') + '\n',
      'utf8',
    )

    // 1. Upload supplier price sheet at #/supply/sources/new
    setStep('1.product-upload-supplier-sheet-1440')
    await product.page.goto(`${j.url}/#/supply/sources/new`)
    await settle(product.page, 400)
    await product.page.locator('.ws-sup-form').waitFor({ timeout: 20_000 })

    // Select supplier Xưởng Gốm Sông Hồng inside the drawer (SearchSelect `.kit-ss`)
    const form = product.page.locator('.ws-sup-form')
    const supInput = form.getByRole('combobox', { name: 'Nhà cung cấp' })
    await searchIn(product.page, supInput, 'Gốm Sông Hồng')
    await settle(product.page, 250)
    await product.page.getByText('Xưởng Gốm Sông Hồng').last().click()
    await settle(product.page, 250)

    // Attach CSV file
    await form.locator('input[type="file"]').setInputFiles(csvPath)
    await settle(product.page, 700)
    await j.snap(product.page, 'j5-01-supplier-sheet-preview-1440', product.errors)

    // Save the imported price sheet (primary button in ActionFoot)
    await form.locator('button').last().click()
    await settle(product.page, 900)

    const dbAfterUpload = j.readDb()
    const newSupply = (dbAfterUpload.supply ?? []).find((s) => s.seller === 'sup-gom')
    assert.ok(newSupply, 'supplier price sheet for Xưởng Gốm Sông Hồng was not saved')
    assert.equal(newSupply.lines.length, 3, `expected 3 supplier lines, got ${newSupply.lines.length}`)

    // 2. Open #/supply/codes/sure and bulk-approve all 3 matches
    setStep('2.product-bulk-approve-matches-1440')
    await product.page.goto(`${j.url}/#/supply/codes/sure`)
    await product.page.getByText('SH-DEN01').filter({ visible: true }).first().waitFor({ timeout: 15_000 })
    await settle(product.page, 300)
    await j.snap(product.page, 'j5-02-sure-matches-1440', product.errors)

    // By its whole name: with three codes waiting, the tab on a phone says "Khớp mã 3" and stands before it
    await product.page.getByRole('button', { name: 'Khớp hết 3', exact: true }).click()
    await settle(product.page, 600)
    await j.snap(product.page, 'j5-03-after-bulk-approve-1440', product.errors)

    const dbAfterApprove = j.readDb()
    const gomPairs = (dbAfterApprove.pair ?? []).filter((p) => p.seller === 'sup-gom')
    const heldPairs = gomPairs.filter((p) => p.steps.at(-1)?.to === 'held')
    assert.equal(heldPairs.length, 3, `expected 3 held matches after bulk approve, got ${heldPairs.length}`)

    // 3. Undo ONE match (SH-KHAY04 -> p-tray) from #/supply/at/p-tray
    setStep('3.product-undo-one-match-1440')
    await product.page.goto(`${j.url}/#/supply/at/p-tray`)
    await product.page.getByText('SH-KHAY04').filter({ visible: true }).first().waitFor({ timeout: 15_000 })
    await settle(product.page, 300)
    await j.snap(product.page, 'j5-04-matched-product-drawer-1440', product.errors)

    const unlinkBtn = product.page.getByRole('button', { name: /Gỡ khớp/i }).filter({ visible: true }).first()
    if (await unlinkBtn.isVisible().catch(() => false)) {
      await unlinkBtn.click()
      await settle(product.page, 500)
    } else {
      // Try More menu inside the drawer
      await product.page.getByRole('button', { name: /SH-KHAY04/ }).filter({ visible: true }).click()
      await settle(product.page, 250)
      await product.page.getByRole('menuitem', { name: /Gỡ khớp/i }).filter({ visible: true }).first().click()
      await settle(product.page, 500)
    }
    await j.snap(product.page, 'j5-05-after-undo-one-match-1440', product.errors)

    // 4. Verify in server SQLite: 2 matches stay held, 1 undone, AND zero selling prices changed!
    setStep('4.verify-server-matches-and-unchanged-prices')
    const finalDb = j.readDb()
    const finalGomPairs = (finalDb.pair ?? []).filter((p) => p.seller === 'sup-gom')
    const stillHeld = finalGomPairs.filter((p) => p.steps.at(-1)?.to === 'held')
    assert.equal(stillHeld.length, 2, `expected 2 held matches after undoing 1, got ${stillHeld.length}`)
    assert.deepEqual(
      {
        'p-lamp': sellPriceOf(finalDb, 'p-lamp'),
        'p-vase': sellPriceOf(finalDb, 'p-vase'),
        'p-tray': sellPriceOf(finalDb, 'p-tray'),
      },
      beforePrices,
      'product selling prices must NEVER change automatically from a supplier sheet',
    )

    return { uploaded: 3, bulkApproved: 3, remainingHeld: stillHeld.length, sellingPricesUnchanged: true, audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('05-supplier-sheet-bulk-undo', run)
}
