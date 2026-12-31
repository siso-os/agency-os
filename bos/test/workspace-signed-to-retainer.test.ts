// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos/ui'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { same } from '../workspace/src/base/merge.ts'
import { isOwner } from '../workspace/src/base/line.ts'
import { newId, type Order } from '../workspace/src/base/model.ts'
import { agree, open as openPiece } from '../workspace/src/bespoke/piece.ts'
import { answerStep, beginFor, roundAt, roundsNow } from '../workspace/src/checks/rounds.ts'
import { addBuyer } from '../workspace/src/customers/who.ts'
import { writes as billWrites } from '../workspace/src/money/server.ts'
import { newOrder } from '../workspace/src/order-rules/new.ts'
import { send, signLetter } from '../workspace/src/print/letters.ts'
import { goRound } from '../workspace/src/repeats/acts.ts'
import { writes as repeatWrites } from '../workspace/src/repeats/server.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { sendMonth, wrongDeal } from '../workspace/src/retainer/acts.ts'
import {
  dealIdFor, mayUndoFromSigned, onboardingOf, readyFromSigned, repeatIdFor,
  startedFor, startFromSigned, undoFromSigned,
} from '../workspace/src/retainer/from-signed.ts'
import { FromSigned } from '../workspace/src/retainer/from-signed.tsx'
import { agencyOps } from '../workspace/src/sample/agency-ops.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'

const NOW = Date.UTC(2026, 11, 28, 10, 0)
const DAY = '2026-12-28'

function makeBox(currency = 'GBP') {
  return new Box(memorySource(), agencyOps({ currency, zone: 'UTC', lang: 'en' }))
}

function makeOrder(box: Box, { who, row, cents, title = 'Monthly support' }: { who: string; row?: string; cents: number; title?: string }): Order {
  const order = newOrder(box, {
    who, ...(row ? { row } : {}), currency: box.one('house', 'house')!.currency, state: 'confirmed',
    lines: [{ id: newId(), words: title, count: 1, price: cents, tax: '0' }],
    by: box.me, at: NOW, steps: [{ id: newId(), to: 'confirmed', by: box.me, at: NOW }],
  })
  return box.put('order', order)
}

