// origin: a partner's rules, taken over and set on the box. Per-sale 3-step verification chain
// (accountant [or auto-reconciled bank/COD] -> optional chief accountant -> owner), SHA-256 stale-tick detection,
// last-step-first undo with reason, and a fair deterministic SHA-256 random owner sample. Pure except writes.
import type { Box } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import type { Bill, House, Order, SaleCheck, SaleCheckEvent, SaleCheckStep } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { billSum } from '../money/sums.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { standingIn, tillOf } from '../order-rules/pay.ts'
import { channelOf, type Channel } from '../order-rules/sales.ts'
import { limitsOf, raises } from '../roles/rights.ts'
import { isSale } from './earned.ts'
import { dayOn, isIn, type Span } from './period.ts'

export const SALE_CHECK_STEPS: readonly SaleCheckStep[] = ['accountant', 'chief', 'owner']
export const DEFAULT_SAMPLE_SIZE = 25
export const DEFAULT_OVERDUE_DAYS = 7

// ---- Synchronous pure-TS SHA-256 (FIPS 180-4, zero Node/WebCrypto dependency so browser & server share identical hashes)
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])
const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))

export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input)
  const bitLen = bytes.length * 8
  const padLen = ((bytes.length + 9 + 63) & ~63)
  const buf = new Uint8Array(padLen)
  buf.set(bytes)
  buf[bytes.length] = 0x80
  const view = new DataView(buf.buffer)
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(padLen - 4, bitLen >>> 0, false)

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19
  const w = new Uint32Array(64)

  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false)
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3)
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10)
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const t1 = (h + S1 + ch + K[i]! + w[i]!) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) >>> 0
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('')
}

export const saleCheckId = (of: 'order' | 'bill', saleId: string) => `${of}/${saleId}`

export interface SaleRecon {
  source: 'bank' | 'cod'
  by?: string
  at?: number
  day?: string
  account?: string
  received: number
}

export interface SaleSnapshot {
  id: string
  of: 'order' | 'bill'
  sale: string
  number: string
  who: string
  day: string
  channel: Channel
  state: 'completed' | 'cancelled'
  due: number
  paid: number
  returnsCount: number
  returnsNet: number
  invoiceNumbers: string[]
  recon?: SaleRecon
  fingerprint: string
}

export type StepStatus = 'done' | 'stale' | 'waiting' | 'skipped'
export type StepSource = 'bank' | 'cod' | 'manual' | null

export interface StepState {
  step: SaleCheckStep
  status: StepStatus
  source: StepSource
  by?: string
  at?: number
  inSample: boolean
  eventId?: string
}

export interface SaleChain {
  cancelled: boolean
  steps: [StepState, StepState, StepState]
  next: SaleCheckStep | null
  done: boolean
  stale: boolean
}

export interface SaleCheckRow {
  sale: SaleSnapshot
  chain: SaleChain
  events: SaleCheckEvent[]
  inSample: boolean
  overdue: boolean
}

export interface OwnerSample {
  sampleSize: number
  eligibleCount: number
  doneCount: number
  /** Share of eligible sales checked by the owner (0..1). */
  share: number
  waitingChief: number
  /** Ordered list of saleCheck ids offered to the owner for this period. */
  sampleIds: string[]
}

export interface SaleChecksSummary {
  rows: SaleCheckRow[]
  sample: OwnerSample
  overdueCount: number
  staleCount: number
  waitingByStep: Record<SaleCheckStep, number>
  chief?: string
  overdueDays: number
}

export function fingerprintOf(s: Omit<SaleSnapshot, 'fingerprint'>): string {
  return sha256Hex(JSON.stringify([
    s.due,
    s.paid,
    s.state,
    s.recon?.source ?? null,
    s.recon?.received ?? 0,
    s.recon?.day ?? null,
    s.recon?.account ?? null,
    s.invoiceNumbers,
    s.returnsCount,
    s.returnsNet,
  ]))
}

