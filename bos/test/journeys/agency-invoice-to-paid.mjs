// Agency Journey 4: Invoice to paid
// Issue invoice with VAT in Money -> send public /o/<key> invoice link via Print ->
// client views public invoice at 1440px and 390px -> record bank transfer payment ->
// import bank CSV statement -> reconcile/match bank line to invoice payment ->
// verify Paid badge on /o/<key>, 390px views, and exact server money & bank match.
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startAgencyJourney } from './agency-lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startAgencyJourney('invoice-to-paid')
  try {
    // 1. Finance manager Owen (1440px) creates an invoice in Money for Alder Media (£1,800 + 20% VAT = £2,160)
    setStep('1.create-and-send-invoice-1440')
    const owen = await j.openAs('owen', 1440)
    await owen.page.goto(`${j.url}/#/money`)
    await owen.page.locator('.ws-nothing button, .ws-money button').first().click()
    await owen.page.waitForURL(/#\/money\/[^/]+$/)
    await owen.page.locator('.ws-bill').waitFor({ timeout: 35_000 })
    await settle(owen.page, 300)

    await owen.page.locator('input[aria-label="Who is it for?"]').fill('Alder Media')
    await owen.page.locator('input[aria-label="Who is it for?"]').blur()
    await settle(owen.page, 150)

    await owen.page.locator('input[aria-label="What"]').first().fill('Website redesign sprint')
    await owen.page.locator('input[aria-label="What"]').first().blur()
    await settle(owen.page, 150)

    await owen.page.locator('input[aria-label="Each"]').first().fill('1800')
    await owen.page.locator('input[aria-label="Each"]').first().blur()
    await settle(owen.page, 150)

    await owen.page.locator('input[aria-label="Tax, %"]').fill('20')
    await owen.page.locator('input[aria-label="Tax, %"]').blur()
    await settle(owen.page, 300)

    await owen.page.getByRole('button', { name: 'Mark as sent' }).click()
    await settle(owen.page, 600)
    await j.snap(owen.page, 'j4-invoice-sent-1440', owen.errors)

    const apiAfterSend = await j.readApi(owen.context)
    const bill = (apiAfterSend.bill ?? []).find((b) => b.who === 'Alder Media')
    assert.ok(bill, 'Alder Media invoice not saved on server')
    assert.equal(bill.state, 'sent')

    // 2. Owen generates public /o/<key> invoice link via Print
    setStep('2.send-public-invoice-link-1440')
    await owen.page.goto(`${j.url}/#/print/bill/${bill.id}`)
    await owen.page.locator('.ws-print').waitFor({ timeout: 35_000 })
    await settle(owen.page, 400)

    await owen.page.getByRole('button', { name: 'Send as link' }).click()
    await settle(owen.page, 200)
    await owen.page.locator('#ws-print-email').fill('accounts@alder-media.test')
    await owen.page.getByRole('button', { name: 'Make the link' }).click()
    await settle(owen.page, 700)

    const apiAfterLetter = await j.readApi(owen.context)
    const letter = (apiAfterLetter.letter ?? []).find((l) => l.on?.of === 'bill' && l.on?.id === bill.id)
    assert.ok(letter?.key, 'public invoice letter not saved on server')
    const publicBillUrl = `${j.url}/o/${letter.key}`

    // 3. Client views public invoice at 390px and 1440px
    setStep('3.client-view-invoice-390-and-1440')
    const client = await j.openPublic(1440)
    await j.verifyPhone(client, publicBillUrl, 'Alder Media', 'j4-public-invoice-390')
    await client.page.goto(publicBillUrl)
    await client.page.locator('.ws-o-letter').waitFor({ timeout: 35_000 })
    await settle(client.page, 300)
    const pubText = await client.page.locator('.ws-o-letter').innerText()
    assert.match(pubText, /2,160|2160/, `public invoice missing £2,160 total: ${pubText}`)
    await j.snap(client.page, 'j4-public-invoice-1440', client.errors)

    // 4. Finance manager Owen records full £2,160.00 bank transfer payment
    setStep('4.record-payment-1440')
    await owen.page.goto(`${j.url}/#/money/${bill.id}/pay`)
    await owen.page.locator('.ws-ord-take').waitFor({ timeout: 35_000 })
    await settle(owen.page, 300)

    await owen.page.locator('.ws-ord-take fieldset button').filter({ hasText: /Transfer/i }).click()
    await settle(owen.page, 150)
    await owen.page.locator('.ws-ord-take button[type="submit"]').click()
    await settle(owen.page, 600)

    // 5. Owen imports a bank CSV statement containing the £2,160.00 incoming transfer
    setStep('5.import-bank-statement-1440')
    const payDay = bill.sent
    const csv = `Date,Description,Amount\n${payDay},Alder Media ${bill.number},2160.00\n`
    await owen.page.goto(`${j.url}/#/money/bank/in`)
    await owen.page.locator('.ws-bank-bring').waitFor({ timeout: 35_000 })
    await settle(owen.page, 300)

    await owen.page.locator('.ws-bank-bring button.ws-quiet').last().click()
    await settle(owen.page, 200)
    await owen.page.locator('.ws-bank-paste textarea').fill(csv)
    await owen.page.locator('.ws-bank-paste button[type="submit"]').click()
    await owen.page.locator('.ws-bank-look').waitFor({ timeout: 35_000 })
    await settle(owen.page, 300)

    // Pick Main Business Account if shown
    const accBtn = owen.page.locator('.ws-bank-look button').filter({ hasText: 'Main Business Account' }).first()
    if (await accBtn.isVisible().catch(() => false)) {
      await accBtn.click()
      await settle(owen.page, 150)
    }
    await owen.page.locator('.ws-bank-look button[type="submit"]').click()
    await settle(owen.page, 600)

    // 6. Owen reconciles the bank line in /#/bank/lines (1440px & 390px)
    setStep('6.reconcile-bank-line-1440-and-390')
    await owen.page.goto(`${j.url}/#/bank/lines`)
    await owen.page.locator('.ws-rec-line').first().waitFor({ timeout: 35_000 })
    await settle(owen.page, 400)
    await j.snap(owen.page, 'j4-bank-reconcile-before-1440', owen.errors)

    // Click Accept on the automatic suggestion (or Split/Choose if multiple)
    const acceptBtn = owen.page.locator('.ws-rec-line button').filter({ hasText: /Accept|Approve|Match|Confirm/i }).first()
    await acceptBtn.click()
    await settle(owen.page, 600)
    await j.snap(owen.page, 'j4-bank-reconcile-done-1440', owen.errors)

    // Re-open public invoice -> shows Paid badge
    await client.page.goto(publicBillUrl)
    await client.page.locator('.ws-o-signed').waitFor({ timeout: 35_000 })
    await settle(client.page, 300)
    assert.match(await client.page.locator('.ws-o-signed').innerText(), /Paid/i)

    await j.verifyPhone(owen, `money/${bill.id}`, 'Alder Media', 'j4-invoice-paid-390')
    await j.verifyPhone(owen, 'bank/lines', 'Matched', 'j4-bank-lines-390')

    // 7. Read back records from server and check exact money & reconciliation
    setStep('7.verify-server-records-and-money')
    const finalApi = await j.readApi(owen.context)
    const finalBill = finalApi.bill.find((b) => b.id === bill.id)
    assert.equal(finalBill?.state, 'paid', `expected bill state paid, got ${finalBill?.state}`)
    const payments = (finalApi.payment ?? []).filter((p) => p.bill === bill.id && p.dir === 'in')
    const paid = payments.reduce((s, p) => s + p.amount, 0)
    const net = finalBill.lines.reduce((s, l) => s + Math.round(l.price * l.count), 0)
    const tax = Math.round(net * 0.2)
    const invoiceTotal = net + tax
    const stillOwed = invoiceTotal - paid

    assert.equal(invoiceTotal, 216_000)
    assert.equal(paid, 216_000)
    assert.equal(stillOwed, 0)

    const entries = (finalApi.entry ?? []).filter((e) => e.cents === 216_000)
    assert.equal(entries.length, 1, 'imported bank entry missing')
    assert.ok(entries[0].did?.acts?.length > 0, 'bank entry was not matched/reconciled on server')

    j.assertNoErrors()

    return {
      invoiceTotal,
      paid,
      stillOwed,
      bankMatched: entries[0].did.acts.length,
      audits: j.audits,
    }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('agency-invoice-to-paid', run)
}
