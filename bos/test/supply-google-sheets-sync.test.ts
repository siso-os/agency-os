import { createVerify, generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  createGoogleSheetsAuth,
  GoogleAuthError,
  parseServiceAccountJson,
  signServiceAccountJwt,
  type GoogleServiceAccount,
} from '../workspace/src/supply/google-sheets-auth.ts'
import {
  computeSnapshotChecksum,
  createGoogleSheetPoller,
  DEFAULT_POLL_INTERVAL_MS,
  evaluateSafetyHolds,
  isSupplierRestrictedViewer,
  mapSheetRowsWithColumnMap,
  redactSupplierStockForViewer,
  type GoogleSheetSourceConfig,
  type SupplierStockLine,
} from '../workspace/src/supply/google-sheets-sync.ts'

// Ephemeral RSA keypair generated at test runtime — ZERO real credentials.
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})

const SYNTHETIC_SA: GoogleServiceAccount = {
  client_email: 'synthetic-sync@example-project.iam.gserviceaccount.test',
  private_key: privateKey,
  private_key_id: 'synthetic-kid-001',
  token_uri: 'https://oauth2.example.test/token',
}

const makeJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

describe('Google Sheets RS256 Service Account OAuth2 auth', () => {
  it('signs a valid RS256 JWT verifiable with the ephemeral public key', () => {
    const parsed = parseServiceAccountJson(JSON.stringify(SYNTHETIC_SA))
    const nowSec = 1_700_000_000
    const jwt = signServiceAccountJwt(parsed, { nowSec, ttlSec: 3600 })
    const parts = jwt.split('.')
    expect(parts).toHaveLength(3)

    const [encodedHeader, encodedPayload, encodedSig] = parts as [string, string, string]
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'))
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'))

    expect(header).toEqual({ alg: 'RS256', typ: 'JWT', kid: 'synthetic-kid-001' })
    expect(payload.iss).toBe(SYNTHETIC_SA.client_email)
    expect(payload.sub).toBe(SYNTHETIC_SA.client_email)
    expect(payload.aud).toBe(SYNTHETIC_SA.token_uri)
    expect(payload.scope).toBe('https://www.googleapis.com/auth/spreadsheets.readonly')
    expect(payload.iat).toBe(nowSec)
    expect(payload.exp).toBe(nowSec + 3600)

    const verifier = createVerify('RSA-SHA256')
    verifier.update(`${encodedHeader}.${encodedPayload}`)
    verifier.end()
    expect(verifier.verify(publicKey, Buffer.from(encodedSig, 'base64url'))).toBe(true)
  })

  it('caches access tokens and refreshes safely within expiry margin', async () => {
    let nowMs = 1_700_000_000_000
    let tokenCalls = 0
    const auth = createGoogleSheetsAuth(JSON.stringify(SYNTHETIC_SA), {
      now: () => nowMs,
      expiryMarginMs: 120_000,
      fetch: async (url, init) => {
        tokenCalls++
        expect(String(url)).toBe(SYNTHETIC_SA.token_uri)
        expect(init?.method).toBe('POST')
        const body = String(init?.body ?? '')
        expect(body).toMatch(/grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer/)
        return makeJsonResponse({ access_token: `synthetic-tok-${tokenCalls}`, expires_in: 3600 })
      },
    })

    expect(await auth.getAccessToken()).toBe('synthetic-tok-1')
    expect(tokenCalls).toBe(1)

    nowMs += 30 * 60 * 1000
    expect(await auth.getAccessToken()).toBe('synthetic-tok-1')
    expect(tokenCalls).toBe(1)

    nowMs += 29 * 60 * 1000
    expect(await auth.getAccessToken()).toBe('synthetic-tok-2')
    expect(tokenCalls).toBe(2)
  })

  it('rejects malformed service account JSON without leaking private key material', async () => {
    expect(() => parseServiceAccountJson('not-json')).toThrow(GoogleAuthError)
    const auth = createGoogleSheetsAuth(SYNTHETIC_SA, {
      fetch: async () => makeJsonResponse({ error: 'invalid_grant' }, 400),
    })
    await expect(auth.getAccessToken()).rejects.toThrow(GoogleAuthError)
    try {
      await auth.getAccessToken()
    } catch (err) {
      expect(err instanceof Error ? err.message : '').not.toMatch(/PRIVATE KEY|MII/)
    }
  })
})

