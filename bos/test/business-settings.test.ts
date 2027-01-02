// Proves one canonical business settings format shared by both printers:
//   - Printer 1: bos/bin/new-os.mjs (filesystem scaffold: index.html, src/first.ts, packages/, own/)
//   - Printer 2: bos/bin/settings.mjs + hands/settings-apply.ts (SQLite store data/business.db)
// Verified on two synthetic profiles: `vietnam-retail-shop` and `creator-talent-agency`. A first print is strict by itself.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import {
  SHOP_PLACES,
  resolveBusinessPlan,
  resolveScaffoldPacks,
  validateBusinessSettings,
} from '../bin/business-settings.mjs'
import { newOs } from '../bin/new-os.mjs'
import { applyFile } from '../bin/settings.mjs'
import { VIETNAM_FILES } from '../bin/vietnam-files.mjs'
import type { Held, House } from '../workspace/src/base/model.ts'
import { UPLOAD_LIMITS, UPLOAD_PURPOSES, uploadPolicy } from '../workspace/src/base/upload.ts'
import { SUPPORTED_ARCHETYPES, archetypeOf, type BusinessSettings } from '../workspace/src/hands/settings.ts'
import { isOn } from '../workspace/src/own/block.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { faultsIn } from '../workspace/src/server/sound.ts'

const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const NEW_OS_CLI = join(KIT, 'bos/bin/new-os.mjs')
const WORK = mkdtempSync(join(tmpdir(), 'business-settings-'))
afterAll(() => rmSync(WORK, { recursive: true, force: true }))

const MiB = 1024 * 1024

function vietnamRetailShop(): BusinessSettings {
  return {
    version: 1,
    business: {
      name: 'Synthetic VN Retail Shop',
      kind: 'retail-shop',
      currency: 'VND',
    },
    packs: {
      vietnam: true,
      shop: true,
    },
    locale: {
      lang: 'vi',
      zone: 'Asia/Ho_Chi_Minh',
    },
    uploads: {
      avatar: 2 * MiB,
      receipt: 10 * MiB,
      document: 15 * MiB,
      media: 50 * MiB,
    },
    own: {
      dir: 'own/',
      protected: true,
      blocks: [],
    },
    roles: [
      {
        id: 'cashier',
        name: 'Thu ngân',
        hideSuppliers: true,
        opens: ['customers', 'orders', 'till', 'stock', 'yes'],
        parts: {
          customers: { sees: 'all', add: true, change: true },
          orders: { sees: 'all', add: true, change: true },
        },
        tables: {
          buyers: { sees: 'all', add: true, change: true },
          stock: { sees: 'all', money: 'hidden', columns: { price: 'read' } },
        },
        cuts: true,
      },
      {
        id: 'manager',
        name: 'Quản lý',
        opens: ['customers', 'orders', 'till', 'stock', 'money', 'tables', 'yes'],
        parts: {
          customers: { sees: 'all', add: true, change: true },
          orders: { sees: 'all', add: true, change: true },
          bills: { sees: 'all', add: true, change: true },
        },
        tables: {
          buyers: { sees: 'all', add: true, change: true },
          stock: { sees: 'all', add: true, change: true },
        },
        cuts: true,
      },
    ],
    rules: {
      buyToSell: ['cashier', 'manager'],
      agreedPrices: 'countTowardCap',
      band: 500,
      caps: { cashier: 1000, manager: 2000 },
    },
    approvals: [
      { id: 'refund', on: 'refund', approveBy: ['manager'] },
      { id: 'invoice', on: 'send', over: 5000000, approveBy: ['manager'] },
      { id: 'access', on: 'rights', approveBy: ['owner'] },
    ],
    tables: [
      {
        id: 'buyers',
        name: 'Khách hàng',
        fields: [
          { id: 'name', name: 'Tên khách', type: 'text' },
          { id: 'phone', name: 'Điện thoại', type: 'phone' },
        ],
      },
      {
        id: 'stock',
        name: 'Kho hàng',
        fields: [
          { id: 'item', name: 'Sản phẩm', type: 'text' },
          { id: 'count', name: 'Tồn kho', type: 'number' },
          { id: 'price', name: 'Giá bán', type: 'money' },
          { id: 'cost', name: 'Giá vốn', type: 'money', seenBy: ['manager'] },
          { id: 'margin', name: 'Lãi', type: 'sum', sum: '{price} - {cost}' },
        ],
        stock: { number: 'count', cost: 'cost' },
        sell: { price: 'price' },
        rows: [
          { id: 'sku1', values: { item: 'Sample Ceramic Cup', count: 120, price: 150000, cost: 85000 } },
        ],
      },
    ],
  }
}

