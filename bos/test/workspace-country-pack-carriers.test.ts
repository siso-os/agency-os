// Offline tests for CountryPack GHTK & Viettel Post carrier booking through the server door and MakeForm.
// Zero network calls: all carrier HTTP replies are stubbed via `serve({ fetch })`.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Order, Person } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://shop.test'
const folders: string[] = []
const opened: Served[] = []

afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'os-vn-carrier-'))
  folders.push(dir)
  return dir
}

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({
  id,
  name: id,
  role: '',
  team: '',
  email: `${id}@shop.test`,
  access: 'member',
  ...part,
})

function makeHeld(lang: 'en' | 'vi' = 'vi'): Held {
  const base = bare({ name: 'Tiệm Gốm Nam', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'owner1', name: 'Minh' })
  const house = {
    ...base.house![0]!,
    lang,
    head: '1 Tràng Tiền, Phường Hoàn Kiếm, Thành phố Hà Nội',
  }
  const order1: Order = {
    id: 'ord-1',
    number: 'HD000001',
    who: 'Nguyễn Văn Mẫu',
    state: 'confirmed',
    currency: 'VND',
    lines: [{ id: 'l1', words: 'Nồi gốm 24cm', count: 1, price: 650_000, tax: '0' }],
    steps: [{ id: 'st1', to: 'confirmed', by: 'owner1', at: 1 }],
    by: 'owner1',
    at: 1,
  }
  const order2: Order = {
    ...order1,
    id: 'ord-2',
    number: 'HD000002',
  }
  return {
    ...base,
    house: [house],
    person: [...base.person!, PERSON('guest1', { access: 'guest' })],
    order: [order1, order2],
  }
}

