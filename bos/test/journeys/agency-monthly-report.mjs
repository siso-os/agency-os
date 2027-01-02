// Agency Journey 5: Monthly client report
// Create client & monthly retainer -> log & approve monthly work -> open Send month preview ->
// add manager commentary -> publish branded report to public /o/<deal.key> & archive sent snapshot ->
// client views public report at 1440px and 390px -> verify server snapshot & drafted bill money.
import assert from 'node:assert/strict'
import { isMain, pickDate, previousMonth, runStandalone, settle, startAgencyJourney } from './agency-lib.mjs'

export async function run(setStep = () => {}) {
  const month = previousMonth()
  const j = await startAgencyJourney('monthly-report')
  try {
    // 1. Claire adds client Willow Architecture and opens a 10h / £1,500 monthly retainer from 2026-11-01
    setStep('1.create-client-and-retainer-1440')
    const claire = await j.openAs('claire', 1440)
    await claire.page.goto(`${j.url}/#/customers/add`)
    await claire.page.locator('.ws-cust-form').waitFor({ timeout: 35_000 })
    await claire.page.getByLabel('Name').fill('Willow Architecture')
    await claire.page.getByLabel('Email').fill('studio@willow-arch.test')
    await claire.page.locator('.ws-cust-form button[type="submit"]').click()
    await settle(claire.page, 500)

    await claire.page.goto(`${j.url}/#/retainer/new`)
    await claire.page.locator('.ws-ret-form').waitFor({ timeout: 35_000 })
    const buyerInput = claire.page.locator('.ws-ret-form input').first()
    await buyerInput.click()
    await buyerInput.fill('Willow Architecture')
    await settle(claire.page, 350)
    await buyerInput.press('Enter')
    await settle(claire.page, 250)

    await claire.page.locator('.ws-ret-much-in input').first().fill('10')
    await claire.page.locator('.ws-ret-pair input[inputmode="decimal"]').first().fill('1500')
    await pickDate(claire.page, claire.page.getByRole('combobox', { name: /From/i }).filter({ visible: true }).first(), month.start)
    await claire.page.locator('.ws-ret-form button[type="submit"]').click()
    await claire.page.waitForURL(/#\/retainer\/[^/]+$/)
    await settle(claire.page, 500)

    const apiAfterDeal = await j.readApi(claire.context)
    const deal = (apiAfterDeal.deal ?? []).find((d) => d.who === 'Willow Architecture')
    assert.ok(deal, 'Willow Architecture retainer not saved')

    // 2. Add client deliverable task via Retainer More -> Write down a wish -> Yes, do it
    setStep('2.add-client-task-1440')
    await claire.page.locator('.ws-ret-one').getByRole('button', { name: 'More' }).last().click()
    await settle(claire.page, 200)
    await claire.page.getByRole('menuitem', { name: 'Write down a wish' }).click()
    await settle(claire.page, 200)
    await claire.page.locator('.ws-ret-form textarea').first().fill('Homepage redesign and SEO audit')
    await claire.page.locator('.ws-ret-form button[type="submit"]').click()
    await settle(claire.page, 400)
    await claire.page.locator('.ws-ret-wish').getByRole('button', { name: 'Yes, do it' }).click()
    await settle(claire.page, 500)

    // 3. Maya logs 8h in November (week of 2026-11-02) on the task & hands in; Claire approves
    setStep('3.log-and-approve-work-1440')
    const maya = await j.openAs('maya', 1440)
    await maya.page.goto(`${j.url}/#/time`)
    await maya.page.locator('.ws-week-own').waitFor({ timeout: 35_000 })
    const stepBack = maya.page.locator('.ws-week-step').getByRole('button', { name: 'The week before' })
    const monthRe = new RegExp(month.shortName, 'i')
    const dayRe = new RegExp(`\\b${month.firstMondayDay}\\b`)
    for (let i = 0; i < 12; i++) {
      const headText = await maya.page.locator('.ws-week-step b').innerText()
      if (monthRe.test(headText) && dayRe.test(headText)) break
      await stepBack.click()
      await settle(maya.page, 150)
    }
    await maya.page.locator('.ws-week-days li').first().locator('.ws-track-add').click()
    await maya.page.locator('.ws-shift-form').waitFor({ timeout: 25_000 })
    await maya.page.locator('.ws-shift-form button.ws-field').click()
    await settle(maya.page, 200)
    await maya.page.getByText('Homepage redesign and SEO audit').filter({ visible: true }).first().click()
    await maya.page.locator('.ws-shift-form .kit-date').filter({ has: maya.page.locator('input[name="from"]') }).getByRole('combobox').fill('09:00')
    await maya.page.locator('.ws-shift-form .kit-date').filter({ has: maya.page.locator('input[name="until"]') }).getByRole('combobox').fill('17:00')
    await maya.page.locator('.ws-shift-form button[type="submit"]').click()
    await settle(maya.page, 400)
    await maya.page.getByRole('button', { name: 'Hand in the week' }).click()
    await settle(maya.page, 500)

    await claire.page.goto(`${j.url}/#/time/everyone`)
    await claire.page.getByRole('button', { name: /Agree, Maya Patel/i }).click()
    await settle(claire.page, 500)

    // 4. Claire opens Retainer -> Send November -> writes manager commentary -> publishes report & archives snapshot
    setStep('4.write-commentary-and-send-report-1440')
    await claire.page.goto(`${j.url}/#/retainer/${deal.id}`)
    await claire.page.locator('.ws-ret-one').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)
    await j.snap(claire.page, 'j5-retainer-before-send-1440', claire.errors)

    await claire.page.locator('.ws-ret-one').getByRole('button', { name: new RegExp(`Send ${month.name}`, 'i') }).click()
    await claire.page.locator('.ws-ret-send').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    const commentary = 'Strong momentum on the homepage redesign and SEO audit; 2 hours remain available for launch QA.'
    await claire.page.locator('#ws-ret-send textarea').fill(commentary)
    await j.snap(claire.page, 'j5-send-preview-1440', claire.errors)
    await claire.page.locator('button[form="ws-ret-send"][type="submit"]').click()
    await claire.page.locator('.ws-ret-sent').waitFor({ timeout: 35_000 })
    await settle(claire.page, 500)
    await j.snap(claire.page, 'j5-report-sent-1440', claire.errors)

    // 5. Claire checks archived snapshot inside the workspace (/retainer/:id/<month>) & at 390px
    setStep('5.check-archived-and-public-report-1440-and-390')
    await claire.page.goto(`${j.url}/#/retainer/${deal.id}/${month.id}`)
    await claire.page.locator('.ws-ret-past').waitFor({ timeout: 35_000 })
    assert.ok((await claire.page.locator('.ws-ret-past').innerText()).includes(commentary), 'archived snapshot missing commentary')

    // Client opens public branded /o/<deal.key> report at 1440px and 390px
    const client = await j.openPublic(1440)
    const publicReportUrl = `${j.url}/o/${deal.key}`
    await j.verifyPhone(client, publicReportUrl, 'Willow Architecture', 'j5-public-report-390')

    await client.page.goto(publicReportUrl)
    await client.page.locator('main.ws-o-after').waitFor({ timeout: 35_000 })
    await settle(client.page, 300)
    const pubText = await client.page.locator('main.ws-o-after').innerText()
    assert.ok(pubText.includes('Willow Architecture'), 'public report missing client name')
    assert.ok(pubText.includes('Homepage redesign and SEO audit'), 'public report missing completed work')
    assert.ok(pubText.includes(commentary), 'public report missing manager commentary')
    await j.snap(client.page, 'j5-public-report-1440', client.errors)

    await j.verifyPhone(claire, `retainer/${deal.id}/${month.id}`, 'Willow Architecture', 'j5-archived-report-390')

    // 6. Verify server records & money
    setStep('6.verify-server-snapshot-and-bill')
    const finalApi = await j.readApi(claire.context)
    const finalDeal = finalApi.deal.find((d) => d.id === deal.id)
    assert.equal(finalDeal?.open, true, 'public client page not opened after sending report')
    const snapMonth = finalDeal.months.find((m) => m.month === month.id)
    assert.ok(snapMonth, `${month.id} archived snapshot missing on server`)
    assert.equal(snapMonth.used, 480, `expected 480 min (8h) recorded, got ${snapMonth.used}`)
    assert.equal(snapMonth.note, commentary)

    const bill = finalApi.bill.find((b) => b.id === snapMonth.bill)
    assert.ok(bill, 'monthly bill linked to report snapshot missing')
    const invoiceTotal = bill.lines.reduce((s, l) => s + Math.round(l.price * l.count), 0)
    const paid = (finalApi.payment ?? []).filter((p) => p.bill === bill.id && p.dir === 'in').reduce((s, p) => s + p.amount, 0)
    assert.equal(invoiceTotal, 150_000)
    assert.equal(paid, 0)

    j.assertNoErrors()

    return {
      hoursReported: snapMonth.used / 60,
      invoiceTotal,
      paid,
      stillOwed: invoiceTotal - paid,
      audits: j.audits,
    }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('agency-monthly-report', run)
}