it('turns a signed outside quote into a retainer, repeating bill and first bill in one step, once, and passes server checks', () => {
  const box = makeBox('GBP')
  const client = addBuyer(box, { name: 'Harbour Studio', email: 'studio@example.test' })!
  const order = makeOrder(box, { who: 'Harbour Studio', row: client.id, cents: 250000, title: 'Design retainer' })
  const letter = send(box, { of: 'order', id: order.id, kind: 'quote', who: 'Harbour Studio', email: 'studio@example.test', row: client.id, sign: true }, NOW)
  if (typeof letter === 'string') throw new Error(`send failed: ${letter}`)

  // Unsigned quote is refused and not listed as ready.
  expect(startFromSigned(box, { of: 'letter', id: letter.id }, { now: NOW })).toBe('unsigned')
  expect(readyFromSigned(box)).toEqual([])

  // Customer signs the quote on /o/<key>/sign.
  const signed = signLetter(box, letter, { name: 'Alex Morgan', from: '203.0.113.10' }, NOW + 60_000)!
  expect(signed.signed?.name).toBe('Alex Morgan')
  expect(readyFromSigned(box).map(one => one.orderId)).toEqual([order.id])

  const steps: string[][] = []
  box.heed(step => steps.push(step.map(change => change.of)))
  const out = startFromSigned(box, { of: 'letter', id: signed.id }, { now: NOW + 120_000, unit: 'hours', many: 1200 })
  if (typeof out === 'string') throw new Error(`startFromSigned failed: ${out}`)
  expect(out.already).toBe(false)
  expect(out.deal.id).toBe(dealIdFor(order.id))
  expect(out.deal.terms[0]).toMatchObject({ from: DAY, unit: 'hours', many: 1200, cents: 250000 })
  expect(out.repeat.id).toBe(repeatIdFor(order.id))
  expect(out.repeat.every).toBe('month')
  expect(out.repeat.from).toBe(DAY)
  expect(out.repeat.next).toBe('2027-01-28')
  expect(out.bill).toMatchObject({ id: `${out.repeat.id}.${DAY}`, repeat: out.repeat.id, state: 'draft', currency: 'GBP', who: 'Harbour Studio' })
  expect(out.bill!.lines[0]!.price).toBe(250000)
  expect(out.bill!.order).toBe(order.id)
  const list = box.one('list', 'onboarding')!
  const round = box.one('round', `onboarding.from-${order.id}`)
  expect(round).toEqual({
    id: `onboarding.from-${order.id}`, list: list.id, day: DAY, at: NOW + 120_000,
    steps: list.steps, answers: {}, on: { of: 'row', id: client.id },
  })
  expect(steps).toEqual([expect.arrayContaining(['deal', 'repeat', 'bill', 'round'])])
  expect(roundsNow(box, NOW + 86_400_000)).toEqual([{ list, round }])
  expect(roundAt(box, list, `from-${order.id}`, box.me)).toEqual(round)

  // Server write validation accepts all three records.
  const me = box.one('person', box.me)!
  const emptyBefore = new Box(memorySource(), agencyOps({ currency: 'GBP', zone: 'UTC', lang: 'en' }))
  expect(wrongDeal(box, null, out.deal, me, NOW + 120_000)).toBeUndefined()
  expect(wrongDeal(box, out.deal, { ...out.deal, onboarding: undefined }, me, NOW + 120_000)).toBe('fixed')
  expect(repeatWrites.repeat({ me, was: null, now: out.repeat, here: emptyBefore, same, isOwner } as never)).toBe(true)
  expect(billWrites.bill({ me, was: null, now: out.bill!, here: emptyBefore, same, isOwner } as never)).toBe(true)

  // Running twice happens once — no duplicate retainer, repeat or bill.
  const again = startFromSigned(box, { of: 'letter', id: signed.id }, { now: NOW + 180_000 })
  if (typeof again === 'string') throw new Error(`second start failed: ${again}`)
  expect(again.already).toBe(true)
  expect(again.deal.id).toBe(out.deal.id)
  expect(steps).toHaveLength(1)
  expect(box.all('round')).toEqual([round])
  expect(box.all('deal')).toHaveLength(1)
  expect(box.all('repeat')).toHaveLength(1)
  expect(box.all('bill')).toHaveLength(1)
  expect(readyFromSigned(box)).toEqual([])

  // Running goRound on the same day does not double-bill the first period.
  expect(goRound(box, { now: NOW + 180_000, mails: false })).toBe(0)
  expect(box.all('bill')).toHaveLength(1)
  const month = sendMonth(box, out.deal.id, '2026-12', { words: { base: 'Base', extra: 'Extra' } }, NOW + 240_000)
  expect(typeof month).toBe('object')
  expect(box.all('bill')).toHaveLength(1)
  expect(goRound(box, { now: Date.UTC(2027, 0, 28, 10), mails: false })).toBe(1)
  expect(box.all('bill')).toHaveLength(2)
})

it('works from an agreed bespoke piece, deduplicates across bespoke + signed letter, and auto-creates a missing client row', () => {
  const box = makeBox('USD')
  const piece = openPiece(box, { who: 'Northwind Craft', email: 'hello@northwind.test', title: 'Monthly content pack', words: 'Twelve clips a month' })
  if (typeof piece === 'string') throw new Error(`open failed: ${piece}`)

  // Still in 'asked' state -> refused.
  expect(startFromSigned(box, { of: 'commission', id: piece.id }, { now: NOW })).toBe('state')

  // Agree price on the bespoke piece (creates order).
  expect(agree(box, piece.id, { cents: 180000, first: 50 })).toBeUndefined()
  const agreed = box.one('commission', piece.id)!
  expect(agreed.order).toBeTruthy()

  // Also sign an outside quote letter on that same order.
  const letter = send(box, { of: 'order', id: agreed.order!, kind: 'quote', who: 'Northwind Craft', sign: true }, NOW)
  if (typeof letter === 'string') throw new Error(`send failed: ${letter}`)
  const signed = signLetter(box, letter, { name: 'Sam Rivera', from: '198.51.100.5' }, NOW + 10_000)!

  // Start from bespoke commission -> creates customer row, retainer, repeat and first bill.
  const out = startFromSigned(box, { of: 'commission', id: piece.id }, { now: NOW + 20_000 })
  if (typeof out === 'string') throw new Error(`start failed: ${out}`)
  expect(out.already).toBe(false)
  expect(box.one('row', out.deal.row!)).toBeTruthy()
  expect(out.deal.terms[0]!.cents).toBe(180000)
  expect(out.bill!.currency).toBe('USD')
  expect(box.all('round')).toMatchObject([{
    id: `onboarding.from-${agreed.order}`, on: { of: 'row', id: out.deal.row },
  }])

  // Starting again via the signed outside letter for the same order returns the same records.
  const viaLetter = startFromSigned(box, { of: 'letter', id: signed.id }, { now: NOW + 30_000 })
  if (typeof viaLetter === 'string') throw new Error(`letter start failed: ${viaLetter}`)
  expect(viaLetter.already).toBe(true)
  expect(viaLetter.deal.id).toBe(out.deal.id)
  expect(box.all('round')).toHaveLength(1)
  expect(box.all('deal')).toHaveLength(1)
  expect(box.all('repeat')).toHaveLength(1)
  expect(box.all('bill')).toHaveLength(1)
})

