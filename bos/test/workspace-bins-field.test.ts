// origin: siso build. End-to-end and domain tests for Warehouse bin/shelf location registry (`/api/bins*`) and Pre-delivery site-readiness photo gate (`/api/site-ready*`).
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Held, type Person } from '../workspace/src/base/model.ts'
import {
  normalizeBinCode,
  pickFromBin,
  planBindPlacement,
  planRegisterBin,
  putAwayToBin,
  suggestPickPlan,
} from '../workspace/src/bins-field/bins.ts'
import {
  evaluateDispatchReadiness,
  planOwnerOverride,
  planRecordSiteReadiness,
  validateSitePhoto,
} from '../workspace/src/bins-field/site-ready.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://team.test'
const VALID_SHA = 'a'.repeat(64)
const VALID_SHA_UPPER = 'ABCDEF0123456789'.repeat(4)

const folders: string[] = []
const opened: Served[] = []

afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const person = (id: string, part: Partial<Person> = {}): Person => ({
  id,
  name: id[0]!.toUpperCase() + id.slice(1),
  role: '',
  team: '',
  email: `${id}@example.com`,
  access: 'member',
  ...part,
})

function makeBox(): Box {
  return new Box(memorySource(), {
    house: [bare({ name: 'Team', currency: 'VND', zone: 'UTC' }, { id: 'ann', name: 'Ann' }).house![0]!],
    person: [
      person('ann', { access: 'owner' }),
      person('bob', { access: 'member' }),
      person('gus', { access: 'guest' }),
      person('scout', { agent: true, boss: 'ann' }),
    ],
  })
}

function applyChanges(box: Box, changes: { of: string; item: string; now: unknown }[]) {
  box.quietly(() => {
    for (const c of changes) {
      if (c.now === null) box.drop(c.of as never, c.item)
      else box.put(c.of as never, c.now as never)
    }
  })
}

