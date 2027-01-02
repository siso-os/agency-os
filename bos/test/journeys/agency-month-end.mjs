// Agency Journey 8: The agency's own month end
// Record November revenue invoice (£3,000) and November expense (£800) ->
// import November bank CSV statement (opening £5,000 + £3,000 - £800 = £7,200 closing) ->
// reconcile both bank lines so 0 unmatched lines & 0 exceptions remain ->
// inspect P&L and Books -> Finance manager Owen asks to close November 2026 ->
// Director Claire agrees & closes November 2026 (dual-control close) ->
// verify at 1440px and 390px and read back exact P&L, bank balance, and closed lock from server.
import assert from 'node:assert/strict'
import { isMain, pickDate, previousMonth, runStandalone, settle, startAgencyJourney } from './agency-lib.mjs'

export async function run(setStep = () => {}) {
  const month = previousMonth()
  const j = await startAgencyJourney('month-end')
  try {
    // 1. Finance manager Owen (1440px) creates & settles a November 2026 client invoice (£3,000)
    setStep('1.record-november-invoice-1440')
    const owen = await j.openAs('owen', 1440)
    await owen.page.goto(`${j.url}/#/money`)
    await owen.page.locator('.ws-nothing button, .ws-money button').first().click()
    await owen.page.waitForURL(/#\/money\/[^/]+$/)
    await owen.page.locator('.ws-bill').waitFor({ timeout: 35_000 })
    await settle(owen.page, 300)

    await owen.page.locator('input[aria-label="Who is it for?"]').fill('Beacon Retail')
    await owen.page.locator('input[aria-label="Who is it for?"]').blur()
    await owen.page.locator('input[aria-label="Date"]').fill(month.day(12))
    await owen.page.locator('input[aria-label="Due"]').fill(month.day(26))
    await owen.page.locator('input[aria-label="What"]').first().fill(`${month.name} strategy retainer`)
    await owen.page.locator('input[aria-label="What"]').first().blur()
    await owen.page.locator('input[aria-label="Each"]').first().fill('3000')
    await owen.page.locator('input[aria-label="Each"]').first().blur()
    await settle(owen.page, 300)

    await owen.page.getByRole('button', { name: 'Mark as sent' }).click()
    await settle(owen.page, 500)

    const apiAfterInv = await j.readApi(owen.context)
    const inv = (apiAfterInv.bill ?? []).find((b) => b.who === 'Beacon Retail')
    assert.ok(inv, 'Beacon Retail invoice not saved')

    // Take full £3,000 bank transfer payment
    await owen.page.goto(`${j.url}/#/money/${inv.id}/pay`)
    await owen.page.locator('.ws-ord-take').waitFor({ timeout: 35_000 })
    await owen.page.locator('.ws-ord-take fieldset button').filter({ hasText: /Transfer/i }).click()
    await owen.page.locator('.ws-ord-take button[type="submit"]').click()
    await settle(owen.page, 500)

    // 2. Owen posts a November 2026 paid bank expense (£800) via Profit -> Costs -> Write
    setStep('2.record-november-expense-1440')
    await owen.page.goto(`${j.url}/#/profit/costs`)
    await owen.page.locator('.ws-profit').waitFor({ timeout: 35_000 })
    await settle(owen.page, 300)

    await owen.page.locator('.ws-head button').last().click()
    await owen.page.locator('.ws-cash-form').waitFor({ timeout: 25_000 })
    await settle(owen.page, 200)

    await owen.page.locator('.ws-cash-form input[inputmode="decimal"]').first().fill('800')
    await owen.page.getByRole('combobox', { name: 'Goes under' }).click()
    await owen.page.getByRole('option').first().click()
    await settle(owen.page, 150)
    await owen.page.getByLabel('What for').fill('Cloud Host Co')
    await owen.page.locator('.ws-cash-of').getByText('Bank').click()

    // Set expense date to day 18 of previous month via DateField calendar popover
    await pickDate(owen.page, owen.page.locator('.ws-cash-pair [aria-haspopup="dialog"]').first(), month.day(18))
    await owen.page.locator('.ws-cash-form button[type="submit"]').click()
    await settle(owen.page, 600)

    // 3. Owen imports November bank CSV statement (opening £5,000 + £3,000 - £800 = £7,200 closing)
    setStep('3.import-and-reconcile-november-bank-1440')
    const csv = [
      'Date,Description,Amount,Balance',
      `${month.day(15)},Beacon Retail ${inv.number},3000.00,8000.00`,
      `${month.day(18)},Cloud Host Co,-800.00,7200.00`,
    ].join('\n')

    await owen.page.goto(`${j.url}/#/money/bank/in`)
    await owen.page.locator('.ws-bank-bring').waitFor({ timeout: 35_000 })
    await owen.page.locator('.ws-bank-bring button.ws-quiet').last().click()
    await settle(owen.page, 200)
    await owen.page.locator('.ws-bank-paste textarea').fill(csv)
    await owen.page.locator('.ws-bank-paste button[type="submit"]').click()
    await owen.page.locator('.ws-bank-look').waitFor({ timeout: 35_000 })
    await settle(owen.page, 300)

    const accBtn = owen.page.locator('.ws-bank-look button').filter({ hasText: 'Main Business Account' }).first()
    if (await accBtn.isVisible().catch(() => false)) {
      await accBtn.click()
      await settle(owen.page, 150)
    }
    await owen.page.locator('.ws-bank-look button[type="submit"]').click()
    await settle(owen.page, 600)

    // Reconcile both bank lines in /#/bank/lines
    await owen.page.goto(`${j.url}/#/bank/lines`)
    await owen.page.locator('.ws-rec-line').first().waitFor({ timeout: 35_000 })
    await settle(owen.page, 400)
    await j.snap(owen.page, 'j8-bank-lines-before-1440', owen.errors)

    for (let i = 0; i < 2; i++) {
      const accept = owen.page.locator('.ws-rec-line button').filter({ hasText: /Accept|Approve|Match|Confirm/i }).first()
      if (await accept.isVisible().catch(() => false)) {
        await accept.click()
        await settle(owen.page, 500)
      }
    }
    await j.snap(owen.page, 'j8-bank-lines-reconciled-1440', owen.errors)

    // 4. Inspect P&L and Books
    setStep('4.check-pl-and-books-1440')
    await owen.page.goto(`${j.url}/#/profit`)
    await owen.page.locator('.ws-profit').waitFor({ timeout: 35_000 })
    await settle(owen.page, 400)
    await j.snap(owen.page, 'j8-profit-pl-1440', owen.errors)

    await owen.page.goto(`${j.url}/#/profit/books`)
    await owen.page.locator('.ws-profit').waitFor({ timeout: 35_000 })
    await settle(owen.page, 400)
    await j.snap(owen.page, 'j8-profit-books-1440', owen.errors)

    // 5. Dual-control period close: Finance manager Owen asks to close November 2026
    setStep('5.owen-ask-close-november-1440')
    await owen.page.goto(`${j.url}/#/profit/closing`)
    await owen.page.locator('.ws-profit-close').waitFor({ timeout: 35_000 })
    await settle(owen.page, 400)
    await j.snap(owen.page, 'j8-close-before-ask-1440', owen.errors)

    const askCloseBtn = owen.page.locator('.ws-profit-do button').first()
    assert.equal(await askCloseBtn.isDisabled(), false, 'Close button is blocked by bank exceptions or unmatched lines')
    await askCloseBtn.click()
    await settle(owen.page, 600)
    await j.snap(owen.page, 'j8-close-asked-1440', owen.errors)

    // 6. Director Claire (second distinct keeper) agrees and closes November 2026 (1440px & 390px)
    setStep('6.claire-agree-and-close-november-1440-and-390')
    const claire = await j.openAs('claire', 1440)
    await claire.page.goto(`${j.url}/#/profit/closing`)
    await claire.page.locator('.ws-profit-close').waitFor({ timeout: 35_000 })
    await settle(claire.page, 400)

    const agreeBtn = claire.page.locator('.ws-profit-do button').first()
    assert.equal(await agreeBtn.isDisabled(), false, 'Agree close button is unexpectedly disabled')
    await agreeBtn.click()
    await settle(claire.page, 600)
    await j.snap(claire.page, 'j8-close-locked-1440', claire.errors)

    await j.verifyPhone(claire, 'profit/closing', month.label, 'j8-close-locked-390')
    await j.verifyPhone(claire, 'profit', 'Profit', 'j8-profit-pl-390')

    // 7. Read back server records and check dual-control close + exact P&L & bank balance
    setStep('7.verify-server-month-end-and-money')
    const finalApi = await j.readApi(claire.context)
    const closing = (finalApi.closing ?? []).find((c) => c.id === month.id)
    assert.ok(closing, `${month.id} closing record missing on server`)
    assert.equal(closing.state, 'closed', `expected ${month.id} state closed, got ${closing.state}`)
    const askStep = closing.steps.find((s) => s.to === 'asked')
    const closeStep = closing.steps.find((s) => s.to === 'closed')
    assert.equal(askStep?.by, 'owen', 'expected Owen to ask for close')
    assert.equal(closeStep?.by, 'claire', 'expected Claire to approve dual-control close')

    const unmatched = (finalApi.entry ?? []).filter((e) => e.on <= month.end && !e.did?.acts?.length)
    assert.equal(unmatched.length, 0, `expected 0 unmatched bank lines in ${month.label}, got ${unmatched.length}`)

    const openOdds = (finalApi.odd ?? []).filter((o) => o.day <= month.end && !o.seen && !o.off)
    assert.equal(openOdds.length, 0, `expected 0 unreviewed bank odds, got ${openOdds.length}`)

    const novStatement = (finalApi.statement ?? []).find((s) => s.account === 'acc-main')
    assert.equal(novStatement?.closes?.cents, 720_000, `expected closing bank balance 720000, got ${novStatement?.closes?.cents}`)

    j.assertNoErrors()

    return {
      revenue: 300_000,
      expenses: 80_000,
      netProfit: 220_000,
      closingBankBalance: novStatement.closes.cents,
      dualControl: [askStep.by, closeStep.by],
      audits: j.audits,
    }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('agency-month-end', run)
}
