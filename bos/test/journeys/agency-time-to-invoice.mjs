// Agency Journey 3: Time to invoice
// Create client & monthly retainer with overage rate -> add client task -> staff logs 12h against 10h allowance
// and hands in week -> manager approves weekly timesheet -> convert billable hours & 2h overages into draft
// client invoice via Retainer Send month -> review & send invoice in Money -> verify at 1440px and 390px ->
// read back server records and check exact money figures (base + overage).
import assert from 'node:assert/strict'
import { isMain, pickDate, previousMonth, runStandalone, settle, startAgencyJourney } from './agency-lib.mjs'

export async function run(setStep = () => {}) {
  const month = previousMonth()
  const j = await startAgencyJourney('time-to-invoice')
  try {
    // 1. Director Claire (1440px) adds client Kestrel Labs
    setStep('1.add-client-1440')
    const claire = await j.openAs('claire', 1440)
    await claire.page.goto(`${j.url}/#/customers/add`)
    await claire.page.locator('.ws-cust-form').waitFor({ timeout: 35_000 })
    await claire.page.getByLabel('Name').fill('Kestrel Labs')
    await claire.page.getByLabel('Email').fill('billing@kestrel-labs.test')
    await claire.page.locator('.ws-cust-form button[type="submit"]').click()
    await settle(claire.page, 500)

    // 2. Claire creates a monthly retainer for Kestrel Labs starting 2026-11-01: 10h/month (£1,000), overage £80/h
    setStep('2.create-retainer-with-overage-1440')
    await claire.page.goto(`${j.url}/#/retainer/new`)
    await claire.page.locator('.ws-ret-form').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    const buyerInput = claire.page.locator('.ws-ret-form input').first()
    await buyerInput.click()
    await buyerInput.fill('Kestrel Labs')
    await settle(claire.page, 350)
    await buyerInput.press('Enter')
    await settle(claire.page, 250)

    // Set 10 hours / month (stepper input)
    const hoursInput = claire.page.locator('.ws-ret-much-in input').first()
    await hoursInput.fill('10')
    await hoursInput.blur()
    await settle(claire.page, 150)

    // Set monthly fee £1,000.00
    await claire.page.locator('.ws-ret-pair input[inputmode="decimal"]').first().fill('1000')
    // Set start date to first of previous month via DateField calendar popover
    await pickDate(claire.page, claire.page.getByRole('combobox', { name: /From/i }).filter({ visible: true }).first(), month.start)

    // Choose "We bill it" for extra work beyond allowance, set overage rate £80/hour
    await claire.page.locator('.ws-ret-form').getByText('We bill it').click()
    await settle(claire.page, 200)
    const overageInput = claire.page.locator('.ws-ret-form input[inputmode="decimal"]').nth(1)
    await overageInput.fill('80')
    await settle(claire.page, 200)

    await claire.page.locator('.ws-ret-form button[type="submit"]').click()
    await claire.page.waitForURL(/#\/retainer\/[^/]+$/)
    await settle(claire.page, 500)

    const apiAfterDeal = await j.readApi(claire.context)
    const deal = (apiAfterDeal.deal ?? []).find((d) => d.who === 'Kestrel Labs')
    assert.ok(deal, 'Kestrel Labs retainer was not saved on server')
    assert.equal(deal.terms[0]?.many, 600, `expected 600 min (10h), got ${deal.terms[0]?.many}`)
    assert.equal(deal.terms[0]?.cents, 100_000, `expected 100000 pence, got ${deal.terms[0]?.cents}`)
    assert.equal(deal.terms[0]?.more, 8_000, `expected overage rate 8000 pence/h, got ${deal.terms[0]?.more}`)

    // 3. Claire adds a client task linked to Kestrel Labs via Retainer More -> Write down a wish -> Yes, do it
    setStep('3.add-client-task-1440')
    await claire.page.locator('.ws-ret-one').getByRole('button', { name: 'More' }).last().click()
    await settle(claire.page, 200)
    await claire.page.getByRole('menuitem', { name: 'Write down a wish' }).click()
    await settle(claire.page, 200)
    await claire.page.locator('.ws-ret-form textarea').first().fill('Kestrel design system sprint')
    await claire.page.locator('.ws-ret-form button[type="submit"]').click()
    await settle(claire.page, 400)
    await claire.page.locator('.ws-ret-wish').getByRole('button', { name: 'Yes, do it' }).click()
    await settle(claire.page, 500)

    const apiAfterTask = await j.readApi(claire.context)
    const taskRow = (apiAfterTask.row ?? []).find((r) => r.table === 'tasks' && String(r.values?.name ?? '').includes('Kestrel design system'))
    assert.ok(taskRow, 'Kestrel design system task row was not created')

    // 4. Designer Maya (1440px) logs 12h (2 shifts of 6h) in week of 2026-11-02 against Kestrel task and hands in week
    setStep('4.staff-log-hours-and-hand-in-week-1440')
    const maya = await j.openAs('maya', 1440)
    await maya.page.goto(`${j.url}/#/time`)
    await maya.page.locator('.ws-week-own').waitFor({ timeout: 35_000 })
    await settle(maya.page, 300)

    // Step backwards week-by-week to reach the first Monday of the previous month
    const stepBack = maya.page.locator('.ws-week-step').getByRole('button', { name: 'The week before' })
    const monthRe = new RegExp(month.shortName, 'i')
    const dayRe = new RegExp(`\\b${month.firstMondayDay}\\b`)
    for (let i = 0; i < 12; i++) {
      const headText = await maya.page.locator('.ws-week-step b').innerText()
      if (monthRe.test(headText) && dayRe.test(headText)) break
      await stepBack.click()
      await settle(maya.page, 150)
    }

    // Add 6h on Monday (09:00-15:00) and 6h on Tuesday (09:00-15:00) on Kestrel design system sprint
    for (const dayIdx of [0, 1]) {
      const trackBtn = maya.page.locator('.ws-week-days li').nth(dayIdx).locator('.ws-track-add')
      await trackBtn.click()
      await maya.page.locator('.ws-shift-form').waitFor({ timeout: 25_000 })
      await settle(maya.page, 150)

      // Pick the Kestrel task
      await maya.page.locator('.ws-shift-form button.ws-field').click()
      await settle(maya.page, 200)
      await maya.page.getByRole('option', { name: 'Kestrel design system sprint' }).click()
      await settle(maya.page, 150)

      await maya.page.locator('.ws-shift-form .kit-date').filter({ has: maya.page.locator('input[name="from"]') }).getByRole('combobox').fill('09:00')
      await maya.page.locator('.ws-shift-form .kit-date').filter({ has: maya.page.locator('input[name="until"]') }).getByRole('combobox').fill('15:00')
      await maya.page.locator('.ws-shift-form button[type="submit"]').click()
      await settle(maya.page, 400)
    }

    await j.snap(maya.page, 'j3-maya-week-logged-1440', maya.errors)

    // Maya hands in the week
    await maya.page.getByRole('button', { name: 'Hand in the week' }).click()
    await settle(maya.page, 500)

    // 5. Director Claire opens Time -> Everyone -> Maya's week and approves it (1440px & 390px)
    setStep('5.manager-approve-week-1440')
    await claire.page.goto(`${j.url}/#/time/everyone`)
    await claire.page.locator('.ws-crew').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)
    await j.snap(claire.page, 'j3-time-everyone-1440', claire.errors)

    await claire.page.getByRole('button', { name: /Agree, Maya Patel/i }).click()
    await settle(claire.page, 600)

    const apiAfterApprove = await j.readApi(claire.context)
    const approvedWeek = (apiAfterApprove.week ?? []).find((w) => w.who === 'maya' && w.state === 'yes')
    assert.ok(approvedWeek, 'Maya weekly timesheet was not approved on server')
    assert.equal(approvedWeek.minutes, 720, `expected 720 approved minutes (12h), got ${approvedWeek.minutes}`)

    // 6. Claire opens Retainer -> Send November -> sees 12h used (2h overage = £160) -> sends & drafts £1,160 bill
    setStep('6.convert-hours-and-overage-to-invoice-1440')
    await claire.page.goto(`${j.url}/#/retainer/${deal.id}/send/${month.id}`)
    await claire.page.locator('.ws-ret-send').waitFor({ timeout: 35_000 })
    await settle(claire.page, 400)
    await j.snap(claire.page, 'j3-retainer-send-overage-1440', claire.errors)

    const sendText = await claire.page.locator('.ws-ret-send').innerText()
    assert.match(sendText, /1,160|1160/, `expected draft invoice total £1,160 in send preview, got: ${sendText}`)

    await claire.page.locator('button[form="ws-ret-send"][type="submit"]').click()
    await claire.page.locator('.ws-ret-sent').waitFor({ timeout: 35_000 })
    await settle(claire.page, 500)

    // 7. Claire opens the drafted invoice in Money, reviews lines, and marks it sent (1440px & 390px)
    setStep('7.review-and-send-invoice-1440-and-390')
    const apiAfterDraft = await j.readApi(claire.context)
    const bill = (apiAfterDraft.bill ?? []).find((b) => b.who === 'Kestrel Labs')
    assert.ok(bill, 'draft invoice for Kestrel Labs was not created')
    assert.equal(bill.state, 'draft')

    await claire.page.goto(`${j.url}/#/money/${bill.id}`)
    await claire.page.locator('.ws-bill').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)
    await j.snap(claire.page, 'j3-invoice-draft-1440', claire.errors)

    await claire.page.getByRole('button', { name: 'Mark as sent' }).click()
    await settle(claire.page, 600)
    await j.snap(claire.page, 'j3-invoice-sent-1440', claire.errors)

    await j.verifyPhone(claire, `money/${bill.id}`, 'Kestrel Labs', 'j3-invoice-sent-390')
    await j.verifyPhone(claire, `time/everyone`, 'Maya Patel', 'j3-time-everyone-390')

    // 8. Verify server records and exact money figures (base £1,000 + 2h overage £160 = £1,160)
    setStep('8.verify-server-records-and-money')
    const finalApi = await j.readApi(claire.context)
    const finalBill = finalApi.bill.find((b) => b.id === bill.id)
    assert.equal(finalBill?.state, 'sent', `expected bill state sent, got ${finalBill?.state}`)
    assert.equal(finalBill.lines.length, 2, `expected 2 bill lines (base + overage), got ${finalBill.lines.length}`)
    assert.equal(finalBill.lines[0].price, 100_000, 'base retainer line price mismatch')
    assert.equal(finalBill.lines[1].price, 16_000, '2h overage line price mismatch')

    const invoiceTotal = finalBill.lines.reduce((s, l) => s + Math.round(l.price * l.count), 0)
    const paid = (finalApi.payment ?? []).filter((p) => p.bill === bill.id && p.dir === 'in').reduce((s, p) => s + p.amount, 0)
    const stillOwed = invoiceTotal - paid
    assert.equal(invoiceTotal, 116_000)
    assert.equal(paid, 0)
    assert.equal(stillOwed, 116_000)

    j.assertNoErrors()

    return {
      approvedMinutes: approvedWeek.minutes,
      invoiceTotal,
      paid,
      stillOwed,
      audits: j.audits,
    }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('agency-time-to-invoice', run)
}
