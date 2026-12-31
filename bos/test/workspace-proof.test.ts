// Receipts, reasons, accounts and sums with an unknown part, without a page: what is asked for, what is refused, and what is said.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Bill, Deed, Held, Payee, Payment, Person } from '../workspace/src/base/model.ts'
import { takeBack, writeDown } from '../workspace/src/cash/acts.ts'
import { bookOf, sumsOf } from '../workspace/src/cash/book.ts'
import { inDays, months } from '../workspace/src/money/sums.ts'
import { notPaid } from '../workspace/src/money/undo.ts'
import { oursOf } from '../workspace/src/print/sheet.ts'
import { wrongProof } from '../workspace/src/proof/gate.ts'
import { add, billKnown, knownSays, readable } from '../workspace/src/proof/known.ts'
import { askedFrom, dropPaper, isSettled, keepPaper, papersOf, rowShown, settledOf, shownIn } from '../workspace/src/proof/papers.ts'
import { isNewTo, lookedAt, maySee, newSays, setAccount, unseen } from '../workspace/src/proof/payee.ts'
import { readText } from '../workspace/src/proof/read.ts'
import { addReason, dropReason, reasonSays, reasonsOf } from '../workspace/src/proof/reasons.ts'
import { WITHIN } from '../workspace/src/proof/twice.ts'
import { pay, turnBack } from '../workspace/src/order-rules/acts.ts'
import { provedOf } from '../workspace/src/sample/shop/proof.ts'

const base = { by: 'ann', at: 1 }, PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const bill = (id: string, cents: number, more: Partial<Bill> = {}): Bill => ({ ...base, id, way: 'out', number: id, who: 'Paint shop', row: 'paint', lines: [{ id: 'l', words: 'Paint', count: 1, price: cents }], tax: '0', currency: 'EUR', sent: inDays(-3), due: inDays(9), state: 'sent', ...more })
async function open(more: Partial<Held> = {}, me = 'ann') {
  const first = bare({ name: 'Team', currency: 'EUR', lang: 'en' }, { id: 'ann', name: 'Ann' }), held = { ...first, house: first.house!.map((one) => ({ ...one, payto: 'cash' as const })), person: [...first.person!, PERSON('zoe', { access: 'owner' }), PERSON('bob'), PERSON('bot', { agent: true })], ...more } as Held, box = new Box(memorySource(held), held)
  box.me = me; return box
}
const why = async (box: Box) => { const said = await box.settled(); return said.state === 'refused' ? said.why : said.state }
const photo = (name = 'slip.jpg', type = 'image/jpeg', text = 'x') => new File([text], name, { type })