function creatorTalentAgency(): BusinessSettings {
  return {
    version: 1,
    business: {
      name: 'Synthetic Creator Talent Agency',
      kind: 'agency',
      currency: 'USD',
    },
    packs: {
      vietnam: false,
      shop: false,
    },
    locale: {
      lang: 'en',
      zone: 'America/New_York',
    },
    uploads: {
      avatar: 5 * MiB,
      document: 25 * MiB,
      media: 250 * MiB,
      video: 500 * MiB,
      archive: 500 * MiB,
    },
    own: {
      dir: 'own/',
      protected: true,
      blocks: ['client-portal'],
    },
    roles: [
      {
        id: 'coordinator',
        name: 'Coordinator',
        opens: ['tables', 'yes'],
        tables: {
          clients: { sees: 'own', change: true },
          campaigns: { sees: 'all', add: true, change: true },
        },
      },
      {
        id: 'producer',
        name: 'Producer',
        opens: ['tables', 'yes', 'money'],
        parts: { bills: { sees: 'all', add: true, change: true } },
        tables: {
          clients: { sees: 'own', add: true, change: true },
          campaigns: { sees: 'all', add: true, change: true },
        },
      },
    ],
    tables: [
      {
        id: 'clients',
        name: 'Clients',
        assignment: { field: 'owner_rep', teamScoped: true, unassigned: false, follows: ['orders', 'bills'] },
        fields: [
          { id: 'title', name: 'Client', type: 'text' },
          { id: 'owner_rep', name: 'Assigned rep', type: 'person' },
        ],
      },
      {
        id: 'campaigns',
        name: 'Campaigns',
        fields: [
          { id: 'title', name: 'Campaign', type: 'text' },
          { id: 'fee', name: 'Retainer fee', type: 'money', seenBy: ['producer'] },
          { id: 'budget', name: 'Total budget', type: 'sum', sum: '{fee} * 2' },
        ],
        stages: [
          { id: 'draft', name: 'Draft' },
          { id: 'approved', name: 'Approved', approveBy: ['producer'] },
        ],
        rows: [
          { id: 'launch', values: { title: 'Autumn Launch', fee: 45000, stage: 'draft' } },
        ],
      },
    ],
  }
}

async function readDb(folder: string): Promise<{ held: Held; at: number }> {
  const keep = sqliteKeep(join(folder, 'data'))
  try {
    return await keep.all()
  } finally {
    await keep.close()
  }
}

async function readFirstHouse(folder: string): Promise<House> {
  const seed = await import(/* @vite-ignore */ pathToFileURL(join(folder, 'src/first.ts')).href)
  const held = (await seed.first()) as Held
  return held.house![0]!
}

function runCli(targetFolder: string, input: unknown, workDir: string) {
  const settingsPath = join(workDir, 'settings.json')
  writeFileSync(settingsPath, JSON.stringify(input, null, 2))
  return spawnSync(process.execPath, ['--no-warnings', NEW_OS_CLI, targetFolder, '--settings', settingsPath], {
    encoding: 'utf8',
  })
}