it('provides a safe way back before the first bill is sent, and blocks undo once billed or settled', () => {
  const box = makeBox('GBP')
  const client = addBuyer(box, { name: 'Larkfield Co' })!
  const order = makeOrder(box, { who: 'Larkfield Co', row: client.id, cents: 150000 })
  const letter = send(box, { of: 'order', id: order.id, kind: 'quote', who: 'Larkfield Co', row: client.id, sign: true }, NOW)
  if (typeof letter === 'string') throw new Error(`send failed: ${letter}`)
  const signed = signLetter(box, letter, { name: 'Jordan Lee', from: '203.0.113.20' }, NOW + 5_000)!

  const out = startFromSigned(box, { of: 'letter', id: signed.id }, { now: NOW + 10_000 })
  if (typeof out === 'string') throw new Error(`start failed: ${out}`)
  expect(mayUndoFromSigned(box, { of: 'letter', id: signed.id }, NOW + 20_000)).toBeUndefined()

  // Server rules also allow deleting all three records before any activity.
  const me = box.one('person', box.me)!
  expect(wrongDeal(box, out.deal, null, me, NOW + 20_000)).toBeUndefined()
  expect(repeatWrites.repeat({ me, was: out.repeat, now: null, here: box, same, isOwner } as never)).toBe(true)
  expect(billWrites.bill({ me, was: out.bill!, now: null, here: box, same, isOwner } as never)).toBe(true)

  const steps: string[][] = []
  box.heed(step => steps.push(step.map(change => change.of)))
  expect(undoFromSigned(box, { of: 'letter', id: signed.id }, NOW + 20_000)).toBeUndefined()
  expect(steps).toEqual([expect.arrayContaining(['bill', 'repeat', 'deal', 'round'])])
  expect(box.all('round')).toEqual([])
  expect(box.one('list', 'onboarding')).toBeDefined()
  expect(startedFor(box, { of: 'letter', id: signed.id })).toBeUndefined()
  expect(box.all('deal')).toHaveLength(0)
  expect(box.all('repeat')).toHaveLength(0)
  expect(box.all('bill')).toHaveLength(0)
  expect(readyFromSigned(box).map(one => one.orderId)).toEqual([order.id])

  // Start again, then send the first bill -> undo must now refuse with 'billed'.
  const again = startFromSigned(box, { of: 'letter', id: signed.id }, { now: NOW + 30_000 })
  if (typeof again === 'string') throw new Error(`restart failed: ${again}`)
  box.patch('bill', again.bill!.id, { state: 'sent' })
  expect(undoFromSigned(box, { of: 'letter', id: signed.id }, NOW + 40_000)).toBe('billed')
  expect(box.all('round')).toHaveLength(1)
  expect(box.all('deal')).toHaveLength(1)
  expect(box.all('repeat')).toHaveLength(1)
  expect(box.all('bill')).toHaveLength(1)
})

function signedQuote(box: Box) {
  const order = makeOrder(box, { who: 'Example', cents: 12000 })
  const paper = send(box, { of: 'order', id: order.id, kind: 'quote', who: order.who, sign: true }, NOW)
  if (typeof paper === 'string') throw Error(paper)
  signLetter(box, paper, { name: 'Signer', from: '192.0.2.1' }, NOW + 1)
  return { source: { of: 'letter', id: paper.id } as const, order }
}

it('keeps answers, custom steps and manually started rounds through undo and restart', () => {
  const box = makeBox(), { source } = signedQuote(box)
  const steps = [{ id: 'brief', ask: 'tick' as const, words: 'Check the brief' }]
  box.patch('list', 'onboarding', { steps })
  const out = startFromSigned(box, source, { now: NOW + 2 })
  if (typeof out === 'string') throw Error(out)
  const round = box.one('round', out.deal.onboarding)!
  expect(round.steps).toEqual(steps)
  answerStep(box, round, 'brief', true, 'Reviewed')
  const another = beginFor(box, box.one('list', 'onboarding')!, round.on)
  const edited = box.one('round', round.id)!
  expect(edited.answers.brief?.note).toBe('Reviewed')
  expect(undoFromSigned(box, source, NOW + 3)).toBeUndefined()
  expect(box.all('round')).toEqual([edited, another])
  expect(box.one('row', out.deal.row)).toBeDefined()
  expect(startFromSigned(box, source, { now: NOW + 4 })).toMatchObject({ already: false })
  expect(undoFromSigned(box, source, NOW + 5)).toBeUndefined()
  expect(box.all('round')).toEqual([edited, another])
})