describe('Multi-tab header mapping & SHA-256 content dedup', () => {
  const sourceTabA: GoogleSheetSourceConfig = {
    id: 101,
    supplierId: 1,
    supplierName: 'CANARY-SUPPLIER-ALPHA',
    name: 'Synthetic Sheet Tab A',
    sheetId: 'SYNTHETIC_SHEET_ID_0001',
    tab: 'Main Stock',
    headerRow: 3,
    columnMap: {
      code: 'Item Code',
      name: 'Product Name',
      quantity: 'Stock Qty',
      costPrice: 'Cost Price',
      retailPrice: 'Retail Price',
      barcode: 'Barcode',
      statusText: 'Status',
    },
    currency: 'VND',
    decimalMark: ',',
    active: true,
  }

  it('maps configured header row via columnMap and fails cleanly on missing required columns', () => {
    const values = [
      ['SUPPLIER STOCK SHEET'],
      ['Updated today'],
      ['Item Code', 'Product Name', 'Stock Qty', 'Cost Price', 'Retail Price', 'Barcode', 'Status'],
      ['SP-01', 'Synthetic Item One', '12', '100.000', '150.000', '893 460 000001', 'In stock'],
      ['SP-02', 'Synthetic Item Two', '0', '200.000', '280.000', '', 'Out of stock'],
    ]
    const mapped = mapSheetRowsWithColumnMap(values, sourceTabA)
    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    expect(mapped.lines).toHaveLength(2)
    expect(mapped.lines[0]).toEqual({
      code: 'SP-01',
      rowNumber: 4,
      name: 'Synthetic Item One',
      quantity: 12,
      costPrice: 100000,
      retailPrice: 150000,
      barcode: '893460000001',
      statusText: 'In stock',
      currency: 'VND',
      supplierId: 1,
      supplierName: 'CANARY-SUPPLIER-ALPHA',
    })

    const badValues = [
      ['Title'],
      ['Sub'],
      ['Product Name', 'Stock Qty'],
      ['Item Only', '5'],
    ]
    const failed = mapSheetRowsWithColumnMap(badValues, sourceTabA)
    expect(failed.ok).toBe(false)
    if (failed.ok) return
    expect(failed.error.code).toBe('MISSING_REQUIRED_COLUMNS')
    expect(failed.error.missingColumns).toContain('code')
  })

  it('keeps the words a supplier writes under the stock heading, and a number or a status column of its own wins', () => {
    const mapped = mapSheetRowsWithColumnMap([[''], [''], ['Item Code', 'Product Name', 'Stock Qty', 'Cost Price', 'Retail Price', 'Barcode', 'Status'],
      ['W-1', 'One', 'CÒN HÀNG', '', '', '', ''], ['W-2', 'Two', 'HẾT HÀNG', '', '', '', ''], ['W-3', 'Three', '4', '', '', '', ''], ['W-4', 'Four', 'xem ghi chú', '', '', '', 'Còn 1 cái'], ['W-5', 'Five', '', '', '', '', '']], sourceTabA)
    expect(mapped.ok && mapped.lines.map((line) => [line.code, line.quantity, line.statusText])).toEqual([['W-1', undefined, 'CÒN HÀNG'], ['W-2', undefined, 'HẾT HÀNG'], ['W-3', 4, undefined], ['W-4', undefined, 'Còn 1 cái'], ['W-5', undefined, undefined]])
  })

  it('skips DB writes via SHA-256 dedup when normalized payload is unchanged across polls', async () => {
    let nowMs = 1_700_000_000_000
    let writes = 0
    const sheetRows = [
      ['Banner'],
      [''],
      ['Item Code', 'Product Name', 'Stock Qty', 'Cost Price', 'Retail Price', 'Barcode', 'Status'],
      ['SP-01', 'Synthetic Item One', '10', '100.000', '150.000', '', 'In stock'],
      ['SP-02', 'Synthetic Item Two', '5', '200.000', '280.000', '', 'In stock'],
    ]

    const mockFetch: typeof globalThis.fetch = async (url) => {
      const s = String(url)
      if (s === SYNTHETIC_SA.token_uri) return makeJsonResponse({ access_token: 'tok-1', expires_in: 3600 })
      if (s.includes('SYNTHETIC_SHEET_ID_0001')) return makeJsonResponse({ values: sheetRows })
      return makeJsonResponse({ error: 'not found' }, 404)
    }

    const poller = createGoogleSheetPoller({
      serviceAccount: SYNTHETIC_SA,
      sources: [sourceTabA],
      fetch: mockFetch,
      now: () => nowMs,
      onApply: async () => {
        writes++
      },
    })

    expect(DEFAULT_POLL_INTERVAL_MS).toBe(30 * 60 * 1000)

    const r1 = await poller.pollSource(sourceTabA)
    expect(r1.status).toBe('applied')
    expect(writes).toBe(1)
    expect(r1.checksum).toHaveLength(64)

    nowMs += DEFAULT_POLL_INTERVAL_MS
    const r2 = await poller.pollSource(sourceTabA)
    expect(r2.status).toBe('skipped')
    expect(r2.checksum).toBe(r1.checksum)
    expect(writes).toBe(1)

    const h1 = computeSnapshotChecksum(r1.lines!)
    const h2 = computeSnapshotChecksum([...r1.lines!].reverse())
    expect(h1).toBe(h2)
  })

  it('polls multiple active tabs on pollDue, skips inactive sources, respects 30-min interval, and retries once on 401', async () => {
    let nowMs = 1_700_000_000_000
    let tokenFetches = 0
    let firstSheetCall = true
    const requestedUrls: string[] = []

    const tab1: GoogleSheetSourceConfig = {
      ...sourceTabA,
      id: 301,
      tab: 'Warehouse North',
      headerRow: 1,
      columnMap: { code: 'Code', name: 'Name', quantity: 'Qty', costPrice: 'Price' },
      active: true,
    }
    const tab2: GoogleSheetSourceConfig = {
      ...sourceTabA,
      id: 302,
      tab: 'Warehouse South',
      headerRow: 1,
      columnMap: { code: 'Code', name: 'Name', quantity: 'Qty', costPrice: 'Price' },
      active: true,
    }
    const tabOff: GoogleSheetSourceConfig = {
      ...sourceTabA,
      id: 303,
      tab: 'Archive',
      headerRow: 1,
      columnMap: { code: 'Code' },
      active: false,
    }

    const mockFetch: typeof globalThis.fetch = async (url) => {
      const s = String(url)
      if (s === SYNTHETIC_SA.token_uri) {
        tokenFetches++
        return makeJsonResponse({ access_token: `tok-${tokenFetches}`, expires_in: 3600 })
      }
      requestedUrls.push(s)
      if (firstSheetCall) {
        firstSheetCall = false
        return makeJsonResponse({ error: 'unauthorized' }, 401)
      }
      if (s.includes('Warehouse%20North')) {
        return makeJsonResponse({ values: [['Code', 'Name', 'Qty', 'Price'], ['NB-1', 'North Item', '4', '50000']] })
      }
      if (s.includes('Warehouse%20South')) {
        return makeJsonResponse({ values: [['Code', 'Name', 'Qty', 'Price'], ['NM-1', 'South Item', '9', '60000']] })
      }
      return makeJsonResponse({ values: [] })
    }

    const poller = createGoogleSheetPoller({
      serviceAccount: SYNTHETIC_SA,
      sources: [tab1, tab2, tabOff],
      fetch: mockFetch,
      now: () => nowMs,
    })

    const firstPass = await poller.pollDue()
    expect(firstPass).toHaveLength(2)
    expect(firstPass[0]!.status).toBe('applied')
    expect(firstPass[1]!.status).toBe('applied')
    expect(tokenFetches).toBe(2)
    expect(requestedUrls.some((u) => u.includes('Archive'))).toBe(false)

    nowMs += 10 * 60 * 1000
    expect(await poller.pollDue()).toHaveLength(0)

    nowMs += 20 * 60 * 1000
    const secondPass = await poller.pollDue()
    expect(secondPass).toHaveLength(2)
    expect(secondPass.every((r) => r.status === 'skipped')).toBe(true)
  })
})

