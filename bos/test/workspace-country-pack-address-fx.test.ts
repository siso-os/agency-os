// Offline tests for Step 4: CountryPack address tidying endpoint + house FX rate reading with stale fallback.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Rate } from '../workspace/src/base/model.ts'
import { rateOn, ratesOf } from '../workspace/src/pay/abroad.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openRates } from '../workspace/src/server/rates.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://shop.test'
const folders: string[] = []
const opened: Served[] = []

afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'os-vn-addr-fx-'))
  folders.push(dir)
  return dir
}

const VCB_XML = `<?xml version="1.0" encoding="utf-8"?>
<ExrateList>
  <DateTime>12/27/2026 9:30:00 AM</DateTime>
  <Exrate CurrencyCode="USD" CurrencyName="US DOLLAR" Buy="25,180.00" Transfer="25,210.00" Sell="25,450.00" />
  <Exrate CurrencyCode="EUR" CurrencyName="EURO" Buy="26,200.00" Transfer="26,465.00" Sell="27,600.00" />
  <Source>Joint Stock Commercial Bank for Foreign Trade of Vietnam - Vietcombank</Source>
</ExrateList>`

function makeBox(extra: Partial<Held> = {}) {
  const base = bare({ name: 'Tiệm Gốm Nam', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'owner1', name: 'Minh' })
  const held: Held = {
    ...base,
    house: [{ ...base.house![0]!, readsRates: true }],
    ...extra,
  }
  return new Box(memorySource(held), held)
}

async function req(os: Served, method: string, path: string, body?: unknown) {
  return os.fetch(
    new Request(AT + path, {
      method,
      headers: {
        'x-who': 'owner1',
        ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    '127.0.0.1',
  )
}

describe('CountryPack address tidying', () => {
  it('tidies legacy merged provinces when pack is on and returns 404 when pack is off', async () => {
    const osOff = await serve({
      keep: sqliteKeep(folder()),
      first: () => bare({ name: 'Shop', currency: 'VND' }, { id: 'owner1', name: 'Minh' }),
      who: () => 'owner1',
    })
    opened.push(osOff)
    expect((await req(osOff, 'POST', '/api/pack/address/tidy', { province: 'Bình Dương' })).status).toBe(404)

    const osOn = await serve({
      keep: sqliteKeep(folder()),
      first: () => bare({ name: 'Shop', currency: 'VND' }, { id: 'owner1', name: 'Minh' }),
      countryPack: createVietnamCountryPack(),
      who: () => 'owner1',
    })
    opened.push(osOn)

    const hello = (await (await req(osOn, 'GET', '/api/hello')).json()) as {
      pack?: { addresses: boolean; fxSource?: string }
    }
    expect(hello.pack?.addresses).toBe(true)
    expect(hello.pack?.fxSource).toBe('portal.vietcombank.com.vn')

    const res = await req(osOn, 'POST', '/api/pack/address/tidy', {
      line: '12  Đường Lớn',
      province: 'Bình Dương',
    })
    expect(res.status).toBe(200)
    const cleaned = (await res.json()) as {
      province?: { code: string; name: string }
      previousProvince?: string
      line?: string
      reasons: string[]
      source: { id: string }
    }
    expect(cleaned.province).toEqual({ code: '79', name: 'Thành phố Hồ Chí Minh' })
    expect(cleaned.previousProvince).toBe('Bình Dương')
    expect(cleaned.line).toBe('12 Đường Lớn')
    expect(cleaned.reasons).toContain('province_merged')
    expect(cleaned.source.id).toBe('Resolution 202/2025/QH15')
  })

  it('keeps payroll and e-invoice off behind the pack and marked as needing an accountant yes', async () => {
    const os = await serve({
      keep: sqliteKeep(folder()),
      first: () => bare({ name: 'Shop', currency: 'VND' }, { id: 'owner1', name: 'Minh' }),
      countryPack: createVietnamCountryPack(),
      who: () => 'owner1',
    })
    opened.push(os)

    const status = (await (await req(os, 'GET', '/api/pack/status')).json()) as {
      payroll: boolean
      einvoice: boolean
      accountantReviewRequired?: string[]
    }
    expect(status.payroll).toBe(false)
    expect(status.einvoice).toBe(false)
    expect(status.accountantReviewRequired).toEqual(['payroll', 'einvoice'])

    const payRes = await req(os, 'POST', '/api/pack/payroll/calc', {})
    expect(payRes.status).toBe(403)
    expect(((await payRes.json()) as { why: string }).why.toLowerCase()).toContain('accountant')

    const einvRes = await req(os, 'POST', '/api/pack/einvoice/issue', {})
    expect(einvRes.status).toBe(403)
    expect(((await einvRes.json()) as { why: string }).why.toLowerCase()).toContain('accountant')
  })
})

describe('CountryPack daily FX rates in house rates reader', () => {
  it('stores Vietcombank daily rates when bank answers and preserves last value + date when bank does not answer', async () => {
    const priorRate: Rate = {
      id: 'rate-usd-old',
      currency: 'USD',
      rate: '25000',
      per: 'theirs',
      from: '2026-12-20',
      source: 'portal.vietcombank.com.vn',
      by: 'owner1',
      at: Date.parse('2026-12-20T09:00:00Z'),
    }
    const eurRate: Rate = {
      id: 'rate-eur-old',
      currency: 'EUR',
      rate: '26100',
      per: 'theirs',
      from: '2026-12-20',
      source: 'portal.vietcombank.com.vn',
      by: 'owner1',
      at: Date.parse('2026-12-20T09:00:00Z'),
    }

    // 1. Bank answers with valid XML
    const boxOk = makeBox({ rate: [priorRate, eurRate] })
    const packOk = createVietnamCountryPack({
      env: () => undefined,
      httpGet: async () => ({ ok: true, status: 200, text: async () => VCB_XML }),
    })
    const runOk = openRates({ box: boxOk, reach: undefined, inTurn: (fn) => fn(), countryPack: packOk })
    const added = await runOk(Date.parse('2026-12-27T10:00:00Z'))
    expect(added).toBe(2)

    const usdToday = rateOn(ratesOf(boxOk), 'USD', '2026-12-27')
    expect(usdToday?.rate).toBe('25210')
    expect(usdToday?.from).toBe('2026-12-27')
    expect(usdToday?.per).toBe('theirs')
    expect(usdToday?.source).toContain('Vietcombank')

    // 2. Bank does NOT answer (HTTP 503 / timeout / broken XML): keep last value with its original date
    for (const failingPack of [
      createVietnamCountryPack({
        env: () => undefined,
        httpGet: async () => { throw new Error('ETIMEDOUT') },
      }),
      createVietnamCountryPack({
        env: () => undefined,
        httpGet: async () => ({ ok: false, status: 503, text: async () => 'down' }),
      }),
      createVietnamCountryPack({
        env: () => undefined,
        httpGet: async () => ({ ok: true, status: 200, text: async () => '<html>maintenance</html>' }),
      }),
    ]) {
      const boxFail = makeBox({ rate: [priorRate] })
      const runFail = openRates({ box: boxFail, reach: undefined, inTurn: (fn) => fn(), countryPack: failingPack })
      const count = await runFail(Date.parse('2026-12-27T10:00:00Z'))
      expect(count).toBe(0)
      expect(boxFail.all('rate')).toHaveLength(1)
      const kept = rateOn(ratesOf(boxFail), 'USD', '2026-12-27')
      expect(kept?.rate).toBe('25000')
      expect(kept?.from).toBe('2026-12-20')
    }
  })
})
