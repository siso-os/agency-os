// Agency Journey 2: Project to approved work
// Create bespoke project deliverable -> agree price, 50% deposit & maker -> collect deposit ->
// upload proof v1 -> client requests changes on public /o/<key> -> upload proof v2 ->
// client approves on public /o/<key> -> collect final 50% balance -> hand over ->
// verify at 1440px and 390px -> read back server records & money.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isMain, runStandalone, settle, startAgencyJourney } from './agency-lib.mjs'

// Minimal valid 1x1 PNG buffers for proof uploads (v1 and v2)
const PNG_V1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const PNG_V2 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

export async function run(setStep = () => {}) {
  const j = await startAgencyJourney('project-to-approved')
  const assetDir = mkdtempSync(join(tmpdir(), 'bos-agency-proofs-'))
  const proof1 = join(assetDir, 'brand-kit-v1.png')
  const proof2 = join(assetDir, 'brand-kit-v2.png')
  writeFileSync(proof1, PNG_V1)
  writeFileSync(proof2, PNG_V2)

  try {
    // 1. Director Claire (1440px) creates a bespoke deliverable for Cedar Roasters
    setStep('1.create-deliverable-1440')
    const claire = await j.openAs('claire', 1440)
    await claire.page.goto(`${j.url}/#/bespoke/new`)
    await claire.page.locator('.ws-bsp-form').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    // Enter new customer name in PickBuyer (SearchPick portal)
    const buyerInput = claire.page.locator('.ws-bsp-form input').first()
    await buyerInput.fill('Cedar Roasters')
    await settle(claire.page, 300)
    await claire.page.getByRole('button', { name: /Add .*Cedar Roasters|Just .*Cedar Roasters/i }).filter({ visible: true }).first().click()
    await settle(claire.page, 250)

    await claire.page.getByRole('textbox', { name: 'What it is' }).fill('Brand identity kit')
    await claire.page.getByRole('textbox', { name: 'What they wish for' }).fill('Logo suite, warm colour palette, and typography guide for packaging.')
    await claire.page.getByRole('textbox', { name: 'Words that must be exactly right' }).fill('CEDAR')
    await claire.page.locator('.ws-bsp-form button[type="submit"]').click()
    await settle(claire.page, 600)

    const apiAfterNew = await j.readApi(claire.context)
    const piece = (apiAfterNew.commission ?? []).find((c) => c.who === 'Cedar Roasters')
    assert.ok(piece, 'bespoke commission was not saved on server')

    // 2. Claire agrees price £1,200.00 with 50% deposit (£600.00) and assigns Maya Patel
    setStep('2.agree-price-and-maker-1440')
    await claire.page.goto(`${j.url}/#/bespoke/${piece.id}`)
    await claire.page.locator('.ws-bsp-piece').waitFor({ timeout: 35_000 })
    await settle(claire.page, 300)

    const agreeForm = claire.page.locator('.ws-bsp-made form')
    await agreeForm.locator('input[inputmode="decimal"]').nth(0).fill('1200')
    await agreeForm.locator('input[inputmode="decimal"]').nth(1).fill('50')
    // Select maker Maya Patel via SearchSelect combobox if present
    const makerBtn = agreeForm.getByRole('combobox').last()
    if (await makerBtn.isVisible().catch(() => false)) {
      await makerBtn.click()
      await settle(claire.page, 250)
      const mayaOpt = claire.page.getByRole('option', { name: /Maya Patel/i }).filter({ visible: true }).first()
      if (await mayaOpt.isVisible().catch(() => false)) {
        await mayaOpt.click()
        await settle(claire.page, 200)
      }
    }
    await agreeForm.locator('button[type="submit"]').click()
    await settle(claire.page, 600)

    const apiAfterAgree = await j.readApi(claire.context)
    const agreedPiece = (apiAfterAgree.commission ?? []).find((c) => c.id === piece.id)
    assert.equal(agreedPiece?.state, 'agreed', `expected agreed state, got ${agreedPiece?.state}`)
    assert.ok(agreedPiece?.order, 'linked order was not created on agree')

    // 3. Claire takes 50% deposit (£600.00) via Take drawer right inside bespoke/piece
    setStep('3.take-deposit-1440')
    await claire.page.locator('.ws-bsp-piece').getByRole('button', { name: /600/i }).click()
    await claire.page.locator('.ws-ord-take').waitFor({ timeout: 25_000 })
    await settle(claire.page, 200)
    await claire.page.locator('.ws-ord-take fieldset button').filter({ hasText: /Transfer/i }).click()
    await settle(claire.page, 150)
    await claire.page.locator('.ws-ord-take button[type="submit"]').click()
    await settle(claire.page, 600)

    // 4. Designer Maya (1440px) starts work and uploads proof v1
    setStep('4.maker-start-and-upload-proof-v1-1440')
    const maya = await j.openAs('maya', 1440)
    await maya.page.goto(`${j.url}/#/bespoke/${piece.id}`)
    await maya.page.locator('.ws-bsp-piece').waitFor({ timeout: 35_000 })
    await settle(maya.page, 300)

    await maya.page.getByRole('button', { name: 'Begin', exact: true }).click()
    await settle(maya.page, 500)

    await maya.page.locator('.ws-bsp-piece input[type="file"]').setInputFiles(proof1)
    await settle(maya.page, 1000)
    await j.snap(maya.page, 'j2-proof-v1-uploaded-1440', maya.errors)

    const apiAfterV1 = await j.readApi(claire.context)
    assert.equal(apiAfterV1.commission.find((c) => c.id === piece.id)?.state, 'check', 'piece did not move to check after proof v1')

    // 5. Client opens public /o/<key> at 390px and 1440px, requests a revision
    setStep('5.client-request-changes-390-and-1440')
    const publicPieceUrl = `${j.url}/o/${agreedPiece.key}`
    const client = await j.openPublic(1440)
    await j.verifyPhone(client, publicPieceUrl, 'Brand identity kit', 'j2-client-proof-v1-390')

    await client.page.goto(publicPieceUrl)
    await client.page.locator('details.ws-o-change summary').waitFor({ timeout: 35_000 })
    await client.page.locator('details.ws-o-change summary').click()
    await settle(client.page, 200)
    await client.page.locator('details.ws-o-change textarea[name="why"]').fill('Use a warmer terracotta tone on the emblem.')
    await client.page.locator('details.ws-o-change button[type="submit"]').click()
    await settle(client.page, 700)
    await j.snap(client.page, 'j2-client-requested-changes-1440', client.errors)

    const apiAfterReject = await j.readApi(claire.context)
    const rejected = apiAfterReject.commission.find((c) => c.id === piece.id)
    assert.equal(rejected?.state, 'making', `expected piece back in making after change request, got ${rejected?.state}`)
    assert.equal(rejected?.tries?.[0]?.said?.yes, false)
    assert.match(rejected?.tries?.[0]?.said?.why ?? '', /terracotta/i)

    // 6. Designer Maya uploads proof v2
    setStep('6.maker-upload-proof-v2-1440')
    await maya.page.reload()
    await maya.page.locator('.ws-bsp-piece').waitFor({ timeout: 35_000 })
    await settle(maya.page, 300)
    await maya.page.locator('.ws-bsp-piece input[type="file"]').setInputFiles(proof2)
    await settle(maya.page, 1000)

    // 7. Client approves proof v2 on public /o/<key>
    setStep('7.client-approve-v2-1440')
    await client.page.goto(publicPieceUrl)
    await client.page.getByRole('button', { name: 'Yes, just like that' }).waitFor({ timeout: 35_000 })
    await client.page.getByRole('button', { name: 'Yes, just like that' }).click()
    await settle(client.page, 700)
    await j.snap(client.page, 'j2-client-approved-1440', client.errors)

    // 8. Claire collects remaining £600.00 balance and hands over deliverable
    setStep('8.collect-balance-and-handover-1440')
    await claire.page.goto(`${j.url}/#/bespoke/${piece.id}`)
    await claire.page.reload()
    await claire.page.locator('.ws-bsp-piece').waitFor({ timeout: 35_000 })
    await settle(claire.page, 400)

    await claire.page.getByRole('button', { name: /Take £600/i }).click()
    await claire.page.locator('.ws-ord-take').waitFor({ timeout: 25_000 })
    await settle(claire.page, 200)
    await claire.page.locator('.ws-ord-take fieldset button').filter({ hasText: /Transfer/i }).click()
    await settle(claire.page, 150)
    await claire.page.locator('.ws-ord-take button[type="submit"]').click()
    // The same sum from the same client on the same day: the app asks whether it is the deposit written down twice.
    await claire.page.getByRole('button', { name: 'It is another one' }).waitFor()
    const asked = j.allErrors.indexOf('http 409 /api/changes')
    assert.ok(asked >= 0, 'the server did not stop the same payment twice')
    j.allErrors.splice(asked, 1)
    await claire.page.getByRole('button', { name: 'It is another one' }).click()
    await settle(claire.page, 600)

    await claire.page.getByRole('button', { name: 'Hand it over', exact: true }).click()
    await settle(claire.page, 600)
    await j.snap(claire.page, 'j2-handover-complete-1440', claire.errors)

    // Verify completed deliverable at 390px
    setStep('9.verify-390-and-server-money')
    await j.verifyPhone(claire, `bespoke/${piece.id}`, 'Brand identity kit', 'j2-bespoke-done-390')

    const finalApi = await j.readApi(claire.context)
    const finalPiece = finalApi.commission.find((c) => c.id === piece.id)
    const finalOrder = finalApi.order.find((o) => o.id === agreedPiece.order)
    const payments = (finalApi.payment ?? []).filter((p) => p.order === agreedPiece.order && p.dir === 'in')
    const orderTotal = finalOrder.lines.reduce((s, l) => s + Math.round(l.price * l.count), 0)
    const totalPaid = payments.reduce((s, p) => s + p.amount, 0)
    const stillOwed = orderTotal - totalPaid

    assert.equal(finalPiece?.state, 'over', `expected piece state over, got ${finalPiece?.state}`)
    assert.equal(finalPiece?.tries?.length, 2, `expected 2 proof rounds, got ${finalPiece?.tries?.length}`)
    assert.equal(finalPiece?.tries?.[1]?.said?.yes, true, 'final proof approval missing')
    assert.equal(finalOrder?.state, 'over', `expected order state over, got ${finalOrder?.state}`)
    assert.equal(orderTotal, 120_000)
    assert.equal(totalPaid, 120_000)
    assert.equal(stillOwed, 0)

    j.assertNoErrors()

    return {
      proofRounds: finalPiece.tries.length,
      invoiceTotal: orderTotal,
      paid: totalPaid,
      stillOwed,
      audits: j.audits,
    }
  } finally {
    rmSync(assetDir, { recursive: true, force: true })
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('agency-project-to-approved', run)
}
