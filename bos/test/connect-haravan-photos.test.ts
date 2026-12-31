// @vitest-environment node
// origin: siso build. Bulk product photo approval from a made-up Haravan shop and supplier file on localhost:
// read-only shop access, SKU matching, content-hash deduplication, no-photo-first ordering, workspace media persistence,
// batch undo, fault tolerance (429 / unreachable), and server-side RBAC + supplier/cost hiding.
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as haravan from '../workspace/connect/haravan/server.ts'
import type { Held, Person, Role, Row, Supply, Pair, Table } from '../workspace/src/base/model.ts'
import type { OwnDoor } from '../workspace/src/server/own.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { bare } from '../workspace/src/bare.ts'

const AT = 'http://shop.test'
const SECRET = 'fake-hook-word'
const SINCE = '2026-01-02T22:00:00+07:00'
const { default: open, ...door } = haravan
const own = { haravan: { open, ...door } as OwnDoor }

/** Distinct valid 1x1-style PNG bytes for each index (valid PNG header + IHDR + IDAT-like payload + IEND). */
function fakePng(seed: number): Uint8Array<ArrayBuffer> {
  // Minimal valid PNG structure with unique uncompressed deflate payload inside IDAT (valid CRC32).
  const crcTable = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crcTable[i] = c >>> 0
  }
  const crc32 = (buf: Uint8Array) => {
    let c = 0xffffffff
    for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length)
    const view = new DataView(out.buffer)
    view.setUint32(0, data.length)
    for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i)
    out.set(data, 8)
    view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
    return out
  }
  const r = (seed * 53) % 255
  const g = (seed * 97) % 255
  const b = (seed * 193) % 255
  const ihdr = new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])
  // Uncompressed zlib block for 1 RGB pixel (filter byte 0 + R, G, B)
  const raw = new Uint8Array([0, r, g, b])
  const z = new Uint8Array(2 + 5 + raw.length + 4)
  z[0] = 0x78
  z[1] = 0x01
  z[2] = 0x01 // final uncompressed block
  z[3] = raw.length & 0xff
  z[4] = (raw.length >> 8) & 0xff
  z[5] = ~raw.length & 0xff
  z[6] = (~raw.length >> 8) & 0xff
  z.set(raw, 7)
  let s1 = 1
  let s2 = 0
  for (const byte of raw) {
    s1 = (s1 + byte) % 65521
    s2 = (s2 + s1) % 65521
  }
  const adler = ((s2 << 16) | s1) >>> 0
  new DataView(z.buffer).setUint32(7 + raw.length, adler)
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', z),
    chunk('IEND', new Uint8Array(0)),
  ]
  const total = parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(new ArrayBuffer(total))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