describe('Safety holds: price_jump (>30%) and missing_skus (>10%)', () => {
  const makeLines = (count: number, price = 100_000): SupplierStockLine[] =>
    Array.from({ length: count }, (_, i) => ({
      code: `SKU-${i + 1}`,
      rowNumber: i + 2,
      name: `Synthetic Product ${i + 1}`,
      quantity: 10,
      costPrice: price,
      currency: 'VND',
    }))

  it('triggers price_jump hold when any mapped line price changes by > 30%', () => {
    const prior = makeLines(10, 100_000)
    const jumped = makeLines(10, 100_000)
    jumped[3] = { ...jumped[3]!, costPrice: 135_000 }

    const holds = evaluateSafetyHolds(prior, jumped)
    expect(holds).toHaveLength(1)
    expect(holds[0]!.code).toBe('price_jump')
    if (holds[0]!.code === 'price_jump') {
      expect(holds[0]!.breaches).toHaveLength(1)
      expect(holds[0]!.breaches[0]!.code).toBe('SKU-4')
      expect(holds[0]!.breaches[0]!.deltaPct).toBe(35)
    }

    const normal = makeLines(10, 100_000)
    normal[3] = { ...normal[3]!, costPrice: 120_000 }
    expect(evaluateSafetyHolds(prior, normal)).toEqual([])
  })

  it('triggers missing_skus hold when > 10% of previously present SKUs disappear in one pull', () => {
    const prior = makeLines(10, 100_000)
    const missingTwo = prior.slice(0, 8)
    const holds = evaluateSafetyHolds(prior, missingTwo)
    expect(holds).toHaveLength(1)
    expect(holds[0]!.code).toBe('missing_skus')
    if (holds[0]!.code === 'missing_skus') {
      expect(holds[0]!.missingCount).toBe(2)
      expect(holds[0]!.missingPct).toBe(20)
    }

    const missingOne = prior.slice(0, 9)
    expect(evaluateSafetyHolds(prior, missingOne)).toEqual([])
  })

  it('poller preserves prior accepted stock when safety holds trigger held_for_review', async () => {
    const source: GoogleSheetSourceConfig = {
      id: 202,
      supplierId: 2,
      supplierName: 'CANARY-SUPPLIER-BETA',
      name: 'Beta Sheet',
      sheetId: 'SYNTHETIC_SHEET_ID_0002',
      tab: 'Stock',
      headerRow: 1,
      columnMap: { code: 'Code', name: 'Name', quantity: 'Qty', costPrice: 'Price' },
      currency: 'VND',
      active: true,
    }
    const header = ['Code', 'Name', 'Qty', 'Price']
    let currentRows = [
      header,
      ...Array.from({ length: 10 }, (_, i) => [`B-${i + 1}`, `Item ${i + 1}`, '10', '100000']),
    ]
    let appliedCount = 0
    let heldCount = 0

    const poller = createGoogleSheetPoller({
      serviceAccount: SYNTHETIC_SA,
      sources: [source],
      fetch: async (url) => {
        if (String(url) === SYNTHETIC_SA.token_uri) return makeJsonResponse({ access_token: 'tok-beta', expires_in: 3600 })
        return makeJsonResponse({ values: currentRows })
      },
      onApply: async () => { appliedCount++ },
      onHold: async () => { heldCount++ },
    })

    const first = await poller.pollSource(source)
    expect(first.status).toBe('applied')
    expect(appliedCount).toBe(1)
    expect(poller.getAcceptedLines(source.id)).toHaveLength(10)

    currentRows = [
      header,
      ...Array.from({ length: 10 }, (_, i) => [`B-${i + 1}`, `Item ${i + 1}`, '10', i === 0 ? '150000' : '100000']),
    ]
    const jumpPull = await poller.pollSource(source)
    expect(jumpPull.status).toBe('held_for_review')
    expect(jumpPull.holds?.[0]?.code).toBe('price_jump')
    expect(appliedCount).toBe(1)
    expect(heldCount).toBe(1)
    expect(poller.getAcceptedLines(source.id)[0]!.costPrice).toBe(100_000)

    currentRows = [
      header,
      ...Array.from({ length: 7 }, (_, i) => [`B-${i + 1}`, `Item ${i + 1}`, '10', '100000']),
    ]
    const dropPull = await poller.pollSource(source)
    expect(dropPull.status).toBe('held_for_review')
    expect(dropPull.holds?.[0]?.code).toBe('missing_skus')
    expect(appliedCount).toBe(1)
    expect(heldCount).toBe(2)
    expect(poller.getAcceptedLines(source.id)).toHaveLength(10)

    currentRows = [
      header,
      ...Array.from({ length: 10 }, (_, i) => [`B-${i + 1}`, `Item ${i + 1}`, '8', '110000']),
    ]
    const cleanPull = await poller.pollSource(source)
    expect(cleanPull.status).toBe('applied')
    expect(appliedCount).toBe(2)
    expect(poller.getAcceptedLines(source.id)[0]!.costPrice).toBe(110_000)
    expect(poller.getAcceptedLines(source.id)[0]!.quantity).toBe(8)
  })
})