/** Build auto-reconciliation lookup for sales from reconciled bank statement lines (`entry.did`) and settled COD transits. */
function reconMapOf(here: Pick<World, 'all' | 'one'>): Map<string, SaleRecon> {
  const out = new Map<string, SaleRecon>()
  const payments = new Map(standingIn(here.all('payment')).map((p) => [p.id, p]))
  const bills = new Map(here.all('bill').map((b) => [b.id, b]))

  // 1. Bank statement entries reconciled to a payment or bill of a sale
  for (const entry of here.all('entry')) {
    if (!entry.did || entry.cents <= 0) continue
    for (const act of entry.did.acts) {
      if (act.do === 'payment') {
        const pay = payments.get(act.id)
        if (!pay || pay.dir !== 'in' || pay.turns) continue
        const key = pay.order ? saleCheckId('order', pay.order) : pay.bill ? saleCheckId('bill', pay.bill) : undefined
        if (key && !out.has(key)) {
          out.set(key, { source: 'bank', by: entry.did.by, at: entry.did.at, day: entry.on, account: entry.account, received: entry.cents })
        }
      } else if (act.do === 'bill') {
        const bill = bills.get(act.id)
        if (!bill || bill.way !== 'in') continue
        const key = bill.order ? saleCheckId('order', bill.order) : saleCheckId('bill', bill.id)
        if (!out.has(key)) {
          out.set(key, { source: 'bank', by: entry.did.by, at: entry.did.at, day: entry.on, account: entry.account, received: entry.cents })
        }
      }
    }
  }

  // Also detect payments written with bank key (`bank/<entryId>`) if entry wasn't in `all('entry')`
  const entries = new Map(here.all('entry').map((e) => [e.id, e]))
  for (const pay of standingIn(here.all('payment'))) {
    if (pay.dir !== 'in' || !pay.key?.startsWith('bank/')) continue
    const key = pay.order ? saleCheckId('order', pay.order) : pay.bill ? saleCheckId('bill', pay.bill) : undefined
    if (!key || out.has(key)) continue
    const entry = entries.get(pay.key.slice(5))
    out.set(key, {
      source: 'bank',
      by: entry?.did?.by ?? pay.by,
      at: entry?.did?.at ?? pay.at,
      day: entry?.on ?? pay.on ?? dayKey(pay.at),
      ...(entry ? { account: entry.account } : {}),
      received: pay.amount,
    })
  }

  // 2. Settled COD / carrier transits
  const standing = standingIn(here.all('payment')).filter((p) => p.dir === 'in')
  for (const t of here.all('transit')) {
    if (t.off || t.how !== 'carrier') continue
    const key = t.order ? saleCheckId('order', t.order) : t.bill ? saleCheckId('bill', t.bill) : undefined
    if (!key || out.has(key)) continue
    const matching = standing.filter((p) => (t.order ? p.order === t.order : p.bill === t.bill) && p.at >= t.at)
    const received = matching.reduce((s, p) => s + p.amount, 0)
    if (received >= t.cents && matching.length > 0) {
      const last = matching.at(-1)!
      out.set(key, { source: 'cod', by: last.by, at: last.at, day: last.on ?? dayKey(last.at), received })
    }
  }

  return out
}

export function saleSnapshotOf(here: Pick<World, 'all' | 'one'>, of: 'order' | 'bill', saleId: string, recons = reconMapOf(here)): SaleSnapshot | undefined {
  const currency = here.one('house', 'house')?.currency
  const till = tillOf(here)
  if (of === 'order') {
    const order = here.one('order', saleId)
    if (!order || (currency && order.currency !== currency) || (order.state !== 'over' && order.state !== 'cancelled')) return undefined
    const step = order.steps.findLast((s) => s.to === order.state)
    const day = dayKey(step?.at ?? order.at)
    const sums = sumOf(order)
    const back = returned(order)
    const pot = till.order(order)
    const id = saleCheckId('order', order.id)
    const recon = recons.get(id)
    const base: Omit<SaleSnapshot, 'fingerprint'> = {
      id,
      of: 'order',
      sale: order.id,
      number: order.number,
      who: order.who,
      day,
      channel: channelOf(order),
      state: order.state === 'over' ? 'completed' : 'cancelled',
      due: sums.all,
      paid: pot.paid,
      returnsCount: (order.back ?? []).length,
      returnsNet: back.net,
      invoiceNumbers: pot.bills.map((b) => b.number).sort(),
      ...(recon ? { recon } : {}),
    }
    return { ...base, fingerprint: fingerprintOf(base) }
  }
  const bill = here.one('bill', saleId)
  if (!bill || (currency && bill.currency !== currency) || !isSale(here, bill)) return undefined
  const sums = billSum(bill)
  const pot = till.bill(bill)
  const id = saleCheckId('bill', bill.id)
  const recon = recons.get(id)
  const base: Omit<SaleSnapshot, 'fingerprint'> = {
    id,
    of: 'bill',
    sale: bill.id,
    number: bill.number,
    who: bill.who,
    day: bill.sent,
    channel: 'direct',
    state: 'completed',
    due: sums.all,
    paid: pot.paid,
    returnsCount: 0,
    returnsNet: 0,
    invoiceNumbers: bill.number ? [bill.number] : [],
    ...(recon ? { recon } : {}),
  }
  return { ...base, fingerprint: fingerprintOf(base) }
}

