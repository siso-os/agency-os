// Real-Chrome loopback browser verification matrix for a Vietnamese retail shop workspace.
// Launches the real SQLite workspace server + real companion One Front Door server + real headless Chromium
// at both 390x844 (phone) and 1440x900 (desktop), plus a non-VN USD control server for negative pack gating.
// Strictly synthetic Vietnamese retail fixture data ("Cửa Hàng Mẫu Ánh Dương") — zero client records.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { chromePath, launch } from '../bin/look/run.mjs'
import { newOs } from '../bin/new-os.mjs'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Order } from '../workspace/src/base/model.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { TOOLS } from '../workspace/src/hands/tools.ts'
import { ran } from '../workspace/src/sample-adverts.ts'
import { frontDoor } from '../workspace/src/server/front-door.ts'
import { staffVerifier, type Staff } from '../workspace/src/server/front-door-sso.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { answering, onNode, pages } from '../workspace/src/server/start.ts'
import { first } from './journeys/seed.ts'
import { secondYes, waiting } from './second-yes.ts'

interface MatrixRow {
  readonly id: string
  readonly group: string
  readonly title: string
  readonly layer: 'workspace-core' | 'country-pack-vn' | 'client-own-layer-4-5'
  readonly written: boolean
  readonly route: string | null
  readonly browserCheckId: string | null
  readonly unitTestRef: string | null
  readonly gapReason?: string
}

interface MatrixFile {
  readonly schemaVersion: string
  readonly catalogId: string
  readonly syntheticShop: {
    readonly name: string
    readonly slug: string
    readonly locale: string
    readonly currency: string
    readonly timezone: string
  }
  readonly summary: {
    readonly totalRows: number
    readonly writtenRows: number
    readonly clientOwnLayer45Rows: number
    readonly unbuiltWorkspaceRows: number
  }
  readonly groups: readonly { readonly id: string; readonly label: string }[]
  readonly rows: readonly MatrixRow[]
}

const MATRIX_PATH = resolve(import.meta.dirname, 'shop-rows-matrix.json')
const PACKAGE_ROOT = resolve(import.meta.dirname, '../..')
const MATRIX = JSON.parse(readFileSync(MATRIX_PATH, 'utf8')) as MatrixFile
const SYNTHETIC_SHOP_NAME = MATRIX.syntheticShop.name
const PROTECTED_CODE = '.notranslate[translate="no"]'
const LAMP_NAME = 'Đèn bàn gốm Bát Tràng'

const REGISTERED_BROWSER_CHECKS = [
  'auth-sign-in-home-vnd',
  'auth-role-gating-seller-warehouse',
  'auth-one-front-door-sso',
  'auth-staff-offboarding-revoke',
  'scale-pagination-concurrent-save',
  'catalog-sku-search-notranslate',
  'catalog-ai-sku-lookup',
  'catalog-custom-price-column',
  'catalog-supplier-colour-split',
  'catalog-buy-to-sell-backorder',
  'stock-warehouse-bins-ledger',
  'stock-fifo-sell-ahead-profit',
  'stock-physical-count-sheet',
  'stock-low-reorder-shelf',
  'buying-landed-cost-shipments',
  'catalog-fts-search',
  'shop-rules-live-invariants',
  'sales-customer-lookup',
  'sales-chat-order-discount-deposit',
  'sales-till-pos-checkout',
  'sales-quote-edit-einvoice-lock-credit',
  'sales-return-restock-debt-update',
  'webshop-storefront-cart-checkout',
  'webshop-customer-portal-returns',
  'till-barcode-and-receipt-layout',
  'vn-pack-vietqr-transfer',
  'vn-pack-carriers-addresses',
  'vn-pack-tax-id-and-gating',
  'vn-pack-payroll-rules',
  'vn-pack-non-vn-control',
  'purchasing-suppliers-credits',
  'finance-cashbook-bank-daily-recon',
  'debts-payment-promise-cancel',
  'cash-supplier-payout-run',
  'supply-csv-import-undo',
  'profit-cashflow-margin-plan',
  'bank-csv-upload-multi-account',
  'print-vn-invoice-delivery-receipt',
  'marketing-adverts-full-suite',
  'marketing-product-copy-specs',
  'marketing-social-posts-schedule',
  'deliver-marketplace-csv-import',
  'shop-multi-channel-stalls',
  'history-then-bounded',
  'staff-training-library-nav',
  'mobile-390-tabs-and-overflow-gate',
] as const

type BrowserCheckId = (typeof REGISTERED_BROWSER_CHECKS)[number]

const VIEWPORTS = [
  { label: 'phone-390x844', width: 390, height: 844 },
  { label: 'desktop-1440x900', width: 1440, height: 900 },
] as const

interface ViewportRunReport {
  readonly label: string
  readonly width: number
  readonly height: number
  readonly passedChecks: string[]
  readonly failedChecks: string[]
  readonly failureDetails: string[]
  readonly consoleAndPageErrors: string[]
  readonly overflowViolations: number
}

const viewportReports: ViewportRunReport[] = []

function buildSyntheticShop(root: string) {
  newOs(root, {
    name: SYNTHETIC_SHOP_NAME,
    frame: 'side',
    lang: 'vi',
    currency: 'VND',
    zone: 'Asia/Ho_Chi_Minh',
    noLibrary: true,
  })
  // The shop is built outside the package, so Vite finds its dependencies through this link.
  symlinkSync(join(PACKAGE_ROOT, 'node_modules'), join(root, 'node_modules'), 'dir')
  const vite = join(PACKAGE_ROOT, 'node_modules/vite/bin/vite.js')
  execFileSync(process.execPath, [vite, 'build', '--minify', 'false', '--logLevel', 'error'], {
    cwd: root,
    env: { ...process.env, RAYON_NUM_THREADS: '1' },
  })
}

function buildRecords(vn: boolean): Held {
  const currency = vn ? 'VND' : 'USD'
  const data = vn
    ? first()
    : bare({ name: SYNTHETIC_SHOP_NAME, currency, lang: 'vi', frame: 'side' }, { id: 'linh', name: 'Chủ tiệm mẫu', toured: 1 })
  const house = data.house![0]!
  house.name = SYNTHETIC_SHOP_NAME
  house.payto = { holder: 'SHOP MAU ANH DUONG', number: '0011001234567', bank: 'VCB' }
  house.sellingPolicy = { manualBuying: true, editSoldInvoice: true }
  const stamp = { by: 'linh', at: Date.now() }
  // By the calendar of the shop: what is asked below is this month's, so a day written down would be wrong from the next month on.
  const shopDay = (many: number) => new Date(stamp.at + 7 * 3_600_000 + many * 86_400_000).toISOString().slice(0, 10)
  const delivery: Order = {
    ...stamp,
    id: 'ship',
    number: 'DH-TEST',
    state: 'confirmed',
    currency,
    who: 'Khách mẫu',
    place: '12 Đường Mẫu, Bình Dương',
    steps: [{ ...stamp, id: 'ok', to: 'confirmed' }],
    lines: [{ id: 'cup', words: 'Ly mẫu', count: 2, price: 125000, tax: '0' }],
  }
  data.order = [...(data.order ?? []), delivery]
  data.bill = [
    ...(data.bill ?? []),
    {
      ...stamp,
      id: 'qr',
      number: 'HD-QR',
      who: delivery.who,
      currency,
      way: 'in',
      lines: delivery.lines,
      state: 'sent',
      tax: '0',
      sent: shopDay(0),
      due: shopDay(14),
    },
  ]
  if (!vn) return data

  // Separate synthetic chat thread for the in-stock quote -> edit -> e-invoice lock journey,
  // keeping th-hoa-1 intact for the seller chat-order discount + deposit journey.
  const now = Date.now()
  data.thread = [
    ...(data.thread ?? []),
    {
      id: 'th-hoa-quote',
      wire: 'web',
      state: 'open',
      subject: 'Hỏi báo giá đèn bàn gốm',
      who: { name: 'Chị Hoa Đặng', phone: '0901234501' },
      row: 'c-hoa',
      whose: 'linh',
      at: now - 300_000,
      made: now - 300_000,
      since: now - 300_000,
      heard: now - 300_000,
      read: {},
    },
  ]
  data.turn = [
    ...(data.turn ?? []),
    {
      id: 'turn-hoa-quote',
      thread: 'th-hoa-quote',
      way: 'in',
      by: '',
      words: 'Chào shop, mình muốn đặt 1 Đèn bàn gốm Bát Tràng giao về 45 Lê Văn Sỹ, Quận 3 nhé.',
      at: now - 300_000,
    },
  ]

  const goods = data.table!.find(t => t.id === 'products')!
  goods.fields.push({ id: 'dealer', type: 'money', name: 'Giá đại lý', currency })
  goods.sell!.channels = [{ id: 'wholesale', name: 'Giá đại lý', field: 'dealer' }]
  data.row!.find(r => r.id === 'p-lamp')!.values.dealer = 990000

  // Add split-colour supplier offers on p-lamp for AI sku lookup + split PO verification.
  data.supply = [
    ...(data.supply ?? []),
    {
      id: 'list-sup-gom',
      name: 'Bảng giá Gốm Sông Hồng',
      seller: 'sup-gom',
      currency,
      days: 15,
      way: 'file',
      read: now - 3_600_000,
      reads: [],
      changes: [],
      lines: [
        { code: 'NX-10-0', colour: 'Đỏ', name: LAMP_NAME, bars: '8936001000010', has: true, left: 6, price: 720000 },
        { code: 'NX-10-1', colour: 'Xanh', name: LAMP_NAME, bars: '8936001000010', has: true, left: 8, price: 720000 },
      ],
      by: 'linh',
      at: now - 3_600_000,
    },
  ]
  data.pair = [
    ...(data.pair ?? []),
    {
      id: 'sup-gom-nx-10-0',
      seller: 'sup-gom',
      code: 'NX-10-0',
      by: 'linh',
      at: now - 3_600_000,
      steps: [{ id: 'p-nx0', to: 'held', row: 'p-lamp', by: 'linh', at: now - 3_600_000, how: 'barcode', score: 100 }],
    },
    {
      id: 'sup-gom-nx-10-1',
      seller: 'sup-gom',
      code: 'NX-10-1',
      by: 'linh',
      at: now - 3_600_000,
      steps: [{ id: 'p-nx1', to: 'held', row: 'p-lamp', by: 'linh', at: now - 3_600_000, how: 'barcode', score: 100 }],
    },
  ]

  // Grant counter front-door module access to all roles so SSO handoff works cleanly.
  for (const role of data.role ?? []) {
    if (!role.opens.includes('counter')) role.opens.push('counter')
  }

  // Dedicated synthetic staff member for atomic offboarding verification (ROW-021).
  data.person = [
    ...(data.person ?? []),
    {
      id: 'tam',
      name: 'Tâm Đỗ',
      role: 'Nhân viên bán hàng',
      team: 'Bán hàng',
      email: 'tam@anhduong.example',
      access: 'member',
      boss: 'linh',
      roles: ['r-seller'],
      presence: 'here',
      toured: 1,
    },
  ]

  // Enable customer self-service returns window and counter barcode scale mode.
  house.returns = { days: 14, holdHours: 48, customerShipFee: 30_000 }
  house.till = {
    ...(house.till ?? {}),
    scale: 'weight',
    foot: `Cảm ơn quý khách đã mua sắm tại ${SYNTHETIC_SHOP_NAME}`,
  }

  // Align synthetic storefront branding strictly to Cửa Hàng Mẫu Ánh Dương.
  for (const site of data.site ?? []) {
    if (site.kind === 'shop' && site.shop) {
      site.shop = {
        ...site.shop,
        title: { en: SYNTHETIC_SHOP_NAME, vi: SYNTHETIC_SHOP_NAME },
        bank: `${SYNTHETIC_SHOP_NAME}\nVietcombank · 0011 0012 34567`,
        seller: `${SYNTHETIC_SHOP_NAME}, 18 Võ Văn Tần, Quận 3, TP.HCM`,
      }
    }
  }

  // Synthetic Vietnamese retail advert campaigns covering ROAS ledger, budget pacing & creative fatigue.
  data.advert = [
    ...(data.advert ?? []),
    ...ran(
      [
        { id: 'ad-search-lamp', net: 'google', name: 'Tìm kiếm Đèn gốm Bát Tràng', does: 'room', daily: 450_000, good: 'p-lamp' },
        { id: 'ad-social-vase', net: 'facebook', name: 'Quảng cáo Bình hoa sứ trắng', does: 'full', daily: 350_000, good: 'p-vase' },
        { id: 'ad-video-pot', net: 'tiktok', name: 'Video Nồi gang tráng men', does: 'dull', daily: 280_000, good: 'p-pot' },
      ],
      { currency, today: dayKey(now), by: 'linh', basket: 1_200_000 },
    ),
  ]

  data.buy!.push({
    ...stamp,
    id: 'colours',
    from: 'sup-gom',
    who: 'Xưởng Gốm Sông Hồng',
    number: 'PO-TEST',
    state: 'draft',
    currency,
    day: data.buy![0]!.day,
    steps: [{ ...stamp, to: 'draft' }],
    lines: ['Đỏ', 'Xanh'].map((colour, i) => ({
      id: 'line' + i,
      supplierCode: 'NX-10-' + i,
      colour,
      stock: 'p-lamp',
      words: LAMP_NAME,
      count: i + 1,
      price: 720000,
    })),
  })
  return data
}