async function openServer(dir?: string) {
  const data = dir ?? mkdtempSync(join(tmpdir(), 'os-bins-field-'))
  if (!dir) folders.push(data)
  const first = (): Held => {
    const held = bare({ name: 'Team', currency: 'VND', zone: 'UTC' }, { id: 'ann', name: 'Ann' })
    return {
      ...held,
      person: [
        ...(held.person ?? []),
        person('bob', { access: 'member' }),
        person('gus', { access: 'guest' }),
        person('scout', { agent: true, boss: 'ann' }),
      ],
    }
  }
  const os = await serve({ keep: sqliteKeep(data), first })
  opened.push(os)

  const login = async (who: string) => {
    const link = (await os.link(who)).split('/').at(-1)
    const res = await os.fetch(
      new Request(`${AT}/api/door`, {
        method: 'POST',
        headers: { origin: AT, 'content-type': 'application/json' },
        body: JSON.stringify({ link }),
      }),
      '10.0.0.1',
    )
    expect(res.status).toBe(200)
    const cookie = res.headers.get('set-cookie')!.split(';')[0]!
    return (method: string, path: string, body?: unknown) =>
      os.fetch(
        new Request(`${AT}${path}`, {
          method,
          headers: {
            ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/json' }),
            cookie,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        '10.0.0.1',
      )
  }

  return { os, data, login }
}

describe('warehouse bin/shelf location registry & pick path planner (vi-tri)', () => {
  it('normalizes structured ZONE-AISLE-SHELF-BIN codes and rejects malformed addresses', () => {
    expect(normalizeBinCode({ code: ' a-2-3-1 ' })).toEqual({
      ok: true,
      code: 'A-02-03-01',
      zone: 'A',
      aisle: '02',
      shelf: '03',
      bin: '01',
    })
    expect(normalizeBinCode({ zone: 'b', aisle: '1', shelf: '12', bin: '4' })).toEqual({
      ok: true,
      code: 'B-01-12-04',
      zone: 'B',
      aisle: '01',
      shelf: '12',
      bin: '04',
    })
    expect(normalizeBinCode({ code: 'A-02-03-01', zone: 'A', aisle: '2', shelf: '3', bin: '1' })).toMatchObject({
      ok: true,
      code: 'A-02-03-01',
    })
    expect(normalizeBinCode({ code: 'A-02-03-01', zone: 'B', aisle: '2', shelf: '3', bin: '1' })).toMatchObject({
      ok: false,
      error: 'invalid_bin_code',
    })
    expect(normalizeBinCode({ code: 'A-02-03' })).toMatchObject({ ok: false, error: 'invalid_bin_code' })
    expect(normalizeBinCode({ code: 'A-02-03-01-99' })).toMatchObject({ ok: false, error: 'invalid_bin_code' })
    expect(normalizeBinCode({ code: 'A-02-!-01' })).toMatchObject({ ok: false, error: 'invalid_bin_code' })
    expect(normalizeBinCode({})).toMatchObject({ ok: false, error: 'invalid_bin_code' })
  })

  it('enforces fail-closed capacity, non-negative integer qty, and active-bin invariants on bind/put-away/pick', () => {
    const box = makeBox()

    expect(planRegisterBin(box, 'ann', { code: 'A-02-03-01', warehouse: 'HN-01', capacity: 0 })).toMatchObject({
      ok: false,
      error: 'invalid_capacity',
    })
    expect(planRegisterBin(box, 'ann', { code: 'A-02-03-01', warehouse: 'HN-01', capacity: 10.5 })).toMatchObject({
      ok: false,
      error: 'invalid_capacity',
    })

    const regActive = planRegisterBin(box, 'ann', { code: 'a-2-3-1', warehouse: 'HN-01', capacity: 20, active: true })
    expect(regActive.ok).toBe(true)
    if (!regActive.ok) return
    expect(regActive.bin.code).toBe('A-02-03-01')
    applyChanges(box, regActive.changes)

    const regInactive = planRegisterBin(box, 'ann', { code: 'B-01-01-01', warehouse: 'HN-01', capacity: 50, active: false })
    expect(regInactive.ok).toBe(true)
    if (!regInactive.ok) return
    applyChanges(box, regInactive.changes)

    // Fail closed on negative qty, non-integer qty, inactive bin, and over-capacity
    expect(planBindPlacement(box, 'bob', { sku: 'SKU-1', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: -1 })).toMatchObject({
      ok: false,
      error: 'invalid_qty',
    })
    expect(planBindPlacement(box, 'bob', { sku: 'SKU-1', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 2.5 })).toMatchObject({
      ok: false,
      error: 'invalid_qty',
    })
    expect(planBindPlacement(box, 'bob', { sku: 'SKU-1', binCode: 'B-01-01-01', warehouse: 'HN-01', qty: 5 })).toMatchObject({
      ok: false,
      error: 'bin_inactive',
    })
    expect(planBindPlacement(box, 'bob', { sku: 'SKU-1', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 21 })).toMatchObject({
      ok: false,
      error: 'over_capacity',
    })

    // Put away two SKUs sharing capacity of 20
    const put1 = putAwayToBin(box, 'bob', { sku: 'SKU-1', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 12 })
    expect(put1.ok).toBe(true)
    if (!put1.ok) return
    applyChanges(box, put1.changes)

    const put2 = putAwayToBin(box, 'bob', { sku: 'SKU-2', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 8 })
    expect(put2.ok).toBe(true)
    if (!put2.ok) return
    applyChanges(box, put2.changes)

    // Capacity is now 20/20: 1 more unit must fail closed
    expect(putAwayToBin(box, 'bob', { sku: 'SKU-2', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 1 })).toMatchObject({
      ok: false,
      error: 'over_capacity',
    })

    // Cannot reduce bin capacity below current occupied qty (20)
    expect(planRegisterBin(box, 'ann', { code: 'A-02-03-01', warehouse: 'HN-01', capacity: 19 })).toMatchObject({
      ok: false,
      error: 'capacity_below_occupied',
    })

    // Pick cannot exceed placed qty or pick <= 0
    expect(pickFromBin(box, 'bob', { sku: 'SKU-1', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 13 })).toMatchObject({
      ok: false,
      error: 'insufficient_stock',
    })
    expect(pickFromBin(box, 'bob', { sku: 'SKU-1', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 0 })).toMatchObject({
      ok: false,
      error: 'invalid_qty',
    })

    const picked = pickFromBin(box, 'bob', { sku: 'SKU-1', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 7 })
    expect(picked.ok).toBe(true)
    if (!picked.ok) return
    expect(picked.placement.qty).toBe(5)
    applyChanges(box, picked.changes)

    // Deactivating the bin blocks subsequent picks too
    const deactivate = planRegisterBin(box, 'ann', { code: 'A-02-03-01', warehouse: 'HN-01', capacity: 20, active: false })
    expect(deactivate.ok).toBe(true)
    if (!deactivate.ok) return
    applyChanges(box, deactivate.changes)
    expect(pickFromBin(box, 'bob', { sku: 'SKU-1', binCode: 'A-02-03-01', warehouse: 'HN-01', qty: 1 })).toMatchObject({
      ok: false,
      error: 'bin_inactive',
    })
  })

  it('sorts multi-bin pick plans deterministically by zone -> aisle -> shelf -> bin and flags exact shortfall', () => {
    const box = makeBox()
    const specs = [
      { code: 'B-01-01-01', qty: 10, active: true },
      { code: 'A-10-01-01', qty: 4, active: true },
      { code: 'A-02-03-02', qty: 6, active: true },
      { code: 'A-02-03-01', qty: 5, active: true },
      { code: 'A-02-01-05', qty: 3, active: true },
      { code: 'A-01-01-01', qty: 99, active: false }, // inactive bin must be skipped
    ]

    for (const spec of specs) {
      // Register active first to place stock, then deactivate if spec.active === false
      const reg = planRegisterBin(box, 'ann', { code: spec.code, warehouse: 'W1', capacity: 100, active: true })
      expect(reg.ok).toBe(true)
      if (!reg.ok) return
      applyChanges(box, reg.changes)
      const put = putAwayToBin(box, 'bob', { sku: 'CHAIR-01', binCode: spec.code, warehouse: 'W1', qty: spec.qty })
      expect(put.ok).toBe(true)
      if (!put.ok) return
      applyChanges(box, put.changes)
      if (!spec.active) {
        const off = planRegisterBin(box, 'ann', { code: spec.code, warehouse: 'W1', capacity: 100, active: false })
        expect(off.ok).toBe(true)
        if (!off.ok) return
        applyChanges(box, off.changes)
      }
    }

    // Request 16 units: should walk A-02-01-05 (3) -> A-02-03-01 (5) -> A-02-03-02 (6) -> A-10-01-01 (2)
    const exactPlan = suggestPickPlan(box, { sku: 'CHAIR-01', qty: 16, warehouse: 'W1' })
    expect(exactPlan.ok).toBe(true)
    if (!exactPlan.ok) return
    expect(exactPlan.fulfilled).toBe(true)
    expect(exactPlan.allocatedQty).toBe(16)
    expect(exactPlan.shortfall).toBe(0)
    expect(exactPlan.picks.map((step) => [step.binCode, step.pickQty])).toEqual([
      ['A-02-01-05', 3],
      ['A-02-03-01', 5],
      ['A-02-03-02', 6],
      ['A-10-01-01', 2],
    ])

    // Request 35 units when active stock is 3+5+6+4+10 = 28 -> exact shortfall of 7
    const shortPlan = suggestPickPlan(box, { sku: 'CHAIR-01', qty: 35, warehouse: 'W1' })
    expect(shortPlan.ok).toBe(true)
    if (!shortPlan.ok) return
    expect(shortPlan.fulfilled).toBe(false)
    expect(shortPlan.allocatedQty).toBe(28)
    expect(shortPlan.shortfall).toBe(7)
    expect(shortPlan.picks.map((step) => [step.binCode, step.pickQty])).toEqual([
      ['A-02-01-05', 3],
      ['A-02-03-01', 5],
      ['A-02-03-02', 6],
      ['A-10-01-01', 4],
      ['B-01-01-01', 10],
    ])
  })
})

describe('pre-delivery site-readiness photo gate (field/tien-lap)', () => {
  it('validates site photo url, 64-hex sha256, caption, and takenAt fail-closed', () => {
    expect(
      validateSitePhoto({
        url: 'https://cdn.example.com/photos/entry.jpg',
        sha256: VALID_SHA_UPPER,
        caption: 'Main doorway clearance',
        takenAt: '2026-06-15T09:30:00Z',
      }),
    ).toEqual({
      ok: true,
      photo: {
        url: 'https://cdn.example.com/photos/entry.jpg',
        sha256: VALID_SHA_UPPER.toLowerCase(),
        caption: 'Main doorway clearance',
        takenAt: '2026-06-15T09:30:00.000Z',
      },
    })

    // Rejects short sha256, non-hex sha256, javascript URL, empty caption, bad timestamp
    expect(
      validateSitePhoto({ url: 'https://cdn.example.com/a.jpg', sha256: 'abc123', caption: 'Entry', takenAt: '2026-06-15T09:30:00Z' }),
    ).toMatchObject({ ok: false, error: 'invalid_photo' })
    expect(
      validateSitePhoto({ url: 'https://cdn.example.com/a.jpg', sha256: 'z'.repeat(64), caption: 'Entry', takenAt: '2026-06-15T09:30:00Z' }),
    ).toMatchObject({ ok: false, error: 'invalid_photo' })
    expect(
      validateSitePhoto({ url: 'javascript:alert(1)', sha256: VALID_SHA, caption: 'Entry', takenAt: '2026-06-15T09:30:00Z' }),
    ).toMatchObject({ ok: false, error: 'invalid_photo' })
    expect(
      validateSitePhoto({ url: 'https://cdn.example.com/a.jpg', sha256: VALID_SHA, caption: '   ', takenAt: '2026-06-15T09:30:00Z' }),
    ).toMatchObject({ ok: false, error: 'invalid_photo' })
    expect(
      validateSitePhoto({ url: 'https://cdn.example.com/a.jpg', sha256: VALID_SHA, caption: 'Entry', takenAt: 'not-a-date' }),
    ).toMatchObject({ ok: false, error: 'invalid_photo' })
  })

  it('blocks dispatch fail-closed without complete checklist and photo, rejects non-owner override, and allows audited owner override', () => {
    const box = makeBox()
    const owner = box.one('person', 'ann')!
    const member = box.one('person', 'bob')!
    const guest = box.one('person', 'gus')!
    const agent = box.one('person', 'scout')!

    // Missing inspection blocks dispatch
    expect(evaluateDispatchReadiness(box, 'ORD-100')).toEqual({
      ready: false,
      bypassedByOverride: false,
      orderId: 'ORD-100',
      validPhotoCount: 0,
      missingReasons: ['inspection_missing'],
    })

    // Inline ownerOverride smuggling in record call is rejected fail-closed
    expect(
      planRecordSiteReadiness(box, 'bob', {
        orderId: 'ORD-100',
        inspector: 'bob',
        siteAddress: 'Unit B4, North Industrial Park',
        dimensionsVerified: false,
        accessClear: true,
        utilitiesReady: true,
        customerConfirmed: true,
        photos: [],
        ownerOverride: { overrideReason: 'skip', approvedBy: 'ann' },
      }),
    ).toMatchObject({ ok: false, status: 403, error: 'override_forbidden_here' })

    // Record incomplete inspection (missing photo + utilitiesReady false + customerConfirmed false)
    const rec = planRecordSiteReadiness(box, 'bob', {
      orderId: 'ORD-100',
      inspector: 'bob',
      siteAddress: 'Unit B4, North Industrial Park',
      dimensionsVerified: true,
      accessClear: true,
      utilitiesReady: false,
      customerConfirmed: false,
      photos: [],
    })
    expect(rec.ok).toBe(true)
    if (!rec.ok) return
    expect(rec.evaluation.ready).toBe(false)
    expect(rec.evaluation.missingReasons).toEqual([
      'utilities_not_ready',
      'customer_not_confirmed',
      'missing_site_photo',
    ])
    applyChanges(box, rec.changes)

    // Non-owner, guest, and agent override attempts are ALL rejected fail-closed
    for (const nonOwner of [member, guest, agent, undefined]) {
      expect(
        planOwnerOverride(box, nonOwner, {
          orderId: 'ORD-100',
          overrideReason: 'Urgent delivery requested',
          approvedBy: nonOwner?.id,
        }),
      ).toMatchObject({ ok: false, status: 403, error: 'owner_required' })
    }

    // Owner override without reason or with spoofed approver is rejected fail-closed
    expect(planOwnerOverride(box, owner, { orderId: 'ORD-100', overrideReason: '   ', approvedBy: 'ann' })).toMatchObject({
      ok: false,
      status: 400,
      error: 'override_reason_required',
    })
    expect(planOwnerOverride(box, owner, { orderId: 'ORD-100', overrideReason: 'Approved by call', approvedBy: 'bob' })).toMatchObject({
      ok: false,
      status: 403,
      error: 'approver_mismatch',
    })

    // Still blocked before valid owner override
    expect(evaluateDispatchReadiness(box, 'ORD-100').ready).toBe(false)

    // Valid owner override unblocks dispatch with explicit audit trail
    const override = planOwnerOverride(
      box,
      owner,
      { orderId: 'ORD-100', overrideReason: 'Customer signed power waiver on call', approvedBy: 'ann' },
      1_750_000_000_000,
    )
    expect(override.ok).toBe(true)
    if (!override.ok) return
    applyChanges(box, override.changes)

    const evalAfterOverride = evaluateDispatchReadiness(box, 'ORD-100')
    expect(evalAfterOverride).toMatchObject({
      ready: true,
      bypassedByOverride: true,
      orderId: 'ORD-100',
      validPhotoCount: 0,
      missingReasons: ['utilities_not_ready', 'customer_not_confirmed', 'missing_site_photo'],
      ownerOverride: {
        overrideReason: 'Customer signed power waiver on call',
        approvedBy: 'ann',
        approvedAt: 1_750_000_000_000,
      },
    })

    // Recording a fresh inspection clears the old override; completing checklist + valid photo passes cleanly without override
    const complete = planRecordSiteReadiness(box, 'bob', {
      orderId: 'ORD-100',
      inspector: 'bob',
      siteAddress: 'Unit B4, North Industrial Park',
      dimensionsVerified: true,
      accessClear: true,
      utilitiesReady: true,
      customerConfirmed: true,
      photos: [
        {
          url: 'https://cdn.example.com/site/ord-100-front.jpg',
          sha256: VALID_SHA,
          caption: 'Cleared hall and electrical outlet',
          takenAt: '2026-06-15T10:00:00.000Z',
        },
      ],
    })
    expect(complete.ok).toBe(true)
    if (!complete.ok) return
    applyChanges(box, complete.changes)

    const evalReady = evaluateDispatchReadiness(box, 'ORD-100')
    expect(evalReady).toMatchObject({
      ready: true,
      bypassedByOverride: false,
      orderId: 'ORD-100',
      validPhotoCount: 1,
      missingReasons: [],
    })
    expect(evalReady.ownerOverride).toBeUndefined()
  })

  it('defense-in-depth: blocks dispatch if a stored override references a non-owner', () => {
    const box = makeBox()
    box.quietly(() => {
      box.put('siteReadiness', {
        id: newId(),
        orderId: 'ORD-TAMPER',
        inspector: 'bob',
        siteAddress: 'Zone C, Warehouse Bay 2',
        dimensionsVerified: false,
        accessClear: true,
        utilitiesReady: true,
        customerConfirmed: true,
        photos: [],
        ownerOverride: {
          overrideReason: 'Spoofed member override',
          approvedBy: 'bob',
          approvedAt: 1_750_000_000_000,
        },
        by: 'bob',
        at: 1_750_000_000_000,
      })
    })
    const verdict = evaluateDispatchReadiness(box, 'ORD-TAMPER')
    expect(verdict.ready).toBe(false)
    expect(verdict.bypassedByOverride).toBe(false)
    expect(verdict.missingReasons).toEqual(['dimensions_not_verified', 'missing_site_photo'])
  })
})

describe('HTTP routes (/api/bins* & /api/site-ready*), RBAC, and SQLite persistence', () => {
  it('runs end-to-end bin registry, pick-plan, site-readiness gate, owner override, and persists across server reload', async () => {
    const first = await openServer()
    const ann = await first.login('ann')
    const bob = await first.login('bob')
    const gus = await first.login('gus')

    // Guests cannot access /api/bins or /api/site-ready
    expect((await gus('GET', '/api/bins')).status).toBe(404)
    expect((await gus('GET', '/api/site-ready')).status).toBe(404)

    // Register two bins out of order
    const r1 = await bob('POST', '/api/bins', { code: 'B-01-02-01', warehouse: 'HCM-1', capacity: 50 })
    expect(r1.status).toBe(201)
    expect(await r1.json()).toMatchObject({ ok: true, created: true, bin: { code: 'B-01-02-01', warehouse: 'HCM-1', capacity: 50, active: true } })

    const r2 = await bob('POST', '/api/bins', { zone: 'a', aisle: '2', shelf: '3', bin: '1', warehouse: 'HCM-1', capacity: 30 })
    expect(r2.status).toBe(201)
    expect(await r2.json()).toMatchObject({ ok: true, created: true, bin: { code: 'A-02-03-01', warehouse: 'HCM-1', capacity: 30, active: true } })

    // Put away stock into both bins
    expect((await bob('POST', '/api/bins/put-away', { sku: 'DESK-9', binCode: 'B-01-02-01', warehouse: 'HCM-1', qty: 10 })).status).toBe(200)
    expect((await bob('POST', '/api/bins/put-away', { sku: 'DESK-9', binCode: 'A-02-03-01', warehouse: 'HCM-1', qty: 6 })).status).toBe(200)

    // Over-capacity put-away fails closed (409)
    const over = await bob('POST', '/api/bins/put-away', { sku: 'DESK-9', binCode: 'A-02-03-01', warehouse: 'HCM-1', qty: 25 })
    expect(over.status).toBe(409)
    expect(await over.json()).toMatchObject({ ok: false, error: 'over_capacity' })

    // Pick-plan sorts A-02-03-01 before B-01-02-01 and flags exact shortfall
    const planRes = await bob('POST', '/api/bins/pick-plan', { sku: 'DESK-9', warehouse: 'HCM-1', qty: 20 })
    expect(planRes.status).toBe(200)
    expect(await planRes.json()).toMatchObject({
      ok: true,
      sku: 'DESK-9',
      requestedQty: 20,
      allocatedQty: 16,
      shortfall: 4,
      fulfilled: false,
      picks: [
        { binCode: 'A-02-03-01', pickQty: 6, availableQty: 6 },
        { binCode: 'B-01-02-01', pickQty: 10, availableQty: 10 },
      ],
    })

    // Execute pick from A-02-03-01
    const pickRes = await bob('POST', '/api/bins/pick', { sku: 'DESK-9', binCode: 'A-02-03-01', warehouse: 'HCM-1', qty: 2 })
    expect(pickRes.status).toBe(200)
    expect(await pickRes.json()).toMatchObject({ ok: true, pickedQty: 2, placement: { qty: 4 } })

    // Record incomplete site-readiness inspection (all checklist true, 0 photos -> blocked!)
    const siteRes = await bob('POST', '/api/site-ready', {
      orderId: 'ORD-555',
      inspector: 'bob',
      siteAddress: 'Block C, Lot 8 Industrial Hub',
      dimensionsVerified: true,
      accessClear: true,
      utilitiesReady: true,
      customerConfirmed: true,
      photos: [],
    })
    expect(siteRes.status).toBe(201)
    expect(await siteRes.json()).toMatchObject({
      ok: true,
      evaluation: { ready: false, missingReasons: ['missing_site_photo'] },
    })

    // Evaluate endpoint confirms fail-closed block
    const evalBlocked = await bob('GET', '/api/site-ready/evaluate?orderId=ORD-555')
    expect(evalBlocked.status).toBe(200)
    expect(await evalBlocked.json()).toMatchObject({
      ok: true,
      ready: false,
      bypassedByOverride: false,
      missingReasons: ['missing_site_photo'],
    })

    // Non-owner member override is rejected fail-closed (403)
    const bobOverride = await bob('POST', '/api/site-ready/override', {
      orderId: 'ORD-555',
      overrideReason: 'Tried by staff',
      approvedBy: 'bob',
    })
    expect(bobOverride.status).toBe(403)
    expect(await bobOverride.json()).toMatchObject({ ok: false, error: 'owner_required' })

    // Owner override succeeds with audit reason
    const annOverride = await ann('POST', '/api/site-ready/override', {
      orderId: 'ORD-555',
      overrideReason: 'Owner verified site via video call',
      approvedBy: 'ann',
    })
    expect(annOverride.status).toBe(200)
    expect(await annOverride.json()).toMatchObject({
      ok: true,
      evaluation: {
        ready: true,
        bypassedByOverride: true,
        ownerOverride: { overrideReason: 'Owner verified site via video call', approvedBy: 'ann' },
      },
    })

    // Direct tampering via /api/changes is rejected fail-closed (403)
    const tamper = await bob('POST', '/api/changes', {
      changes: [
        {
          id: newId(),
          of: 'warehouseBin',
          item: 'fake-bin',
          was: null,
          now: { id: 'fake-bin', code: 'Z-01-01-01', warehouse: 'HCM-1', zone: 'Z', aisle: '01', shelf: '01', binSlot: '01', capacity: 999, active: true, by: 'bob', at: 1 },
          by: 'bob',
          at: 1,
        },
      ],
    })
    expect(tamper.status).toBe(403)

    // Close and reopen server from the same SQLite directory to verify persistence
    const savedDir = first.data
    await first.os.close()
    opened.pop()

    const reloaded = await openServer(savedDir)
    const annReloaded = await reloaded.login('ann')

    const binsAfter = await annReloaded('GET', '/api/bins?warehouse=HCM-1')
    expect(binsAfter.status).toBe(200)
    expect(await binsAfter.json()).toMatchObject({
      ok: true,
      bins: [{ code: 'A-02-03-01' }, { code: 'B-01-02-01' }],
      placements: [
        { binCode: 'A-02-03-01', sku: 'DESK-9', qty: 4 },
        { binCode: 'B-01-02-01', sku: 'DESK-9', qty: 10 },
      ],
    })

    const evalAfterReload = await annReloaded('POST', '/api/site-ready/evaluate', { orderId: 'ORD-555' })
    expect(evalAfterReload.status).toBe(200)
    expect(await evalAfterReload.json()).toMatchObject({
      ok: true,
      ready: true,
      bypassedByOverride: true,
      ownerOverride: {
        overrideReason: 'Owner verified site via video call',
        approvedBy: 'ann',
      },
    })
  })
})
