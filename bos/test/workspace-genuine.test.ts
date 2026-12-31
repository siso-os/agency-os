// @vitest-environment node
// Public HMAC-SHA256 product authenticity QR verification, sticker generation reprinting,
// clone detection across distinct keyed-IP hashes, and rate-limited owner registration with staff transfer review.
import { afterEach, describe, expect, it } from 'vitest'
import type { Batch, Held, House, Order, Row, Serial, Table, Trip } from '../workspace/src/base/model.ts'
import { signToken, verifyToken } from '../workspace/src/server/genuine.ts'
import { AT, came, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)

const base = { by: 'ann', at: 1 }, made = { ...base, made: 1, order: 1 }, NOW = Date.now(), DAY = 86_400_000
const day = (n: number) => new Date(NOW + n * DAY).toISOString().slice(0, 10)
const FIRMS = { ...base, id: 'firms', name: 'Firms', one: 'firm', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] } as Table
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 2, views: [], sell: { price: 'price' }, stock: { field: 'left', cost: 'cost', from: 'supplier', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'supplier', name: 'Supplier', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }] } as Table

const first = (): Held => {
  const held = team()
  const batch: Batch = { id: 'b1', row: 'pump', code: 'LOT-2026A', came: day(-30), cents: 4321, ...base }
  const piece: Serial = { id: 'pc1', row: 'pump', batch: 'b1', code: 'DV0000007', ...base }
  const tripIn: Trip = { id: 't1', row: 'pump', batch: 'b1', do: 'in', n: 1, on: day(-30), pieces: ['pc1'], ...base }
  const tripOut: Trip = { id: 't2', row: 'pump', batch: 'b1', do: 'out', n: 1, on: day(-5), order: 'ord1', who: 'SECRET_BUYER_NAME', pieces: ['pc1'], ...base }
  const order: Order = {
    id: 'ord1', number: 'INV-SECRET-99', who: 'SECRET_BUYER_NAME', row: 'cust1', state: 'over', currency: 'GBP',
    lines: [{ id: 'l1', words: 'Water Pump', count: 1, price: 29_900, tax: '0', stock: 'pump', pieces: ['pc1'] }],
    steps: [{ id: 's1', to: 'over', by: 'ann', at: NOW - 5 * DAY }], note: 'INTERNAL_SECRET_NOTE', ...base,
  }
  return {
    ...held,
    house: [{ ...(held.house![0] as House), currency: 'GBP', care: { cloneAt: 20 } }],
    table: [FIRMS, GOODS],
    row: [
      { ...made, id: 'cust1', table: 'firms', values: { name: 'SECRET_BUYER_NAME', phone: '+441632960111' } },
      { ...made, id: 'pump', table: 'goods', values: { name: 'Water Pump', price: 299, cost: 43.21, supplier: 'SECRET_SUPPLIER', left: 0 }, lots: { by: 'first', pieces: true, months: 24, at: 1, on: day(-30) } },
    ] as unknown as Row[],
    batch: [batch],
    piece: [piece],
    trip: [tripIn, tripOut],
    order: [order],
  }
}

const NEVER = /SECRET_BUYER_NAME|SECRET_SUPPLIER|INV-SECRET-99|INTERNAL_SECRET_NOTE|43\.21|299|01632960111|\+441632960111/

