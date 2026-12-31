// Supplier rebates, volume bonuses and credit notes (`buying/`).
// Immutable ledger: remaining credit is derived from `cents - sum(settlements)`. Never auto-netted into payables and
// never moves cash; settled explicitly against open purchases (oldest due first, named allocations, or single buy) and undone via reversal rows.
import type { Box } from '../base/box.ts'
import { newId, type Buy, type Change } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import { dayKey } from '../fields/values.ts'
import { currency as isoCurrency, day as isoDay, minor } from '../shop-rules/index.ts'
import { finance } from './accounts.ts'
import { backsBy } from './back.ts'
import type { BuyCredit, CreditSettlement, SupplierCredit, SupplierCreditKind } from './kinds.ts'
import { asksBy, byDue, owedOn } from './owed.ts'
import { unevenBuys } from './uneven.ts'

export const CREDIT_KINDS: readonly SupplierCreditKind[] = ['rebate', 'volume_bonus', 'credit_note', 'allowance', 'return']
const validDay = (value: string): boolean => { try { isoDay(value); return true } catch { return false } }
const validCurrency = (value: string): boolean => { try { isoCurrency(value); return true } catch { return false } }
const plain = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
const posInt = (n: unknown): n is number => {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0) return false
  try { minor(BigInt(n), 1n); return true } catch { return false }
}

export const creditApplied = (credit: Pick<SupplierCredit, 'settlements'>): number =>
  credit.settlements.reduce((sum, one) => sum + one.cents, 0)

export const creditRemaining = (credit: Pick<SupplierCredit, 'cents' | 'settlements' | 'voided'>): number =>
  credit.voided ? 0 : Math.max(0, credit.cents - creditApplied(credit))

/** Alias for `creditRemaining` for callers importing `remainingCreditOf`. */
export const remainingCreditOf = creditRemaining

export const reversedIds = (settlements: readonly Pick<CreditSettlement, 'reverses'>[]): Set<string> =>
  new Set(settlements.flatMap((one) => (one.reverses ? [one.reverses] : [])))

export const activeSettlements = (credit: Pick<SupplierCredit, 'settlements'>): CreditSettlement[] => {
  const gone = reversedIds(credit.settlements)
  return credit.settlements.filter((one) => !one.reverses && !gone.has(one.id))
}

export const buyCreditSum = (credits: readonly BuyCredit[] = []): number =>
  Math.max(0, credits.reduce((sum, one) => sum + one.cents, 0))

export const activeBuyCredits = (credits: readonly BuyCredit[] = []): BuyCredit[] => {
  const gone = new Set(credits.flatMap((one) => (one.reverses ? [one.reverses] : [])))
  return credits.filter((one) => !one.reverses && !gone.has(one.id))
}

/** Remaining payable on a purchase after returns, payments, and active supplier credit settlements. */
export function owedAfterCredits(here: Pick<Box, 'one' | 'all'>, buy: Buy, today = dayKey(Date.now())): number {
  const asks = asksBy(here.all('bill')).get(buy.id)
  const backs = backsBy(here).get(buy.id)
  return owedOn(buy, asks, today, backs).owes
}

export function nextCreditNumber(credits: readonly Pick<SupplierCredit, 'number'>[]): string {
  const max = Math.max(0, ...credits.map((one) => Number(/(\d+)$/.exec(one.number)?.[1] ?? 0)))
  return `CN${String(max + 1).padStart(6, '0')}`
}

function sameSupplier(a: Pick<SupplierCredit, 'from' | 'who'>, b: Pick<Buy, 'from' | 'who'>): boolean {
  if (a.from && b.from) return a.from === b.from
  if (a.from && !b.from) return false
  return plain(a.who) === plain(b.who)
}