async function req(os: Served, method: string, path: string, body?: unknown, who = 'owner1') {
  return os.fetch(
    new Request(AT + path, {
      method,
      headers: {
        'x-who': who,
        ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    '127.0.0.1',
  )
}

describe('CountryPack GHTK & Viettel Post carrier booking (offline)', () => {
  it('returns clear EN/VI message when carrier key is not set and hides carriers when pack is off', async () => {
    const osOff = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('vi'),
      who: (r) => r.headers.get('x-who') ?? 'owner1',
    })
    opened.push(osOff)
    expect((await req(osOff, 'POST', '/api/pack/carriers/book', { carrier: 'ghtk', orderId: 'ord-1', name: 'A', place: '1 St' })).status).toBe(404)

    const osVi = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('vi'),
      countryPack: createVietnamCountryPack(),
      env: () => undefined,
      who: (r) => r.headers.get('x-who') ?? 'owner1',
    })
    opened.push(osVi)

    const hello = (await (await req(osVi, 'GET', '/api/hello')).json()) as {
      pack?: { carrierStatus?: { id: string; configured: boolean }[] }
    }
    expect(hello.pack?.carrierStatus).toEqual([
      expect.objectContaining({ id: 'ghtk', configured: false }),
      expect.objectContaining({ id: 'vtp', configured: false }),
    ])

    const missingVi = await req(osVi, 'POST', '/api/pack/carriers/book', {
      carrier: 'ghtk',
      orderId: 'ord-1',
      name: 'Nguyễn Văn Mẫu',
      place: '12 Phố Huế, Phường Ba Đình, Thành phố Hà Nội',
    })
    expect(missingVi.status).toBe(422)
    expect(((await missingVi.json()) as { why: string }).why).toContain('SHIP_GHTK_TOKEN')

    const osEn = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('en'),
      countryPack: createVietnamCountryPack(),
      env: () => undefined,
      who: (r) => r.headers.get('x-who') ?? 'owner1',
    })
    opened.push(osEn)
    const missingEn = await req(osEn, 'POST', '/api/pack/carriers/book', {
      carrier: 'vtp',
      orderId: 'ord-1',
      name: 'Sample Buyer',
      place: '12 Oak St',
    })
    expect(missingEn.status).toBe(422)
    expect(((await missingEn.json()) as { why: string }).why).toContain('SHIP_VTP_TOKEN')
  })

  it('books GHTK and Viettel Post parcels matching masked app payload shapes without network calls', async () => {
    const calls: { url: string; method: string; headers: Record<string, string>; body: unknown }[] = []
    const stubFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const method = init?.method ?? 'GET'
      const headers = Object.fromEntries(new Headers(init?.headers).entries())
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null
      calls.push({ url, method, headers, body })

      if (url.includes('/services/shipment/v2/partner_id:')) {
        return new Response(JSON.stringify({ success: false, message: 'Không tìm thấy đơn hàng' }), { status: 200 })
      }
      if (url.endsWith('/services/shipment/order')) {
        return new Response(
          JSON.stringify({
            success: true,
            order: { label: 'S1.A1.2001234567', fee: 30400, estimated_deliver_time: '2026-12-30' },
          }),
          { status: 200 },
        )
      }
      if (url.endsWith('/order/createOrder')) {
        return new Response(
          JSON.stringify({
            status: 200,
            error: false,
            data: { ORDER_NUMBER: 'VTP99887766', MONEY_TOTAL: 41800, KPI_HT: '24 giờ' },
          }),
          { status: 200 },
        )
      }
      return new Response(JSON.stringify({ error: 'unexpected url' }), { status: 404 })
    }) as typeof fetch

    const envMap: Record<string, string> = {
      SHIP_GHTK_TOKEN: 'ghtk-test-token',
      SHIP_GHTK_CLIENT_SOURCE: 'S123',
      SHIP_VTP_TOKEN: 'vtp-test-token',
      SHIP_FROM_PHONE: '0900000001',
    }
    const os = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('vi'),
      countryPack: createVietnamCountryPack(),
      env: (k) => envMap[k],
      fetch: stubFetch,
      who: (r) => r.headers.get('x-who') ?? 'owner1',
    })
    opened.push(os)

    const hello = (await (await req(os, 'GET', '/api/hello')).json()) as {
      pack?: { carrierStatus?: { id: string; configured: boolean }[] }
    }
    expect(hello.pack?.carrierStatus).toEqual([
      expect.objectContaining({ id: 'ghtk', configured: true }),
      expect.objectContaining({ id: 'vtp', configured: true }),
    ])

    // 1. GHTK booking
    const ghtkRes = await req(os, 'POST', '/api/pack/carriers/book', {
      carrier: 'ghtk',
      orderId: 'ord-1',
      name: 'Nguyễn Văn Mẫu',
      phone: '0900000002',
      place: '12 Phố Huế, Phường Ba Đình, Thành phố Hà Nội',
      grams: 1200,
      cod: 650_000,
      note: 'Gọi trước',
      province: 'Thành phố Hà Nội',
      ward: 'Quận Ba Đình:Phường Ba Đình',
      fromProvince: 'Thành phố Hà Nội',
      fromWard: 'Quận Hoàn Kiếm:Phường Hoàn Kiếm',
    })
    expect(ghtkRes.status).toBe(200)
    const ghtkBooked = (await ghtkRes.json()) as { parcel: { id: string; carrier: string; code: string; fee: number; steps: { from: string }[] } }
    expect(ghtkBooked.parcel).toMatchObject({
      carrier: 'ghtk',
      code: 'S1.A1.2001234567',
      fee: 30400,
    })
    expect(ghtkBooked.parcel.steps[0]?.from).toBe('carrier')

    const ghtkCreate = calls.find((c) => c.url.endsWith('/services/shipment/order'))!
    expect(ghtkCreate.headers).toMatchObject({ token: 'ghtk-test-token', 'x-client-source': 'S123' })
    expect(ghtkCreate.body).toMatchObject({
      products: [{ name: 'Nồi gốm 24cm', quantity: 1, weight: 1.2 }],
      order: {
        id: 'HD000001-1',
        pick_province: 'Thành phố Hà Nội',
        pick_district: 'Quận Hoàn Kiếm',
        pick_ward: 'Phường Hoàn Kiếm',
        province: 'Thành phố Hà Nội',
        district: 'Quận Ba Đình',
        ward: 'Phường Ba Đình',
        hamlet: 'Khác',
        is_freeship: 1,
        pick_money: 650_000,
        transport: 'road',
      },
    })

    // Duplicate booking for the same order is blocked
    const dup = await req(os, 'POST', '/api/pack/carriers/book', {
      carrier: 'ghtk',
      orderId: 'ord-1',
      name: 'Nguyễn Văn Mẫu',
      place: '12 Phố Huế, Phường Ba Đình, Thành phố Hà Nội',
    })
    expect(dup.status).toBe(409)

    // 2. Viettel Post booking
    const vtpRes = await req(os, 'POST', '/api/pack/carriers/book', {
      carrier: 'vtp',
      orderId: 'ord-2',
      name: 'Nguyễn Văn Mẫu',
      phone: '0900000002',
      place: '12 Phố Huế',
      grams: 1200,
      cod: 650_000,
      note: 'Gọi trước',
      province: '201',
      ward: '1488:20101',
      fromProvince: '201',
      fromWard: '1442:20109',
    })
    expect(vtpRes.status).toBe(200)
    const vtpBooked = (await vtpRes.json()) as { parcel: { carrier: string; code: string; fee: number } }
    expect(vtpBooked.parcel).toMatchObject({
      carrier: 'vtp',
      code: 'VTP99887766',
      fee: 41800,
    })

    const vtpCreate = calls.find((c) => c.url.endsWith('/order/createOrder'))!
    expect(vtpCreate.headers).toMatchObject({ token: 'vtp-test-token' })
    expect(vtpCreate.body).toMatchObject({
      ORDER_NUMBER: 'HD000002-1',
      SENDER_PROVINCE: 201,
      SENDER_DISTRICT: 1442,
      SENDER_WARD: 20109,
      RECEIVER_PROVINCE: 201,
      RECEIVER_DISTRICT: 1488,
      RECEIVER_WARD: 20101,
      PRODUCT_WEIGHT: 1200,
      MONEY_COLLECTION: 650_000,
      PRODUCT_TYPE: 'HH',
      NATIONAL_TYPE: 1,
      ORDER_SERVICE: 'VCN',
      ORDER_PAYMENT: 3,
      LIST_ITEM: [{ PRODUCT_NAME: 'Nồi gốm 24cm', PRODUCT_QUANTITY: 1 }],
    })

    // 3. Guest cannot book parcels (404, zero extra carrier calls)
    const beforeCalls = calls.length
    const denied = await req(
      os,
      'POST',
      '/api/pack/carriers/book',
      { carrier: 'ghtk', orderId: 'ord-2', name: 'X', place: 'Y' },
      'guest1',
    )
    expect(denied.status).toBe(404)
    expect(calls.length).toBe(beforeCalls)

    // 4. Planted SSRF fault: non-allowlisted or metadata baseUrl is rejected fail-closed with 400 and ZERO fetch calls
    const ssrfRes = await req(os, 'POST', '/api/pack/carriers/book', {
      carrier: 'ghtk',
      orderId: 'ord-2',
      name: 'Nguyễn Văn Mẫu',
      place: '12 Phố Huế, Phường Ba Đình, Thành phố Hà Nội',
      baseUrl: 'http://169.254.169.254/latest/meta-data',
    })
    // Order ord-2 already has an active parcel or SSRF rejected — test on a fresh unshipped order too
    expect([400, 409]).toContain(ssrfRes.status)
    expect(calls.length).toBe(beforeCalls)
  })

  it('PLANTED FAULT: rejects SSRF baseUrl and malformed COD on /api/pack/carriers/book before any outbound fetch', async () => {
    let fetchCalls = 0
    const spyFetch = (async () => {
      fetchCalls += 1
      return new Response('{}', { status: 200 })
    }) as typeof fetch

    const os = await serve({
      keep: sqliteKeep(folder()),
      first: () => makeHeld('en'),
      countryPack: createVietnamCountryPack(),
      env: (k) => (k === 'SHIP_GHTK_TOKEN' ? 'ghtk-tok' : k === 'SHIP_VTP_TOKEN' ? 'vtp-tok' : undefined),
      fetch: spyFetch,
      who: () => 'owner1',
    })
    opened.push(os)

    for (const badBaseUrl of [
      'http://169.254.169.254/latest/meta-data',
      'http://127.0.0.1:8080',
      'https://evil.example.com',
      'https://partner.viettelpost.vn.evil.com',
    ]) {
      const res = await req(os, 'POST', '/api/pack/carriers/book', {
        carrier: 'ghtk',
        orderId: 'ord-1',
        name: 'Sample Buyer',
        place: '12 Oak St, Ba Dinh, Ha Noi',
        baseUrl: badBaseUrl,
      })
      expect(res.status, `must block ${badBaseUrl}`).toBe(400)
    }

    // Malformed COD (> order total or negative) is rejected with 400 before outbound call
    const negCod = await req(os, 'POST', '/api/pack/carriers/book', {
      carrier: 'vtp',
      orderId: 'ord-1',
      name: 'Sample Buyer',
      place: '12 Oak St',
      cod: -100,
    })
    expect(negCod.status).toBe(400)
    expect(fetchCalls).toBe(0)
  })
})