it('keeps even a step edit without answers or an updated timestamp', () => {
  const box = makeBox(), { source } = signedQuote(box)
  const out = startFromSigned(box, source, { now: NOW + 2 })
  if (typeof out === 'string') throw Error(out)
  const round = box.one('round', out.deal.onboarding)!
  box.patch('round', round.id, { steps: round.steps.slice(1) })
  expect(undoFromSigned(box, source, NOW + 3)).toBeUndefined()
  expect(box.one('round', round.id)?.steps).toEqual(round.steps.slice(1))
})

it('refuses a conflicting client link before writing and never takes ownership of a pre-existing round', () => {
  const box = makeBox(), { source, order } = signedQuote(box)
  const list = box.one('list', 'onboarding')!, id = `onboarding.from-${order.id}`
  const other = addBuyer(box, { name: 'Other' })!
  const round = beginFor(box, list, { of: 'row', id: other.id }, id)
  const before = box.changes.length
  expect(startFromSigned(box, source, { now: NOW + 2 })).toBe('state')
  expect(box.changes).toHaveLength(before)
  expect(box.one('round', id)).toEqual(round)
  const kept = box.put('round', { ...round, day: DAY, at: NOW + 2, on: { of: 'row', id: dealIdFor(order.id) } })
  expect(startFromSigned(box, source, { now: NOW + 2 })).toMatchObject({ already: false })
  expect(undoFromSigned(box, source, NOW + 3)).toBeUndefined()
  expect(box.one('round', id)).toEqual(kept)
})

it.each(['off', 'missing', 'archived', 'private', 'empty'])('keeps billing available when onboarding is %s', state => {
  const box = makeBox(), { source } = signedQuote(box)
  if (state === 'off') box.patch('house', 'house', { places: ['retainer'] })
  if (state === 'missing') box.drop('list', 'onboarding')
  if (state === 'archived') box.patch('list', 'onboarding', { bin: NOW })
  if (state === 'private') box.patch('list', 'onboarding', { only: [] })
  if (state === 'empty') box.patch('list', 'onboarding', { steps: [] })
  expect(startFromSigned(box, source, { now: NOW + 2 })).toMatchObject({ already: false })
  box.whole = true
  expect(box.all('round')).toEqual([])
  expect(undoFromSigned(box, source, NOW + 3)).toBeUndefined()
})

it('rolls back every part of a refused onboarding save, including the new customer', async () => {
  const box = makeBox(), { source } = signedQuote(box)
  await box.settled()
  const rows = box.all('row'), tables = box.all('table')
  box.maySave = step => step.some(change => change.of === 'round') ? 'Access removed' : null
  startFromSigned(box, source, { now: NOW + 2 })
  expect(await box.settled()).toEqual({ state: 'refused', why: 'Access removed' })
  expect(box.all('row')).toEqual(rows)
  expect(box.all('table')).toEqual(tables)
  for (const kind of ['deal', 'repeat', 'bill', 'round'] as const) expect(box.all(kind)).toEqual([])
})

it('refuses guests and agents from starting a retainer from a signed price', () => {
  const box = makeBox('GBP')
  const client = addBuyer(box, { name: 'Copper Table' })!
  const order = makeOrder(box, { who: 'Copper Table', row: client.id, cents: 90000 })
  const letter = send(box, { of: 'order', id: order.id, kind: 'quote', who: 'Copper Table', row: client.id, sign: true }, NOW)
  if (typeof letter === 'string') throw new Error(`send failed: ${letter}`)
  const signed = signLetter(box, letter, { name: 'Pat Chen', from: '203.0.113.30' }, NOW + 5_000)!

  box.put('person', { id: 'guest-1', name: 'Visitor', role: 'Client', team: '', email: '', access: 'guest', presence: 'here' })
  box.me = 'guest-1'
  expect(startFromSigned(box, { of: 'letter', id: signed.id }, { now: NOW + 10_000 })).toBe('lead')
  expect(box.all('deal')).toHaveLength(0)
})