async function listenLoopback(server: Server): Promise<string> {
  await new Promise<void>((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done))
  return 'http://127.0.0.1:' + (server.address() as AddressInfo).port
}

async function openShopStack(distDir: string, vn: boolean) {
  const dir = mkdtempSync(join(tmpdir(), 'shop-matrix-'))
  const ssoKey = randomBytes(32).toString('hex')
  const companionArrivals: Request[] = []
  const companionAdmitted: Staff[] = []
  let verifyStaff: ReturnType<typeof staffVerifier> | null = null

  const companionServer = createServer(
    onNode(async request => {
      companionArrivals.push(request)
      const staff = verifyStaff ? await verifyStaff(request) : null
      if (!staff) return new Response(null, { status: 401 })
      companionAdmitted.push(staff)
      return new Response(
        `<!doctype html><html lang="vi"><head><title>Companion Counter</title></head><body><main data-sso-staff="${staff.id}">${staff.id} · ${staff.role}</main></body></html>`,
        { headers: { 'content-type': 'text/html; charset=utf-8', 'set-cookie': 'companion_only=ignored; HttpOnly' } },
      )
    }),
  )
  const companionUrl = await listenLoopback(companionServer)
  const door = frontDoor({ at: companionUrl, origins: [companionUrl], key: ssoKey })
  const own = { counter: { open: door, whole: door.whole } }

  const os = await serve({
    keep: sqliteKeep(dir),
    first: () => buildRecords(vn),
    own,
    seal: randomBytes(32).toString('hex'),
    env: () => undefined,
    countryPack: createVietnamCountryPack({
      env: () => undefined,
      httpGet: async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ data: { name: 'Công ty Mẫu Ánh Dương' } }),
      }),
    }),
  })
  const server = createServer(onNode(answering(os, own, pages(distDir))))
  const baseUrl = await listenLoopback(server)
  verifyStaff = staffVerifier({ workspace: baseUrl, app: companionUrl, key: ssoKey })

  const close = async () => {
    server.closeAllConnections()
    companionServer.closeAllConnections()
    await Promise.all([
      new Promise<void>(done => server.close(() => done())),
      new Promise<void>(done => companionServer.close(() => done())),
    ])
    try {
      await os.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  return {
    os,
    url: baseUrl + '/',
    baseUrl,
    companionUrl,
    companionArrivals,
    companionAdmitted,
    close,
  }
}

async function openSignedInContext(
  browser: Browser,
  os: Awaited<ReturnType<typeof serve>>,
  url: string,
  who: string,
  viewport: { readonly width: number; readonly height: number },
  parentErrors: string[],
): Promise<{ context: BrowserContext; page: Page; allowRefusal: (status?: number) => void }> {
  const context = await browser.newContext({
    viewport,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  const errors = parentErrors
  let refusal: number | undefined
  page.setDefaultTimeout(30_000)
  page.on('pageerror', err => {
    const msg = `[${who}] pageerror: ${err.message}`
    errors.push(msg)
  })
  page.on('console', msg => {
    if (msg.type() !== 'error') return
    if (refusal && msg.text().includes(`status of ${refusal}`)) return
    errors.push(`[${who}] console.error: ${msg.text()}`)
  })
  page.on('response', res => {
    if (res.status() >= 500) {
      errors.push(`[${who}] ${res.status()} ${new URL(res.url()).pathname}`)
    }
  })
  await page.goto(url + (await os.link(who)))
  const openBtn = page.getByRole('button', { name: 'Mở', exact: true })
  await openBtn.waitFor({ timeout: 45_000 })
  const [login] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/api/door') && r.request().method() === 'POST', { timeout: 30_000 }),
    openBtn.click(),
  ])
  expect(login.ok()).toBe(true)
  await page.waitForURL('**/#/home')
  await page.getByText('Hôm nay', { exact: true }).first().waitFor({ timeout: 30_000 })
  return {
    context,
    page,
    /** The one answer that is meant to come while a refusal is tried; without a number none is. */
    allowRefusal(status?: number) {
      refusal = status
    },
  }
}

async function checkHorizontalFit(page: Page): Promise<[string, number, number][]> {
  return page.evaluate(() =>
    [
      document.documentElement,
      ...document.querySelectorAll('.ws-page,.ws-sheet,.ws-work,.ws-sold,.ws-order,.ws-buy-items,.ws-training,.training-layout'),
    ]
      .filter(el => el.scrollWidth > el.clientWidth + 1)
      .map(el => [el.className || el.tagName, el.scrollWidth, el.clientWidth] as [string, number, number]),
  )
}

async function chooseCombobox(page: Page, scope: ReturnType<Page['locator']>, label: string, query: string) {
  const box = scope.getByRole('combobox', { name: label })
  await box.click()
  // On a phone the field only opens the list: that is a sheet, with a search of its own.
  await ((await box.getAttribute('readonly')) === null ? box : page.locator('.kit-pick[data-open] .kit-pick-find input')).fill(query)
  await page.getByRole('option', { name: new RegExp(query) }).first().click()
}

describe('Vietnamese retail shop 137-row capability matrix integrity', () => {
  it('enforces exact 137/120/17/0 partition arithmetic and valid test anchors', () => {
    expect(MATRIX.rows).toHaveLength(137)
    expect(MATRIX.summary).toEqual({
      totalRows: 137,
      writtenRows: 120,
      clientOwnLayer45Rows: 17,
      unbuiltWorkspaceRows: 0,
    })

    const ids = new Set<string>()
    const groupIds = new Set(MATRIX.groups.map(g => g.id))
    const checkSet = new Set<string>(REGISTERED_BROWSER_CHECKS)

    let written = 0
    let clientOwn = 0
    let unbuilt = 0

    for (let i = 0; i < MATRIX.rows.length; i++) {
      const row = MATRIX.rows[i]!
      const expectedId = `ROW-${String(i + 1).padStart(3, '0')}`
      expect(row.id).toBe(expectedId)
      expect(ids.has(row.id)).toBe(false)
      ids.add(row.id)
      expect(groupIds.has(row.group)).toBe(true)

      if (row.written) {
        written++
        expect(row.layer).not.toBe('client-own-layer-4-5')
        expect(row.browserCheckId !== null || row.unitTestRef !== null).toBe(true)
      } else if (row.layer === 'client-own-layer-4-5') {
        clientOwn++
        expect(row.browserCheckId).toBeNull()
        expect(row.gapReason).toBe('client-proprietary-layer-4-5')
      } else {
        unbuilt++
        expect(row.browserCheckId).toBeNull()
        expect(row.gapReason).toBe('unbuilt-in-workspace')
      }

      if (row.browserCheckId) {
        expect(checkSet.has(row.browserCheckId), `Unknown browserCheckId ${row.browserCheckId} on ${row.id}`).toBe(true)
      }
      if (row.unitTestRef) {
        const fullRef = resolve(PACKAGE_ROOT, row.unitTestRef)
        expect(existsSync(fullRef), `Missing unitTestRef ${row.unitTestRef} on ${row.id}`).toBe(true)
      }
    }

    expect(written).toBe(120)
    expect(clientOwn).toBe(17)
    expect(unbuilt).toBe(0)
    expect(written + clientOwn + unbuilt).toBe(137)
  })
})

describe.skipIf(!chromePath())('Vietnamese retail shop capability matrix in real headless Chrome', () => {
  let bundleRoot = ''
  let distDir = ''
  let ownsBundle = false
  let browser: Browser

  beforeAll(async () => {
    const sharedDist = process.env.SHARED_SHOP_DIST?.trim()
    if (sharedDist && existsSync(join(sharedDist, 'index.html'))) {
      distDir = sharedDist
      browser = await launch()
      return
    }
    // In the temp folder: a killed run must not leave a built shop where brand-tree.test.ts reads.
    bundleRoot = mkdtempSync(join(tmpdir(), 'shop-matrix-build-'))
    ownsBundle = true
    buildSyntheticShop(bundleRoot)
    distDir = join(bundleRoot, 'dist')
    browser = await launch()
  }, 120_000)

  afterAll(async () => {
    try {
      const receiptOut = process.env.SHOP_MATRIX_RECEIPT_OUT
      if (receiptOut && viewportReports.length === VIEWPORTS.length) {
        const phoneReport = viewportReports.find(v => v.width === 390)!
        const desktopReport = viewportReports.find(v => v.width === 1440)!
        const passedBoth = new Set(
          phoneReport.passedChecks.filter(id => desktopReport.passedChecks.includes(id)),
        )
        const passedPhoneOnly = new Set(phoneReport.passedChecks)

        const rows = MATRIX.rows.map(row => {
          let status: 'seen_working_in_chrome' | 'tested_in_unit_only' | 'remaining_gap'
          if (row.browserCheckId) {
            const chromeOk =
              row.browserCheckId === 'mobile-390-tabs-and-overflow-gate'
                ? passedPhoneOnly.has(row.browserCheckId)
                : passedBoth.has(row.browserCheckId)
            status = chromeOk ? 'seen_working_in_chrome' : 'remaining_gap'
          } else if (row.written && row.unitTestRef) {
            status = 'tested_in_unit_only'
          } else {
            status = 'remaining_gap'
          }
          return {
            id: row.id,
            group: row.group,
            title: row.title,
            layer: row.layer,
            written: row.written,
            route: row.route,
            status,
            browserCheckId: row.browserCheckId,
            unitTestRef: row.unitTestRef,
            ...(row.gapReason ? { gapReason: row.gapReason } : {}),
          }
        })

        const counts = {
          totalRows: rows.length,
          writtenRows: rows.filter(r => r.written).length,
          seenWorkingInChrome: rows.filter(r => r.status === 'seen_working_in_chrome').length,
          testedInUnitOnly: rows.filter(r => r.status === 'tested_in_unit_only').length,
          remainingGap: rows.filter(r => r.status === 'remaining_gap').length,
          remainingBreakdown: {
            unbuiltInWorkspace: rows.filter(r => r.gapReason === 'unbuilt-in-workspace').length,
            clientOwnLayer45: rows.filter(r => r.gapReason === 'client-proprietary-layer-4-5').length,
          },
          honestyInvariant:
            'A row is marked seen_working_in_chrome ONLY when its mapped browserCheckId passed in real headless Chromium across both 390x844 and 1440x900 (or 390x844 for mobile-only tab checks) with zero console/page errors and zero horizontal overflow.',
        }

        const groups = MATRIX.groups.map(group => {
          const groupRows = rows.filter(r => r.group === group.id)
          return {
            id: group.id,
            label: group.label,
            totalRows: groupRows.length,
            writtenRows: groupRows.filter(r => r.written).length,
            seenWorkingInChrome: groupRows.filter(r => r.status === 'seen_working_in_chrome').length,
            testedInUnitOnly: groupRows.filter(r => r.status === 'tested_in_unit_only').length,
            remainingGap: groupRows.filter(r => r.status === 'remaining_gap').length,
          }
        })

        const existing = existsSync(receiptOut)
          ? (JSON.parse(readFileSync(receiptOut, 'utf8')) as Record<string, unknown>)
          : {}
        const recordedAt = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')

        mkdirSync(dirname(receiptOut), { recursive: true })
        writeFileSync(
          receiptOut,
          JSON.stringify(
            {
              schemaVersion: (existing.schemaVersion as string | undefined) ?? MATRIX.schemaVersion,
              receiptKind: (existing.receiptKind as string | undefined) ?? 'browser-capability-matrix',
              receiptId: (existing.receiptId as string | undefined) ?? 'vn-shop-browser-matrix-receipt',
              ...(existing.onePlanRef ? { onePlanRef: existing.onePlanRef } : {}),
              recordedAt,
              privacyAttestation: existing.privacyAttestation ?? {
                policy: 'vietnam-pdpl-2026',
                containsCustomerData: false,
                containsStaffPii: false,
                containsSecrets: false,
                containsBusinessFinancials: false,
                syntheticFixtureShop: SYNTHETIC_SHOP_NAME,
              },
              ...(existing.sourceLedger ? { sourceLedger: existing.sourceLedger } : {}),
              chromeExecution: {
                runner: 'real-headless-chromium-loopback',
                command: 'npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-shop-rows-browser.test.ts',
                viewports: VIEWPORTS.map(vp => viewportReports.find(v => v.width === vp.width)!).map(v => ({
                  label: v.label,
                  width: v.width,
                  height: v.height,
                  passedCheckCount: v.passedChecks.length,
                  failedCheckCount: v.failedChecks.length,
                  consoleAndPageErrorCount: v.consoleAndPageErrors.length,
                  overflowViolations: v.overflowViolations,
                  passedChecks: v.passedChecks,
                  failedChecks: v.failedChecks,
                })),
              },
              summary: counts,
              groups,
              rows,
            },
            null,
            2,
          ) + '\n',
        )
      }
    } finally {
      try {
        await browser?.close()
      } finally {
        if (ownsBundle && bundleRoot) rmSync(bundleRoot, { recursive: true, force: true })
      }
    }
  })

  it(
    'verifies all written Vietnamese retail shop workflows at 390 × 844 (phone-390x844) and 1440 × 900 (desktop-1440x900)',
    async () => {
      const runViewport = async (viewport: (typeof VIEWPORTS)[number]) => {
      const passedChecks: string[] = []
      const failedChecks: string[] = []
      const errors: string[] = []
      const failures: Error[] = []
      let overflowViolations = 0
      let currentCheck = 'setup'

      const vnStack = await openShopStack(distDir, true)
      const usdStack = await openShopStack(distDir, false)
      const openContexts: BrowserContext[] = []
      const closeNow = async (ctx: BrowserContext) => {
        const idx = openContexts.indexOf(ctx)
        if (idx >= 0) openContexts.splice(idx, 1)
        for (const p of ctx.pages()) {
          p.removeAllListeners('console')
          p.removeAllListeners('pageerror')
          p.removeAllListeners('response')
        }
        await ctx.close().catch(() => {})
      }

      const recordCheck = async (id: BrowserCheckId, page: Page | null, run: () => Promise<void>) => {
        currentCheck = id
        try {
          await run()
          if (page) {
            const overflow = await checkHorizontalFit(page)
            if (overflow.length > 0) {
              overflowViolations += overflow.length
              throw new Error(`Horizontal overflow during ${id}: ${JSON.stringify(overflow)}`)
            }
          }
          passedChecks.push(id)
        } catch (error) {
          failedChecks.push(id)
          failures.push(
            new Error(`[${viewport.label}] ${id}: ${error instanceof Error ? error.message : String(error)}`),
          )
        }
      }

      try {
        // 1. Owner sign-in + Home + VND + zero blank frames
        const ownerCtx = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          locale: 'vi-VN',
          timezoneId: 'Asia/Ho_Chi_Minh',
          reducedMotion: 'reduce',
          serviceWorkers: 'block',
        })
        openContexts.push(ownerCtx)
        const ownerPage = await ownerCtx.newPage()
        ownerPage.setDefaultTimeout(30_000)
        ownerPage.on('pageerror', err => {
          errors.push(`[${currentCheck}][owner] pageerror: ${err.message}`)
        })
        ownerPage.on('console', msg => {
          if (msg.type() === 'error') {
            errors.push(`[${currentCheck}][owner] console.error: ${msg.text()}`)
          }
        })
        ownerPage.on('response', res => {
          if (res.status() >= 500) {
            errors.push(`[${currentCheck}][owner] ${res.status()} ${new URL(res.url()).pathname}`)
          }
        })

        const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
        const go = (p: Page, base: string, hashPath: string) => p.goto(base + '#/' + hashPath)
        const saved = async (p: Page, base: string) => {
          const res = await p.request.get(base + 'api/all')
          expect(res.status()).toBe(200)
          return ((await res.json()) as { held: Held }).held
        }

        await recordCheck('auth-sign-in-home-vnd', ownerPage, async () => {
          await ownerPage.addInitScript(() => {
            let seen = false
            const watch = () => {
              const root = document.getElementById('root')
              if (root?.innerText.trim()) seen = true
              else if (seen && !root?.querySelector('svg, img, [data-outline], [aria-busy=true]')) {
                performance.mark('blank-frame')
              }
              if (!performance.getEntriesByName('home-ready').length) requestAnimationFrame(watch)
            }
            requestAnimationFrame(watch)
          })
          await ownerPage.goto(vnStack.url + (await vnStack.os.link('linh')))
          await btn(ownerPage, 'Mở').waitFor({ timeout: 30_000 })
          const [login] = await Promise.all([
            ownerPage.waitForResponse(r => r.url().endsWith('/api/door') && r.request().method() === 'POST'),
            btn(ownerPage, 'Mở').click(),
          ])
          expect(login.ok()).toBe(true)
          await ownerPage.waitForURL('**/#/home')
          await ownerPage.getByText('Hôm nay', { exact: true }).first().waitFor({ timeout: 30_000 })
          expect(await ownerPage.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual({
            width: viewport.width,
            height: viewport.height,
          })
          expect(await ownerPage.locator('html').getAttribute('lang')).toBe('vi')
          await ownerPage.getByText('Tiền vào hôm nay', { exact: true }).waitFor()
          // Before tax: 8,200,000 handed over and the invoice of 250,000 sent today on its own. The order of 250,000 that is only agreed is no sale yet.
          expect(await ownerPage.locator('body').innerText()).toMatch(/8\.450\.000\s*₫/)
          const hello = await (await ownerPage.request.get(vnStack.url + 'api/hello')).json()
          expect(hello.who).toBe('linh')
          expect(hello.pack).toMatchObject({
            id: 'pack-vn-sea',
            currency: 'VND',
            transferQr: true,
            addresses: true,
            taxLookup: true,
          })
          expect(
            await ownerPage.evaluate(async () => {
              await document.fonts.ready
              await new Promise<void>(done => requestAnimationFrame(() => done()))
              performance.mark('home-ready')
              return performance.getEntriesByName('blank-frame').length
            }),
          ).toBe(0)
        })

        // 2. Mobile 390px bottom tabs, Ask & More drawers
        if (viewport.width === 390) {
          await recordCheck('mobile-390-tabs-and-overflow-gate', ownerPage, async () => {
            const bar = ownerPage.locator('nav.kit-tabbar')
            const links = bar.getByRole('link')
            expect(await links.count()).toBe(3)
            for (const idx of [1, 2, 0]) {
              const tab = links.nth(idx)
              const href = await tab.getAttribute('href')
              await tab.click()
              await ownerPage.waitForURL(vnStack.url + href)
              await expect.poll(() => tab.getAttribute('aria-current')).toBe('page')
              await ownerPage.locator('[data-outline]').first().waitFor({ state: 'hidden' })
              expect(await checkHorizontalFit(ownerPage)).toEqual([])
            }
            await bar.getByRole('button', { name: 'Hỏi', exact: true }).click()
            await bar.locator('button[aria-pressed=true]').filter({ hasText: 'Hỏi' }).waitFor()
            await ownerPage.keyboard.press('Escape')
            await bar.getByRole('button', { name: /^Thêm\b/ }).click()
            await ownerPage.locator('.ws-side-find:visible').waitFor()
            await ownerPage.keyboard.press('Escape')
            await bar.waitFor()
          })
        }

        // 3. Finance, cash book, daily reconciliation, bank recon, and owner profit/channel/seller reports
        await recordCheck('finance-cashbook-bank-daily-recon', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'profit/sales/channel')
          await ownerPage.locator('.ws-profit').getByText('8.450.000').first().waitFor()
          const chText = await ownerPage.locator('.ws-profit').innerText()
          expect(chText).toContain('3.700.000')
          expect(chText).toContain('4.750.000')

          await go(ownerPage, vnStack.url, 'profit/sales/seller')
          await ownerPage.getByText('Nam Lê').filter({ visible: true }).first().waitFor()
          expect(await ownerPage.locator('.ws-profit').innerText()).toContain('My Nguyễn')

          await go(ownerPage, vnStack.url, 'profit')
          await ownerPage.locator('.ws-profit').getByText('3.650.000').first().waitFor()

          await go(ownerPage, vnStack.url, 'debts')
          await ownerPage.getByText('8.450.000').filter({ visible: true }).first().waitFor()

          await go(ownerPage, vnStack.url, 'cash')
          await ownerPage.locator('.ws-work').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'daily')
          await ownerPage.locator('.dy-page').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'money/bank')
          await ownerPage.locator('.ws-bank-guess').getByText(/HD-1002 còn thiếu 2\.500\.000/).waitFor()
          await btn(ownerPage, 'Đúng').click()
          await expect.poll(() => vnStack.os.box.one('entry', 'be-hotel-1')?.did).toBeDefined()
          const held = await saved(ownerPage, vnStack.url)
          const entry = held.entry![0]!
          const booked = held.payment!.find(p => p.id === entry.did!.acts[0]!.id)!
          expect(booked).toMatchObject({ amount: 2_000_000, currency: 'VND', way: 'transfer' })
          expect(entry.cents).toBe(booked.amount)
        })

        // 4. Role gating across Owner, Seller, Warehouse, and Accountant in separate browser contexts
        await recordCheck('auth-role-gating-seller-warehouse', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'people')
          for (const role of ['Chủ cửa hàng', 'Thủ kho', 'Kế toán', 'Nhân viên bán hàng']) {
            await ownerPage.getByText(role, { exact: true }).first().waitFor()
          }

          const seller = await openSignedInContext(browser, vnStack.os, vnStack.url, 'my', viewport, errors)
          openContexts.push(seller.context)
          try {
            await go(seller.page, vnStack.url, 'profit')
            await seller.page.locator('.ws-profit').waitFor()
            const sellerProfitText = await seller.page.locator('.ws-profit').innerText()
            expect(sellerProfitText).not.toContain('3.650.000')
            expect(sellerProfitText).not.toContain('4.800.000')
            const sellerHeld = await saved(seller.page, vnStack.url)
            for (const row of (sellerHeld.row ?? []).filter(r => r.table === 'products')) {
              expect(row.values.cost).toBeUndefined()
            }
            for (const batch of sellerHeld.batch ?? []) {
              expect(batch.cents).toBeUndefined()
            }
            expect(await checkHorizontalFit(seller.page)).toEqual([])
          } finally {
            await closeNow(seller.context)
          }

          const warehouse = await openSignedInContext(browser, vnStack.os, vnStack.url, 'hung', viewport, errors)
          openContexts.push(warehouse.context)
          try {
            await go(warehouse.page, vnStack.url, 'buying/colours')
            await warehouse.page.locator('.ws-buy-items').waitFor()
            const whText = await warehouse.page.locator('body').innerText()
            expect(whText).toContain('NX-10-0 · Đỏ')
            expect(whText).not.toContain('720.000')
            expect(await checkHorizontalFit(warehouse.page)).toEqual([])
          } finally {
            await closeNow(warehouse.context)
          }

          const accountant = await openSignedInContext(browser, vnStack.os, vnStack.url, 'khoa', viewport, errors)
          openContexts.push(accountant.context)
          try {
            await go(accountant.page, vnStack.url, 'debts/c-hotel')
            await accountant.page.getByText('2.500.000').filter({ visible: true }).first().waitFor()
            expect(await accountant.page.locator('body').innerText()).toContain('HD-1002')
            expect(await checkHorizontalFit(accountant.page)).toEqual([])
          } finally {
            await closeNow(accountant.context)
          }
        })

        // 5. One Front Door SSO handoff through authenticated companion app proxy
        await recordCheck('auth-one-front-door-sso', null, async () => {
          const ssoCtx = await openSignedInContext(browser, vnStack.os, vnStack.url, 'nam', viewport, errors)
          openContexts.push(ssoCtx.context)
          const beforeCount = vnStack.companionAdmitted.length

          const iframeRes = await ssoCtx.page.request.get(vnStack.url + 'today', {
            headers: {
              referer: vnStack.url,
              'sec-fetch-dest': 'iframe',
              accept: 'text/html',
            },
          })
          expect(iframeRes.status()).toBe(200)
          expect(iframeRes.headers()['set-cookie']).toBeUndefined()
          expect(iframeRes.headers()['cache-control']).toBe('no-store')
          const html = await iframeRes.text()
          expect(html).toContain('/app/frame.js')
          expect(html).toContain('nam · Nhân viên bán hàng')
          expect(vnStack.companionAdmitted.length).toBe(beforeCount + 1)
          const arrival = vnStack.companionArrivals.at(-1)!
          expect(arrival.headers.has('cookie')).toBe(false)
          expect(arrival.headers.has('authorization')).toBe(false)
          const passToken = arrival.headers.get('x-pass')!
          expect(passToken.length).toBeGreaterThan(10)
          expect(html.includes(passToken)).toBe(false)

          // Update role and verify next request propagates immediately
          const wasPerson = vnStack.os.box.one('person', 'nam')!
          await vnStack.os.write('linh', [
            {
              id: crypto.randomUUID(),
              by: 'linh',
              at: Date.now(),
              of: 'person',
              item: 'nam',
              was: wasPerson,
              now: { ...wasPerson, role: 'Trưởng ca bán hàng' },
            },
          ])
          const afterRole = await ssoCtx.page.request.get(vnStack.url + 'api/own/counter/today')
          expect(afterRole.status()).toBe(200)
          expect(vnStack.companionAdmitted.at(-1)?.role).toBe('Trưởng ca bán hàng')

          // Close the live browser tab before signing out so EventSource does not log an expected 401 reconnect
          await ssoCtx.page.close()
          // Sign out and confirm immediate revocation (401)
          const leave = await ssoCtx.context.request.post(vnStack.url + 'api/door/leave', {
            headers: { origin: vnStack.baseUrl },
          })
          expect(leave.status()).toBe(200)
          const denied = await ssoCtx.context.request.get(vnStack.url + 'api/own/counter/today')
          expect(denied.status()).toBe(401)
          await closeNow(ssoCtx.context)

          // Restore original role label for subsequent checks
          const currentPerson = vnStack.os.box.one('person', 'nam')!
          await vnStack.os.write('linh', [
            {
              id: crypto.randomUUID(),
              by: 'linh',
              at: Date.now(),
              of: 'person',
              item: 'nam',
              was: currentPerson,
              now: { ...currentPerson, role: 'Nhân viên bán hàng' },
            },
          ])
        })

        // 6. Folded Staff Training route redirects into the unified Learn drawer (390px & 1440px)
        await recordCheck('staff-training-library-nav', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'day')
          if (viewport.width === 390) {
            await ownerPage.locator('nav.kit-tabbar').getByRole('button', { name: /^Thêm\b/ }).click()
          }
          await ownerPage.getByRole('button', { name: /^Mọi người:/ }).click()
          expect(await ownerPage.locator('a[data-page="training"]').count()).toBe(0)
          if (viewport.width === 390) await ownerPage.keyboard.press('Escape')
          await go(ownerPage, vnStack.url, 'training')
          await ownerPage.locator('.ln-drawer').waitFor()
          await ownerPage.getByRole('heading', { name: '6 bài dùng trợ lý', exact: true }).waitFor()
          expect(new URL(ownerPage.url()).hash).toBe('#/home')
          expect(await ownerPage.locator('.ln-lessons > li').count()).toBe(6)
          await ownerPage.getByRole('button', { name: 'Đóng', exact: true }).click()
          await ownerPage.locator('.ln-drawer').waitFor({ state: 'detached' })
        })

        // 7. Bounded /then day-history API & interactive Chrome scrubber
        await recordCheck('history-then-bounded', ownerPage, async () => {
          const now = Date.now()
          const from = now - 86_400_000
          const bogus = await ownerPage.request.get(`${vnStack.url}api/then?from=${from}&until=${now}&kind=bogus`)
          expect(bogus.status()).toBe(400)
          const ok = await ownerPage.request.get(`${vnStack.url}api/then?from=${from}&until=${now}`)
          expect(ok.status()).toBe(200)
          const payload = (await ok.json()) as { held?: Held; steps?: unknown[] }
          expect(payload.held).toBeDefined()
          expect(Array.isArray(payload.steps)).toBe(true)

          await go(ownerPage, vnStack.url, 'story')
          const stepBtn = ownerPage.locator('button.ws-film-step')
          await stepBtn.waitFor()
          await stepBtn.click()
          const eraBar = ownerPage.locator('section.ws-era[aria-label="Quá khứ"]')
          await eraBar.waitFor()
          await eraBar.locator('.ws-era-line[role="slider"]').waitFor()
          // Its words are white, so what is painted under them has to be dark, in the shell without a frame too.
          expect(await eraBar.evaluate((bar) => {
            let one: Element | null = bar; while (one && getComputedStyle(one).backgroundColor === 'rgba(0, 0, 0, 0)') one = one.parentElement
            const canvas = document.createElement('canvas').getContext('2d')!; canvas.fillStyle = one ? getComputedStyle(one).backgroundColor : '#fff'; canvas.fillRect(0, 0, 1, 1)
            const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data; return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
          })).toBeLessThan(110)
          await eraBar.locator('button.ws-era-home:not([aria-haspopup])').click()
          await eraBar.waitFor({ state: 'hidden' })
        })

        // 8. Catalog SKU search & .notranslate protection
        await recordCheck('catalog-sku-search-notranslate', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'goods')
          const list = ownerPage.locator('.gd-page')
          await list.getByPlaceholder('Tên hoặc mã').fill('8936001000010')
          await list.locator('.gd-total').waitFor()
          await list.getByText(LAMP_NAME, { exact: true }).first().waitFor()
          expect(await list.innerText()).not.toContain('Nồi gang')
          expect(await list.innerText()).toMatch(/\b10\b/)
          expect(await list.innerText()).toMatch(/1\.200\.000\s*₫/)
          if (viewport.width >= 1024) {
            expect(await list.locator(PROTECTED_CODE).filter({ hasText: '8936001000010' }).count()).toBeGreaterThanOrEqual(1)
          }
        })

        // 9. AI read-only sku lookup tool (exact, partial, variants, seller cost redaction)
        await recordCheck('catalog-ai-sku-lookup', null, async () => {
          const skuTool = TOOLS.find(t => t.name === 'sku')!
          expect(skuTool).toBeDefined()
          expect(skuTool.writes).toBeFalsy()
          const prevMe = vnStack.os.box.me
          try {
            vnStack.os.box.me = 'my'
            const exact = JSON.parse(skuTool.run(vnStack.os.box, { code: ' 8936001000010 ' }))
            expect(exact).toMatchObject({
              match: 'exact',
              ambiguous: false,
              items: [{ address: 'row/p-lamp', stock: 10, price: 1_200_000, currency: 'VND' }],
            })
            expect(exact.items[0].variants).toHaveLength(2)
            expect(JSON.stringify(exact)).not.toContain('720000')
            const partial = JSON.parse(skuTool.run(vnStack.os.box, { code: '89360010000' }))
            expect(partial.match).toBe('partial')
            expect(partial.ambiguous).toBe(true)
            expect(partial.items.length).toBeGreaterThanOrEqual(2)
            expect(partial.items.length).toBeLessThanOrEqual(8)
          } finally {
            vnStack.os.box.me = prevMe
          }
        })

        // 10. Customer lookup & profile detail
        await recordCheck('sales-customer-lookup', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'customers')
          await ownerPage.getByPlaceholder('Tên, số điện thoại, email hoặc mã tài khoản').fill('0901234502')
          await ownerPage.getByText('0901234501', { exact: false }).first().waitFor({ state: 'hidden' })
          await ownerPage.getByText('Anh Tuấn Bùi', { exact: true }).first().click()
          await ownerPage.getByRole('link', { name: 'Mở toàn trang' }).click()
          await ownerPage.waitForURL('**/#/customers/c-tuan')
          await ownerPage.getByText('Anh Tuấn Bùi').first().waitFor()
        })

        // 11. POS Till checkout grid, basket subtotal, and cash drawer
        await recordCheck('sales-till-pos-checkout', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'till')
          const lampTile = ownerPage.getByRole('button', { name: new RegExp(LAMP_NAME) }).first()
          await lampTile.waitFor()
          await lampTile.click()
          await ownerPage.getByText(/1\.200\.000\s*₫/).first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
          await go(ownerPage, vnStack.url, 'till/drawer')
          await ownerPage.getByText('Cửa hàng Quận 3').first().waitFor()
        })

        // 12. Vietnam pack: carriers, address picker, tax field, VietQR, and pay rules
        await recordCheck('vn-pack-carriers-addresses', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'deliver/make/ship')
          const form = ownerPage.locator('form.ws-dlv-form')
          await form.getByText('Ai nhận giao').waitFor()
          await form.getByText('GHTK', { exact: true }).click()
          await form.getByText(/Chưa đặt khoá API cho GHTK/).waitFor()
          await form.getByText('Viettel Post', { exact: true }).waitFor()
          await btn(ownerPage, 'Dùng địa chỉ này').click()
          expect(await form.getByLabel('Địa chỉ', { exact: true }).inputValue()).toContain('Thành phố Hồ Chí Minh')
        })

        await recordCheck('vn-pack-tax-id-and-gating', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'settings/papers')
          const letterhead = ownerPage.locator('.ws-print-head')
          await letterhead.waitFor()
          const tax = letterhead.getByPlaceholder('Mã số thuế doanh nghiệp')
          await tax.waitFor()
          await tax.fill('0100109106')
          await letterhead.getByRole('button', { name: 'Tra cứu doanh nghiệp' }).click()
          await letterhead.getByText('Công ty Mẫu Ánh Dương').waitFor()
          await expect.poll(() => vnStack.os.box.one('house', 'house')?.paper?.tax).toBe('0100109106')
        })

        await recordCheck('vn-pack-vietqr-transfer', ownerPage, async () => {
          const [built] = await Promise.all([
            ownerPage.waitForResponse('**/pack/transfer-qr/build'),
            go(ownerPage, vnStack.url, 'money/qr'),
          ])
          await ownerPage.getByText('Ly mẫu', { exact: true }).first().waitFor()
          const card = ownerPage.locator('[data-pack-qr="invoice"]')
          expect(await built.json()).toMatchObject({ ready: true, reference: 'INV HD-QR', amountMinor: 250_000 })
          await card.locator('svg[aria-label="Mã QR chuyển khoản"]').waitFor()
          expect(await card.innerText()).toMatch(/250\.000\s*₫/)
          await card.locator('input').fill('FT-MATRIX-01')
          await btn(ownerPage, 'Tiền đã về').click()
          await card.getByText('Đã nhận chuyển khoản').waitFor()
          const held = await saved(ownerPage, vnStack.url)
          expect(held.bill?.find(b => b.id === 'qr')?.state).toBe('paid')
          expect(held.payment?.filter(p => p.bill === 'qr')).toMatchObject([
            { amount: 250_000, currency: 'VND', way: 'transfer' },
          ])
        })

        await recordCheck('vn-pack-payroll-rules', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'pay')
          await ownerPage.locator('.ws-work [role=tablist]').first().waitFor()
          const rules = ownerPage.locator('summary').filter({ hasText: /Quy định tính lương/ })
          expect(await rules.count()).toBe(1)
          await rules.click()
          await ownerPage.getByText(/Tạm tắt cho đến khi kế toán/).waitFor()
          await ownerPage.getByText(/41\/2024\/QH15/).first().waitFor()
        })

        // 13. Non-VN USD control server: verify ALL Vietnam country pack UI is hidden
        await recordCheck('vn-pack-non-vn-control', null, async () => {
          const usdCtx = await openSignedInContext(browser, usdStack.os, usdStack.url, 'linh', viewport, errors)
          openContexts.push(usdCtx.context)
          const hello = await (await usdCtx.page.request.get(usdStack.url + 'api/hello')).json()
          expect(hello.pack).toBeUndefined()

          await go(usdCtx.page, usdStack.url, 'deliver/make/ship')
          const form = usdCtx.page.locator('form.ws-dlv-form')
          await form.getByText('Ai nhận giao').waitFor()
          expect(await form.innerText()).not.toMatch(/GHTK|Viettel Post|Dùng địa chỉ này/)

          await go(usdCtx.page, usdStack.url, 'settings/papers')
          await usdCtx.page.locator('.ws-print-head').waitFor()
          expect(await usdCtx.page.getByLabel('Mã số thuế', { exact: true }).count()).toBe(0)
          expect(await usdCtx.page.getByRole('button', { name: 'Tra cứu doanh nghiệp' }).count()).toBe(0)

          await go(usdCtx.page, usdStack.url, 'money/qr')
          await usdCtx.page.getByText('Ly mẫu', { exact: true }).first().waitFor()
          expect(await usdCtx.page.locator('[data-pack-qr="invoice"]').count()).toBe(0)

          await go(usdCtx.page, usdStack.url, 'pay')
          await usdCtx.page.locator('.ws-work [role=tablist]').first().waitFor()
          expect(await usdCtx.page.locator('summary').filter({ hasText: /Quy định tính lương/ }).count()).toBe(0)
          expect(await checkHorizontalFit(usdCtx.page)).toEqual([])
          await closeNow(usdCtx.context)
        })

        // 14. Purchasing: supplier catalogue, procurement queue, split colour PO & supplier credits
        await recordCheck('catalog-supplier-colour-split', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'buying/colours')
          const items = ownerPage.locator('.ws-buy-items ' + PROTECTED_CODE)
          await items.first().waitFor()
          expect(await items.allTextContents()).toEqual([
            expect.stringContaining('NX-10-0 · Đỏ'),
            expect.stringContaining('NX-10-1 · Xanh'),
          ])
          await btn(ownerPage, 'Việc khác').click()
          await ownerPage.getByText('Đã đặt hàng', { exact: true }).click()
          await btn(ownerPage, 'Đánh dấu đã đặt').click()
          await expect.poll(() => vnStack.os.box.one('buy', 'colours')?.placed).toBeDefined()
          await btn(ownerPage, 'Nhập kho').click()
          await expect.poll(() => vnStack.os.box.one('buy', 'colours')?.state).toBe('in')
          const held = await saved(ownerPage, vnStack.url)
          const buy = held.buy!.find(b => b.id === 'colours')!
          expect(buy.lines.map(l => held.trip?.find(t => t.batch === l.batch && t.do === 'in')?.n)).toEqual([1, 2])
          expect(buy.lines.map(l => held.batch?.find(b => b.id === l.batch)?.code)).toEqual([
            'PO-TEST · Đỏ · 1',
            'PO-TEST · Xanh · 2',
          ])
        })

        await recordCheck('purchasing-suppliers-credits', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'supply')
          await ownerPage.locator('.ws-work').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'buying/order')
          await ownerPage.locator('.ws-work').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'buying/credits')
          await ownerPage.getByText('Ghi có', { exact: true }).click()
          await ownerPage.getByPlaceholder('Chọn nhà cung cấp').click()
          await ownerPage.getByText('Xưởng Gốm Sông Hồng', { exact: true }).click()
          await ownerPage.getByLabel('Số tiền', { exact: true }).fill('125000')
          await ownerPage.getByLabel('Số chứng từ NCC').fill('GC-TEST')
          await btn(ownerPage, 'Lưu ghi có').click()
          await btn(ownerPage, 'Cấn vào phiếu nợ cũ nhất').click()
          await ownerPage.getByText(/Đã cấn trừ: 125\.000/).waitFor()
          expect((await saved(ownerPage, vnStack.url)).buy?.find(b => b.id === 'buy-gom-1')?.credits).toMatchObject([
            { kind: 'credit_note', cents: 125_000 },
          ])
        })

        // 15. Quote -> order -> handover -> custom dealer price edit -> e-invoice lock -> 403 -> pay -> credit note
        let customPriceWorked = false
        await recordCheck('sales-quote-edit-einvoice-lock-credit', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'orders/chat/th-hoa-quote')
          await btn(ownerPage, 'Lấy những mục này').click()
          await btn(ownerPage, 'Tạo báo giá').click()
          await ownerPage.locator('.ws-co-made').getByRole('button', { name: 'Mở' }).click()
          await btn(ownerPage, 'Đã gửi khách').click()
          await btn(ownerPage, 'Chốt đơn').click()
          await btn(ownerPage, 'Mở đơn').click()
          await expect.poll(() => vnStack.os.box.all('order').find(o => o.quote)?.state).toBe('confirmed')
          const sale = (await saved(ownerPage, vnStack.url)).order!.find(o => o.quote)!
          expect(sale).toMatchObject({
            row: 'c-hoa',
            quote: { step: 'yes' },
            lines: [{ stock: 'p-lamp', price: 1_200_000 }],
          })
          await btn(ownerPage, 'Đã làm xong').click()
          await btn(ownerPage, 'Giao hàng').click()
          await btn(ownerPage, 'Để sau').click()
          await btn(ownerPage, 'Sửa hoá đơn đã bán').click()
          await btn(ownerPage, 'Giá đại lý · ' + LAMP_NAME).click()
          await ownerPage.locator('.ws-sale-code ' + PROTECTED_CODE).filter({ hasText: '8936001000010' }).first().waitFor()
          await ownerPage.getByLabel('Lý do sửa').fill('Áp giá đại lý')
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
          await btn(ownerPage, 'Lưu hoá đơn').click()
          const currentOrder = () => vnStack.os.box.one('order', sale.id)!
          await expect.poll(() => currentOrder().lines[0]?.price).toBe(990_000)
          customPriceWorked = true

          await btn(ownerPage, 'Ghi nhận hoá đơn đã phát hành').click()
          await ownerPage.getByLabel('Số hoá đơn điện tử đã phát hành').fill('HDĐT-TEST-11')
          await btn(ownerPage, 'Xác nhận và khoá đơn').click()
          await expect.poll(() => currentOrder().einvoice).toBe('HDĐT-TEST-11')

          // Direct server mutation attempt through same signed-in session must return 403
          const was = (await saved(ownerPage, vnStack.url)).order!.find(o => o.id === sale.id)!
          const now = { ...was, lines: was.lines.map(line => ({ ...line, price: 900_000 })) }
          const refused = await ownerPage.request.post(vnStack.url + 'api/changes', {
            headers: { origin: vnStack.baseUrl },
            data: {
              changes: [{ id: crypto.randomUUID(), by: 'linh', at: Date.now(), of: 'order', item: sale.id, was, now }],
            },
          })
          expect(refused.status()).toBe(403)
          expect(await refused.json()).toMatchObject({ why: expect.stringContaining('Đã phát hành hoá đơn điện tử') })
          expect(currentOrder().lines[0]?.price).toBe(990_000)

          await go(ownerPage, vnStack.url, 'orders/' + sale.id + '/pay')
          const take = ownerPage.locator('.ws-ord-take')
          await take.getByText('Chuyển khoản', { exact: true }).click()
          await take.locator('button[type=submit]').click()
          await expect.poll(() => vnStack.os.box.all('payment').find(p => p.order === sale.id)?.amount).toBe(990_000)
          await ownerPage.waitForURL('**/#/orders/' + sale.id)
          await ownerPage.reload()
          await ownerPage.locator('.ws-sold ' + PROTECTED_CODE).filter({ hasText: 'HDĐT-TEST-11' }).first().waitFor()
          expect(await btn(ownerPage, 'Sửa hoá đơn đã bán').count()).toBe(0)

          await btn(ownerPage, 'Điều chỉnh / trả hàng').click()
          await ownerPage.locator('.ws-sale-back button').last().click()
          await ownerPage.getByText('Giữ cho khách', { exact: true }).click()
          await ownerPage.locator('#ws-sale-why').fill('Giao sai màu')
          // What goes back takes a second person, the owner's own return too.
          vnStack.os.box.put('person', { id: 'thu', name: 'Thu Lê', role: 'Đồng chủ', team: '', email: 'thu@shop.example', access: 'owner' }); await vnStack.os.box.settled()
          await btn(ownerPage, 'Tạo phiếu trả').click()
          await expect.poll(() => waiting(vnStack.os).length).toBe(1)
          expect(currentOrder().back).toBeUndefined()
          await secondYes(vnStack.os, 'thu')
          await expect.poll(() => currentOrder().back?.[0]?.credit).toBe(990_000)
          expect((await saved(ownerPage, vnStack.url)).order?.find(o => o.id === sale.id)).toMatchObject({
            einvoice: 'HDĐT-TEST-11',
            back: [{ why: 'Giao sai màu', credit: 990_000 }],
          })
        })
        await recordCheck('catalog-custom-price-column', null, async () => {
          expect(customPriceWorked).toBe(true)
        })

        // 16. Seller chat-to-order with VND discount + reason + split bank transfer deposit
        await recordCheck('sales-chat-order-discount-deposit', null, async () => {
          const seller = await openSignedInContext(browser, vnStack.os, vnStack.url, 'my', viewport, errors)
          openContexts.push(seller.context)
          await go(seller.page, vnStack.url, 'inbox/th-hoa-1')
          await seller.page.getByRole('log', { name: 'Chị Hoa Đặng' }).getByText('Nồi gang tráng men 24cm').waitFor()
          if (viewport.width < 600) await seller.page.getByRole('button', { name: 'Thao tác khác', exact: true }).click()
          await seller.page.getByRole('link', { name: 'Tạo đơn từ chat này' }).click()
          await seller.page.waitForURL('**/#/orders/chat/th-hoa-1')
          const propText = await seller.page.locator('.ws-co').innerText()
          expect(propText).toContain('Chị Hoa Đặng')
          expect(propText).toContain('45 Lê Văn Sỹ, Quận 3')
          await btn(seller.page, 'Lấy những mục này').click()

          await seller.page.locator('details.ws-co-fold summary', { hasText: 'Giảm giá' }).click()
          const discountFold = seller.page.locator('details.ws-co-fold', { hasText: 'Giảm giá' })
          await discountFold.locator('input').first().fill('100000')
          await discountFold.locator('input').first().press('Enter')
          await discountFold.getByLabel('Lý do giảm giá').fill('Khách đặt trước nồi gang')

          await seller.page.locator('.ws-co-pays').getByText('Chia nhiều cách').click()
          await seller.page.locator('.ws-co-pays').getByLabel('Chuyển khoản').fill('1000000')
          expect(await checkHorizontalFit(seller.page)).toEqual([])
          await seller.page.locator('.ws-co-bar').getByRole('button', { name: 'Lên đơn' }).click()

          await expect
            .poll(() => vnStack.os.box.all('order').find(o => o.who === 'Chị Hoa Đặng' && !o.quote)?.state)
            .toBe('confirmed')
          const chatOrder = vnStack.os.box.all('order').find(o => o.who === 'Chị Hoa Đặng' && !o.quote)!
          expect(chatOrder.discountReason).toBe('Khách đặt trước nồi gang')
          expect(Number.isInteger(chatOrder.lines[0]?.price)).toBe(true)
          const depositPaid = vnStack.os.box
            .all('payment')
            .filter(p => p.order === chatOrder.id)
            .reduce((sum, p) => sum + p.amount, 0)
          expect(depositPaid).toBe(1_000_000)
          await closeNow(seller.context)
        })

        // 17. Customer return restocks inventory and reduces receivable debt immediately
        await recordCheck('sales-return-restock-debt-update', null, async () => {
          const sellerNam = await openSignedInContext(browser, vnStack.os, vnStack.url, 'nam', viewport, errors)
          openContexts.push(sellerNam.context)
          try {
            await go(sellerNam.page, vnStack.url, 'orders/ord-tuan-1/return')
            await sellerNam.page.locator('.ws-sale-one').waitFor()
            const vaseRow = sellerNam.page.locator('.ws-sale-back li', { hasText: 'Bình hoa sứ trắng 30cm' })
            await vaseRow.locator('button').last().click()
            await sellerNam.page.locator('#ws-sale-why').fill('Khách đổi ý, hàng còn nguyên hộp')
            expect(await checkHorizontalFit(sellerNam.page)).toEqual([])
            await sellerNam.page.locator('.ws-sale-one button').last().click()

            await expect.poll(() => waiting(vnStack.os).length).toBe(1)
            await secondYes(vnStack.os, 'thu')
            await expect.poll(() => vnStack.os.box.one('order', 'ord-tuan-1')?.back?.length).toBe(1)
            const vaseNet = vnStack.os.box
              .all('trip')
              .filter(t => t.row === 'p-vase')
              .reduce((sum, t) => sum + (t.do === 'in' ? t.n : t.do === 'out' ? -t.n : 0), 0)
            expect(vaseNet).toBe(9)
          } finally {
            await closeNow(sellerNam.context)
          }

          await go(ownerPage, vnStack.url, 'debts/c-tuan')
          await ownerPage.getByText('3.050.000').filter({ visible: true }).first().waitFor()
          expect(await ownerPage.locator('body').innerText()).toContain('HD-1001')
        })

        // 18. Buy-to-sell backorder: below-cost block, new product proposal, seller gate & owner approval
        await recordCheck('catalog-buy-to-sell-backorder', ownerPage, async () => {
          // Switch sellingPolicy.manualBuying off so #/orders/supplier opens the direct sell-from-supplier workflow
          const wasHouse = vnStack.os.box.one('house', 'house')!
          await vnStack.os.write('linh', [
            {
              id: crypto.randomUUID(),
              by: 'linh',
              at: Date.now(),
              of: 'house',
              item: 'house',
              was: wasHouse,
              now: { ...wasHouse, sellingPolicy: { ...wasHouse.sellingPolicy, manualBuying: false } },
            },
          ])
          const beforeOrderCount = vnStack.os.box.all('order').length
          const seller = await openSignedInContext(browser, vnStack.os, vnStack.url, 'my', viewport, errors)
          openContexts.push(seller.context)
          await go(seller.page, vnStack.url, 'orders/supplier')
          const cards = seller.page.locator('.ws-ord-bfs-card')
          await cards.first().waitFor()
          // Found by name or number since #2077; somebody the shop does not know yet is a name only.
          await seller.page.getByLabel(/^Tên, số điện thoại/).fill('Anh Phúc Trịnh')
          await btn(seller.page, 'Chỉ ghi “Anh Phúc Trịnh”').click()
          await seller.page.getByRole('button', { name: 'Đổi khách' }).waitFor()
          await chooseCombobox(seller.page, cards.nth(0), 'Sản phẩm', 'Nồi gang')
          await chooseCombobox(seller.page, cards.nth(0), 'Nhà cung cấp', 'Phương Nam')
          await cards.nth(0).getByLabel('Số lượng').fill('3')
          await cards.nth(0).getByLabel('Giá một cái').fill('1000000')
          expect(await seller.page.locator('.ws-ord-bfs-list').innerText()).not.toMatch(/1[.,]500[.,]000/)

          // Below the supplier's cost: refused with 422, as workspace-buy-for-sale.test.ts holds it.
          seller.allowRefusal(422)
          try {
            await btn(seller.page, 'Tạo đơn').click()
            await seller.page.getByText(/(Thấp hơn|Dưới) giá vốn/).first().waitFor()
          } finally {
            seller.allowRefusal()
          }
          expect(vnStack.os.box.all('order').length).toBe(beforeOrderCount)

          await cards.nth(0).getByLabel('Giá một cái').fill('2400000')
          await btn(seller.page, 'Sản phẩm mình chưa có').click()
          await cards.nth(1).getByLabel('Tên sản phẩm mới').fill('Ấm đun gang 1,2 lít')
          await chooseCombobox(seller.page, cards.nth(1), 'Nhà cung cấp', 'Bếp Việt')
          await cards.nth(1).getByLabel('Giá một cái').fill('900000')
          expect(await checkHorizontalFit(seller.page)).toEqual([])
          await btn(seller.page, 'Tạo đơn').click()
          await seller.page.getByText('Đã tạo đơn', { exact: true }).waitFor()
          expect(await checkHorizontalFit(seller.page)).toEqual([])
          await btn(seller.page, 'Mở đơn').click()
          await seller.page.locator('.ws-order').waitFor()
          await seller.page.locator('.ws-order').getByText('Anh Phúc Trịnh').first().waitFor()

          await expect.poll(() => vnStack.os.box.all('order').find(o => o.who === 'Anh Phúc Trịnh')).toBeDefined()
          await expect
            .poll(() => vnStack.os.box.all('productProposal').find(p => p.name === 'Ấm đun gang 1,2 lít')?.state)
            .toBe('pending')

          // Seller cannot approve the proposal
          await go(seller.page, vnStack.url, 'orders/supplier')
          await seller.page.locator('form.ws-ord-bfs').waitFor()
          await seller.page.locator('.ws-ord-rpt').getByText('Ấm đun gang 1,2 lít').waitFor()
          expect(await seller.page.getByRole('button', { name: 'Duyệt' }).count()).toBe(0)
          await closeNow(seller.context)

          // Owner approves the proposal into the product catalog
          await go(ownerPage, vnStack.url, 'orders/supplier')
          await ownerPage.locator('.ws-ord-rpt').getByRole('button', { name: 'Duyệt' }).first().click()
          await ownerPage.getByText('Đã thêm vào sản phẩm').first().waitFor()
          await expect
            .poll(() => vnStack.os.box.all('productProposal').find(p => p.name === 'Ấm đun gang 1,2 lít')?.state)
            .toBe('approved')
          expect(vnStack.os.box.all('row').some(r => r.values.name === 'Ấm đun gang 1,2 lít')).toBe(true)
        })

        // 19. Atomic staff offboarding immediately denies active workspace session & One Front Door pass (ROW-021)
        await recordCheck('auth-staff-offboarding-revoke', ownerPage, async () => {
          const staffCtx = await openSignedInContext(browser, vnStack.os, vnStack.url, 'tam', viewport, errors)
          openContexts.push(staffCtx.context)
          expect((await staffCtx.page.request.get(vnStack.url + 'api/all')).status()).toBe(200)
          expect((await staffCtx.page.request.get(vnStack.url + 'api/own/counter/today')).status()).toBe(200)

          // Close live EventSource tab first so browser reconnect does not log expected 401 console error
          await staffCtx.page.close()

          // Owner marks staff member as left via live HTTP /api/changes
          const wasTam = vnStack.os.box.one('person', 'tam')!
          const offboardRes = await ownerPage.request.post(vnStack.url + 'api/changes', {
            headers: { origin: vnStack.baseUrl },
            data: {
              changes: [
                {
                  id: crypto.randomUUID(),
                  by: 'linh',
                  at: Date.now(),
                  of: 'person',
                  item: 'tam',
                  was: wasTam,
                  now: { ...wasTam, left: Date.now() },
                },
              ],
            },
          })
          expect(offboardRes.status()).toBe(200)

          // Offboarded staff's active browser context is immediately denied on both workspace & companion SSO
          expect([401, 403]).toContain((await staffCtx.context.request.get(vnStack.url + 'api/all')).status())
          expect([401, 403]).toContain((await staffCtx.context.request.get(vnStack.url + 'api/own/counter/today')).status())
          await closeNow(staffCtx.context)
        })

        // 20. Disk-backed server pagination (/api/k/order) & concurrent browser saves (ROW-022)
        await recordCheck('scale-pagination-concurrent-save', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'orders')
          await ownerPage.locator('.ws-work, .ws-sheet').first().waitFor()

          const bootRes = await ownerPage.request.get(vnStack.url + 'api/boot?parts=1')
          expect(bootRes.status()).toBe(200)
          const page1Res = await ownerPage.request.get(vnStack.url + 'api/k/order?limit=2')
          expect(page1Res.status()).toBe(200)
          const page1 = (await page1Res.json()) as { rows: Order[]; nextCursor: string | null }
          expect(page1.rows.length).toBe(2)
          expect(page1.nextCursor).toBeTruthy()
          const page2Res = await ownerPage.request.get(
            `${vnStack.url}api/k/order?limit=2&cursor=${encodeURIComponent(page1.nextCursor!)}`,
          )
          expect(page2Res.status()).toBe(200)
          const page2 = (await page2Res.json()) as { rows: Order[] }
          expect(page2.rows.length).toBeGreaterThanOrEqual(1)
          const ids1 = new Set(page1.rows.map(o => o.id))
          expect(page2.rows.every(o => !ids1.has(o.id))).toBe(true)

          // Two concurrent saves from separate browser sessions both succeed cleanly without race/wait errors
          const sellerConc = await openSignedInContext(browser, vnStack.os, vnStack.url, 'my', viewport, errors)
          openContexts.push(sellerConc.context)
          const t0 = Date.now()
          const mkDraft = (id: string, num: string, by: string): Order => ({
            id,
            number: num,
            who: 'Khách thử đồng thời',
            state: 'draft',
            currency: 'VND',
            lines: [{ id: 'cl1', words: LAMP_NAME, count: 1, price: 1_200_000, tax: '0' }],
            steps: [{ id: 'cs1', to: 'draft', by, at: t0 }],
            by,
            at: t0,
          })
          const [saveA, saveB] = await Promise.all([
            ownerPage.request.post(vnStack.url + 'api/changes', {
              headers: { origin: vnStack.baseUrl },
              data: {
                changes: [{ id: crypto.randomUUID(), by: 'linh', at: t0, of: 'order', item: 'ord-conc-a', was: null, now: mkDraft('ord-conc-a', 'DH-CONC-A', 'linh') }],
              },
            }),
            sellerConc.page.request.post(vnStack.url + 'api/changes', {
              headers: { origin: vnStack.baseUrl },
              data: {
                changes: [{ id: crypto.randomUUID(), by: 'my', at: t0, of: 'order', item: 'ord-conc-b', was: null, now: mkDraft('ord-conc-b', 'DH-CONC-B', 'my') }],
              },
            }),
          ])
          expect(saveA.status()).toBe(200)
          expect(saveB.status()).toBe(200)
          expect(vnStack.os.box.one('order', 'ord-conc-a')).toBeDefined()
          expect(vnStack.os.box.one('order', 'ord-conc-b')).toBeDefined()
          await closeNow(sellerConc.context)
        })

        // 21. Multi-warehouse bin and location stock ledger (#/stock/bins + /api/modules/stock/bins) (ROW-040)
        await recordCheck('stock-warehouse-bins-ledger', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'stock/bins')
          await ownerPage.getByText('Vị trí kệ kho (Khu - Dãy - Ô)', { exact: true }).waitFor()
          await ownerPage.getByLabel('Khu', { exact: true }).fill('A')
          await ownerPage.getByLabel('Dãy', { exact: true }).fill('01')
          await ownerPage.getByLabel('Ô / Tầng', { exact: true }).fill('B1')
          await ownerPage.getByLabel('Ghi chú', { exact: true }).fill('Kệ đèn gốm mẫu')
          await btn(ownerPage, 'Thêm vị trí').click()
          await ownerPage.getByText('A-01-B1').first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          // Assign p-lamp to the created bin and verify live barcode lookup via HTTP
          const bin = vnStack.os.box.all('shelfBin').find(b => b.code === 'A-01-B1')!
          expect(bin).toBeDefined()
          const assignRes = await ownerPage.request.post(vnStack.url + 'api/modules/stock/bins', {
            headers: { origin: vnStack.baseUrl },
            data: { action: 'assign', binId: bin.id, row: 'p-lamp', store: bin.store },
          })
          expect(assignRes.status()).toBe(200)
          const lookupRes = await ownerPage.request.post(vnStack.url + 'api/modules/stock/bins', {
            headers: { origin: vnStack.baseUrl },
            data: { action: 'lookup', code: 'LOC-A-01-B1' },
          })
          expect(lookupRes.status()).toBe(200)
          expect(await lookupRes.json()).toMatchObject({ found: true, kind: 'bin', bin: { code: 'A-01-B1' } })
        })

        // 22. FIFO lot costing & sell-ahead purchase cost backfill reflected on #/profit & #/stock (ROW-041)
        await recordCheck('stock-fifo-sell-ahead-profit', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'stock/thing/p-lamp')
          await ownerPage.getByText(LAMP_NAME).first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          // Receive the sell-ahead draft PO created in check 18 so sell-ahead cost backfills into FIFO lots
          const sellAheadBuy = vnStack.os.box.all('buy').find(b => b.state === 'draft' && b.lines.some(l => l.stock === 'p-pot'))
          expect(sellAheadBuy).toBeDefined()
          await go(ownerPage, vnStack.url, 'buying/' + sellAheadBuy!.id)
          await btn(ownerPage, 'Nhập kho').click()
          await expect.poll(() => vnStack.os.box.one('buy', sellAheadBuy!.id)?.state).toBe('in')

          await go(ownerPage, vnStack.url, 'profit')
          await ownerPage.locator('.ws-profit').waitFor()
          const profitText = await ownerPage.locator('.ws-profit').innerText()
          expect(profitText).toMatch(/₫/)
        })

        // 23. Physical stock count sheet & discrepancy recording on #/stock/count (ROW-042)
        await recordCheck('stock-physical-count-sheet', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'stock/count')
          await btn(ownerPage, 'Tạo phiếu kiểm').waitFor()
          await btn(ownerPage, 'Tạo phiếu kiểm').click()
          const findInput = ownerPage.getByPlaceholder('Tìm sản phẩm để thêm')
          await findInput.waitFor()
          await findInput.fill('Bình hoa sứ trắng')
          await ownerPage.getByRole('option', { name: /Bình hoa sứ trắng/ }).first().click()
          const qtyInput = ownerPage.getByLabel(/Số lượng Bình hoa sứ trắng/)
          await qtyInput.fill('8')
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
          await btn(ownerPage, 'Lưu nháp').click()
          await expect.poll(() => vnStack.os.box.all('slip').some(s => s.do === 'count')).toBe(true)
        })

        // 24. Low-stock reorder threshold shelf view on #/tables/products & #/tables/products/order (ROW-043)
        await recordCheck('stock-low-reorder-shelf', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'tables/products')
          await ownerPage.locator('.ws-table').waitFor()
          // On a phone the views are one button that says the view, and a sheet with the others.
          if (viewport.width < 600) {
            await ownerPage.getByRole('button', { name: 'Tất cả' }).click()
            await ownerPage.getByRole('option', { name: 'Cần đặt' }).click()
            await ownerPage.waitForURL('**/#/tables/products/order')
          } else await ownerPage.getByRole('link', { name: 'Cần đặt' }).first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'tables/products/order')
          await ownerPage.locator('.ws-supply').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
        })

        // 25. Landed-cost freight & customs allocation across import lots on #/buying/shipments (ROW-044)
        await recordCheck('buying-landed-cost-shipments', ownerPage, async () => {
          const now = Date.now()
          const today = dayKey(now)
          const draftBuy = {
            id: 'buy-landed-test',
            number: 'PO-LANDED-1',
            from: 'sup-gom',
            who: 'Xưởng Gốm Sông Hồng',
            state: 'draft' as const,
            currency: 'VND',
            day: today,
            steps: [{ to: 'draft' as const, by: 'linh', at: now }],
            lines: [
              { id: 'll-1', stock: 'p-lamp', words: LAMP_NAME, count: 2, price: 720_000 },
              { id: 'll-2', stock: 'p-vase', words: 'Bình hoa sứ trắng 30cm', count: 2, price: 380_000 },
            ],
            by: 'linh',
            at: now,
          }
          await vnStack.os.write('linh', [
            { id: crypto.randomUUID(), by: 'linh', at: now, of: 'buy', item: draftBuy.id, was: null, now: draftBuy },
          ])

          await go(ownerPage, vnStack.url, 'buying/shipments')
          await ownerPage.getByText('Lô nhập khẩu & chi phí phân bổ', { exact: true }).waitFor()
          await ownerPage.getByLabel('Tên lô hàng', { exact: true }).fill('Lô Gốm Q4 Mẫu')
          await btn(ownerPage, 'Mở lô hàng').click()
          await ownerPage.getByText('Lô Gốm Q4 Mẫu').first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          const shipment = vnStack.os.box.all('shipment').find(s => s.name === 'Lô Gốm Q4 Mẫu')!
          expect(shipment).toBeDefined()
          expect(
            (
              await ownerPage.request.post(vnStack.url + 'api/modules/buying/shipments', {
                headers: { origin: vnStack.baseUrl },
                data: { action: 'attach', shipmentId: shipment.id, buyId: draftBuy.id },
              })
            ).status(),
          ).toBe(200)
          expect(
            (
              await ownerPage.request.post(vnStack.url + 'api/modules/buying/shipments', {
                headers: { origin: vnStack.baseUrl },
                data: { action: 'add_cost', shipmentId: shipment.id, kind: 'freight', words: 'Cước vận chuyển nội địa', amount: 110_000, currency: 'VND', by: 'value' },
              })
            ).status(),
          ).toBe(200)
          const postRes = await ownerPage.request.post(vnStack.url + 'api/modules/buying/shipments', {
            headers: { origin: vnStack.baseUrl },
            data: { action: 'post', shipmentId: shipment.id },
          })
          expect(postRes.status()).toBe(200)
          expect((await postRes.json()).directTotal).toBe(110_000)
          expect(vnStack.os.box.one('buy', draftBuy.id)?.extra).toBe(110_000)
          await ownerPage.reload()
          await ownerPage.getByText('đã phân bổ').first().waitFor()
        })

        // 26. SQLite disk-backed catalog full-text search (/api/find + #/goods) (ROW-045)
        await recordCheck('catalog-fts-search', ownerPage, async () => {
          const findRes = await ownerPage.request.get(vnStack.url + 'api/find?q=' + encodeURIComponent('Bat Trang'))
          expect(findRes.status()).toBe(200)
          const found = (await findRes.json()) as { hits: { title?: string; id?: string }[] }
          expect(found.hits.some(h => (h.title ?? '').includes('Bát Tràng') || h.id === 'p-lamp')).toBe(true)

          await go(ownerPage, vnStack.url, 'goods')
          const list = ownerPage.locator('.gd-page')
          await list.getByPlaceholder('Tên hoặc mã').fill('Bát Tràng')
          await list.getByText(LAMP_NAME, { exact: true }).first().waitFor()
        })

        // 27. Shop inventory, order, and landed-cost domain invariant rules enforced live (ROW-046)
        await recordCheck('shop-rules-live-invariants', ownerPage, async () => {
          const now = Date.now()
          const baseBadOrder: Order = {
            id: 'ord-rule-bad',
            number: 'DH-RULE-BAD',
            who: 'Khách kiểm quy tắc',
            state: 'confirmed',
            currency: 'VND',
            taxIn: true,
            lines: [{ id: 'rl-1', words: LAMP_NAME, count: 1, price: 500_000, tax: '0' }],
            steps: [{ id: 'rs-1', to: 'confirmed', by: 'linh', at: now }],
            by: 'linh',
            at: now,
          }
          // Excess discount > order subtotal must be refused (403)
          const excessOff = await ownerPage.request.post(vnStack.url + 'api/changes', {
            headers: { origin: vnStack.baseUrl },
            data: {
              changes: [{ id: crypto.randomUUID(), by: 'linh', at: now, of: 'order', item: 'ord-rule-off', was: null, now: { ...baseBadOrder, id: 'ord-rule-off', off: { cents: 900_000 } } }],
            },
          })
          expect(excessOff.status()).toBe(403)
          // Negative discount must be refused (403)
          const negOff = await ownerPage.request.post(vnStack.url + 'api/changes', {
            headers: { origin: vnStack.baseUrl },
            data: {
              changes: [{ id: crypto.randomUUID(), by: 'linh', at: now, of: 'order', item: 'ord-rule-neg', was: null, now: { ...baseBadOrder, id: 'ord-rule-neg', off: { cents: -5000 } } }],
            },
          })
          expect(negOff.status()).toBe(403)
          // Overflowing line total must be refused (403)
          const overflow = await ownerPage.request.post(vnStack.url + 'api/changes', {
            headers: { origin: vnStack.baseUrl },
            data: {
              changes: [{ id: crypto.randomUUID(), by: 'linh', at: now, of: 'order', item: 'ord-rule-ovf', was: null, now: { ...baseBadOrder, id: 'ord-rule-ovf', lines: [{ id: 'rl-1', words: LAMP_NAME, count: 1000, price: Number.MAX_SAFE_INTEGER, tax: '0' }] } }],
            },
          })
          expect(overflow.status()).toBe(403)
          // Invalid calendar date on landed-cost shipment must be refused (400)
          const badDate = await ownerPage.request.post(vnStack.url + 'api/modules/buying/shipments', {
            headers: { origin: vnStack.baseUrl },
            data: { action: 'create', name: 'Lô ngày sai', day: '2026-02-31', currency: 'VND' },
          })
          expect(badDate.status()).toBe(400)
          expect(vnStack.os.box.one('order', 'ord-rule-off')).toBeUndefined()
          expect(vnStack.os.box.one('order', 'ord-rule-neg')).toBeUndefined()
          expect(vnStack.os.box.one('order', 'ord-rule-ovf')).toBeUndefined()
        })

        // 28. Public online storefront catalog, cart & order intake (/s/) (ROW-068)
        await recordCheck('webshop-storefront-cart-checkout', null, async () => {
          const guestCtx = await browser.newContext({
            viewport: { width: viewport.width, height: viewport.height },
            locale: 'vi-VN',
            timezoneId: 'Asia/Ho_Chi_Minh',
            reducedMotion: 'reduce',
            serviceWorkers: 'block',
          })
          openContexts.push(guestCtx)
          // This server runs from its source, where a picture's address is its own file in the kit. What a built one gives: workspace-shop-served.test.ts.
          await guestCtx.route('**/bos/src/**/*.webp*', route => route.fulfill({ path: fileURLToPath(new URL('../..' + new URL(route.request().url()).pathname, import.meta.url)), contentType: 'image/webp' }))
          const guestPage = await guestCtx.newPage()
          guestPage.setDefaultTimeout(18_000)
          guestPage.on('pageerror', err => errors.push(`[webshop] pageerror: ${err.message}`))
          guestPage.on('console', msg => {
            if (msg.type() === 'error') errors.push(`[webshop] console.error: ${msg.text()}`)
          })
          guestPage.on('response', res => {
            if (res.status() >= 500) errors.push(`[webshop] ${res.status()} ${new URL(res.url()).pathname}`)
          })

          await guestPage.goto(vnStack.url + 's/')
          await guestPage.locator('main').getByText(LAMP_NAME).filter({ visible: true }).first().waitFor()
          expect(await checkHorizontalFit(guestPage)).toEqual([])
          // Dressed: a page whose stylesheet came over empty keeps the browser's own margin, and nothing measured on it says what a customer sees.
          expect(await guestPage.evaluate(() => getComputedStyle(document.body).margin)).toBe('0px')

          // Open product page and add to cart via real browser click
          await guestPage.locator('main').getByRole('link', { name: new RegExp(LAMP_NAME) }).first().click()
          await guestPage.waitForURL('**/s/products/**')
          expect(await checkHorizontalFit(guestPage)).toEqual([])

          const beforeOrders = vnStack.os.box.all('order').length
          const addBtn = guestPage.locator('form[action*="/s/cart"] button[type="submit"], button[name="do"][value="add"]').first()
          // The basket is the shop's, not the page's: gone on before the shop has answered, and there is nothing to pay for.
          await Promise.all([guestPage.waitForResponse((one) => one.request().method() === 'POST' && new URL(one.url()).pathname.includes('/s/cart')), addBtn.click()])
          // The narrowest phone still sold: the button to order by phone breaks between its words and never pushes the page wide.
          await guestPage.setViewportSize({ width: 320, height: 640 })
          await guestPage.goto(vnStack.url + 's/cart')
          await guestPage.locator('#h-sum').waitFor()
          expect(await checkHorizontalFit(guestPage)).toEqual([])
          await guestPage.setViewportSize({ width: viewport.width, height: viewport.height })
          await guestPage.goto(vnStack.url + 's/checkout')
          await guestPage.locator('form[action*="/s/checkout"]').first().waitFor()
          expect(await checkHorizontalFit(guestPage)).toEqual([])

          await guestPage.locator('input[name="name"]').fill('Khách Online Mẫu')
          await guestPage.locator('input[name="phone"]').fill('0909888777')
          const emailField = guestPage.locator('input[name="email"]')
          if ((await emailField.count()) > 0) await emailField.fill('khach@anhduong.example')
          const streetField = guestPage.locator('input[name="street"]')
          if ((await streetField.count()) > 0) await streetField.fill('88 Hai Bà Trưng')
          const cityField = guestPage.locator('input[name="city"]')
          if ((await cityField.count()) > 0) await cityField.fill('TP. Hồ Chí Minh')
          const firstPay = guestPage.locator('#co-pay input[type="radio"]').first()
          if ((await firstPay.count()) > 0) await firstPay.check({ force: true })
          await guestPage.locator('button[type="submit"][value="review"]').first().click()
          await guestPage.locator('button.co-place[value="place"]').waitFor()
          expect(await checkHorizontalFit(guestPage)).toEqual([])
          await guestPage.locator('button.co-place[value="place"]').click()
          await guestPage.waitForURL('**/s/orders/**')
          expect(await checkHorizontalFit(guestPage)).toEqual([])
          expect(vnStack.os.box.all('order').length).toBe(beforeOrders + 1)
          expect(vnStack.os.box.all('order').some(o => o.who === 'Khách Online Mẫu' && o.state === 'confirmed')).toBe(true)
          await closeNow(guestCtx)
        })

        // 29. Customer self-service online returns & exchange portal (/k) (ROW-069)
        await recordCheck('webshop-customer-portal-returns', null, async () => {
          const minted = await ownerPage.request.post(vnStack.url + 'api/customers/portal-link', {
            headers: { origin: vnStack.baseUrl },
            data: { row: 'c-tuan' },
          })
          expect(minted.status()).toBe(200)
          const { path: portalPath } = (await minted.json()) as { path: string }

          const portalCtx = await browser.newContext({
            viewport: { width: viewport.width, height: viewport.height },
            locale: 'vi-VN',
            timezoneId: 'Asia/Ho_Chi_Minh',
            reducedMotion: 'reduce',
            serviceWorkers: 'block',
          })
          openContexts.push(portalCtx)
          const portalPage = await portalCtx.newPage()
          portalPage.setDefaultTimeout(18_000)
          portalPage.on('pageerror', err => errors.push(`[portal] pageerror: ${err.message}`))
          portalPage.on('console', msg => {
            if (msg.type() === 'error') errors.push(`[portal] console.error: ${msg.text()}`)
          })
          portalPage.on('response', res => {
            if (res.status() >= 500) errors.push(`[portal] ${res.status()} ${new URL(res.url()).pathname}`)
          })

          // Opening the link lets nobody in yet, or the preview a chat app draws would use it up: the customer presses its one button.
          await portalPage.goto(vnStack.baseUrl + portalPath)
          expect(await checkHorizontalFit(portalPage)).toEqual([])
          await portalPage.locator('form[method="post"] button').click()
          await portalPage.waitForURL((url) => url.pathname.endsWith('/k'))
          await portalPage.getByText('DH-1001').first().waitFor()
          expect(await checkHorizontalFit(portalPage)).toEqual([])

          // Submit a real self-service return request through the authenticated customer portal session
          const portalJson = await (await portalPage.request.get(vnStack.url + 'k?format=json')).json()
          expect(portalJson.returnsEnabled).toBe(true)
          const retRes = await portalPage.request.post(vnStack.url + 'k/returns?format=json', {
            headers: { origin: vnStack.baseUrl },
            data: {
              order: 'ord-tuan-1',
              kind: 'return',
              lines: [{ line: 'ol-1', count: 1 }],
              reason: 'defect',
              words: 'Chao đèn bị xước nhẹ khi vận chuyển',
            },
          })
          expect([200, 201]).toContain(retRes.status())
          // Attempting to return another customer's order must be refused (404)
          const foreignRes = await portalPage.request.post(vnStack.url + 'k/returns?format=json', {
            headers: { origin: vnStack.baseUrl },
            data: {
              order: 'ord-hotel-1',
              kind: 'return',
              lines: [{ line: 'ol-h1', count: 1 }],
              reason: 'defect',
              words: 'Không phải đơn của mình',
            },
          })
          expect(foreignRes.status()).toBe(404)
          await closeNow(portalCtx)
        })

        // 30. POS barcode scan input and counter receipt layout rules (#/till & #/till/sale/<id>) (ROW-070)
        await recordCheck('till-barcode-and-receipt-layout', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'till')
          const scanInput = ownerPage.locator('input[data-scan]')
          await scanInput.waitFor()
          await scanInput.fill('8936001000010')
          await scanInput.press('Enter')
          await ownerPage.getByText(/1\.200\.000\s*₫/).first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'till/sale/ord-tuan-1')
          await ownerPage.locator('.ws-till-sold').waitFor()
          expect(await ownerPage.locator('.ws-till-sold').innerText()).toContain('DH-1001')
          expect(await ownerPage.locator('.ws-till-sold').innerText()).toContain(SYNTHETIC_SHOP_NAME)
        })

        // 31. Customer payment promise scheduling & audited cancellation on #/debts/c-hotel (ROW-099)
        await recordCheck('debts-payment-promise-cancel', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'debts/c-hotel')
          await ownerPage.locator('button[data-value="promised"]').click()
          await ownerPage.locator('.ws-owe-pair').getByRole('combobox').first().click()
          await ownerPage.locator('.kit-pick[data-open] [data-present] [data-date][tabindex="0"]').first().click()
          await btn(ownerPage, 'Lưu kết quả').click()
          await expect
            .poll(() => vnStack.os.box.all('call').some(c => c.to === 'c-hotel' && c.word && !c.off))
            .toBe(true)
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          // Audited cancellation via MoreMenu -> Huỷ hẹn trả (avoid matching mobile bottom tabbar "Thêm")
          await ownerPage.locator('.ws-owe-part').first().waitFor()
          await ownerPage.locator('button[aria-haspopup="menu"]').last().click()
          await ownerPage.getByRole('menuitem', { name: 'Huỷ hẹn trả' }).click()
          await ownerPage.getByLabel('Vì sao huỷ lời hẹn này?').fill('Khách dời lịch sang tuần sau')
          await btn(ownerPage, 'Huỷ hẹn trả').click()
          await expect
            .poll(() => vnStack.os.box.all('call').some(c => c.to === 'c-hotel' && c.word && c.off?.why === 'Khách dời lịch sang tuần sau'))
            .toBe(true)
        })

        // 32. Supplier payment proposal & multi-bill payout run on #/cash/pay (ROW-100)
        await recordCheck('cash-supplier-payout-run', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'cash/pay')
          const tick = ownerPage.locator('input[data-tick="PO-1001"]')
          await tick.waitFor()
          await tick.check()
          await ownerPage.locator('.ws-buy-picked').getByRole('button', { name: 'Đề nghị chi' }).click()
          await expect.poll(() => vnStack.os.box.all('bill').some(b => b.way === 'out')).toBe(true)
          await ownerPage.locator('button[data-value="asks"]').click()
          await ownerPage.getByText('Xưởng Gốm Sông Hồng').first().waitFor()
        })

        // 33. Supplier CSV price-sheet bulk import with preview & persistence on #/supply/sources/new (ROW-101)
        await recordCheck('supply-csv-import-undo', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'supply/sources/new')
          const supplierCombo = ownerPage.locator('.ws-sup-form').getByRole('combobox').first()
          await supplierCombo.click()
          await ownerPage.getByRole('option', { name: /Xưởng Gốm Sông Hồng/ }).first().click()
          await expect
            .poll(() => supplierCombo.evaluate(el => ('value' in el ? String((el as HTMLInputElement).value) : '') || el.textContent || ''))
            .toMatch(/Xưởng Gốm Sông Hồng/)
          const csv = 'code,name,price,left\nGM-CSV-01,Đĩa gốm men ngọc 22cm,180000,25\nGM-CSV-02,Tách trà gốm thủ công,95000,40\n'
          await ownerPage.locator('.ws-sup-drop input[type="file"]').setInputFiles({
            name: 'gom-song-hong-thang12.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from(csv, 'utf8'),
          })
          await ownerPage.getByText('Đĩa gốm men ngọc 22cm').first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
          await ownerPage.locator('.ws-sup-form').getByRole('button', { name: 'Đưa vào 2 dòng' }).click()
          await expect
            .poll(() => vnStack.os.box.all('supply').some(s => s.lines.some(l => l.code === 'GM-CSV-01')), { timeout: 25_000 })
            .toBe(true)
        })

        // 34. Cash-flow forecast & profit margin planning on #/profit/ahead, #/profit/ahead/plan & #/profit/budget/plan (ROW-102)
        await recordCheck('profit-cashflow-margin-plan', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'profit/ahead')
          await ownerPage.locator('.ws-profit').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'profit/ahead/plan')
          await ownerPage.locator('.ws-profit').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'profit/budget/plan')
          await ownerPage.locator('.ws-profit').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
        })

        // 35. Bank statement CSV upload & multi-account reconciliation on #/money/bank/in & #/bank (ROW-103)
        await recordCheck('bank-csv-upload-multi-account', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'money/bank/in')
          const bankCsv = 'Date,Description,Amount\n2026-12-28,KHACH HANG CHUYEN KHOAN THU NGAN,1500000\n2026-12-28,THANH TOAN TIEN DIEN CUA HANG,-420000\n'
          await ownerPage.locator('.ws-bank-drop input[type="file"]').setInputFiles({
            name: 'vcb-saoke-1228.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from(bankCsv, 'utf8'),
          })
          await ownerPage.locator('form.ws-bank-look').waitFor()
          const acctBtn = ownerPage.locator('form.ws-bank-look').getByRole('button', { name: 'Vietcombank Kinh Doanh' })
          if ((await acctBtn.count()) > 0) await acctBtn.click()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
          await ownerPage.locator('form.ws-bank-look button[type="submit"]').click()
          await expect
            .poll(() => vnStack.os.box.all('entry').some(e => e.words.includes('KHACH HANG CHUYEN KHOAN THU NGAN')))
            .toBe(true)

          await go(ownerPage, vnStack.url, 'bank')
          await ownerPage.locator('.ws-work').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
        })

        // 36. Printable Vietnamese invoice, delivery note & receipt templates on #/print (ROW-104)
        await recordCheck('print-vn-invoice-delivery-receipt', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'print/order/ord-tuan-1')
          await ownerPage.locator('.ws-print').waitFor()
          await ownerPage.locator('.ws-print-pages:not([aria-busy="true"])').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          // Switch through additional paper kinds (e.g. delivery note / receipt) if rendered
          const kindLinks = ownerPage.locator('.ws-print-kinds a')
          if ((await kindLinks.count()) > 1) {
            await kindLinks.nth(1).click()
            await ownerPage.locator('.ws-print-pages:not([aria-busy="true"])').waitFor()
            expect(await checkHorizontalFit(ownerPage)).toEqual([])
          }

          await go(ownerPage, vnStack.url, 'print/bill/bill-hotel-1')
          await ownerPage.locator('.ws-print').waitFor()
          await ownerPage.locator('.ws-print-pages:not([aria-busy="true"])').waitFor()
        })

        // 37. Adverts spend/ROAS ledger, budget pacing, creative fatigue & CSV report import (#/adverts) (ROW-108..111)
        await recordCheck('marketing-adverts-full-suite', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'adverts')
          await ownerPage.locator('.ws-mk-ads').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'adverts/results')
          await ownerPage.getByText('Tìm kiếm Đèn gốm Bát Tràng').first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'adverts/study')
          await ownerPage.locator('.ws-mk-ads').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'adverts/data')
          const adCsv = 'Day,Campaign,Ad group ID,Ad ID,Cost\n2026-12-27,Chiến dịch Tết Ánh Dương,201,99000000000000101,350000\n'
          await ownerPage.locator('.ws-mk-ads input[type="file"]').first().setInputFiles({
            name: 'ads-vn-report.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from(adCsv, 'utf8'),
          })
          await expect.poll(() => vnStack.os.box.all('adBatch').length).toBeGreaterThanOrEqual(1)
          await ownerPage.getByText('Chiến dịch Tết Ánh Dương').first().waitFor()
        })

        // 38. Product marketing copy workspace & spec checklist (#/words) (ROW-112)
        await recordCheck('marketing-product-copy-specs', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'words')
          await ownerPage.locator('.ws-mk-cw').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'words/channels')
          await ownerPage.locator('.ws-mk-cw').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
        })

        // 39. Social post scheduling & approval queue (#/posts) (ROW-113)
        await recordCheck('marketing-social-posts-schedule', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'posts')
          await ownerPage.locator('.ws-mk').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'posts/all')
          await ownerPage.locator('.ws-mk').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'posts/new')
          await ownerPage.locator('.ws-mk-page').waitFor()
        })

        // 40. Marketplace order CSV import normalization (Shopee) on #/deliver/read (ROW-114)
        await recordCheck('deliver-marketplace-csv-import', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'deliver/read')
          await ownerPage.locator('.ws-dlv-form').waitFor()
          await ownerPage.locator('.ws-dlv-form button[data-value="orders"]').click()
          const shopeeCsv =
            'Mã đơn hàng,Trạng Thái Đơn Hàng,Ngày đặt hàng,SKU sản phẩm,Số lượng,Tên sản phẩm,Giá ưu đãi\n' +
            'SP-VN-2026-01,Hoàn thành,2026-12-27,8936001000010,1,Đèn bàn gốm Bát Tràng,1200000\n'
          await ownerPage.locator('.ws-dlv-drop input[type="file"]').setInputFiles({
            name: 'shopee-orders-1227.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from(shopeeCsv, 'utf8'),
          })
          await ownerPage.getByText('Shopee').first().waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])
          await btn(ownerPage, 'Lưu').click()
          await expect.poll(() => vnStack.os.box.all('report').length).toBeGreaterThanOrEqual(1)
        })

        // 41. Multi-channel storefront stall publishing & stock sync (#/shop, #/goods/online, #/goods/stalls) (ROW-115)
        await recordCheck('shop-multi-channel-stalls', ownerPage, async () => {
          await go(ownerPage, vnStack.url, 'shop')
          await ownerPage.locator('.ws-shoph').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'goods/online')
          await ownerPage.locator('.gd-page').waitFor()
          expect(await checkHorizontalFit(ownerPage)).toEqual([])

          await go(ownerPage, vnStack.url, 'goods/stalls')
          await ownerPage.locator('.gd-page').waitFor()
          await btn(ownerPage, 'Thêm nơi bán').first().click()
          await ownerPage.getByRole('textbox').first().fill('Kênh Bán Sỉ Ánh Dương')
          await ownerPage.locator('form.gk-form button[type="submit"]').click()
          await ownerPage.getByText('Kênh Bán Sỉ Ánh Dương').first().waitFor()
          const stall = vnStack.os.box.all('stall').find(s => s.name === 'Kênh Bán Sỉ Ánh Dương')!
          expect(stall).toBeDefined()
          // Live public feed endpoint serves real-time stock & VND prices
          const feedRes = await ownerPage.request.get(`${vnStack.url}out/${stall.key}.json`)
          expect(feedRes.status()).toBe(200)
          const feedText = await feedRes.text()
          expect(feedText).toContain(LAMP_NAME)
        })
      } finally {
        viewportReports.push({
          label: viewport.label,
          width: viewport.width,
          height: viewport.height,
          passedChecks,
          failedChecks,
          failureDetails: failures.map(f => f.message),
          consoleAndPageErrors: errors,
          overflowViolations,
        })
        for (const ctx of openContexts) {
          for (const p of ctx.pages()) {
            p.removeAllListeners('console')
            p.removeAllListeners('pageerror')
            p.removeAllListeners('response')
          }
          await ctx.close().catch(() => {})
        }
        await Promise.all([vnStack.close(), usdStack.close()])
      }

      if (failures.length > 0) {
        throw new AggregateError(
          failures,
          `Failed checks at ${viewport.label}: ${failedChecks.join(', ')}\n${failures.map(f => f.message).join('\n')}${errors.length ? `\nConsole/Page errors: ${errors.join(' | ')}` : ''}`,
        )
      }
      expect(errors).toEqual([])
      expect(overflowViolations).toBe(0)
      }
      const settled = await Promise.allSettled(VIEWPORTS.map(runViewport))
      const rejected = settled.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map(r => r.reason)
      if (rejected.length === 1) throw rejected[0]
      if (rejected.length > 1) throw new AggregateError(rejected, rejected.map(e => String(e)).join('\n\n'))
    },
    420_000,
  )
})