const PRODUCTS_TABLE: Table = {
  id: 'goods',
  name: 'Sản phẩm',
  one: 'Sản phẩm',
  icon: 'Package:info',
  order: 0,
  by: 'me',
  at: 1,
  fields: [
    { id: 'name', name: 'Tên sản phẩm', type: 'text' },
    { id: 'sku', name: 'Mã hàng', type: 'text' },
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
    { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
    { id: 'pic', name: 'Ảnh', type: 'picture' },
    { id: 'left', name: 'Tồn kho', type: 'number' },
    { id: 'online', name: 'Đăng bán', type: 'check' },
  ],
  views: [{ id: 'all', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: [] }],
  stock: { field: 'left', cost: 'cost', moves: [] },
  sell: { price: 'price', picture: 'pic', code: 'sku', online: 'online' },
}

const SUPPLIERS_TABLE: Table = {
  id: 'suppliers',
  name: 'Nhà cung cấp',
  one: 'Nhà cung cấp',
  icon: 'Truck:info',
  order: 1,
  by: 'me',
  at: 1,
  fields: [{ id: 'name', name: 'Tên', type: 'text' }],
  views: [{ id: 'all', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: [] }],
}

let folder: string
let os: Served
let api: Server
let baseUrl: string
let asked: { method: string; path: string }[]
let shopProducts: object[]
let imageMap: Map<string, Uint8Array<ArrayBuffer>>
let failPage: number | null
let failStatus: number
let imagesRemoved: boolean

const jsonReq = (cookie: string, path: string, body?: unknown) =>
  os.fetch(
    new Request(`${AT}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        origin: AT,
        cookie,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    '203.0.113.10',
  )

async function signIn(personId?: string): Promise<string> {
  const link = personId ? await os.link(personId) : await os.link()
  const code = link.split('/').at(-1)!
  const got = await os.fetch(
    new Request(`${AT}/api/door`, {
      method: 'POST',
      headers: { origin: AT, 'content-type': 'application/json' },
      body: JSON.stringify({ link: code }),
    }),
    '203.0.113.10',
  )
  return got.headers.get('set-cookie')?.split(';')[0] ?? ''
}

function buildWorld(opts: { includeSupplier?: boolean; extraPeople?: Person[]; roles?: Role[] } = {}) {
  const rows: Row[] = []
  const files: NonNullable<Held['file']> = []
  const seedMedia = new Map<string, Uint8Array<ArrayBuffer>>()
  const total = 60
  shopProducts = []

  // Products 1..30: NO existing photo, shop HAS a new photo -> 30 offered (missing photo first)
  // Products 31..40: ALREADY have the exact same photo content (kept locally, under a DIFFERENT URL on Haravan) -> 0 offered
  // Products 41..60: no photo on shop -> 0 offered
  for (let i = 1; i <= total; i += 1) {
    const sku = `SKU-${String(i).padStart(3, '0')}`
    const rowId = `prod-${i}`
    const imgBytes = fakePng(i)
    const values: Record<string, unknown> = {
      name: `Sản phẩm mẫu ${String(i).padStart(2, '0')}`,
      sku,
      price: 150000 + i * 1000,
      cost: 80000 + i * 500,
      online: true,
    }
    if (i <= 40) {
      const urlPath = i >= 31 ? `/img/renamed-${i}.png` : `/img/shop-${i}.png`
      imageMap.set(urlPath, imgBytes)
      shopProducts.push({
        id: 1000 + i,
        title: `Sản phẩm ${i}`,
        image: { id: 2000 + i, src: `${baseUrl}${urlPath}` },
        images: [{ id: 2000 + i, src: `${baseUrl}${urlPath}`, position: 1, variant_ids: [3000 + i] }],
        variants: [{ id: 3000 + i, sku, title: 'Mặc định', image_id: 2000 + i, price: 150000 }],
      })
    }
    if (i >= 31 && i <= 40) {
      // Stored locally WITHOUT a cached print hash to prove content hashing runs against stored bytes,
      // and Haravan serves identical bytes from a DIFFERENT URL path (`/img/renamed-${i}.png`).
      const fid = `existing-file-${i}`
      files.push({
        id: fid,
        name: `old-local-${i}.png`,
        folder: null,
        type: 'image/png',
        size: imgBytes.byteLength,
        by: 'me',
        at: 1,
        shows: [rowId],
      })
      seedMedia.set(fid, imgBytes)
      values.pic = `kept:${fid}`
    }
    rows.push({
      id: rowId,
      table: 'goods',
      order: i,
      values,
      by: 'me',
      at: 1,
      made: 1,
    })
  }

  const base = bare({ name: 'Sample Shop', currency: 'VND', lang: 'vi', places: ['+haravan'] })
  const people: Person[] = [...(base.person ?? []), ...(opts.extraPeople ?? [])]
  const held: Held = {
    ...base,
    person: people,
    role: opts.roles ?? [],
    table: [PRODUCTS_TABLE, ...(opts.includeSupplier ? [SUPPLIERS_TABLE] : [])],
    row: [
      ...rows,
      ...(opts.includeSupplier
        ? [{ id: 'sup-1', table: 'suppliers', order: 0, values: { name: 'Nhà cung cấp Bắc' }, by: 'me', at: 1, made: 1 }]
        : []),
    ],
    file: files,
    ...(opts.includeSupplier
      ? {
          supply: [
            {
              id: 'list-1',
              name: 'Bảng giá tháng 1',
              seller: 'sup-1',
              way: 'file' as const,
              currency: 'VND',
              lines: [
                {
                  code: 'SP-NCC-41',
                  name: 'Sản phẩm mẫu 41',
                  price: 75000,
                  picture: `${baseUrl}/sup-img/sup-41.png`,
                },
              ],
              reads: [],
              changes: [],
              by: 'me',
              at: 1,
            } satisfies Supply,
          ],
          pair: [
            {
              id: 'sup-1:SP-NCC-41',
              seller: 'sup-1',
              code: 'SP-NCC-41',
              steps: [{ id: 'st-1', to: 'held', row: 'prod-41', by: 'me', at: 1, how: 'code' }],
              by: 'me',
              at: 1,
            } satisfies Pair,
          ],
        }
      : {}),
  }
  if (opts.includeSupplier) imageMap.set('/sup-img/sup-41.png', fakePng(99))
  return { held, seedMedia }
}

async function startServer(opts: { includeSupplier?: boolean; extraPeople?: Person[]; roles?: Role[]; apiOverride?: string } = {}) {
  const { held, seedMedia } = buildWorld(opts)
  const keep = sqliteKeep(join(folder, 'os.sqlite'))
  for (const [id, bytes] of seedMedia) {
    await keep.putFile(id, { bytes, type: 'image/png', by: 'me' })
  }
  os = await serve({
    keep,
    first: () => held,
    own,
    address: AT,
    env: (name) =>
      ({
        HARAVAN_WEBHOOK_SECRET: SECRET,
        HARAVAN_SINCE: SINCE,
        HARAVAN_ACCESS_TOKEN: 'fake-token-for-local-test',
        HARAVAN_API: opts.apiOverride ?? `${baseUrl}/com`,
      } as Record<string, string>)[name],
  })
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'haravan-photos-'))
  asked = []
  shopProducts = []
  imageMap = new Map()
  failPage = null
  failStatus = 429
  imagesRemoved = false

  api = createServer((req, res) => {
    const rawUrl = req.url ?? '/'
    asked.push({ method: req.method ?? 'GET', path: rawUrl })
    const url = new URL(rawUrl, 'http://127.0.0.1')

    if (url.pathname.startsWith('/img/') || url.pathname.startsWith('/sup-img/')) {
      if (imagesRemoved) {
        res.writeHead(404)
        res.end('gone')
        return
      }
      const bytes = imageMap.get(url.pathname)
      if (!bytes) {
        res.writeHead(404)
        res.end('not found')
        return
      }
      res.writeHead(200, { 'content-type': 'image/png' })
      res.end(bytes)
      return
    }

    if (url.pathname === '/com/products.json') {
      const page = Number(url.searchParams.get('page') ?? '1')
      const limit = Number(url.searchParams.get('limit') ?? '50')
      if (failPage !== null && page === failPage) {
        if (failStatus === 429) res.setHeader('retry-after', '3')
        res.writeHead(failStatus, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ errors: 'limited' }))
        return
      }
      const start = (page - 1) * limit
      const slice = shopProducts.slice(start, start + limit)
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ products: slice }))
      return
    }

    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ errors: 'not found' }))
  })
  await new Promise<void>((done) => api.listen(0, '127.0.0.1', done))
  baseUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}`
})

afterEach(async () => {
  if (os) await os.close()
  await new Promise((done) => api.close(done))
  rmSync(folder, { recursive: true, force: true })
})

describe('bulk product photo approval from Haravan and supplier files', () => {
  it('60 products, 40 with shop photos, 10 already used (different URL, same bytes) -> offers 30 -> accept all -> 30 served over HTTP even after shop removal -> undo batch -> back to before', async () => {
    await startServer()
    const cookie = await signIn()

    // 1. Read photos from fake Haravan
    const readRes = await jsonReq(cookie, '/api/own/haravan/photos/read', {})
    expect(readRes.status).toBe(200)
    const readBody = (await readRes.json()) as { status: string; added: number; totalPending: number }
    expect(readBody.status).toBe('ok')
    expect(readBody.added).toBe(30)
    expect(readBody.totalPending).toBe(30)

    // 2. Reading twice offers nothing twice
    const readAgain = await jsonReq(cookie, '/api/own/haravan/photos/read', {})
    expect(readAgain.status).toBe(200)
    const againBody = (await readAgain.json()) as { added: number; totalPending: number }
    expect(againBody.added).toBe(0)
    expect(againBody.totalPending).toBe(30)

    // 3. List offers exactly 30 items, all missing-photo products first, no cost prices
    const listRes = await jsonReq(cookie, '/api/own/haravan/photos?limit=100')
    expect(listRes.status).toBe(200)
    const list = (await listRes.json()) as { total: number; items: { id: string; rowId: string; hasPhoto: boolean; source: string }[] }
    expect(list.total).toBe(30)
    expect(list.items).toHaveLength(30)
    expect(list.items.every((item) => !item.hasPhoto && item.source === 'haravan')).toBe(true)
    expect(JSON.stringify(list)).not.toContain('"cost"')

    // 4. Accept all 30 -> stored in workspace media
    const acceptRes = await jsonReq(cookie, '/api/own/haravan/photos/accept', { all: true })
    expect(acceptRes.status).toBe(200)
    const accepted = (await acceptRes.json()) as { batchId: string; accepted: number; failed: number }
    expect(accepted.accepted).toBe(30)
    expect(accepted.failed).toBe(0)
    expect(accepted.batchId).toBeTruthy()

    // 5. Remove ALL pictures on the fake Haravan shop: accepted photos must survive in workspace media over HTTP
    imagesRemoved = true
    const storedFileIds: string[] = []
    for (let i = 1; i <= 30; i += 1) {
      const row = os.box.one('row', `prod-${i}`)!
      const ref = String(row.values.pic ?? '')
      expect(ref.startsWith('kept:'), `prod-${i} should reference kept: media`).toBe(true)
      const fid = ref.slice(5)
      storedFileIds.push(fid)
      const imgRes = await jsonReq(cookie, `/api/files/${fid}`)
      expect(imgRes.status, `/api/files/${fid} should return 200`).toBe(200)
      expect(imgRes.headers.get('content-type')).toBe('image/png')
      const bytes = new Uint8Array(await imgRes.arrayBuffer())
      expect(bytes).toEqual(fakePng(i))
    }

    // Reading again after acceptance still offers nothing twice
    const afterAcceptRead = await jsonReq(cookie, '/api/own/haravan/photos/read', {})
    const afterAcceptBody = (await afterAcceptRead.json()) as { added: number; totalPending: number }
    expect(afterAcceptBody.added).toBe(0)
    expect(afterAcceptBody.totalPending).toBe(0)

    // 6. Undo the whole batch -> back to before (no photos on prod-1..30, files removed, 30 pending again)
    const undoRes = await jsonReq(cookie, '/api/own/haravan/photos/undo', { batchId: accepted.batchId })
    expect(undoRes.status).toBe(200)
    const undone = (await undoRes.json()) as { undone: number }
    expect(undone.undone).toBe(30)

    for (let i = 1; i <= 30; i += 1) {
      const row = os.box.one('row', `prod-${i}`)!
      expect(row.values.pic).toBeUndefined()
    }
    for (const fid of storedFileIds) {
      const gone = await jsonReq(cookie, `/api/files/${fid}`)
      expect(gone.status).toBe(404)
    }
    const backList = (await (await jsonReq(cookie, '/api/own/haravan/photos?limit=100')).json()) as { total: number }
    expect(backList.total).toBe(30)

    // 7. Fake shop received NO write requests at all (GET only)
    expect(asked.length).toBeGreaterThan(0)
    expect(asked.filter((r) => r.method !== 'GET')).toEqual([])
  })

  it('puts missing-photo products first, combines supplier file photos, hides supplier names and refuses sellers without product rights', async () => {
    const sellerRole: Role = {
      id: 'role-seller',
      name: 'Bán hàng',
      icon: 'User:info',
      order: 1,
      opens: ['goods', 'files', 'haravan'],
      parts: {},
      tables: { goods: { sees: 'all', add: false, change: false, drop: false, columns: { cost: 'hidden' } } },
      hideSuppliers: true,
      by: 'me',
      at: 1,
    }
    const editorNoSupRole: Role = {
      id: 'role-editor-nosup',
      name: 'Biên tập ảnh',
      icon: 'Image:info',
      order: 2,
      opens: ['goods', 'files', 'haravan'],
      parts: {},
      tables: { goods: { sees: 'all', add: false, change: true, drop: false, columns: { cost: 'hidden' } } },
      hideSuppliers: true,
      by: 'me',
      at: 1,
    }
    await startServer({
      includeSupplier: true,
      roles: [sellerRole, editorNoSupRole],
      extraPeople: [
        { id: 'seller-1', name: 'Nhân viên bán', role: 'Bán hàng', team: '', email: '', access: 'member', roles: ['role-seller'] },
        { id: 'editor-1', name: 'Nhân viên ảnh', role: 'Biên tập ảnh', team: '', email: '', access: 'member', roles: ['role-editor-nosup'] },
      ],
    })
    // Give prod-1 an existing photo different from Haravan's so prod-2..30 have NO photo and prod-1 HAS a photo.
    const alt = fakePng(250)
    os.box.put('file', { id: 'alt-1', name: 'alt.png', folder: null, type: 'image/png', size: alt.byteLength, by: 'me', at: 1, shows: ['prod-1'] })
    const p1 = os.box.one('row', 'prod-1')!
    os.box.patch('row', 'prod-1', { values: { ...p1.values, pic: 'kept:alt-1' } })

    const ownerCookie = await signIn()
    await jsonReq(ownerCookie, '/api/own/haravan/photos/read', {})

    // Owner sees BOTH Haravan and supplier photos; missing-photo products come first (prod-1 with photo is last)
    const ownerList = (await (await jsonReq(ownerCookie, '/api/own/haravan/photos?limit=100')).json()) as {
      total: number
      canSeeSuppliers: boolean
      items: { id: string; rowId: string; hasPhoto: boolean; source: string; sourceLabel: string }[]
    }
    expect(ownerList.canSeeSuppliers).toBe(true)
    expect(ownerList.items.some((i) => i.source === 'supplier' && i.sourceLabel.includes('Nhà cung cấp Bắc'))).toBe(true)
    expect(ownerList.items.some((i) => i.source === 'haravan')).toBe(true)
    const firstWithPhoto = ownerList.items.findIndex((i) => i.hasPhoto)
    expect(firstWithPhoto).toBeGreaterThan(0)
    expect(ownerList.items.slice(firstWithPhoto).every((i) => i.hasPhoto)).toBe(true)
    expect(JSON.stringify(ownerList)).not.toContain('75000') // no cost price

    // Seller without product edit rights is REFUSED by the server on every endpoint
    const sellerCookie = await signIn('seller-1')
    expect((await jsonReq(sellerCookie, '/api/own/haravan/photos')).status).toBe(403)
    expect((await jsonReq(sellerCookie, '/api/own/haravan/photos/read', {})).status).toBe(403)
    expect((await jsonReq(sellerCookie, '/api/own/haravan/photos/accept', { all: true })).status).toBe(403)
    expect((await jsonReq(sellerCookie, '/api/own/haravan/photos/refuse', { all: true })).status).toBe(403)
    expect((await jsonReq(sellerCookie, '/api/own/haravan/photos/undo', { batchId: 'x' })).status).toBe(403)
    expect((await jsonReq(sellerCookie, `/api/own/haravan/photos/preview?id=${encodeURIComponent(ownerList.items[0]!.id)}`)).status).toBe(403)

    // Editor with hideSuppliers sees Haravan offers only, NO supplier name and NO cost price
    const editorCookie = await signIn('editor-1')
    const edRes = await jsonReq(editorCookie, '/api/own/haravan/photos?limit=100')
    expect(edRes.status).toBe(200)
    const edText = await edRes.text()
    expect(edText).not.toContain('Nhà cung cấp Bắc')
    expect(edText).not.toContain('sup-1')
    expect(edText).not.toContain('SP-NCC-41')
    const edList = JSON.parse(edText) as { canSeeSuppliers: boolean; items: { source: string }[] }
    expect(edList.canSeeSuppliers).toBe(false)
    expect(edList.items.every((i) => i.source === 'haravan')).toBe(true)

    const supOffer = ownerList.items.find((i) => i.source === 'supplier')!
    expect((await jsonReq(editorCookie, `/api/own/haravan/photos/preview?id=${encodeURIComponent(supOffer.id)}`)).status).toBe(403)
    expect((await jsonReq(editorCookie, '/api/own/haravan/photos/accept', { ids: [supOffer.id] })).status).toBe(403)
    expect(asked.filter((r) => r.method !== 'GET')).toEqual([])
  })

  it('keeps what was read on 429 rate limit and unreachable shop, reports plain Vietnamese, and resumes later', async () => {
    // 70 products so page 1 has 50 and page 2 has 20
    await startServer()
    for (let i = 41; i <= 70; i += 1) {
      const sku = `SKU-${String(i).padStart(3, '0')}`
      if (i > 60) {
        os.box.put('row', { id: `prod-${i}`, table: 'goods', order: i, values: { name: `Sản phẩm ${i}`, sku, price: 100000, online: true }, by: 'me', at: 1, made: 1 })
      }
      const urlPath = `/img/extra-${i}.png`
      imageMap.set(urlPath, fakePng(i))
      shopProducts.push({
        id: 1000 + i,
        title: `Sản phẩm ${i}`,
        images: [{ id: 2000 + i, src: `${baseUrl}${urlPath}`, position: 1, variant_ids: [3000 + i] }],
        variants: [{ id: 3000 + i, sku, image_id: 2000 + i }],
      })
    }

    const cookie = await signIn()
    failPage = 2
    failStatus = 429
    const limited = (await (await jsonReq(cookie, '/api/own/haravan/photos/read', {})).json()) as {
      status: string
      added: number
      totalPending: number
      fault?: { kind: string; message: { vi: string } }
      sync: { nextPage: number }
    }
    expect(limited.status).toBe('rate_limited')
    expect(limited.fault?.kind).toBe('rate_limited')
    expect(limited.fault?.message.vi).toMatch(/giới hạn/i)
    expect(limited.added).toBe(40) // 50 on page 1 minus 10 already-used content duplicates
    expect(limited.totalPending).toBe(40)
    expect(limited.sync.nextPage).toBe(2)

    // Resume after rate limit clears -> picks up page 2 (products 51..70)
    failPage = null
    const resumed = (await (await jsonReq(cookie, '/api/own/haravan/photos/read', { resume: true })).json()) as {
      status: string
      added: number
      totalPending: number
    }
    expect(resumed.status).toBe('ok')
    expect(resumed.added).toBe(20)
    expect(resumed.totalPending).toBe(60)

    // Unreachable shop (503) never blocks the page and keeps all 60 offers
    failPage = 1
    failStatus = 503
    const down = (await (await jsonReq(cookie, '/api/own/haravan/photos/read', {})).json()) as {
      status: string
      totalPending: number
      fault?: { message: { vi: string } }
    }
    expect(down.status).toBe('unreachable')
    expect(down.fault?.message.vi).toMatch(/không kết nối/i)
    expect(down.totalPending).toBe(60)
    expect(asked.filter((r) => r.method !== 'GET')).toEqual([])
  })
})
