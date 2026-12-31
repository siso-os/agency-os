// The second look at the door: what a page that is open does not get before whoever sits there has shown again that it is them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Account, Held, Wage } from '../workspace/src/base/model.ts'
import { FREE, LASTS, SPAN, openSure } from '../workspace/src/server/sure.ts'
import { Browser, WORD, came, edit, named, open, shows, shutAll, twoStep, type Os } from './workspace-ways-kit.ts'

beforeEach(() => { setLocale('en') })
afterEach(async () => { vi.useRealTimers(); await shutAll() })
const PAY = '4321.98', WAGE = { id: 'bob', hour: PAY, by: 'ann', at: 1 } as unknown as Wage, ACCOUNT = { id: 'till', name: 'Everyday', currency: 'GBP', number: '55667788', by: 'ann', at: 1 } as unknown as Account
const all = async (one: Browser) => (await one.say<{ held: Held }>('GET', '/api/all')).held
const stale = async (os: Os, one: Browser) => { const real = Date.now(); vi.useFakeTimers({ toFake: ['Date'], now: real + LASTS + 1_000 }); return { os, one } }

describe('the second look', () => {
  it('holds back pay and account numbers from a page of somebody with a password, until they show it again', async () => {
    const os = await open(), ann = await named(os, 'ann'); await os.write('ann', [edit('wage', null, WAGE), edit('account', null, ACCOUNT)])
    await stale(os, ann)
    const before = await all(ann); expect(before.wage ?? []).toEqual([]); expect(before.account![0]!.name).toBe('Everyday'); expect(JSON.stringify(before)).not.toContain('55667788')
    // An edit of it would be an answer too.
    expect((await ann.put(edit('wage', WAGE, { ...WAGE, hour: '1' } as never))).status).toBe(428)
    expect((await ann.say('POST', '/api/sure', { word: WORD })).status).toBe(200)
    const after = await all(ann); expect(JSON.stringify(after.wage)).toContain(PAY); expect(JSON.stringify(after.account)).toContain('55667788')
  })
  it('is for that browser alone', async () => {
    const os = await open(), ann = await named(os, 'ann'), other = await came(os, 'ann'); await os.write('ann', [edit('wage', null, WAGE)])
    await ann.say('POST', '/api/sure', { word: WORD })
    expect(JSON.stringify((await all(ann)).wage)).toContain(PAY); expect((await all(other)).wage ?? []).toEqual([])
  })
  it('is not asked of somebody who comes in by link and has nothing to show', async () => {
    const os = await open(), ann = await came(os, 'ann'); await os.write('ann', [edit('wage', null, WAGE)])
    expect(JSON.stringify((await all(ann)).wage)).toContain(PAY); expect((await ann.say<{ asks: boolean }>('GET', '/api/sure')).asks).toBe(false)
  })
  it('takes the code of the app as well', async () => {
    const os = await open(), { one, key } = await twoStep(os, 'ann'); await stale(os, one)
    expect((await one.say('POST', '/api/sure', { code: '000000' })).status).toBe(403)
    expect((await one.say<{ until: number }>('POST', '/api/sure', { code: await shows(key) })).until).toBeGreaterThan(Date.now())
  })
  it('lets that person wait after five wrong tries, in whichever browser, right or not', async () => {
    const os = await open(), ann = await named(os, 'ann'), other = await came(os, 'ann'), bob = await named(os, 'bob')
    for (let n = 0; n < FREE; n += 1) expect((await (n % 2 ? ann : other).say('POST', '/api/sure', { word: 'wrong one here' })).status).toBe(403)
    const no = await ann.say<{ why: string }>('POST', '/api/sure', { word: WORD }); expect([no.status, no.wait > 0]).toEqual([429, true]); expect(no.why).toContain('Five wrong tries')
    expect((await bob.say('POST', '/api/sure', { word: WORD })).status).toBe(200)
  })
  it('tells an open page when it begins and when it ends', async () => {
    const turned: string[] = [], kept = new Map<string, string>(); let now = 1_000_000
    const sure = await openSure({ keep: { secrets: { get: async (key: string) => kept.get(key) ?? null, put: async (key: string, value: string) => { kept.set(key, value) } } as never }, ways: { guarded: () => true, hasStep: async () => false, shows: async (_: string, given: object) => 'word' in given && given.word === WORD } as never, say: (en) => en, turned: (one) => { turned.push(one) } }, () => now)
    expect(sure.shut('s', 'ann')).toBe(true); await sure.prove('s', 'ann', { word: WORD }); expect(sure.shut('s', 'ann')).toBe(false); expect(sure.shut('s', 'bob')).toBe(true); expect(sure.shut('z', 'ann')).toBe(true)
    now += LASTS + 1; sure.look(); expect(turned).toEqual(['s', 's']); expect(sure.shut('s', 'ann')).toBe(true)
    // Five wrong ones, a restart in between, and a quarter of an hour.
    for (let n = 0; n < FREE; n += 1) await sure.prove('s', 'ann', { word: 'no' }).catch(() => {})
    await expect(sure.prove('s', 'ann', { word: WORD })).rejects.toMatchObject({ status: 429 }); expect(kept.get('limits/sure')).toContain('ann')
    now += SPAN + 1; await sure.prove('s', 'ann', { word: WORD }); expect(sure.shut('s', 'ann')).toBe(false)
    sure.ends('s'); expect(sure.shut('s', 'ann')).toBe(true)
  })
})