/** Compute the 3-step chain state for one sale from its append-only events, auto-reconciliation, and chief accountant setting. */
export function chainOf(sale: SaleSnapshot, events: readonly SaleCheckEvent[], chief?: string): SaleChain {
  if (sale.state !== 'completed') {
    const skipped = SALE_CHECK_STEPS.map((step): StepState => ({ step, status: 'skipped', source: null, inSample: false })) as [StepState, StepState, StepState]
    return { cancelled: true, steps: skipped, next: null, done: false, stale: false }
  }

  const latestOf = (step: SaleCheckStep): StepState => {
    const ev = [...events].reverse().find((e) => e.step === step)
    if (!ev || ev.action === 'undo') return { step, status: 'waiting', source: null, inSample: false }
    return {
      step,
      status: ev.fingerprint === sale.fingerprint ? 'done' : 'stale',
      source: 'manual',
      by: ev.by,
      at: ev.at,
      inSample: Boolean(ev.inSample),
      eventId: ev.id,
    }
  }

  const step1: StepState = sale.recon
    ? { step: 'accountant', status: 'done', source: sale.recon.source, ...(sale.recon.by ? { by: sale.recon.by } : {}), ...(sale.recon.at ? { at: sale.recon.at } : {}), inSample: false }
    : latestOf('accountant')
  const step2: StepState = chief
    ? latestOf('chief')
    : { step: 'chief', status: 'skipped', source: null, inSample: false }
  const step3: StepState = latestOf('owner')

  const steps: [StepState, StepState, StepState] = [step1, step2, step3]
  const next = steps.find((s) => s.status === 'waiting' || s.status === 'stale')?.step ?? null
  return {
    cancelled: false,
    steps,
    next,
    done: next === null,
    stale: steps.some((s) => s.status === 'stale'),
  }
}

/** Deterministic SHA-256 rank for the owner's fair random sample of a period. */
export const sampleHash = (periodId: string, saleId: string) => sha256Hex(`audit.sample|${periodId}|${saleId}`)

/**
 * Pick up to `sampleSize` sales ready for the owner's step (`accountant = done` and `next = owner`)
 * in a deterministic random order per `(periodId, saleId)`. Checking one promotes the next automatically.
 */
export function ownerSampleOf(
  periodId: string,
  items: readonly { id: string; chain: SaleChain }[],
  sampleSize = DEFAULT_SAMPLE_SIZE,
): OwnerSample {
  const eligible = items.filter((x) => !x.chain.cancelled && x.chain.steps[0].status === 'done')
  const doneCount = eligible.filter((x) => x.chain.steps[2].status === 'done').length
  const waitingChief = eligible.filter((x) => x.chain.next === 'chief').length
  const ready = eligible.filter((x) => x.chain.next === 'owner')
  const sampleIds = ready
    .map((x) => x.id)
    .sort((a, b) => sampleHash(periodId, a).localeCompare(sampleHash(periodId, b)))
    .slice(0, Math.max(0, sampleSize))

  return {
    sampleSize,
    eligibleCount: eligible.length,
    doneCount,
    share: eligible.length ? doneCount / eligible.length : 0,
    waitingChief,
    sampleIds,
  }
}