function openBuysFor(here: ServerHere, credit: Pick<SupplierCredit, 'from' | 'who' | 'currency'>, today: string) {
  const asks = asksBy(here.all('bill'))
  const backs = backsBy(here)
  return here.all('buy')
    .filter((buy) => buy.state === 'in' && buy.currency === credit.currency && sameSupplier(credit, buy))
    .sort(byDue)
    .flatMap((buy) => {
      const owed = owedOn(buy, asks.get(buy.id), today, backs.get(buy.id))
      const free = Math.max(0, owed.owes - owed.waits)
      return free > 0 ? [{ buy, owed, free }] : []
    })
}

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** Server handler for POST /modules/buying/credits. Only finance / owners may manage supplier credits. */
export async function creditsCall(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  commit: (changes: Change[]) => Promise<boolean>,
  now = Date.now(),
): Promise<Response> {
  const me = here.one('person', who)
  if (!finance(here, me)) return reply({ error: 'forbidden' }, 403)
  const today = dayKey(now)
  const action = body.action

  if (action === 'list') {
    const filterFrom = typeof body.from === 'string' && body.from.trim() ? body.from.trim() : undefined
    const filterWho = typeof body.who === 'string' && body.who.trim() ? plain(body.who) : undefined
    const credits = here.all('supplierCredit')
      .filter((c) => (!filterFrom || c.from === filterFrom) && (!filterWho || plain(c.who) === filterWho))
      .sort((a, z) => z.at - a.at || z.id.localeCompare(a.id))
      .map((c) => ({
        ...c,
        applied: creditApplied(c),
        remaining: creditRemaining(c),
        active: activeSettlements(c),
      }))
    const totalRemaining = credits.reduce((sum, c) => sum + c.remaining, 0)
    return reply({ items: credits, totalRemaining })
  }

  if (action === 'create') {
    const kind = body.kind
    if (typeof kind !== 'string' || !CREDIT_KINDS.includes(kind as SupplierCreditKind)) {
      return reply({ error: 'invalid_kind' }, 422)
    }
    if (!posInt(body.cents)) return reply({ error: 'invalid_amount' }, 400)
    const from = typeof body.from === 'string' && body.from.trim() ? body.from.trim() : undefined
    const row = from ? here.one('row', from) : undefined
    if (from && row?.bin) return reply({ error: 'supplier_not_found' }, 404)
    const table = row ? here.one('table', row.table) : undefined
    const rowLabel = row && table?.fields[0] ? String(row.values[table.fields[0].id] ?? '').trim() : ''
    const supplierName = (typeof body.who === 'string' && body.who.trim()) || rowLabel
    if (from && !row && !supplierName) return reply({ error: 'supplier_not_found' }, 404)
    if (!supplierName) return reply({ error: 'supplier_required' }, 400)
    const house = here.one('house', 'house')
    const currency = (typeof body.currency === 'string' && body.currency.trim()) || house?.currency || 'VND'
    if (!validCurrency(currency)) return reply({ error: 'invalid_currency' }, 400)
    const day = typeof body.day === 'string' && body.day.trim() ? body.day.trim() : today
    if (!validDay(day)) return reply({ error: 'invalid_day' }, 400)
    const ref = typeof body.ref === 'string' && body.ref.trim() ? body.ref.trim().slice(0, 120) : undefined
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 500) : undefined
    const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : newId()

    const credit: SupplierCredit = {
      id,
      number: nextCreditNumber(here.all('supplierCredit')),
      kind: kind as SupplierCreditKind,
      ...(from ? { from } : {}),
      who: supplierName,
      currency,
      day,
      cents: body.cents,
      ...(ref ? { ref } : {}),
      ...(note ? { note } : {}),
      settlements: [],
      by: who,
      at: now,
    }
    await commit([{ id: newId(), of: 'supplierCredit', item: credit.id, was: null, now: credit, by: who, at: now }])
    return reply({ credit, remaining: credit.cents })
  }

  if (action === 'settle') {
    const creditId = typeof body.creditId === 'string' ? body.creditId.trim() : typeof body.id === 'string' ? body.id.trim() : ''
    const credit = here.one('supplierCredit', creditId)
    if (!credit) return reply({ error: 'not_found' }, 404)
    if (credit.voided) return reply({ error: 'voided' }, 409)
    const remaining = creditRemaining(credit)
    if (remaining <= 0) return reply({ error: 'nothing_left' }, 409)
    const day = typeof body.day === 'string' && body.day.trim() ? body.day.trim() : today
    if (!validDay(day)) return reply({ error: 'invalid_day' }, 400)
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 500) : undefined

    const open = openBuysFor(here, credit, day)
    const openById = new Map(open.map((o) => [o.buy.id, o]))
    const plan: { buy: Buy; cents: number; sid?: string }[] = []

    if (typeof body.buy === 'string' && body.buy.trim()) {
      const buyId = body.buy.trim()
      const buy = here.one('buy', buyId)
      if (!buy) return reply({ error: 'buy_not_found' }, 404)
      if (buy.state !== 'in') return reply({ error: 'buy_state' }, 409)
      if (buy.currency !== credit.currency) return reply({ error: 'currency' }, 422)
      if (!sameSupplier(credit, buy)) return reply({ error: 'supplier' }, 422)
      if (!posInt(body.cents)) return reply({ error: 'invalid_amount' }, 400)
      if (body.cents > remaining) return reply({ error: 'exceeds_credit', remaining }, 422)
      const target = openById.get(buy.id)
      const free = target?.free ?? 0
      if (body.cents > free) return reply({ error: 'exceeds_owed', available: free }, 422)
      const sid = typeof body.settlementId === 'string' && body.settlementId.trim() ? body.settlementId.trim() : undefined
      plan.push({ buy, cents: body.cents, ...(sid ? { sid } : {}) })
    } else if (Array.isArray(body.allocations)) {
      if (!body.allocations.length) return reply({ error: 'empty_allocations' }, 400)
      const seen = new Set<string>()
      let total = 0
      for (const raw of body.allocations as { buy?: unknown; cents?: unknown }[]) {
        const buyId = typeof raw?.buy === 'string' ? raw.buy.trim() : ''
        if (!buyId || !posInt(raw?.cents)) return reply({ error: 'invalid_allocation' }, 400)
        if (seen.has(buyId)) return reply({ error: 'duplicate_buy', buy: buyId }, 400)
        seen.add(buyId)
        const target = openById.get(buyId)
        if (!target) return reply({ error: 'buy_not_eligible', buy: buyId }, 400)
        if (raw.cents > target.free) return reply({ error: 'exceeds_payable', buy: buyId, available: target.free }, 400)
        total += raw.cents
        plan.push({ buy: target.buy, cents: raw.cents })
      }
      if (total > remaining) return reply({ error: 'exceeds_credit', remaining }, 400)
    } else {
      const want = body.cents === undefined ? remaining : body.cents
      if (!posInt(want)) return reply({ error: 'invalid_amount' }, 400)
      if (want > remaining) return reply({ error: 'exceeds_credit', remaining }, 400)
      const totalOpen = open.reduce((sum, one) => sum + one.free, 0)
      if (want > totalOpen) return reply({ error: 'exceeds_payable', available: totalOpen }, 400)
      let left = want
      for (const item of open) {
        if (left <= 0) break
        const slice = Math.min(left, item.free)
        if (slice <= 0) continue
        plan.push({ buy: item.buy, cents: slice })
        left -= slice
      }
    }

    const uneven = [...unevenBuys(here, plan.map((one) => one.buy)).keys()]
    if (uneven.length) return reply({ error: 'uneven', buy: uneven[0] }, 409)
    const addedSettlements: CreditSettlement[] = []
    const changes: Change[] = []
    for (const { buy, cents, sid: givenSid } of plan) {
      const sid = givenSid ?? newId()
      const settlement: CreditSettlement = {
        id: sid,
        buy: buy.id,
        buyNumber: buy.number,
        cents,
        day,
        by: who,
        at: now,
        ...(note ? { note } : {}),
      }
      addedSettlements.push(settlement)
      const buyCredit: BuyCredit = {
        id: sid,
        credit: credit.id,
        creditNumber: credit.number,
        kind: credit.kind,
        cents,
        day,
        by: who,
        at: now,
      }
      const nextBuy: Buy = { ...buy, credits: [...(buy.credits ?? []), buyCredit] }
      changes.push({ id: newId(), of: 'buy', item: buy.id, was: buy, now: nextBuy, by: who, at: now })
    }
    const nextCredit: SupplierCredit = { ...credit, settlements: [...credit.settlements, ...addedSettlements] }
    changes.unshift({ id: newId(), of: 'supplierCredit', item: credit.id, was: credit, now: nextCredit, by: who, at: now })
    await commit(changes)
    return reply({
      credit: nextCredit,
      settled: addedSettlements.reduce((sum, s) => sum + s.cents, 0),
      remaining: creditRemaining(nextCredit),
      settlements: addedSettlements,
    })
  }

  if (action === 'undo' || action === 'reverse') {
    const creditId = typeof body.creditId === 'string' ? body.creditId.trim() : typeof body.id === 'string' ? body.id.trim() : ''
    const credit = here.one('supplierCredit', creditId)
    if (!credit) return reply({ error: 'not_found' }, 404)
    const day = typeof body.day === 'string' && body.day.trim() ? body.day.trim() : today
    if (!validDay(day)) return reply({ error: 'invalid_day' }, 400)
    const whyText = typeof body.why === 'string' && body.why.trim() ? body.why.trim().slice(0, 500) : ''
    if (action === 'reverse' && !whyText) return reply({ error: 'note_required' }, 400)
    const note = whyText || (typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 500) : 'undo')

    const already = reversedIds(credit.settlements)
    const byId = new Map(credit.settlements.map((s) => [s.id, s]))
    let targets: CreditSettlement[]
    const singleId = typeof body.settlementId === 'string' && body.settlementId.trim() ? body.settlementId.trim() : undefined
    const rawIds = singleId ? [singleId] : Array.isArray(body.settlementIds) ? body.settlementIds : undefined
    if (rawIds) {
      if (!rawIds.length) return reply({ error: 'invalid_settlements' }, 400)
      targets = []
      const seen = new Set<string>()
      for (const rawId of rawIds) {
        if (typeof rawId !== 'string' || seen.has(rawId)) return reply({ error: 'invalid_settlements' }, 400)
        seen.add(rawId)
        const s = byId.get(rawId)
        if (!s) return reply({ error: 'settlement_not_found', settlement: rawId }, 404)
        if (s.reverses || s.cents <= 0 || already.has(s.id)) return reply({ error: 'not_reversible', settlement: rawId }, 409)
        targets.push(s)
      }
    } else {
      targets = activeSettlements(credit)
      if (!targets.length) return reply({ error: 'nothing_to_undo' }, 409)
    }

    const uneven = [...unevenBuys(here, [...new Set(targets.map((one) => one.buy))].flatMap((id) => here.one('buy', id) ?? [])).keys()]
    if (uneven.length) return reply({ error: 'uneven', buy: uneven[0] }, 409)
    const reversals: CreditSettlement[] = []
    const buyMap = new Map<string, { was: Buy; now: Buy }>()
    for (const orig of targets) {
      const rid = newId()
      reversals.push({
        id: rid,
        buy: orig.buy,
        buyNumber: orig.buyNumber,
        cents: -orig.cents,
        day,
        by: who,
        at: now,
        note,
        reverses: orig.id,
      })
      const tracked = buyMap.get(orig.buy)
      const current = tracked?.now ?? here.one('buy', orig.buy)
      if (current) {
        const revBuy: BuyCredit = {
          id: rid,
          credit: credit.id,
          creditNumber: credit.number,
          kind: credit.kind,
          cents: -orig.cents,
          day,
          by: who,
          at: now,
          reverses: orig.id,
        }
        const nextBuy: Buy = { ...current, credits: [...(current.credits ?? []), revBuy] }
        buyMap.set(orig.buy, { was: tracked?.was ?? current, now: nextBuy })
      }
    }
    const nextCredit: SupplierCredit = { ...credit, settlements: [...credit.settlements, ...reversals] }
    const changes: Change[] = [
      { id: newId(), of: 'supplierCredit', item: credit.id, was: credit, now: nextCredit, by: who, at: now },
      ...[...buyMap.values()].map(({ was, now: updated }) => ({ id: newId(), of: 'buy' as const, item: was.id, was, now: updated, by: who, at: now })),
    ]
    await commit(changes)
    return reply({
      credit: nextCredit,
      reversed: targets.reduce((sum, s) => sum + s.cents, 0),
      remaining: creditRemaining(nextCredit),
      reversals,
    })
  }

  if (action === 'void') {
    const creditId = typeof body.creditId === 'string' ? body.creditId.trim() : typeof body.id === 'string' ? body.id.trim() : ''
    const credit = here.one('supplierCredit', creditId)
    if (!credit) return reply({ error: 'not_found' }, 404)
    if (credit.voided) return reply({ error: 'already_voided' }, 409)
    if (creditApplied(credit) > 0) return reply({ error: 'has_active_settlements' }, 409)
    const why = typeof body.why === 'string' && body.why.trim() ? body.why.trim().slice(0, 300) : undefined
    const nextCredit: SupplierCredit = { ...credit, voided: { by: who, at: now, ...(why ? { why } : {}) } }
    await commit([{ id: newId(), of: 'supplierCredit', item: credit.id, was: credit, now: nextCredit, by: who, at: now }])
    return reply({ credit: nextCredit })
  }

  return reply({ error: 'unknown_action' }, 400)
}