describe('canonical business settings format (two supported archetypes)', () => {
  it('reconciles both printers 100% for a synthetic VN retail shop (shop + vn packs ON)', async () => {
    const dir = mkdtempSync(join(WORK, 'vn-shop-'))
    const target = join(dir, 'app')
    const settings = vietnamRetailShop()

    const plan = await resolveBusinessPlan(settings)
    expect(plan.archetype).toBe('retail-shop')
    expect(plan.packs).toEqual({ vietnam: true, shop: true })
    expect(plan.locale).toEqual({ lang: 'vi', zone: 'Asia/Ho_Chi_Minh' })
    expect(plan.vietnamPackFiles).toEqual(Object.values(VIETNAM_FILES))
    expect(plan.own).toEqual({ dir: 'own/', protected: true, blocks: [] })
    expect(uploadPolicy('receipt', 'slip.pdf', 'application/pdf', plan.uploads).limit).toBe(10 * MiB)

    const message = await applyFile(target, settings, newOs)
    expect(message).toContain('Applied settings for Synthetic VN Retail Shop')

    // Printer 1 (filesystem scaffold)
    const html = readFileSync(join(target, 'index.html'), 'utf8')
    expect(html).toContain('<html lang="vi">')
    expect(html).toContain('<title>Synthetic VN Retail Shop</title>')
    const firstHouse = await readFirstHouse(target)

    // Printer 2 (SQLite store)
    const { held } = await readDb(target)
    expect(faultsIn(held)).toEqual([])
    const dbHouse = held.house![0]!

    // 100% agreement between Printer 1 and Printer 2
    expect(firstHouse.name).toBe(dbHouse.name)
    expect(firstHouse.currency).toBe(dbHouse.currency)
    expect(firstHouse.lang).toBe(dbHouse.lang)
    expect(firstHouse.zone).toBe(dbHouse.zone)
    expect(firstHouse.uploadCaps).toEqual(dbHouse.uploadCaps)
    expect(dbHouse.name).toBe('Synthetic VN Retail Shop')
    expect(dbHouse.currency).toBe('VND')
    expect(dbHouse.lang).toBe('vi')
    expect(dbHouse.zone).toBe('Asia/Ho_Chi_Minh')
    expect(dbHouse.uploadCaps).toEqual(settings.uploads)
    for (const part of SHOP_PLACES) {
      expect(isOn(firstHouse, part), `scaffold ${part}`).toBe(true)
      expect(isOn(dbHouse, part), `db ${part}`).toBe(true)
    }

    // Vietnam pack files ARE installed when packs.vietnam is ON
    for (const rel of Object.values(VIETNAM_FILES)) {
      expect(existsSync(join(target, 'packages', rel)), `packages/${rel}`).toBe(true)
    }
    // The pack is found where it stands. The core is the same file for every business, whichever packs it was given.
    expect(existsSync(join(target, 'packages/vietnam/extension.ts'))).toBe(true)
    expect(readFileSync(join(target, 'src/server/with.ts'), 'utf8')).toBe(readFileSync(new URL('../workspace/src/server/with.ts', import.meta.url), 'utf8'))

    // own/ boundary exists, is excluded from kit lockfile, and survives re-apply untouched
    expect(existsSync(join(target, 'own/README.md'))).toBe(true)
    const lock = JSON.parse(readFileSync(join(target, '.os-kit.json'), 'utf8')) as { files: Record<string, string> }
    expect(Object.keys(lock.files).some((file) => file.startsWith('own/'))).toBe(false)

    mkdirSync(join(target, 'own/custom'), { recursive: true })
    const customOwnPath = join(target, 'own/custom/marker.ts')
    writeFileSync(customOwnPath, 'export const clientOwned = true\n')

    expect(await applyFile(target, settings, newOs)).toMatch(/up to date/)
    const updated = vietnamRetailShop()
    updated.business.name = 'Synthetic VN Retail Shop Branch 2'
    updated.uploads!.receipt = 12 * MiB
    const updateMsg = await applyFile(target, updated, newOs)
    expect(updateMsg).toContain('Applied settings')
    expect(updateMsg).toContain('uploads.receipt')
    expect((await readDb(target)).held.house![0]!.uploadCaps?.receipt).toBe(12 * MiB)
    expect(readFileSync(customOwnPath, 'utf8')).toBe('export const clientOwned = true\n')

    // CLI path agrees with programmatic path
    const cliDir = mkdtempSync(join(WORK, 'vn-shop-cli-'))
    const cliTarget = join(cliDir, 'app')
    const cli = runCli(cliTarget, settings, cliDir)
    expect(cli.status, cli.stderr).toBe(0)
    expect(readFileSync(join(cliTarget, 'index.html'), 'utf8')).toContain('<html lang="vi">')
    expect(existsSync(join(cliTarget, 'packages/vietnam/country-pack.ts'))).toBe(true)
    expect((await readDb(cliTarget)).held.house![0]!.lang).toBe('vi')
  })

  it('reconciles both printers 100% for a synthetic creator/talent agency (shop + vn packs OFF, team client scope ON)', async () => {
    const dir = mkdtempSync(join(WORK, 'agency-'))
    const target = join(dir, 'app')
    const settings = creatorTalentAgency()

    const plan = await resolveBusinessPlan(settings)
    expect(plan.archetype).toBe('agency')
    expect(plan.packs).toEqual({ vietnam: false, shop: false })
    expect(plan.locale).toEqual({ lang: 'en', zone: 'America/New_York' })
    expect(plan.teamScopedTables).toEqual(['clients'])
    expect(plan.vietnamPackFiles).toEqual([])
    expect(plan.own).toEqual({ dir: 'own/', protected: true, blocks: ['client-portal'] })
    expect(uploadPolicy('video', 'deliverable.mp4', 'video/mp4', plan.uploads).limit).toBe(500 * MiB)

    const message = await applyFile(target, settings, newOs)
    expect(message).toContain('Applied settings for Synthetic Creator Talent Agency')

    // Printer 1 (filesystem scaffold)
    const html = readFileSync(join(target, 'index.html'), 'utf8')
    expect(html).toContain('<html lang="en">')
    expect(html).toContain('<title>Synthetic Creator Talent Agency</title>')
    const firstHouse = await readFirstHouse(target)

    // Printer 2 (SQLite store)
    const { held } = await readDb(target)
    expect(faultsIn(held)).toEqual([])
    const dbHouse = held.house![0]!

    // 100% agreement between Printer 1 and Printer 2
    expect(firstHouse.name).toBe(dbHouse.name)
    expect(firstHouse.currency).toBe(dbHouse.currency)
    expect(firstHouse.lang).toBe(dbHouse.lang)
    expect(firstHouse.zone).toBe(dbHouse.zone)
    expect(firstHouse.uploadCaps).toEqual(dbHouse.uploadCaps)
    expect(dbHouse.name).toBe('Synthetic Creator Talent Agency')
    expect(dbHouse.currency).toBe('USD')
    expect(dbHouse.lang).toBe('en')
    expect(dbHouse.zone).toBe('America/New_York')
    expect(dbHouse.uploadCaps).toEqual(settings.uploads)
    expect(dbHouse.till).toBeUndefined()
    // The list the scaffold switches off is the one settings-apply.ts switches off.
    expect(dbHouse.places).toEqual(SHOP_PLACES.map((id) => `-${id}`))
    expect(firstHouse.places.filter((id) => id.startsWith('-'))).toEqual(dbHouse.places)
    for (const part of SHOP_PLACES) {
      expect(isOn(firstHouse, part), `scaffold ${part}`).toBe(false)
      expect(isOn(dbHouse, part), `db ${part}`).toBe(false)
    }

    // Vietnam pack is NEVER shipped to an agency
    expect(existsSync(join(target, 'packages/vietnam'))).toBe(false)
    const vnStub = readFileSync(join(target, 'packages/vn-keys.ts'), 'utf8')
    expect(vnStub).toContain('return undefined')
    expect(readFileSync(join(target, 'src/server/with.ts'), 'utf8')).toBe(readFileSync(new URL('../workspace/src/server/with.ts', import.meta.url), 'utf8'))

    // Team client scoping is configured on clients table and roles
    const clientsTable = held.table!.find((t) => t.id === 'clients')
    expect(clientsTable?.assignment).toEqual({
      field: 'owner_rep',
      teamScoped: true,
      unassigned: false,
      follows: ['orders', 'bills'],
    })
    for (const roleId of ['coordinator', 'producer']) {
      expect(held.role!.find((r) => r.id === roleId)?.tables.clients?.sees).toBe('own')
    }

    // CLI path agrees and ships zero Vietnam pack files
    const cliDir = mkdtempSync(join(WORK, 'agency-cli-'))
    const cliTarget = join(cliDir, 'app')
    const cli = runCli(cliTarget, settings, cliDir)
    expect(cli.status, cli.stderr).toBe(0)
    expect(existsSync(join(cliTarget, 'packages/vietnam'))).toBe(false)
    const cliDbHouse = (await readDb(cliTarget)).held.house![0]!
    expect(cliDbHouse.zone).toBe('America/New_York')
    for (const part of SHOP_PLACES) expect(isOn(cliDbHouse, part)).toBe(false)
  })

  it('fails closed naming every missing required answer before writing a single byte on disk', async () => {
    const cases: [string, () => Record<string, unknown>, RegExp][] = [
      ['version', () => { const s = creatorTalentAgency() as unknown as Record<string, unknown>; delete s.version; return s }, /version/],
      ['business.name', () => { const s = creatorTalentAgency(); delete (s.business as Partial<typeof s.business>).name; return s as unknown as Record<string, unknown> }, /business\.name/],
      ['business.kind', () => { const s = creatorTalentAgency(); delete (s.business as Partial<typeof s.business>).kind; return s as unknown as Record<string, unknown> }, /business\.kind/],
      ['business.currency', () => { const s = creatorTalentAgency(); delete (s.business as Partial<typeof s.business>).currency; return s as unknown as Record<string, unknown> }, /business\.currency/],
      ['packs.vietnam', () => { const s = creatorTalentAgency(); delete (s.packs as Partial<typeof s.packs>).vietnam; return s as unknown as Record<string, unknown> }, /packs\.vietnam/],
      ['packs.shop', () => { const s = creatorTalentAgency(); delete (s.packs as Partial<typeof s.packs>).shop; return s as unknown as Record<string, unknown> }, /packs\.shop/],
      ['locale', () => { const s = creatorTalentAgency(); delete s.locale; return s as unknown as Record<string, unknown> }, /locale/],
      ['locale.lang', () => { const s = creatorTalentAgency(); delete (s.locale as Partial<NonNullable<typeof s.locale>>).lang; return s as unknown as Record<string, unknown> }, /locale\.lang/],
      ['locale.zone', () => { const s = creatorTalentAgency(); delete (s.locale as Partial<NonNullable<typeof s.locale>>).zone; return s as unknown as Record<string, unknown> }, /locale\.zone/],
      ['uploads', () => { const s = creatorTalentAgency(); delete s.uploads; return s as unknown as Record<string, unknown> }, /uploads/],
      ['own', () => { const s = creatorTalentAgency(); delete s.own; return s as unknown as Record<string, unknown> }, /own/],
      ['own.dir', () => { const s = creatorTalentAgency(); (s.own as unknown as Record<string, unknown>).dir = 'src/'; return s as unknown as Record<string, unknown> }, /own\.dir/],
      ['own.protected', () => { const s = creatorTalentAgency(); (s.own as unknown as Record<string, unknown>).protected = false; return s as unknown as Record<string, unknown> }, /own\.protected/],
      ['roles', () => { const s = creatorTalentAgency(); s.roles = []; return s as unknown as Record<string, unknown> }, /roles/],
      ['rules (retail-shop)', () => { const s = vietnamRetailShop(); delete s.rules; return s as unknown as Record<string, unknown> }, /rules\.agreedPrices/],
      ['tables', () => { const s = creatorTalentAgency() as unknown as Record<string, unknown>; delete s.tables; return s }, /tables/],
      ['agency teamScoped', () => { const s = creatorTalentAgency(); delete s.tables[0]!.assignment; return s as unknown as Record<string, unknown> }, /teamScoped/],
    ]

    for (const [label, makeBroken, expectedPattern] of cases) {
      const parent = mkdtempSync(join(WORK, 'fail-closed-'))
      const target = join(parent, 'untouched')
      const broken = makeBroken()

      await expect(validateBusinessSettings(broken), label).rejects.toThrow(expectedPattern)
      await expect(applyFile(target, broken, newOs), label).rejects.toThrow(expectedPattern)
      expect(existsSync(target), `${label} must not create target dir`).toBe(false)
      expect(readdirSync(parent), `${label} must leave parent completely empty`).toEqual([])
    }

    // Multiple missing answers reported together in one shot, zero bytes written
    const multiParent = mkdtempSync(join(WORK, 'fail-multi-'))
    const multiTarget = join(multiParent, 'untouched')
    const missingMany = { version: 1, business: {}, packs: {}, roles: [], tables: [] }
    let errText = ''
    try {
      await applyFile(multiTarget, missingMany, newOs)
    } catch (error) {
      errText = error instanceof Error ? error.message : String(error)
    }
    for (const path of ['business.name', 'business.kind', 'business.currency', 'packs.vietnam', 'packs.shop', 'locale', 'uploads', 'own', 'roles']) {
      expect(errText, `missing ${path}`).toContain(path)
    }
    expect(existsSync(multiTarget)).toBe(false)
    expect(readdirSync(multiParent)).toEqual([])
  })

  it('forbids an agency from enabling shop or VN packs and refuses all parked trades', async () => {
    expect(SUPPORTED_ARCHETYPES).toEqual(['retail-shop', 'agency'])
    expect(archetypeOf('retail-shop')).toBe('retail-shop')
    expect(archetypeOf('agency')).toBe('agency')

    // Agency cannot enable shop pack
    const agencyWithShop = creatorTalentAgency()
    agencyWithShop.packs.shop = true
    const dir1 = mkdtempSync(join(WORK, 'agency-shop-'))
    await expect(applyFile(join(dir1, 'app'), agencyWithShop, newOs)).rejects.toThrow(/packs\.shop.*cannot be enabled for an agency/)
    expect(readdirSync(dir1)).toEqual([])

    // Agency cannot enable Vietnam pack (even if currency is changed to VND)
    const agencyWithVn = creatorTalentAgency()
    agencyWithVn.packs.vietnam = true
    const dir2 = mkdtempSync(join(WORK, 'agency-vn-'))
    await expect(applyFile(join(dir2, 'app'), agencyWithVn, newOs)).rejects.toThrow(/packs\.vietnam.*cannot be enabled for an agency/)
    expect(readdirSync(dir2)).toEqual([])

    const agencyWithVnd = creatorTalentAgency()
    agencyWithVnd.business.currency = 'VND'
    agencyWithVnd.packs.vietnam = true
    agencyWithVnd.locale = { lang: 'vi', zone: 'Asia/Ho_Chi_Minh' }
    await expect(validateBusinessSettings(agencyWithVnd)).rejects.toThrow(/packs\.vietnam.*agency/)

    // Parked trades outside retail-shop and agency are refused cleanly before writing anything
    const parkedTrades = ['law-firms', 'gyms-fitness', 'restaurants', 'cannabis-dispensary', 'real-estate', 'salon', 'clinic', 'car-rental']
    for (const trade of parkedTrades) {
      expect(archetypeOf(trade), trade).toBeUndefined()
      const bad = creatorTalentAgency()
      bad.business.kind = trade
      const parent = mkdtempSync(join(WORK, 'parked-'))
      await expect(applyFile(join(parent, 'app'), bad, newOs)).rejects.toThrow(/business\.kind.*supported archetypes/)
      expect(readdirSync(parent)).toEqual([])

      // Also refused through the client-os/1 adapter
      const spec = {
        os: 'factory.client-os/1',
        industry: trade,
        name: 'Synthetic Parked Trade',
        locale: { language: 'en', currency: 'USD', timezone: 'UTC' },
        roles: [{ id: 'staff', name: 'Staff' }],
        objects: [{ id: 'jobs', name: 'Job', title: 'title', fields: [{ id: 'title', name: 'Title', type: 'text' }] }],
      }
      await expect(applyFile(join(parent, 'app-spec'), spec, newOs)).rejects.toThrow(/industry.*supported archetypes/)
      expect(readdirSync(parent)).toEqual([])
    }
  })

  it('enforces upload policy ceilings and refuses invalid upload caps before writing', async () => {
    const overCeiling = creatorTalentAgency()
    overCeiling.uploads!.avatar = UPLOAD_LIMITS.avatar + 1
    await expect(validateBusinessSettings(overCeiling)).rejects.toThrow(/uploads\.avatar/)

    const zeroCap = creatorTalentAgency()
    zeroCap.uploads!.video = 0
    await expect(validateBusinessSettings(zeroCap)).rejects.toThrow(/uploads\.video/)

    const unknownPurpose = creatorTalentAgency()
    ;(unknownPurpose.uploads as Record<string, number>).executable = 1024
    await expect(validateBusinessSettings(unknownPurpose)).rejects.toThrow(/uploads\.executable/)

    const emptyUploads = creatorTalentAgency()
    emptyUploads.uploads = {}
    await expect(validateBusinessSettings(emptyUploads)).rejects.toThrow(/uploads/)
  })

  // Every answer a first print needs, and what it is called in the file.
  const REQUIRED: [profile: 'shop' | 'agency', path: string][] = [
    ...(['version', 'business.name', 'business.kind', 'business.currency', 'packs.vietnam', 'packs.shop', 'locale.lang', 'locale.zone', 'uploads', 'own.dir', 'own.protected', 'roles', 'tables'] as const)
      .flatMap((path) => [['shop', path], ['agency', path]] as ['shop' | 'agency', string][]),
    ['shop', 'rules.agreedPrices'], ['shop', 'rules.band'], ['shop', 'rules.caps'],
  ]
  const profile = (of: 'shop' | 'agency') => (of === 'shop' ? vietnamRetailShop() : creatorTalentAgency()) as unknown as Record<string, Record<string, unknown>>
  function without(of: 'shop' | 'agency', path: string) {
    const input = profile(of), [head, tail] = path.split('.') as [string, string | undefined]
    if (tail) delete input[head]![tail]; else delete input[head]
    return input
  }
  async function refusal(run: () => Promise<unknown>): Promise<string> {
    try { await run() } catch (error) { return error instanceof Error ? error.message : String(error) }
    return ''
  }
  /** The paths an error names: each of its lines starts with one. */
  const named = (message: string) => message.split('\n').map((line) => line.split(' ', 1)[0]!)

  it('names one missing answer by its exact path, and nothing else, from every entry point', async () => {
    for (const [of, path] of REQUIRED) {
      const parent = mkdtempSync(join(WORK, 'one-missing-')), target = join(parent, 'deep/er/app'), input = without(of, path)
      for (const run of [() => validateBusinessSettings(input), () => resolveBusinessPlan(input), () => applyFile(target, input, newOs), () => applyFile(target, input, newOs, { requireComplete: false })]) {
        const said = named(await refusal(run))
        expect(said, `${of} without ${path}`).toContain(path)
        // What leans on these is then said too, as wrong and not as missing: a shop's rules without packs.shop, a table's readers without roles.
        if (!['business.kind', 'business.currency', 'packs.shop', 'roles', 'tables'].includes(path)) expect(said, `${of} without ${path}`).toEqual([path])
      }
      expect(readdirSync(parent), `${of} without ${path} wrote something`).toEqual([])
    }
  })

  it('names all that is missing in one error, also when a whole section or an empty answer is there', async () => {
    const parent = mkdtempSync(join(WORK, 'all-missing-')), target = join(parent, 'app')
    const all = REQUIRED.filter(([of]) => of === 'agency').map(([, path]) => path)
    expect(named(await refusal(() => applyFile(target, {}, newOs))).sort()).toEqual([...all].sort())
    const shop = await refusal(() => applyFile(target, { business: { name: ' ', kind: 'retail-shop', currency: null } }, newOs))
    const wanted = REQUIRED.filter(([of, path]) => of === 'shop' && path !== 'business.kind').map(([, path]) => path)
    expect(named(shop)).toEqual(expect.arrayContaining(wanted))
    expect(shop).toContain(UPLOAD_PURPOSES.map((one) => `uploads.${one}`).join(', '))
    expect(readdirSync(parent)).toEqual([])
  })

  it('refuses through the real command, and leaves the folder and its parent as they were', () => {
    for (const [of, paths] of [['shop', ['locale.zone', 'uploads', 'own.protected', 'rules.agreedPrices']], ['agency', ['locale.lang', 'own.dir']]] as const) {
      const parent = mkdtempSync(join(WORK, 'cli-refused-')), elsewhere = mkdtempSync(join(WORK, 'cli-input-')), input = profile(of)
      for (const path of paths) { const [head, tail] = path.split('.') as [string, string | undefined]; if (tail) delete input[head]![tail]; else delete input[head] }
      const cli = runCli(join(parent, 'app'), input, elsewhere)
      expect(cli.status).toBe(1)
      for (const path of paths) expect(cli.stderr).toContain(`${path} is missing`)
      expect(cli.stdout).toBe('')
      expect(readdirSync(parent)).toEqual([])
    }
    const parent = mkdtempSync(join(WORK, 'cli-pack-')), packed = creatorTalentAgency()
    packed.packs = { vietnam: true, shop: true }
    const cli = runCli(join(parent, 'app'), packed, mkdtempSync(join(WORK, 'cli-input-')))
    expect(cli.status).toBe(1)
    for (const pack of ['vietnam', 'shop']) expect(cli.stderr).toContain(`packs.${pack} cannot be enabled for an agency.`)
    expect(cli.stderr).not.toContain('is missing')
    expect(readdirSync(parent)).toEqual([])
  })

  it('prints both examples of the kit as they lie there', async () => {
    for (const name of ['agency', 'printing']) {
      const input = JSON.parse(readFileSync(join(KIT, `bos/bin/settings-${name}.json`), 'utf8')) as BusinessSettings
      expect((await resolveBusinessPlan(input)).archetype).toBe(name === 'agency' ? 'agency' : 'retail-shop')
    }
  })

  it('keeps an update of a printed business open to a file that leaves answers out, and loses none of them', async () => {
    const target = join(mkdtempSync(join(WORK, 'update-')), 'app'), first = creatorTalentAgency()
    await applyFile(target, first, () => {})
    const part = creatorTalentAgency()
    part.business.name = 'Synthetic Creator Talent Agency II'
    delete part.locale; delete part.uploads; delete part.own
    expect(await applyFile(target, part, newOs)).toContain('Kept uploads.')
    const house = (await readDb(target)).held.house![0]!
    expect(house).toMatchObject({ name: 'Synthetic Creator Talent Agency II', zone: 'America/New_York', uploadCaps: first.uploads })
    expect(house.settings).toMatchObject({ locale: first.locale, uploads: first.uploads, own: first.own })
    // An update can ask for the whole list, and is still held to what an agency may have.
    await expect(applyFile(target, part, newOs, { requireComplete: true })).rejects.toThrow(/locale\.lang is missing/)
    await expect(applyFile(target, { ...part, packs: { vietnam: false, shop: true } }, newOs)).rejects.toThrow(/packs\.shop/)
  })

  it('names what a client-os spec leaves out by the path it has in that spec, and prints it once it is whole', async () => {
    const spec = {
      os: 'factory.client-os/1', industry: 'printing', name: 'Synthetic Paper Shop', locale: { language: 'vi', currency: 'VND' },
      roles: [{ id: 'staff', name: 'Nhân viên' }], objects: [{ id: 'jobs', name: 'Việc', title: 'title', fields: [{ id: 'title', name: 'Tên', type: 'text' }] }],
    }
    expect(named(await refusal(() => validateBusinessSettings(spec))).sort()).toEqual(['locale.timezone', 'own.dir', 'own.protected', 'rules.agreedPrices', 'rules.band', 'rules.caps', 'uploads'])
    const whole = { ...spec, locale: { ...spec.locale, timezone: 'Asia/Ho_Chi_Minh' }, own: { dir: 'own/', protected: true }, uploads: { receipt: MiB }, rules: { agreedPrices: 'downToCost', band: 0, caps: {} } }
    expect((await validateBusinessSettings(whole)).business.kind).toBe('retail-shop')
  })

  it('keeps the Vietnam and shop packs from an agency that is made with plain switches', () => {
    expect(resolveScaffoldPacks({ currency: 'VND' })).toEqual({ vietnam: true })
    expect(resolveScaffoldPacks({ lang: 'vi' })).toEqual({ vietnam: true })
    expect(resolveScaffoldPacks({})).toEqual({ vietnam: false })
    expect(resolveScaffoldPacks({ shape: 'agency-ops', lang: 'vi', places: 'home,orders' })).toEqual({ vietnam: false })
    const parent = mkdtempSync(join(WORK, 'switches-'))
    const run = (...more: string[]) => spawnSync(process.execPath, ['--no-warnings', NEW_OS_CLI, join(parent, 'app'), '--shape', 'agency-ops', '--no-library', ...more], { encoding: 'utf8' })
    const refused = run('--currency', 'vnd', '--places', 'home,till,stock')
    expect(refused.status).toBe(1)
    expect(refused.stderr).toContain('--currency cannot be VND for an agency')
    expect(refused.stderr).toContain('--places cannot have till, stock for an agency')
    for (const pack of ['vietnamPack', 'shopPack']) expect(() => newOs(join(parent, 'app'), { shape: 'agency-ops', [pack]: true })).toThrow(/cannot be enabled for an agency/)
    expect(readdirSync(parent)).toEqual([])

    // In Vietnamese is no pack: it opens in `vi`, without one Vietnam file.
    const made = run('--lang', 'vi')
    expect(made.status, made.stderr).toBe(0)
    expect(readFileSync(join(parent, 'app/index.html'), 'utf8')).toContain('<html lang="vi">')
    expect(existsSync(join(parent, 'app/packages/vietnam'))).toBe(false)
    expect(readFileSync(join(parent, 'app/src/server/with.ts'), 'utf8')).not.toContain('countryPack:')
  })
})