/** All sales in a period with their 3-step verification chains, deterministic owner sample, and overdue flags. */
export function saleChecksOf(here: World, periodId: string, span: Span, today: string): SaleChecksSummary {
  const house = here.one('house', 'house')
  const currency = house?.currency
  const cfg = house?.saleChecks ?? {}
  const chief = cfg.chief || undefined
  const sampleSize = cfg.sampleSize ?? DEFAULT_SAMPLE_SIZE
  const overdueDays = cfg.overdueDays ?? DEFAULT_OVERDUE_DAYS
  const cutoff = dayOn(today, -overdueDays)

  const recons = reconMapOf(here)
  const checksById = new Map(here.all('saleCheck').map((c) => [c.id, c]))
  const snapshots: SaleSnapshot[] = []

  for (const order of here.all('order')) {
    if (currency && order.currency !== currency) continue
    if (order.state !== 'over' && order.state !== 'cancelled') continue
    const snap = saleSnapshotOf(here, 'order', order.id, recons)
    if (snap && isIn(span, snap.day)) snapshots.push(snap)
  }
  for (const bill of here.all('bill')) {
    if (currency && bill.currency !== currency) continue
    if (!isSale(here, bill)) continue
    const snap = saleSnapshotOf(here, 'bill', bill.id, recons)
    if (snap && isIn(span, snap.day)) snapshots.push(snap)
  }

  snapshots.sort((a, z) => z.day.localeCompare(a.day) || a.number.localeCompare(z.number))

  const baseRows = snapshots.map((sale) => {
    const events = checksById.get(sale.id)?.events ?? []
    const chain = chainOf(sale, events, chief)
    return { id: sale.id, sale, chain, events }
  })

  const sample = ownerSampleOf(periodId, baseRows, sampleSize)
  const sampleSet = new Set(sample.sampleIds)

  const waitingByStep: Record<SaleCheckStep, number> = { accountant: 0, chief: 0, owner: 0 }
  let overdueCount = 0
  let staleCount = 0

  const rows: SaleCheckRow[] = baseRows.map(({ sale, chain, events }) => {
    const overdue = !chain.cancelled && !chain.done && sale.day <= cutoff
    if (overdue) overdueCount += 1
    if (chain.stale) staleCount += 1
    if (chain.next) waitingByStep[chain.next] += 1
    return { sale, chain, events, inSample: sampleSet.has(sale.id), overdue }
  })

  return { rows, sample, overdueCount, staleCount, waitingByStep, chief, overdueDays }
}

export type SaleCheckError = 'gone' | 'cancelled' | 'role' | 'reconciled' | 'no_chief' | 'order' | 'done' | 'not_ticked' | 'undo_order' | 'why'

/** Whether `personId` is allowed to tick `step` in this house. */
export function mayTickStep(here: World, personId: string, step: SaleCheckStep): boolean {
  const me = here.one('person', personId)
  if (!me || me.left || me.off || me.agent) return false
  const owner = isOwner(me)
  if (step === 'owner') return owner
  if (step === 'chief') {
    const chief = here.one('house', 'house')?.saleChecks?.chief
    return Boolean(chief && chief === personId)
  }
  return owner || raises(limitsOf(here, me), me, 'entry')
}

/** Validate a proposed `tick` or `undo` event against the current world state (shared by client helpers and server `gate.ts`). */
export function checkSaleEvent(
  here: World,
  of: 'order' | 'bill',
  saleId: string,
  prevEvents: readonly SaleCheckEvent[],
  ev: SaleCheckEvent,
): SaleCheckError | undefined {
  const snap = saleSnapshotOf(here, of, saleId)
  if (!snap) return 'gone'
  if (snap.state !== 'completed') return 'cancelled'
  const chief = here.one('house', 'house')?.saleChecks?.chief || undefined
  const chain = chainOf(snap, prevEvents, chief)
  const idx = SALE_CHECK_STEPS.indexOf(ev.step)
  const cur = chain.steps[idx]!

  if (ev.action === 'tick') {
    if (ev.step === 'accountant' && (cur.source === 'bank' || cur.source === 'cod')) return 'reconciled'
    if (ev.step === 'chief' && !chief) return 'no_chief'
    if (!mayTickStep(here, ev.by, ev.step)) return 'role'
    if (chain.steps.slice(0, idx).some((s) => s.status !== 'skipped' && s.status !== 'done')) return 'order'
    if (cur.status === 'done') return 'done'
    if (ev.inSample && ev.step !== 'owner') return 'order'
    return undefined
  }

  // Undo
  const lastTick = [...prevEvents].reverse().find((e) => e.step === ev.step)
  if (!lastTick || lastTick.action !== 'tick') return 'not_ticked'
  if (ev.undoes !== lastTick.id) return 'not_ticked'
  if (!ev.reason?.trim() || ev.reason.trim().length > 500) return 'why'
  const me = here.one('person', ev.by)
  if (!me || (lastTick.by !== ev.by && !isOwner(me))) return 'role'
  // Last step first: no later step may currently hold an active tick
  for (const later of SALE_CHECK_STEPS.slice(idx + 1)) {
    const laterLast = [...prevEvents].reverse().find((e) => e.step === later)
    if (laterLast?.action === 'tick') return 'undo_order'
  }
  return undefined
}

