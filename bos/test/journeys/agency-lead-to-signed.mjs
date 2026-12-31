// Agency Journey 1: Lead to signed proposal
// Add customer -> create quote/order -> send signable public /o/<key> link ->
// client signs online -> convert signed quote into Retainer + Repeating bill + first draft Invoice ->
// verify at 1440px and 390px -> read back records from server and check exact money figures.
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startAgencyJourney } from './agency-lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startAgencyJourney('lead-to-signed')
  try {
    // 1. Director Claire (1440px) adds a new agency client in Customers
    setStep('1.add-customer-1440')
    const claire = await j.openAs('claire', 1440)
    await claire.page.goto(`${j.url}/#/customers/add`)
    await claire.page.locator('.ws-cust-form').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    await claire.page.getByLabel('Name').fill('Harbour Works')
    await claire.page.getByLabel('Phone').fill('+44 20 7946 0199')
    await claire.page.getByLabel('Email').fill('ops@harbour-works.test')
    await claire.page.locator('.ws-cust-form button[type="submit"]').click()
    await settle(claire.page, 500)

    const apiAfterClient = await j.readApi(claire.context)
    const clientRow = (apiAfterClient.row ?? []).find((r) => r.table === 'clients' && r.values?.name === 'Harbour Works')
    assert.ok(clientRow, 'Harbour Works client row was not saved on server')

    // 2. Claire creates a blank order/quote for Harbour Works (£2,500.00 monthly design retainer)
    setStep('2.draft-quote-order-1440')
    await claire.page.goto(`${j.url}/#/orders`)
    await claire.page.locator('.ws-sale').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    // Open More menu -> Blank order
    await claire.page.locator('.ws-sale-dots button').first().click()
    await settle(claire.page, 200)
    await claire.page.getByRole('menuitem').filter({ visible: true }).first().click()
    await claire.page.waitForURL(/#\/orders\/[^/]+$/)
    await claire.page.locator('.ws-order').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    // Pick client Harbour Works
    await claire.page.locator('.ws-ord-who button.ws-quiet').first().click()
    await settle(claire.page, 200)
    await claire.page.getByText('Harbour Works').filter({ visible: true }).first().click()
    await settle(claire.page, 300)

    // Fill line item: description + price £2,500.00
    const lineRow = claire.page.locator('.ws-ord-lines tbody tr').first()
    const inputs = lineRow.locator('textarea, input')
    await inputs.nth(0).fill('Monthly brand & product retainer')
    await inputs.nth(0).blur()
    await settle(claire.page, 150)
    await inputs.nth(2).fill('2500')
    await inputs.nth(2).blur()
    await settle(claire.page, 400)

    // Confirm order so it is ready to quote & convert
    await claire.page.locator('.ws-head button').first().click()
    await settle(claire.page, 500)

    const apiAfterOrder = await j.readApi(claire.context)
    const order = (apiAfterOrder.order ?? []).find((o) => o.who === 'Harbour Works')
    assert.ok(order, 'order was not saved on server')
    assert.equal(order.state, 'confirmed', `expected confirmed order, got ${order.state}`)
    assert.equal(order.lines[0]?.price, 250_000, `expected 250000 pence, got ${order.lines[0]?.price}`)

    // 3. Claire sends a signable public quote link (/o/<key>) via Print
    setStep('3.send-signable-quote-link-1440')
    await claire.page.goto(`${j.url}/#/print/order/${order.id}/quote`)
    await claire.page.locator('.ws-print').waitFor({ timeout: 35_000 })
    await settle(claire.page, 400)

    await claire.page.getByRole('button', { name: 'Send as link' }).click()
    await settle(claire.page, 200)
    await claire.page.locator('#ws-print-email').fill('ops@harbour-works.test')
    const signBox = claire.page.locator('.ws-print-sign input[type="checkbox"]')
    if (!(await signBox.isChecked())) await signBox.check()
    await claire.page.getByRole('button', { name: 'Make the link' }).click()
    await settle(claire.page, 700)

    const apiAfterLetter = await j.readApi(claire.context)
    const letter = (apiAfterLetter.letter ?? []).find((l) => l.on?.of === 'order' && l.on?.id === order.id && l.sheet?.kind === 'quote')
    assert.ok(letter?.key, 'signable quote letter was not saved on server')
    const publicQuoteUrl = `${j.url}/o/${letter.key}`

    // 4. Client opens public /o/<key> at 390px first (verify phone readability), then signs at 1440px
    setStep('4.client-view-390-and-sign-1440')
    const client = await j.openPublic(1440)
    await j.verifyPhone(client, publicQuoteUrl, 'Harbour Works', 'j1-quote-public-390')

    await client.page.goto(publicQuoteUrl)
    await client.page.locator('#ws-o-sign').waitFor({ timeout: 35_000 })
    await settle(client.page, 300)
    await j.snap(client.page, 'j1-quote-public-1440', client.errors)

    await client.page.locator('#ws-o-sign input[name="name"]').fill('Alex Morgan')
    await client.page.locator('#ws-o-sign input[name="agree"]').check()
    await client.page.locator('#ws-o-sign button[type="submit"]').click()
    await client.page.getByText('Signed by Alex Morgan').waitFor({ timeout: 35_000 })
    await settle(client.page, 400)
    await j.snap(client.page, 'j1-quote-signed-1440', client.errors)

    // 5. Claire opens Retainer (1440px) -> sees signed quote card -> starts Retainer + Repeat + first draft Bill
    setStep('5.convert-signed-to-retainer-1440')
    await claire.page.goto(`${j.url}/#/retainer`)
    await claire.page.reload()
    await claire.page.locator('.ws-ret-signed').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)
    await j.snap(claire.page, 'j1-retainer-ready-signed-1440', claire.errors)

    // Choose 20 h / month tracking and click Start retainer & billing
    await claire.page.locator('.ws-ret-signed').getByText('20 h / month').click()
    await settle(claire.page, 150)
    await claire.page.locator('.ws-ret-signed').getByRole('button', { name: 'Start retainer & billing' }).click()
    await claire.page.locator('.ws-ret-list').getByText('Harbour Works').waitFor({ timeout: 35_000 })
    await settle(claire.page, 400)
    await j.snap(claire.page, 'j1-retainer-started-1440', claire.errors)

    // Open the created Harbour Works retainer page and confirm the FromSigned summary card with links
    await claire.page.locator('.ws-ret-list a').filter({ hasText: 'Harbour Works' }).first().click()
    await claire.page.getByText('Retainer and billing set up').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    // Verify main pages again at 390px phone width
    setStep('6.verify-main-steps-390')
    await j.verifyPhone(claire, 'retainer', 'Harbour Works', 'j1-retainer-list-390')

    // 7. Read back from server (/api/all + SQLite) and verify exact money figures
    setStep('7.verify-server-records-and-money')
    const finalApi = await j.readApi(claire.context)
    const finalDb = j.readDb()

    const savedLetter = (finalApi.letter ?? []).find((l) => l.id === letter.id)
    assert.equal(savedLetter?.signed?.name, 'Alex Morgan', 'letter signature missing on server')

    const deal = (finalApi.deal ?? []).find((d) => d.who === 'Harbour Works')
    assert.ok(deal, 'retainer deal missing on server')
    assert.equal(deal.terms[0]?.cents, 250_000, `expected retainer fee 250000, got ${deal.terms[0]?.cents}`)
    assert.equal(deal.terms[0]?.unit, 'hours')
    assert.equal(deal.terms[0]?.many, 1200)

    const repeat = (finalApi.repeat ?? []).find((r) => r.who === 'Harbour Works')
    assert.ok(repeat, 'repeating bill schedule missing on server')
    assert.equal(repeat.every, 'month')
    assert.equal(repeat.lines[0]?.price, 250_000)

    const bill = (finalApi.bill ?? []).find((b) => b.repeat === repeat.id)
    assert.ok(bill, 'first draft bill missing on server')
    assert.equal(bill.state, 'draft')
    const billTotal = bill.lines.reduce((s, l) => s + Math.round(l.price * l.count), 0)
    const billPaid = (finalApi.payment ?? []).filter((p) => p.bill === bill.id && p.dir === 'in').reduce((s, p) => s + p.amount, 0)
    const billOwed = billTotal - billPaid
    assert.equal(billTotal, 250_000, `expected invoice total 250000, got ${billTotal}`)
    assert.equal(billPaid, 0, `expected paid 0, got ${billPaid}`)
    assert.equal(billOwed, 250_000, `expected still owed 250000, got ${billOwed}`)

    // Confirm SQLite agrees with HTTP API
    assert.equal((finalDb.deal ?? []).length, 1)
    assert.equal((finalDb.repeat ?? []).length, 1)
    assert.equal((finalDb.bill ?? []).length, 1)

    await j.verifyPhone(claire, `money/${bill.id}`, '£2,500.00', 'j1-first-bill-390')
    j.assertNoErrors()

    return {
      invoiceTotal: billTotal,
      paid: billPaid,
      stillOwed: billOwed,
      retainerHours: deal.terms[0].many / 60,
      audits: j.audits,
    }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('agency-lead-to-signed', run)
}
