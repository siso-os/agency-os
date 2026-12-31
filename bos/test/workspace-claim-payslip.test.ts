// An agreed sale claim is paid with the person's next pay: on the slip once, under its reference, and paid there is paid on Claims. On the real server.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Change, type Held, type Kind, type Kinds, type Person } from '../workspace/src/base/model.ts'
import { claimStanding } from '../workspace/src/claims/paid.ts'
import { countMonth, lastDay } from '../workspace/src/pay/run.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const today = new Date(), month = (back: number) => { const at = new Date(today.getFullYear(), today.getMonth() - back, 15, 12); return { at: at.getTime(), key: `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}` } }
const last = month(1), now = month(0)
const claim = (id: string, state: 'submitted' | 'approved' | 'paid', part: object = {}) => ({ id, channel: 'Shop', ref: `REF-${id}`, soldAt: last.at - 1000, amount: 4200, currency: 'GBP', words: 'A sale', proofs: [], state, changed: last.at, by: 'sal', at: last.at - 500, ...(state === 'submitted' ? {} : { yes: { by: 'ann', at: last.at } }), ...part })
async function open() {
  const held = bare({ name: 'Team', currency: 'GBP' }, { id: 'ann', name: 'Ann' }), data = mkdtempSync(join(tmpdir(), 'os-claim-pay-')); folders.push(data)
  const sal: Person = { id: 'sal', name: 'Sal', role: 'Staff', team: 'Shows', email: 'sal@team.test', access: 'member' }
  const first: Held = { ...held, person: [...held.person!, sal], saleclaim: [claim('a', 'approved'), claim('b', 'submitted'), claim('c', 'paid', { paid: { by: 'ann', at: last.at, ref: 'bank 1' } })] as never }
  const os = await serve({ keep: sqliteKeep(data), first: () => first, mail: undefined } as never)
  opened.push(os)
  return os
}
const change = <K extends Kind>(of: K, was: Kinds[K] | null, value: Kinds[K]): Change => ({ id: newId(), of, item: value.id, was, now: value, by: 'x', at: 1 })
const write = async (os: Served, ...changes: Change[]) => { try { await os.write('ann', changes); return 'kept' } catch { return 'refused' } }
const claimsOn = (os: Served, key: string) => countMonth(os.box, key).lines.flatMap((line) => line.parts.filter((part) => part.claim).map((part) => ({ who: line.who, claim: part.claim, words: part.words, cents: part.cents })))
/** Last month's pay, proposed and agreed. */
async function agreed(os: Served) {
  const run = { id: `${last.key}.1`, month: last.key, n: 1, state: 'asked' as const, once: [], lines: countMonth(os.box, last.key).lines, by: 'ann', at: Date.now() }
  expect(await write(os, change('payrun', null, run))).toBe('kept')
  expect(await write(os, change('payrun', os.box.one('payrun', run.id)!, { ...run, state: 'yes', said: { by: 'ann', at: Date.now() } }))).toBe('kept')
  return run.id
}

it('puts an agreed claim on the next slip, under its reference, and no other claim', async () => {
  const os = await open()
  expect(claimsOn(os, last.key)).toEqual([{ who: 'sal', claim: 'a', words: 'Sale claim REF-a', cents: 4200 }])
})

it('does not pay it a second time, the month after or from Claims', async () => {
  const os = await open()
  await agreed(os)
  expect(claimsOn(os, now.key)).toEqual([])
  const had = os.box.one('saleclaim', 'a')!
  expect(await write(os, change('saleclaim', had, { ...had, state: 'paid', changed: Date.now(), paid: { by: 'ann', at: Date.now(), ref: 'bank 2' } }))).toBe('refused')
})

it('reads as paid on Claims once the pay is marked paid, and not before', async () => {
  const os = await open(), id = await agreed(os), stands = () => claimStanding(os.box.one('saleclaim', 'a')!, os.box.all('payrun'))
  expect([stands().state, stands().inPay]).toEqual(['approved', last.key])
  expect(await write(os, change('payrun', os.box.one('payrun', id)!, { ...os.box.one('payrun', id)!, paid: { on: `${lastDay(last.key)}`, by: 'ann', at: Date.now() } }))).toBe('kept')
  expect([stands().state, stands().paid?.by]).toEqual(['paid', 'ann'])
})