describe('every cent has a paper', () => {
  it('a receipt stands on the bill, can be opened, and makes it settled; paid alone is not', async () => {
    const box = await open({ bill: [bill('B', 900, { state: 'paid', paid: inDays(0) })] }); expect(isSettled(settledOf(box, box.one('bill', 'B')!))).toBe(false); expect(settledOf(box, box.one('bill', 'B')!)).toMatchObject({ missing: 1, cents: 900 })
    const kept = (await keepPaper(box, { of: 'bill', id: 'B' }, photo(), true))!; expect(await why(box)).toBe('saved'); expect(papersOf(box, { of: 'bill', id: 'B' })).toMatchObject([{ id: kept.id, how: 'photo', by: 'ann' }]); expect(isSettled(settledOf(box, box.one('bill', 'B')!))).toBe(true); expect(await (await box.source.openFile!(kept.id))!.text()).toBe('x')
  })
  it('a payment can hold one too, and nothing else of it changes', async () => {
    const box = await open({ bill: [bill('I', 900, { way: 'in' })] }), one = pay(box, { bill: 'I', way: 'transfer', amount: 900 }) as Payment; expect(settledOf(box, box.one('bill', 'I')!)).toMatchObject({ paid: true, missing: 1, cents: 900 })
    await keepPaper(box, { of: 'payment', id: one.id }, photo('mail.eml', 'message/rfc822')); expect(await why(box)).toBe('saved'); expect(papersOf(box, { of: 'payment', id: one.id })[0]!.how).toBe('mail'); expect(isSettled(settledOf(box, box.one('bill', 'I')!))).toBe(true)
    box.patch('payment', one.id, { amount: 800 }); expect(await why(box)).toMatch(/Turn it back/)
  })
  it('only whoever put it in takes it off, and not a file that is still on something', async () => {
    const box = await open({ bill: [bill('B', 900, { state: 'paid', paid: inDays(0) })] }), kept = (await keepPaper(box, { of: 'bill', id: 'B' }, photo()))!; await box.settled()
    box.me = 'zoe'; dropPaper(box, { of: 'bill', id: 'B' }, kept.id); expect(await why(box)).toMatch(/Only whoever added it/); box.drop('file', kept.id); expect(await why(box)).toMatch(/receipt stays/); expect(papersOf(box, { of: 'bill', id: 'B' })).toHaveLength(1)
    box.me = 'ann'; dropPaper(box, { of: 'bill', id: 'B' }, kept.id); expect(await why(box)).toBe('saved'); expect(papersOf(box, { of: 'bill', id: 'B' })).toHaveLength(0)
  })
  it('the cash book says which rows have none, from the month of the first receipt on; a pair that was turned back needs none', async () => {
    const day = inDays(0), box = await open(), one = writeDown(box, { dir: 'out', cents: 500, where: 'cash', day, heap: 'Office', words: 'Paper' }) as Bill, two = writeDown(box, { dir: 'out', cents: 700, where: 'cash', day, heap: 'Office', words: 'Ink' }) as Bill
    takeBack(box, two.id, { reason: 'twice' }); expect(await why(box)).toBe('saved'); const shown = rowShown(shownIn(box)); expect(bookOf(box).rows.map((row) => [row.id === one.id, shown(row)])).toEqual(expect.arrayContaining([[true, 'missing'], [false, 'pair'], [false, 'pair']])); expect(askedFrom(box, day)).toBe(`${day.slice(0, 7)}-01`)
  })
  it('a receipt made of words says its sum, day and number; what is not sure is left out', () => {
    expect(readText('<table><tr><td>Subtotal</td><td>70.00</td></tr><tr><td>Total to pay</td><td>€ 84.50</td></tr></table>Invoice no: RE-2211<br>Date 2026-11-03', 'EUR')).toEqual({ cents: 8450, currency: 'EUR', day: '2026-11-03', number: 'RE-2211' })
    expect(readText('Tổng cộng: 1.250.000 đ\nNgày 03/11/2026', 'VND')).toMatchObject({ cents: 1250000, currency: 'VND' }); expect(readText('Hello there', 'EUR')).toEqual({}); expect(readText('Date 03/04/2026', 'EUR').day).toBeUndefined()
  })
})
describe('a correction says why', () => {
  it('its reason has the name of whoever asked for it, only where the request that gets the yes holds that very reason', async () => {
    const paid = bill('B', 400, { state: 'paid', paid: inDays(-1) }), said = { id: 'u', paid: inDays(-1), by: 'ann', at: 2, why: 'Paid twice', reason: 'other' }, undo = (part = {}) => ({ of: 'bill' as const, item: 'B', was: paid, now: { ...paid, state: 'void' as const, undone: [{ ...said, ...part }] }, by: 'zoe' })
    const deed = { ...base, id: 'd', state: 'asks', changes: [{ ...undo(), id: 'c', by: 'ann', at: 2 }] } as unknown as Deed, yes = { of: 'deed' as const, item: 'd', was: deed, now: { ...deed, state: 'done' as const }, by: 'zoe' }, box = await open({ bill: [paid], deed: [deed] })
    expect(wrongProof(box, [undo(), yes])).toBeUndefined()
    // Without the request, with other words, in another's name, or in a request that only the step knows of: refused.
    expect([wrongProof(box, [undo()]), wrongProof(box, [undo({ why: 'Other words' }), yes]), wrongProof(box, [undo({ by: 'bob' }), yes]), wrongProof(await open({ bill: [paid] }), [undo(), yes])]).toEqual(['undone', 'undone', 'undone', 'undone'])
  })
  it('a payment, a row by hand and a paid bill go back with a reason of the house, and both stay', async () => {
    const box = await open({ bill: [bill('I', 900, { way: 'in' }), bill('B', 400, { state: 'paid', paid: inDays(-1) })] }), one = pay(box, { bill: 'I', way: 'card', amount: 900 }) as Payment
    expect(turnBack(box, one.id, { reason: 'other' })).toBe('why'); expect(turnBack(box, one.id, { reason: 'amount' })).toMatchObject({ turns: one.id, reason: 'amount', why: 'Wrong amount' }); expect(await why(box)).toBe('saved'); expect(box.all('payment')).toHaveLength(2)
    expect(notPaid(box, 'B', { reason: 'other' })).toBe('why'); expect(notPaid(box, 'B', { reason: 'way' })).toBeUndefined(); expect(await why(box)).toBe('saved'); expect(box.one('bill', 'B')).toMatchObject({ state: 'sent', undone: [{ reason: 'way', by: 'ann', paid: inDays(-1) }] })
    const rows = bookOf(box).rows.filter((row) => row.id === 'B'); expect(rows.map((row) => row.cents)).toEqual([-400, 400]); expect(sumsOf(rows)).toEqual({ in: 0, out: 0 }); expect(rows[1]).toMatchObject({ takes: rows[0]!.key, reason: 'way' })
  })
  it('nothing that was sent or paid is thrown away or called unpaid without a word', async () => {
    const box = await open({ bill: [bill('B', 400, { state: 'paid', paid: inDays(-1) }), bill('C', 400)] })
    box.drop('bill', 'C'); expect(await why(box)).toMatch(/stays in the book/); box.patch('bill', 'B', { state: 'sent', paid: undefined }); expect(await why(box)).toMatch(/with a reason/); box.patch('bill', 'B', { state: 'void' }); expect(await why(box)).toMatch(/with a reason/); expect(box.one('bill', 'B')!.state).toBe('paid')
  })
  it('the house changes its list; a word that is gone still reads, and the last one stays', async () => {
    const box = await open(); expect(addReason(box, 'Wrong branch')).toBe(true); expect(addReason(box, 'wrong branch')).toBe(false); const mine = reasonsOf(box.one('house', 'house')).at(-2)!; expect(mine.label).toBe('Wrong branch'); expect(reasonsOf(box.one('house', 'house')).at(-1)!.id).toBe('other')
    dropReason(box, 'twice'); dropReason(box, 'other'); const house = box.one('house', 'house'); expect(reasonsOf(house).map((one) => one.id)).not.toContain('twice'); expect(reasonsOf(house).map((one) => one.id)).toContain('other'); expect(reasonSays(house, 'twice')).toBe('Written twice')
  })
})
describe('who gets paid', () => {
  const GB = { holder: 'Paint shop', number: 'GB29 TEST 6016 1331 9268 19' }, NEW = { holder: 'Paint shop', number: 'GB94TEST10201530093459', why: 'I rang them' }
  it('the first account is only written down; a changed one is told to the owners, waits for a second person, and is new until it was paid', async () => {
    const box = await open({ bill: [bill('B', 400)] }); expect(setAccount(box, 'paint', 'row', GB)).toMatchObject({ accounts: [{ number: 'GB29TEST60161331926819' }] }); expect(await why(box)).toBe('saved'); expect(unseen(box, 'paint')).toBeUndefined(); expect(isNewTo(box, 'paint')).toBeUndefined()
    expect(setAccount(box, 'paint', 'row', { ...NEW, why: ' ' })).toBe('why'); expect(setAccount(box, 'paint', 'row', GB)).toBe('same'); expect(setAccount(box, 'paint', 'row', { ...GB, number: '12' })).toBe('number'); setAccount(box, 'paint', 'row', NEW); expect(await why(box)).toBe('saved')
    expect(box.source.read && (await box.source.read()).notice).toMatchObject([{ to: 'zoe', on: { of: 'payee', id: 'paint' } }]); expect(unseen(box, 'paint')).toBeDefined(); expect(maySee(box, box.one('payee', 'paint'), 'ann')).toBe(false); expect(lookedAt(box, 'paint')).toBe(false)
    box.patch('bill', 'B', { state: 'paid', paid: inDays(0) }); expect(await why(box)).toMatch(/nobody else has looked/)
    box.me = 'zoe'; expect(lookedAt(box, 'paint')).toBe(true); expect(await why(box)).toBe('saved'); expect(newSays(isNewTo(box, 'paint')!, 'UTC', 'en')).toMatch(/^New account since \w+day$/)
    box.patch('bill', 'B', { state: 'paid', paid: inDays(0) }); expect(await why(box)).toBe('saved'); expect(isNewTo(box, 'paint')).toBeUndefined()
  })
  it('it is not changed quietly: no old one rewritten, nobody left untold, no yes to oneself, and never by an agent', async () => {
    const box = await open(); setAccount(box, 'paint', 'row', GB); await box.settled(); const was = box.one('payee', 'paint')!, next = { ...NEW, id: 'n', number: 'GB94TEST10201530093459', by: 'ann', at: Date.now() }
    for (const [now, says] of [[{ ...was, accounts: [{ ...was.accounts[0]!, number: 'XX99999' }] }, /stays there/], [{ ...was, accounts: [...was.accounts, next] }, /Every owner/], [{ ...was, accounts: [...was.accounts, { ...next, seen: { by: 'ann', at: 1 } }] }, /not an account number/]] as [Payee, RegExp][]) { box.put('payee', now); expect(await why(box)).toMatch(says); expect(box.one('payee', 'paint')).toEqual(was) }
    box.drop('payee', 'paint'); expect(await why(box)).toMatch(/stays there/); box.me = 'bot'; setAccount(box, 'paint', 'row', NEW); expect(await why(box)).toMatch(/Only a person/)
  })
  it('an invoice without our own account does not go out, and with it the account stands on the paper', async () => {
    const box = await open({ bill: [bill('I', 900, { way: 'in', state: 'draft' })] }); box.patch('house', 'house', { payto: undefined }); await box.settled(); box.patch('bill', 'I', { state: 'sent' }); expect(await why(box)).toMatch(/where to pay/)
    box.patch('house', 'house', { payto: { holder: 'Team', number: 'GB29TEST60161331926819' } }); await box.settled(); box.patch('bill', 'I', { state: 'sent' }); expect(await why(box)).toBe('saved'); expect(oursOf(box.one('house', 'house')!)).toContain('GB29 TEST 6016 1331 9268 19')
  })
})
describe('what is not known', () => {
  const broken = bill('X', 500, { lines: [{ id: 'a', words: 'Work', count: 1, price: 124000 }, { id: 'b', words: 'Travel', count: 1, price: null as never }] })
  it('a sum with an unknown part says at least, one with nothing known is a dash with why, and neither is a zero', () => {
    expect(knownSays(billKnown(broken), 'EUR', 'en')).toMatchObject({ text: expect.stringMatching(/^at least .*1[.,]240/) as string, why: 'One part has no price yet' }); expect(knownSays({ cents: 0, missing: 2 }, 'EUR', 'en')).toEqual({ text: '–', why: '2 parts have no price yet' }); expect(knownSays({ cents: 0, missing: 0 }, 'EUR', 'en').text).toMatch(/0/)
    expect(add([billKnown(broken), billKnown(bill('Y', 100))])).toEqual({ cents: 124100, missing: 1 }); expect(billKnown(bill('Z', 1, { tax: 'abc', lines: [{ id: 'a', words: '', count: Number.NaN, price: 3 }] })).missing).toBe(1)
  })
  it('no page falls over it, and nobody pays what they do not know', async () => {
    const box = await open({ bill: [broken] }); expect(() => bookOf(box)).not.toThrow(); expect(() => months([readable(broken)], 'EUR', 6, Date.now())).not.toThrow(); box.patch('bill', 'X', { state: 'paid', paid: inDays(0) }); expect(await why(box)).toMatch(/no price yet/)
  })
})
describe('asked again', () => {
  it('after ten minutes, for somebody else or for another sum it is another one', async () => {
    const box = await open({ bill: [bill('I', 9000, { way: 'in', row: 'rosa' }), bill('J', 9000, { way: 'in', row: 'bert' })] }), take = async (on: string, amount: number) => { pay(box, { bill: on, way: 'card', amount }); return why(box) }
    expect(await take('I', 1000)).toBe('saved'); expect(await take('J', 1000)).toBe('saved'); expect(await take('I', 1100)).toBe('saved'); expect(await take('I', 1000)).toMatch(/^Again\? .*10.*Ann/)
    const first = box.all('payment')[0]!, old = await open({ bill: box.all('bill'), payment: [{ ...first, at: Date.now() - WITHIN - 1000 }] }); pay(old, { bill: 'I', way: 'card', amount: 1000 }); expect(await why(old)).toBe('saved')
  })
  it('the same key gives the first payment again, and another one under it is refused', async () => {
    const box = await open({ bill: [bill('I', 9000, { way: 'in' })] }), said = { id: 'k', bill: 'I', way: 'card' as const, amount: 1000 }; expect(pay(box, said)).toEqual(pay(box, said)); expect(pay(box, { ...said, amount: 1001 })).toBe('entry'); expect(box.all('payment')).toHaveLength(1)
  })
})
it('the made-up shop has some receipts missing, one account that waits for a second person, and nothing in it that the house would refuse', () => {
  const some = Array.from({ length: 6 }, (_, n) => bill(`S${n}`, 1000 + n, { state: 'paid', paid: inDays(0) })), out = provedOf({ bill: [...some, bill('W', 5)], house: [] }, { now: Date.now(), lang: 'vi', currency: 'EUR' })
  expect(out.bill!.filter((one) => one.papers).length).toBe(3); expect(out.file).toHaveLength(3); expect(out.payee!.filter((one) => one.accounts.length > 1)).toHaveLength(1); expect(out.bill!.filter((one) => one.turns).every((one) => one.reason === 'twice')).toBe(true)
})
