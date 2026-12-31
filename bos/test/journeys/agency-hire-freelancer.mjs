// Agency Journey 7: Hire and pay a freelancer
// Onboard freelancer on Talent roster -> agree split (75%) & contractor terms paper ->
// book freelancer for client project (£2,000 fee, £200 costs -> £1,350 freelancer / £450 agency) ->
// confirm booking -> generate paired client invoice & freelancer payable bill in one press ->
// issue monthly freelancer statement -> settle/pay freelancer payout ->
// verify at 1440px and 390px and read back exact money figures (client owed, freelancer paid, freelancer still owed = 0).
import assert from 'node:assert/strict'
import { isMain, pickDate, runStandalone, settle, startAgencyJourney } from './agency-lib.mjs'

const DAY = 86_400_000, dayOf = (ms) => new Date(ms).toISOString().slice(0, 10)

export async function run(setStep = () => {}) {
  // The job is in the days to come, and the statement is made when its month is over.
  const today = Date.now(), agreed = dayOf(today - 30 * DAY), from = dayOf(today + 2 * DAY), until = dayOf(today + 4 * DAY), month = until.slice(0, 7)
  const over = Math.ceil((Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 2) - today) / DAY)
  const j = await startAgencyJourney('hire-freelancer')
  try {
    // 1. Director Claire (1440px) onboards freelancer Devon Brooks on Talent roster
    setStep('1.onboard-freelancer-1440')
    let claire = await j.openAs('claire', 1440)
    await claire.page.goto(`${j.url}/#/talent`)
    await claire.page.locator('.tal').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    await claire.page.locator('.tal button').filter({ hasText: /Add/i }).first().click()
    await claire.page.locator('form input').first().waitFor({ timeout: 25_000 })
    await claire.page.locator('form input').nth(0).fill('Devon Brooks')
    await claire.page.locator('form input').nth(1).fill('Motion Designer')
    await claire.page.locator('form button[type="submit"]').click()
    await claire.page.waitForURL(/#\/talent\/[^/]+$/)
    await claire.page.locator('.tal-one').waitFor({ timeout: 35_000 })
    await settle(claire.page, 400)

    const apiAfterTalent = await j.readApi(claire.context)
    const talent = (apiAfterTalent.talent ?? []).find((t) => t.stage === 'Devon Brooks')
    assert.ok(talent, 'Devon Brooks talent record not saved on server')

    // 2. Agree 75% freelancer split from a month ago
    setStep('2.set-split-and-agreement-paper-1440')
    await claire.page.locator('.tal-sec').filter({ hasText: /Money|Earnings|Split/i }).locator('button.ws-quiet').first().click()
    await settle(claire.page, 250)
    await claire.page.locator('form input[inputmode="decimal"]').first().fill('75')
    await pickDate(claire.page, claire.page.locator('form [aria-haspopup="dialog"]').first(), agreed)
    await claire.page.locator('form button[type="submit"]').click()
    await settle(claire.page, 400)

    // Add contractor agreement paper
    await claire.page.locator('.tal-sec').filter({ hasText: /Papers|Documents/i }).locator('button.ws-quiet').first().click()
    await settle(claire.page, 250)
    await claire.page.locator('form input').first().fill('Contractor Agreement')
    await claire.page.locator('form textarea').first().fill('75% split on net creative fees after direct production costs.')
    await claire.page.locator('form button[type="submit"]').click()
    await settle(claire.page, 400)

    // 3. Book Devon Brooks for Rowan Drinks (three days this week, fee £2,000, costs £200)
    setStep('3.book-freelancer-and-confirm-1440')
    // Devon said yes, so days can be held.
    await claire.page.getByRole('button', { name: 'Starting', exact: true }).click()
    await claire.page.getByRole('button', { name: 'Hold days' }).click()
    await settle(claire.page, 300)

    const holdForm = claire.page.locator('form').last()
    await holdForm.getByLabel('Client', { exact: true }).fill('Rowan Drinks')
    await holdForm.getByLabel('What for', { exact: true }).fill('Launch motion reel')
    const days = holdForm.locator('[aria-haspopup="dialog"]')
    await pickDate(claire.page, days.nth(0), from)
    await pickDate(claire.page, days.nth(1), until)
    await holdForm.getByLabel('Fee (GBP)').fill('2000')
    await holdForm.getByLabel('Costs (GBP)').fill('200')
    await holdForm.locator('button[type="submit"]').click()
    await claire.page.waitForURL(/#\/talent\/dates\/[^/]+$/)
    await claire.page.locator('.tal-booking').waitFor({ timeout: 35_000 })
    await settle(claire.page, 400)
    await j.snap(claire.page, 'j7-booking-hold-1440', claire.errors)

    // Confirm booking ("Make it sure")
    await claire.page.getByRole('button', { name: 'Make it sure' }).click()
    await settle(claire.page, 500)

    // 4. Generate paired client invoice (£2,000) and freelancer payable bill (£1,350) in one press
    setStep('4.make-both-bills-1440')
    await claire.page.getByRole('button', { name: 'Bill both sides' }).click()
    await settle(claire.page, 600)
    await j.snap(claire.page, 'j7-booking-both-bills-1440', claire.errors)

    const apiAfterBills = await j.readApi(claire.context)
    const booking = (apiAfterBills.booking ?? []).find((b) => b.talent === talent.id && b.client === 'Rowan Drinks')
    assert.ok(booking?.toClient && booking?.toTalent, 'paired client and freelancer bills were not created')

    await j.verifyPhone(claire, `talent/dates/${booking.id}`, 'Rowan Drinks', 'j7-booking-390')

    // 5. The month is over: issue the freelancer statement and settle payout (£1,350)
    setStep('5.issue-and-settle-freelancer-statement-1440-and-390')
    await claire.context.close()
    await j.goOn(over)
    claire = await j.openAs('claire', 1440)
    await claire.page.goto(`${j.url}/#/talent/statements`)
    await claire.page.locator('.tal-rows').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)
    await j.snap(claire.page, 'j7-statements-due-1440', claire.errors)

    // Open Devon Brooks's statement
    await claire.page.locator('.tal-rows a').filter({ hasText: 'Devon Brooks' }).first().click()
    await claire.page.waitForURL(/#\/talent\/statements\/[^/]+$/)
    await settle(claire.page, 400)

    // Send statement
    await claire.page.getByRole('button', { name: 'Send', exact: true }).click()
    await settle(claire.page, 500)
    await j.snap(claire.page, 'j7-statement-sent-1440', claire.errors)

    // Settle / pay freelancer statement (marks statement settled AND freelancer bill paid)
    await claire.page.getByRole('button', { name: 'Mark as settled' }).click()
    await settle(claire.page, 600)
    await j.snap(claire.page, 'j7-statement-settled-1440', claire.errors)

    await j.verifyPhone(claire, `talent/statements/${talent.id}.${month}.GBP`, 'Devon Brooks', 'j7-statement-settled-390')

    // 6. Read back from server and verify exact money math
    // Fee £2,000 (200,000p) - Costs £200 (20,000p) = Net £1,800 (180,000p)
    // Freelancer 75% = £1,350 (135,000p), Agency 25% = £450 (45,000p)
    setStep('6.verify-server-money')
    const finalApi = await j.readApi(claire.context)
    const clientBill = finalApi.bill.find((b) => b.id === booking.toClient)
    const freelancerBill = finalApi.bill.find((b) => b.id === booking.toTalent)
    const stmt = (finalApi.tstatement ?? []).find((s) => s.talent === talent.id && s.month === month)

    assert.ok(clientBill && freelancerBill && stmt, 'missing client bill, freelancer bill, or statement on server')
    const clientTotal = clientBill.lines.reduce((s, l) => s + Math.round(l.price * l.count), 0)
    const freelancerTotal = freelancerBill.lines.reduce((s, l) => s + Math.round(l.price * l.count), 0)
    const agencyShare = 180_000 - freelancerTotal
    const freelancerOwed = freelancerBill.state === 'paid' ? 0 : freelancerTotal

    assert.equal(clientBill.way, 'in')
    assert.equal(clientTotal, 200_000, `expected client bill 200000, got ${clientTotal}`)
    assert.equal(freelancerBill.way, 'out')
    assert.equal(freelancerTotal, 135_000, `expected freelancer payout 135000, got ${freelancerTotal}`)
    assert.equal(freelancerBill.state, 'paid', `expected freelancer bill paid, got ${freelancerBill.state}`)
    assert.equal(freelancerOwed, 0, 'freelancer should be owed 0 after settlement')
    assert.equal(agencyShare, 45_000)
    assert.equal(stmt.steps.at(-1)?.to, 'settled', `expected settled statement, got ${stmt.steps.at(-1)?.to}`)

    j.assertNoErrors()

    return {
      clientInvoiceTotal: clientTotal,
      freelancerPaid: freelancerTotal,
      freelancerStillOwed: freelancerOwed,
      agencyCommission: agencyShare,
      audits: j.audits,
    }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('agency-hire-freelancer', run)
}