/** Claims paid by the runs of a month as they stand agreed: what is due on each, and whether the claim is on it. */
const paidOut = (os: Served) => os.box.all('payrun').filter((run) => run.state === 'yes').sort((a, z) => a.n - z.n).map((run) => ({ n: run.n, due: run.lines.reduce((sum, line) => sum + line.due, 0), claim: run.lines.some((line) => line.parts.some((part) => part.claim === 'a')) }))
const fromClaims = (os: Served) => { const had = os.box.one('saleclaim', 'a')!; return write(os, change('saleclaim', had, { ...had, state: 'paid', changed: Date.now(), paid: { by: 'ann', at: Date.now(), ref: 'bank 9' } })) }
const setPaidOn = (os: Served, id: string, paid: boolean) => { const had = os.box.one('payrun', id)!; return write(os, change('payrun', had, { ...had, paid: paid ? { on: lastDay(last.key), by: 'ann', at: Date.now() } : undefined })) }

it('pays it once when the month is run again', async () => {
  const os = await open()
  await agreed(os)
  const again = { id: `${last.key}.2`, month: last.key, n: 2, state: 'asked' as const, once: [{ id: 'x', who: 'sal', words: 'Late hour', cents: 100 }], lines: countMonth(os.box, last.key, [{ id: 'x', who: 'sal', words: 'Late hour', cents: 100 }]).lines, why: 'An hour was missed', by: 'ann', at: Date.now() }
  expect(await write(os, change('payrun', null, again))).toBe('kept')
  expect(await write(os, change('payrun', os.box.one('payrun', again.id)!, { ...again, state: 'yes', said: { by: 'ann', at: Date.now() } }))).toBe('kept')
  // The second run carries the claim in its sum, and pays only what was missed.
  expect(paidOut(os)).toEqual([{ n: 1, due: 4200, claim: true }, { n: 2, due: 100, claim: true }])
  expect(claimsOn(os, now.key)).toEqual([])
})

it('is still owed once when the payment of the pay is undone, and reads paid again when it is redone', async () => {
  const os = await open(), id = await agreed(os), state = () => claimStanding(os.box.one('saleclaim', 'a')!, os.box.all('payrun')).state
  expect(await setPaidOn(os, id, true)).toBe('kept')
  expect(await setPaidOn(os, id, false)).toBe('kept')
  // Owed again on that pay: not on another month's, and not from Claims.
  expect([state(), claimsOn(os, now.key), await fromClaims(os)]).toEqual(['approved', [], 'refused'])
  expect(await setPaidOn(os, id, true)).toBe('kept')
  expect(state()).toBe('paid')
})

it('is not agreed on pay after it was paid from Claims, and can go again when the pay is sent back', async () => {
  const os = await open()
  const run = { id: `${last.key}.1`, month: last.key, n: 1, state: 'asked' as const, once: [], lines: countMonth(os.box, last.key).lines, by: 'ann', at: Date.now() }
  expect(await write(os, change('payrun', null, run))).toBe('kept')
  expect(await write(os, change('payrun', os.box.one('payrun', run.id)!, { ...run, state: 'no', said: { by: 'ann', at: Date.now(), why: 'Not yet' } }))).toBe('kept')
  expect(claimsOn(os, last.key).map((one) => one.claim)).toEqual(['a'])
  const asked = { ...run, lines: countMonth(os.box, last.key).lines, at: Date.now() }
  expect(await write(os, change('payrun', os.box.one('payrun', run.id)!, asked))).toBe('kept')
  expect(await fromClaims(os)).toBe('kept')
  expect(await write(os, change('payrun', os.box.one('payrun', run.id)!, { ...asked, state: 'yes', said: { by: 'ann', at: Date.now() } }))).toBe('refused')
  expect(claimsOn(os, last.key)).toEqual([])
})

it('cannot be turned down once it was agreed, before or after it is on the pay', async () => {
  const os = await open(), turnDown = () => { const had = os.box.one('saleclaim', 'a')!; return write(os, change('saleclaim', had, { ...had, state: 'rejected', changed: Date.now(), no: { by: 'ann', at: Date.now(), why: 'No sale' } })) }
  expect(await turnDown()).toBe('refused')
  await agreed(os)
  expect(await turnDown()).toBe('refused')
  expect(os.box.one('saleclaim', 'a')!.state).toBe('approved')
})