describe('Supplier privacy wall', () => {
  const CANARY_SUPPLIER = 'CANARY-SECRET-VENDOR-ZZ99'
  const CANARY_COST = 731731
  const CANARY_CODE = 'CANARY-VENDOR-SKU-88'
  const sampleLines: SupplierStockLine[] = [
    {
      code: CANARY_CODE,
      rowNumber: 2,
      name: 'Public Synthetic Bottle',
      quantity: 14,
      costPrice: CANARY_COST,
      retailPrice: 990000,
      currency: 'VND',
      inStock: true,
      supplierId: 42,
      supplierName: CANARY_SUPPLIER,
    },
  ]

  it('strips ALL cost and supplier-name fields for restricted roles and hideSuppliers=true viewers', () => {
    const restrictedViewers = [
      { role: 'RETAIL_SALES' },
      { role: 'MARKETING' },
      { role: 'r-seller' },
      { role: 'r-marketing' },
      { role: 'OWNER', hideSuppliers: true },
      { roles: ['WAREHOUSE', 'RETAIL_SALES'] },
      { role: 'PRODUCT', noSuppliers: true },
    ]

    for (const viewer of restrictedViewers) {
      expect(isSupplierRestrictedViewer(viewer)).toBe(true)
      const filtered = redactSupplierStockForViewer(sampleLines, viewer)
      const serialized = JSON.stringify(filtered)
      expect(serialized).not.toMatch(new RegExp(CANARY_SUPPLIER))
      expect(serialized).not.toMatch(new RegExp(String(CANARY_COST)))
      expect(serialized).not.toMatch(new RegExp(CANARY_CODE))
      expect('costPrice' in filtered[0]!).toBe(false)
      expect('supplierName' in filtered[0]!).toBe(false)
      expect('supplierId' in filtered[0]!).toBe(false)
      expect(filtered[0]!.name).toBe('Public Synthetic Bottle')
      expect(filtered[0]!.quantity).toBe(14)
      expect(filtered[0]!.retailPrice).toBe(990000)
    }
  })

  it('preserves cost and supplier fields for unrestricted roles', () => {
    const allowedViewers = [
      { role: 'OWNER', hideSuppliers: false },
      { role: 'ACCOUNTANT' },
      { role: 'MANAGER' },
    ]
    for (const viewer of allowedViewers) {
      expect(isSupplierRestrictedViewer(viewer)).toBe(false)
      const out = redactSupplierStockForViewer(sampleLines, viewer)
      expect(out[0]!.costPrice).toBe(CANARY_COST)
      expect(out[0]!.supplierName).toBe(CANARY_SUPPLIER)
      expect(out[0]!.code).toBe(CANARY_CODE)
    }
  })
})
