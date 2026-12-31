// Journey 4: Accountant records a bank transfer, a promise to pay and its cancelling, and asks for money for a supplier.
// It opens the till drawer page as well, but counts nothing there: a drawer is counted by whoever opened it.
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startJourney } from './lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startJourney('04-accountant-day-close')
  try {
    const accountant = await j.openAs('khoa', 1440)

    // 1. Record a 2,000,000 VND bank transfer from Khách sạn Mây Trắng on HD-1002 (owes 4,500,000)
    setStep('1.accountant-bank-transfer-1440')
    await accountant.page.goto(`${j.url}/#/debts/c-hotel`)
    await settle(accountant.page, 400)
    await accountant.page.getByText('4.500.000').filter({ visible: true }).first().waitFor({ timeout: 20_000 })

    // Open payment fold ("Khách trả tiền") inside debt drawer
    await accountant.page.locator('details summary', { hasText: /Khách trả tiền/i }).first().click()
    await settle(accountant.page, 200)
    const payFold = accountant.page.locator('details', { hasText: /Khách trả tiền/i }).first()
    await payFold.locator('input').first().fill('2000000')
    await settle(accountant.page, 200)
    await payFold.getByRole('button', { name: 'Ghi đã thu' }).click()
    await settle(accountant.page, 600)
    await j.snap(accountant.page, 'j4-01-bank-transfer-1440', accountant.errors)

    const dbAfterTransfer = j.readDb()
    const hotelPays = (dbAfterTransfer.payment ?? []).filter((p) => p.way === 'transfer' && p.amount === 2_000_000)
    assert.equal(hotelPays.length, 1, 'bank transfer payment of 2,000,000 not saved on server')

    // 2. Record a promise to pay for remaining 2,500,000 VND
    setStep('2.accountant-record-promise-1440')
    const promiseChip = accountant.page.locator('.ws-owe-chips').getByText(/Hẹn trả|Hứa trả/i).filter({ visible: true }).first()
    await promiseChip.click()
    await settle(accountant.page, 250)
    await accountant.page.getByLabel('Ngày hẹn trả').click()
    await accountant.page.getByRole('dialog').getByRole('button', { name: 'Hôm nay' }).first().click()
    await settle(accountant.page, 200)
    await accountant.page.locator('.ws-owe-form').getByRole('button', { name: /Lưu/i }).click()
    await settle(accountant.page, 600)
    await j.snap(accountant.page, 'j4-02-promise-recorded-1440', accountant.errors)

    const dbAfterPromise = j.readDb()
    const promises = (dbAfterPromise.call ?? []).filter((c) => c.to === 'c-hotel' && c.word)
    assert.equal(promises.length, 1, 'payment promise was not saved on server')

    // 3. Supplier payment proposal on PO-1001 (Xưởng Gốm Sông Hồng, 7,200,000 VND)
    setStep('3.accountant-supplier-payment-1440')
    await accountant.page.goto(`${j.url}/#/buying/buy-gom-1`)
    await accountant.page.getByText('Xưởng Gốm Sông Hồng').filter({ visible: true }).first().waitFor({ timeout: 15_000 })
    await settle(accountant.page, 300)
    await accountant.page.getByRole('button', { name: 'Trả tiền' }).filter({ visible: true }).first().click()
    await settle(accountant.page, 300)
    await j.snap(accountant.page, 'j4-03-supplier-pay-form-1440', accountant.errors)
    const supPayBtn = accountant.page.locator('button').filter({ hasText: /Đề nghị chi|Trả|Ghi nhận/i }).last()
    await supPayBtn.click()
    await settle(accountant.page, 600)

    // The page says yes before the server has written it: a busy machine takes longer than the page needs to be still.
    const asked = () => (j.readDb().bill ?? []).filter((b) => b.way === 'out' && b.who === 'Xưởng Gốm Sông Hồng')
    for (let n = 0; n < 40 && !asked().length; n++) await accountant.page.waitForTimeout(250)
    const outBills = asked()
    assert.ok(outBills.length >= 1, 'supplier payment request was not saved')

    // 4. The till drawer opens for the accountant
    setStep('4.accountant-drawer-page-1440')
    await accountant.page.goto(`${j.url}/#/till/drawer`)
    await settle(accountant.page, 500)
    await j.snap(accountant.page, 'j4-04-till-drawer-accountant-1440', accountant.errors)

    // 5. Return to #/debts/c-hotel and cancel the recorded promise to pay
    setStep('5.accountant-cancel-promise-1440')
    await accountant.page.goto(`${j.url}/#/debts/c-hotel`)
    await settle(accountant.page, 400)
    const pastFold = accountant.page.locator('details summary', { hasText: /Lịch sử|Đã xảy ra/i }).first()
    if (await pastFold.isVisible().catch(() => false)) {
      await pastFold.click()
      await settle(accountant.page, 250)
    }
    await j.snap(accountant.page, 'j4-05-promise-no-cancel-1440', accountant.errors)

    await accountant.page.locator('button[aria-haspopup="menu"][aria-label="Thêm"]').filter({ visible: true }).first().click()
    await accountant.page.getByRole('menuitem', { name: 'Huỷ hẹn trả' }).click()
    await settle(accountant.page, 250)
    await accountant.page.getByLabel('Vì sao huỷ lời hẹn này?').fill('Khách đổi ngày trả')
    await accountant.page.getByRole('button', { name: 'Huỷ hẹn trả' }).filter({ visible: true }).last().click()
    await settle(accountant.page, 600)
    const cancelled = (j.readDb().call ?? []).filter((c) => c.to === 'c-hotel' && c.word)
    assert.equal(cancelled.length, 1, 'the promise must stay on the record')
    assert.equal(cancelled[0].off?.why, 'Khách đổi ngày trả', 'cancelling the promise was not saved')

    return { audits: j.audits }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('04-accountant-day-close', run)
}