describe('signed product authenticity QR, clone detection and owner registration', () => {
  it('signs and verifies tokens in constant time and rejects any flipped character', () => {
    const key = 'k'.repeat(40)
    const token = signToken(key, 'DV0000007', 1)
    expect(verifyToken(key, token)).toEqual({ ok: true, code: 'DV0000007', gen: 1 })
    // Flip a character in code, generation, and signature
    const [code, gen, sig] = token.split('.') as [string, string, string]
    expect(verifyToken(key, `${code.slice(0, -1)}8.${gen}.${sig}`)).toEqual({ ok: false, why: 'bad_sig' })
    expect(verifyToken(key, `${code}.2.${sig}`)).toEqual({ ok: false, why: 'bad_sig' })
    const flippedSig = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)
    expect(verifyToken(key, `${code}.${gen}.${flippedSig}`)).toEqual({ ok: false, why: 'bad_sig' })
    expect(verifyToken(key, 'not-a-token')).toEqual({ ok: false, why: 'format' })
  })

  it('keeps staff sticker actions read-only when the owner is looking as a colleague', async () => {
    const os = await open(undefined, { first, address: AT }), ann = await came(os, 'ann')
    expect((await ann.say('POST', '/api/looks', { person: 'bob' })).status).toBe(200)
    for (const action of ['token', 'reprint', 'transfer']) {
      expect((await ann.say('POST', `/api/after/${action}`, { piece: 'pc1' })).status).toBe(403)
    }
  })

  it('verifies genuine product without leaking private data, invalidates old stickers on reprint, and flags clones at >=20 places', async () => {
    const os = await open(undefined, { first, address: AT }), ann = await came(os, 'ann')
    const issued = await ann.say<{ token: string; gen: number }>('POST', '/api/after/token', { piece: 'pc1' })
    expect(issued.gen).toBe(1)
    const token1 = issued.token!

    // Valid scan returns 200 with product, lot, warranty — zero buyer/price/cost/supplier/invoice leaks and zero scripts
    const res1 = await os.fetch(new Request(`${AT}/v/${encodeURIComponent(token1)}`), '198.51.100.1')
    const html1 = await res1.text()
    expect(res1.status).toBe(200)
    expect(html1).toContain('Genuine product')
    expect(html1).toContain('Water Pump')
    expect(html1).toContain('DV0000007')
    expect(html1).toContain('LOT-2026A')
    expect(html1).toContain('Under warranty')
    expect(html1).not.toMatch(NEVER)
    expect(html1).not.toMatch(/<script/i)
    expect(res1.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect(html1).not.toContain('Scanned in many places')

    // Flipping signature returns 400 bad_sig
    const badToken = token1.slice(0, -1) + (token1.endsWith('A') ? 'B' : 'A')
    const badRes = await os.fetch(new Request(`${AT}/v/${encodeURIComponent(badToken)}`), '198.51.100.2')
    expect(badRes.status).toBe(400)
    expect(await badRes.text()).toContain('Code could not be verified')

    // A program that only asks for the head is nobody with the thing in their hand: thirty of them make no clone.
    for (let i = 100; i < 130; i += 1) expect((await os.fetch(new Request(`${AT}/v/${encodeURIComponent(token1)}`, { method: 'HEAD' }), `198.51.100.${i}`)).status).toBe(200)
    expect(await (await os.fetch(new Request(`${AT}/v/${encodeURIComponent(token1)}`), '198.51.100.1')).text()).not.toContain('Scanned in many places')

    // 19 more distinct IPs (20 total) trigger clone warning; same IP repeated does NOT
    for (let i = 2; i <= 20; i += 1) {
      await os.fetch(new Request(`${AT}/v/${encodeURIComponent(token1)}`), `198.51.100.${i}`)
    }
    const cloneRes = await os.fetch(new Request(`${AT}/v/${encodeURIComponent(token1)}`), '198.51.100.20')
    const cloneHtml = await cloneRes.text()
    expect(cloneHtml).toContain('Scanned in many places')

    // Reprint bumps generation to 2: old token1 returns old_gen immediately, new token2 starts fresh with 0 clones
    const reprinted = await ann.say<{ token: string; gen: number }>('POST', '/api/after/reprint', { piece: 'pc1' })
    expect(reprinted.gen).toBe(2)
    const oldRes = await os.fetch(new Request(`${AT}/v/${encodeURIComponent(token1)}`), '198.51.100.50')
    expect(await oldRes.text()).toContain('This sticker was replaced')

    const freshRes = await os.fetch(new Request(`${AT}/v/${encodeURIComponent(reprinted.token!)}`), '198.51.100.51')
    const freshHtml = await freshRes.text()
    expect(freshRes.status).toBe(200)
    expect(freshHtml).toContain('Genuine product')
    expect(freshHtml).not.toContain('Scanned in many places')
  })

  it('registers first owner immediately, queues second phone for staff transfer approval without revealing current owner, and commits rate-limited refusals', async () => {
    const os = await open(undefined, { first, address: AT }), ann = await came(os, 'ann')
    const { token } = await ann.say<{ token: string }>('POST', '/api/after/token', { piece: 'pc1' })
    const postReg = (phone: string, name: string, ip: string) => os.fetch(new Request(`${AT}/v/${encodeURIComponent(token!)}/register`, {
      method: 'POST',
      headers: { origin: AT, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ phone, name }).toString(),
    }), ip)

    // First valid owner registers immediately and links to matching customer row
    const r1 = await postReg('+44 1632 960111', 'Alice First', '203.0.113.1')
    expect(r1.status).toBe(200)
    const h1 = await r1.text()
    expect(h1).toContain('Registered.')
    expect(h1).not.toMatch(NEVER)
    expect(os.box.one('piece', 'pc1')!.genuine?.owner).toMatchObject({ phone: '+44 1632 960111', row: 'cust1' })

    // Second phone does NOT overwrite owner and does NOT reveal current owner; creates pending transfer
    const r2 = await postReg('+44 1632 960222', 'Bob Second', '203.0.113.2')
    expect(r2.status).toBe(200)
    const h2 = await r2.text()
    expect(h2).toContain('transfer request has been sent')
    expect(h2).not.toContain('900111')
    expect(h2).not.toContain('Alice First')
    expect(os.box.one('piece', 'pc1')!.genuine?.owner?.phone).toBe('+44 1632 960111')
    const pending = os.box.one('piece', 'pc1')!.genuine?.pending ?? []
    expect(pending).toHaveLength(1)
    expect(pending[0]).toMatchObject({ phone: '+44 1632 960222', state: 'pending' })

    // Staff approves the transfer -> owner updates to Bob Second
    const approve = await ann.say<{ ok: boolean }>('POST', '/api/after/transfer', { piece: 'pc1', request: pending[0]!.id, yes: true })
    expect(approve.ok).toBe(true)
    expect(os.box.one('piece', 'pc1')!.genuine?.owner?.phone).toBe('+44 1632 960222')

    // Rate limit commits refusals: 3rd attempt on piece (invalid phone) hits daily cap of 3/piece -> 4th valid phone gets 429!
    const bad = await postReg('not-a-phone', 'X', '203.0.113.3')
    expect(bad.status).toBe(400)
    const blocked = await postReg('+44 1632 960333', 'Charlie', '203.0.113.4')
    expect(blocked.status).toBe(429)
    expect(await blocked.text()).toContain('Too many registration attempts')
  })
})