/** Tick one step on a sale's verification chain. */
export function tickSaleCheck(
  box: Box,
  of: 'order' | 'bill',
  saleId: string,
  step: SaleCheckStep,
  inSample = false,
): SaleCheckError | SaleCheck {
  const id = saleCheckId(of, saleId)
  const snap = saleSnapshotOf(box, of, saleId)
  if (!snap) return 'gone'
  const had = box.one('saleCheck', id)
  const prev = had?.events ?? []
  const at = Date.now()
  const ev: SaleCheckEvent = {
    id: `${step}-${at}-${prev.length + 1}`,
    step,
    action: 'tick',
    fingerprint: snap.fingerprint,
    ...(step === 'owner' && inSample ? { inSample: true as const } : {}),
    by: box.me,
    at,
  }
  const err = checkSaleEvent(box, of, saleId, prev, ev)
  if (err) return err
  return box.put('saleCheck', {
    id,
    of,
    sale: saleId,
    events: [...prev, ev],
    by: had?.by ?? box.me,
    at: had?.at ?? at,
  })
}

/** Take back one step's tick with a mandatory reason (last step first; maker or owner only). */
export function undoSaleCheck(
  box: Box,
  of: 'order' | 'bill',
  saleId: string,
  step: SaleCheckStep,
  reason: string,
): SaleCheckError | SaleCheck {
  const id = saleCheckId(of, saleId)
  const snap = saleSnapshotOf(box, of, saleId)
  if (!snap) return 'gone'
  const had = box.one('saleCheck', id)
  const prev = had?.events ?? []
  const lastTick = [...prev].reverse().find((e) => e.step === step)
  if (!lastTick || lastTick.action !== 'tick') return 'not_ticked'
  const at = Date.now()
  const ev: SaleCheckEvent = {
    id: `undo-${step}-${at}-${prev.length + 1}`,
    step,
    action: 'undo',
    fingerprint: snap.fingerprint,
    undoes: lastTick.id,
    reason: reason.trim(),
    by: box.me,
    at,
  }
  const err = checkSaleEvent(box, of, saleId, prev, ev)
  if (err) return err
  return box.put('saleCheck', {
    id,
    of,
    sale: saleId,
    events: [...prev, ev],
    by: had!.by,
    at: had!.at,
  })
}

/** Owner-only update for sale-check settings (chief accountant, owner sample size, overdue days). */
export function setSaleCheckSettings(
  box: Box,
  next: { chief?: string | null; sampleSize?: number | null; overdueDays?: number | null },
): 'owner' | 'value' | NonNullable<House['saleChecks']> {
  if (!isOwner(box.one('person', box.me))) return 'owner'
  const house = box.one('house', 'house')!
  const updated: NonNullable<House['saleChecks']> = { ...(house.saleChecks ?? {}) }
  if (next.chief !== undefined) {
    if (!next.chief) delete updated.chief
    else updated.chief = next.chief
  }
  if (next.sampleSize !== undefined) {
    if (next.sampleSize === null) delete updated.sampleSize
    else if (!Number.isSafeInteger(next.sampleSize) || next.sampleSize < 1 || next.sampleSize > 500) return 'value'
    else updated.sampleSize = next.sampleSize
  }
  if (next.overdueDays !== undefined) {
    if (next.overdueDays === null) delete updated.overdueDays
    else if (!Number.isSafeInteger(next.overdueDays) || next.overdueDays < 1 || next.overdueDays > 365) return 'value'
    else updated.overdueDays = next.overdueDays
  }
  box.patch('house', 'house', { saleChecks: updated })
  return updated
}
