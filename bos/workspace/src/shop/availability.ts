// Shop policy only. The stock and supply modules own reservations, commitments and accepted lists.
import type { World } from '../base/line.ts'
import type { Row, Supply } from '../base/model.ts'
import { homeOf } from '../stock/stock.ts'
import { standsAt } from '../supply/pairs.ts'
import { sharesOf } from '../supply/door.ts'
import { freshFor, fromThem, type TheirOffer } from '../supply/theirs.ts'
import { linesOf } from '../supply/work.ts'

export type Override = 'in' | 'ask' | 'out'
export interface Policy {
  buffer: number; cap: number; available: number; days: number
  seller?: string; brand?: string
  locks?: Record<string, { mode: Override; at: number; by: string }>
}
export const defaults: Policy = { buffer: 1, cap: 10, available: 5, days: 0 }
export type Decision = { own: number; supplier: number; source: 'own' | 'supplier' | 'ask' | 'out' | 'lock'; qty: number; askDays?: number }

export function availability(here: World, offers: Map<string, TheirOffer[]>, policy: Policy, now: number) {
  const lists = new Map<string, Supply[]>(), matches = new Map<string, string>()
  const uncertain = new Set<string>(), available = new Set<string>(), scope = new Set<string>()
  for (const supply of here.all('supply')) {
    if (supply.off || supply.prices || (policy.seller && supply.seller !== policy.seller)) continue
    lists.set(supply.seller, [...(lists.get(supply.seller) ?? []), supply])
  }
  for (const pair of here.all('pair')) {
    const held = standsAt(pair).held, files = lists.get(pair.seller)
    if (!held || !files) continue
    const id = homeOf(here, held.row)
    matches.set(JSON.stringify([pair.seller, pair.code]), id)
    scope.add(id)
    if (files.every(file => file.read === undefined)) uncertain.add(id)
  }
  const shares = sharesOf(here, new Set(matches.values()))
  for (const [seller, files] of lists) for (const entry of linesOf(files, now)) {
    const key = JSON.stringify([seller, entry.code]), row = matches.get(key), list = entry.lists[0], read = list?.read
    if (!row) continue
    // A line that speaks for several colours cannot say which of them they have.
    const { others, several } = shares(row, entry.line), asked = !list || read === undefined || now - read > freshFor(list) || entry.here === undefined || (several && entry.here)
    for (const each of [row, ...others]) { scope.add(each); if (asked) uncertain.add(each) }
    if (!asked && entry.here) available.add(key)
  }
  const house = here.one('house', 'house')
  return (row: Row, free: number, brand: string): Decision => {
    const own = Math.max(0, Math.floor(free)), id = homeOf(here, row.id)
    const lock = Object.hasOwn(policy.locks ?? {}, row.id) ? policy.locks?.[row.id]?.mode : undefined
    const inScope = (!policy.brand || policy.brand === brand) && (!policy.seller || scope.has(id))
    let supplier = 0, ask = false
    if (inScope && row.theirs !== 'never' && house?.sellsTheirs) {
      ask = uncertain.has(id)
      for (const offer of offers.get(id) ?? []) {
        if (!available.has(JSON.stringify([offer.seller, offer.code]))) continue
        const line = offer.left === undefined ? { ...offer, left: policy.available } : offer
        // Subtract purchases since this particular list was accepted, before applying its safety margin.
        const left = fromThem(here, house, { id }, new Map([[id, [line]]]))?.n ?? 0
        const safe = Math.floor(left) - (offer.left === undefined ? 0 : policy.buffer)
        if (safe < 1) ask = true
        supplier = Math.max(supplier, Math.min(policy.cap, safe))
      }
    }
    const override = lock ?? (row.theirs === 'always' ? 'in' : undefined)
    if (override) return { own, supplier, source: 'lock', qty: override === 'in' ? Math.max(own, policy.available) : 0,
      ...(override === 'ask' ? { askDays: policy.days } : {}) }
    if (own) return { own, supplier, source: 'own', qty: own }
    if (supplier) return { own, supplier, source: 'supplier', qty: supplier }
    if (ask) return { own, supplier, source: 'ask', qty: 0, askDays: policy.days }
    return { own, supplier, source: 'out', qty: 0 }
  }
}