it('refuses to attach a new retainer and onboarding round to a binned customer row', () => {
  const box = makeBox('GBP')
  const client = addBuyer(box, { name: 'Archived Studio' })!
  const order = makeOrder(box, { who: 'Archived Studio', row: client.id, cents: 150000 })
  const letter = send(box, { of: 'order', id: order.id, kind: 'quote', who: 'Archived Studio', row: client.id, sign: true }, NOW)
  if (typeof letter === 'string') throw new Error(`send failed: ${letter}`)
  const signed = signLetter(box, letter, { name: 'Sam Lee', from: '203.0.113.40' }, NOW + 5_000)!
  box.patch('row', client.id, { bin: NOW + 6_000 })

  expect(startFromSigned(box, { of: 'letter', id: signed.id }, { now: NOW + 10_000 })).toBe('who')
  expect(box.all('deal')).toHaveLength(0)
  expect(box.all('repeat')).toHaveLength(0)
  expect(box.all('bill')).toHaveLength(0)
  expect(box.all('round')).toHaveLength(0)
})

it('keeps each tax rate and refuses to use a price changed after signature', () => {
  const box = makeBox()
  const order = makeOrder(box, { who: 'Example', cents: 100 })
  const lines = [...order.lines, { ...order.lines[0]!, id: newId(), tax: '20' }]
  box.patch('order', order.id, { lines })
  const paper = send(box, { of: 'order', id: order.id, kind: 'quote', who: order.who, sign: true }, NOW)
  if (typeof paper === 'string') throw Error(paper)
  signLetter(box, paper, { name: 'Signer', from: '192.0.2.1' }, NOW + 1)
  const source = { of: 'letter', id: paper.id } as const
  box.patch('order', order.id, { lines: order.lines })
  expect(startFromSigned(box, source)).toBe('price')
  expect(box.all('bill')).toHaveLength(0)
  box.patch('order', order.id, { lines })
  const result = startFromSigned(box, source, { now: NOW + 2 })
  if (typeof result === 'string') throw Error(result)
  expect(billSum(result.bill!).all).toBe(220)
  expect(billSum(result.repeat).all).toBe(220)
  expect(undoFromSigned(box, source, NOW + 3)).toBeUndefined()
  expect(startFromSigned(box, source, { now: NOW + 4 })).toMatchObject({ already: false })
  expect(box.all('row')).toHaveLength(1)
  box.drop('repeat', result.repeat.id)
  expect(startFromSigned(box, source)).toBe('state')
  expect(box.all('bill')).toHaveLength(1)
})

it('starts the checklist in the made-up agency too, and says where it is', () => {
  const box = new Box(memorySource(), agency({ lang: 'en' })), ready = readyFromSigned(box)
  expect(ready.length).toBeGreaterThan(0)
  for (const one of ready) {
    expect(startedFor(box, one.source)).toBeUndefined()
    const out = startFromSigned(box, one.source)
    if (typeof out === 'string') throw new Error(`startFromSigned failed: ${out}`)
    const at = onboardingOf(box, out.deal)!
    expect(at).toEqual({ list: 'onboarding', key: out.deal.id })
    expect(box.one('round', `${at.list}.${at.key}`)).toMatchObject({ list: 'onboarding', answers: {}, on: { of: 'row', id: out.deal.row } })
    // Where a deposit has already come in for the quote, it stays.
    const paid = box.all('payment').some((payment) => payment.order === one.orderId)
    expect(undoFromSigned(box, one.source)).toBe(paid ? 'billed' : undefined)
    expect(onboardingOf(box, out.deal)).toEqual(paid ? at : undefined)
  }
})

it.each([
  ['vi', 'Tạo gói tháng và hoá đơn', ['Đã thiết lập gói tháng và hoá đơn', 'Hoá đơn định kỳ', 'Hoá đơn đầu tiên']],
  ['en', 'Start retainer & billing', ['Retainer and billing set up', 'Repeating bill', 'First bill']],
] as const)('offers the step in %s, and says what it made', async (lang, before, after) => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const box = new Box(memorySource(), agency({ lang })), { source } = readyFromSigned(box)[0]!, host = document.createElement('div'), root = createRoot(host)
  try {
    await act(async () => { root.render(createElement(BoxContext, { value: box }, createElement(ToastProvider, null, createElement(FromSigned, { source })))) })
    expect(host.textContent).toContain(before)
    await act(async () => { [...host.querySelectorAll('button')].find((one) => one.textContent === before)!.click() })
    for (const words of after) expect(host.textContent).toContain(words)
    expect(host.textContent).not.toMatch(/hóa đơn/i)
  } finally { await act(async () => root.unmount()) }
})
