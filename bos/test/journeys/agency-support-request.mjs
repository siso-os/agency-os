// Agency Journey 6: Support request
// Client submits support question via public /h/ help form -> arrives in Inbox ->
// staff escalates thread into timed SLA Flow case (via new Inbox->Flow ThreadCase join) ->
// completes SLA steps in Flow -> returns to Inbox, inserts Help Center KB suggestion, replies & resolves ->
// sends CSAT link from Customers/How -> client rates 5/5 on public /o/<key> ->
// verify at 1440px and 390px and read back server state (thread, linked case, CSAT score).
import assert from 'node:assert/strict'
import { isMain, runStandalone, settle, startAgencyJourney } from './agency-lib.mjs'

export async function run(setStep = () => {}) {
  const j = await startAgencyJourney('support-request')
  try {
    // 1. Client opens public /h/ Help Center (390px & 1440px) and submits a support request
    setStep('1.client-submit-help-form-390-and-1440')
    const client = await j.openPublic(1440)
    await j.verifyPhone(client, `${j.url}/h/`, 'How retainer billing and revisions work', 'j6-help-center-390')

    await client.page.goto(`${j.url}/h/`)
    await client.page.locator('form[action*="/h/write"]').waitFor({ timeout: 35_000 })
    await settle(client.page, 300)
    await j.snap(client.page, 'j6-help-center-1440', client.errors)

    const helpForm = client.page.locator('form[action*="/h/write"]')
    await helpForm.locator('input[name="name"]').fill('Samira Ali')
    await helpForm.locator('input[name="reach"]').fill('samira@pinecone.test')
    await helpForm.locator('textarea[name="words"]').fill('Question about retainer billing and revisions on our latest invoice.')
    await helpForm.locator('button.h-go').click()
    await settle(client.page, 600)

    // 2. Finance & Ops manager Owen opens Inbox -> finds Samira Ali's thread -> escalates to Client Support SLA Flow case
    setStep('2.inbox-triage-and-open-flow-case-1440')
    const owen = await j.openAs('owen', 1440)
    const apiAfterHelp = await j.readApi(owen.context)
    const thread = (apiAfterHelp.thread ?? []).find((t) => t.who?.name === 'Samira Ali')
    assert.ok(thread, 'help form submission did not create Inbox thread on server')

    await owen.page.goto(`${j.url}/#/inbox/${thread.id}`)
    await owen.page.locator('.ws-inbox-talk').waitFor({ timeout: 35_000 })
    await owen.page.locator('.ws-assist').getByRole('button', { name: 'Draft reply' }).waitFor({ timeout: 35_000 })
    await settle(owen.page, 300)
    await j.snap(owen.page, 'j6-inbox-thread-with-kb-hint-1440', owen.errors)

    // Click our new "Open a case" button in the Inbox header -> pick Client Support SLA
    await owen.page.getByRole('button', { name: 'Open a case' }).click()
    await settle(owen.page, 200)
    await owen.page.getByText('Client Support SLA').filter({ visible: true }).first().click()
    await owen.page.waitForURL(/#\/flow\/[^/]+$/)
    await owen.page.locator('.fl-steps').waitFor({ timeout: 35_000 })
    await settle(owen.page, 400)
    await j.snap(owen.page, 'j6-flow-sla-case-1440', owen.errors)

    // Verify Flow case links back to Samira Ali's Inbox thread
    assert.ok((await owen.page.locator('.fl-head').innerText()).includes('Samira Ali'), 'Flow case header missing link to Samira Ali')

    // 3. Owen completes Step 1 (Triage with P1 Urgent + summary) and Step 2 (Confirm fix)
    setStep('3.complete-flow-sla-steps-1440')
    const openStep1 = owen.page.locator('.fl-open')
    await openStep1.getByText('P1 Urgent').filter({ visible: true }).first().click()
    await openStep1.locator('input[type="text"], textarea').first().fill('Verified retainer hours and overage breakdown.')
    await settle(owen.page, 200)
    await openStep1.getByRole('button', { name: /Finish/i }).click()
    await settle(owen.page, 500)

    const openStep2 = owen.page.locator('.fl-open')
    await openStep2.locator('input[type="checkbox"], button[role="checkbox"]').first().click()
    await settle(owen.page, 200)
    await openStep2.getByRole('button', { name: /Finish/i }).click()
    await settle(owen.page, 500)
    await j.snap(owen.page, 'j6-flow-case-resolved-1440', owen.errors)

    // 4. Owen navigates back to the Inbox thread, drafts a KB-grounded reply, inserts it, sends, and marks Done
    setStep('4.reply-with-kb-and-resolve-thread-1440-and-390')
    await owen.page.locator('.fl-head a[href*="#/inbox/"]').click()
    await owen.page.locator('.ws-inbox-talk').waitFor({ timeout: 35_000 })
    await owen.page.locator('.ws-assist').getByRole('button', { name: 'Draft reply' }).click()
    await owen.page.locator('.ws-draft-card').waitFor({ timeout: 25_000 })
    const draftSources = await owen.page.locator('.ws-draft-sources').innerText()
    assert.ok(draftSources.includes('How retainer billing and revisions work'), `expected Help Center KB source in draft, got: ${draftSources}`)
    await settle(owen.page, 200)

    await owen.page.locator('.ws-draft-card').getByRole('button', { name: 'Use draft' }).click()
    await settle(owen.page, 200)
    await owen.page.locator('#ws-answer').press('Enter')
    await settle(owen.page, 500)

    // Sending advances out of the queue when nobody else waits; reopen the thread to mark Done.
    if (!owen.page.url().includes(`#/inbox/${thread.id}`)) {
      await owen.page.goto(`${j.url}/#/inbox/${thread.id}`)
      await owen.page.locator('.ws-inbox-talk').waitFor({ timeout: 35_000 })
      await settle(owen.page, 300)
    }

    // Mark conversation Done
    await owen.page.getByRole('button', { name: 'Done' }).click()
    await settle(owen.page, 500)

    await j.verifyPhone(owen, `inbox/${thread.id}`, 'Samira Ali', 'j6-inbox-resolved-390')

    // 5. Director Claire opens Customers -> How was it -> sends CSAT survey for Samira Ali's closed case
    setStep('5.send-csat-survey-1440')
    const claire = await j.openAs('claire', 1440)
    await claire.page.goto(`${j.url}/#/customers/how`)
    await claire.page.locator('.ws-cust-part').waitFor({ timeout: 35_000 })
    await settle(claire.page, 400)
    await j.snap(claire.page, 'j6-customers-how-due-1440', claire.errors)

    const askRow = claire.page.locator('.ws-cust-rows li').filter({ hasText: 'Samira Ali' }).first()
    await askRow.getByRole('button', { name: 'Send' }).click()
    await settle(claire.page, 600)

    const apiAfterAsk = await j.readApi(claire.context)
    const askedThread = apiAfterAsk.thread.find((t) => t.id === thread.id)
    assert.ok(askedThread?.asked?.key, 'CSAT survey link key not created on closed thread')
    const csatUrl = `${j.url}/o/${askedThread.asked.key}`

    // 6. Client opens public CSAT page at 390px and 1440px, submits 5/5 rating + comment
    setStep('6.client-submit-csat-390-and-1440')
    await j.verifyPhone(client, csatUrl, 'How is it?', 'j6-csat-390')
    await client.page.goto(csatUrl)
    await client.page.locator('form.ws-o-asks').waitFor({ timeout: 35_000 })
    await client.page.locator('input[name="score"][value="5"]').check()
    await client.page.locator('textarea[name="words"]').fill('Fast, clear help on our retainer billing question!')
    await client.page.locator('form.ws-o-asks button[type="submit"]').click()
    await client.page.getByText('Thank you.').waitFor({ timeout: 35_000 })
    await settle(client.page, 400)
    await j.snap(client.page, 'j6-csat-submitted-1440', client.errors)

    // 7. Verify all records back from server
    setStep('7.verify-server-records')
    const finalApi = await j.readApi(claire.context)
    const finalThread = finalApi.thread.find((t) => t.id === thread.id)
    const finalCase = (finalApi.case ?? []).find((c) => c.on?.of === 'thread' && c.on?.id === thread.id)
    assert.equal(finalThread?.state, 'done', `expected thread done, got ${finalThread?.state}`)
    assert.ok(finalCase, 'linked SLA Flow case missing on server')
    assert.equal(finalCase.trail.filter((d) => d.did === 'done').length, 2, 'expected both SLA steps completed')
    assert.equal(finalThread?.asked?.score, 5, `expected CSAT score 5, got ${finalThread?.asked?.score}`)
    assert.match(finalThread?.asked?.words ?? '', /Fast, clear help/)

    j.assertNoErrors()

    return {
      flowStepsDone: finalCase.trail.filter((d) => d.did === 'done').length,
      csatScore: finalThread.asked.score,
      audits: j.audits,
    }
  } finally {
    await j.close()
  }
}

if (isMain(import.meta.url)) {
  await runStandalone('agency-support-request', run)
}
