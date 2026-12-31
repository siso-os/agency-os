// origin: siso build. Seller's end-of-day handover report: computes day sales by channel & sub-source plus
// customer chat reply times (handled count, unanswered count, median & max first-reply minutes), and saves the EOD record.
import type { Box } from '../base/box.ts'
import type { Change, Person, Turn } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { billSum } from '../money/sums.ts'
import { returned, sumOf, isBought, salesChannelOf, sellerOf } from '../order-rules/api.ts'
import type { SellerEodReport } from './kinds.ts'

export type Here = Pick<Box, 'one' | 'all'>
export type EodStop = 'day' | 'owner' | 'gone'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const clean = (v: unknown) => (typeof v === 'string' ? v.normalize('NFC').trim() : '')
const isOwner = (me: Person) => me.access === 'owner' && !me.agent
const round1 = (n: number) => Math.round(n * 10) / 10

export interface ReplyStats {
  chatsHandled: number
  unansweredChats: number
  medianReplyMin?: number
  maxReplyMin?: number
  samples: number[]
}

/** Computes a seller's customer chat reply-time metrics on a given YYYY-MM-DD day. */
export function computeReplyTimes(here: Here, sellerId: string, day: string): ReplyStats {
  const byThread = new Map<string, Turn[]>()
  for (const turn of here.all('turn')) {
    if (turn.way === 'note') continue
    const list = byThread.get(turn.thread)
    if (list) list.push(turn)
    else byThread.set(turn.thread, [turn])
  }

  const samples: number[] = []
  const handledThreads = new Set<string>()
  let unansweredChats = 0

  for (const [threadId, list] of byThread) {
    list.sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1))
    const thread = here.one('thread', threadId)
    let waitingIn: Turn | undefined
    let hasDayIn = false
    for (const turn of list) {
      if (turn.way === 'in') {
        const turnDay = dayKey(turn.at)
        if (turnDay === day) {
          hasDayIn = true
          if (!waitingIn) waitingIn = turn
        } else if (turnDay > day) {
          break
        }
      } else if (turn.way === 'out' && !turn.auto && waitingIn) {
        if (turn.by === sellerId) {
          const mins = Math.max(0, round1((turn.at - waitingIn.at) / 60_000))
          samples.push(mins)
          handledThreads.add(threadId)
        }
        waitingIn = undefined
      }
    }
    if (hasDayIn && waitingIn && thread?.whose === sellerId) {
      unansweredChats += 1
    }
  }

  samples.sort((a, z) => a - z)
  const mid = Math.floor(samples.length / 2)
  const medianReplyMin =
    samples.length === 0
      ? undefined
      : samples.length % 2 === 1
        ? samples[mid]!
        : round1((samples[mid - 1]! + samples[mid]!) / 2)
  const maxReplyMin = samples.length ? samples[samples.length - 1]! : undefined

  return {
    chatsHandled: handledThreads.size,
    unansweredChats,
    ...(medianReplyMin !== undefined ? { medianReplyMin } : {}),
    ...(maxReplyMin !== undefined ? { maxReplyMin } : {}),
    samples,
  }
}

export interface ComputedSellerEod {
  day: string
  seller: string
  sellerName: string
  currency: string
  orders: number
  gross: number
  returns: number
  net: number
  byChannel: Record<string, number>
  bySubSource: Record<string, number>
  chatsHandled: number
  unansweredChats: number
  medianReplyMin?: number
  maxReplyMin?: number
  submitted?: SellerEodReport
}

/** Computes live EOD sales + chat reply-time metrics for one seller on one YYYY-MM-DD day. */
export function computeSellerEod(here: Here, sellerId: string, day: string, currency?: string): ComputedSellerEod {
  const cur = clean(currency) || here.one('house', 'house')?.currency || 'USD'
  let orders = 0
  let gross = 0
  let returns = 0
  const byChannel: Record<string, number> = {}
  const bySubSource: Record<string, number> = {}

  const add = (channel: string, subSource: string, g: number, r: number) => {
    orders += 1
    gross += g
    returns += r
    const net = g - r
    byChannel[channel] = (byChannel[channel] ?? 0) + net
    if (subSource) {
      const k = `${channel}:${subSource}`
      bySubSource[k] = (bySubSource[k] ?? 0) + net
    }
  }

  for (const ord of here.all('order')) {
    if (!isBought(ord) || ord.currency !== cur) continue
    if (sellerOf(ord) !== sellerId) continue
    if (dayKey(ord.at) !== day) continue
    add(salesChannelOf(ord), ord.subSource?.trim() ?? '', sumOf(ord).all, returned(ord).all)
  }

  for (const bill of here.all('bill')) {
    if (bill.way !== 'in' || (bill.state !== 'sent' && bill.state !== 'paid') || bill.currency !== cur) continue
    if (bill.order && here.one('order', bill.order)) continue
    if ((bill.seller?.trim() || bill.by) !== sellerId) continue
    if (bill.sent !== day) continue
    add(bill.channel?.trim() || 'direct', bill.subSource?.trim() ?? '', billSum(bill).all, 0)
  }

  const reply = computeReplyTimes(here, sellerId, day)
  const id = `${day}:${sellerId}`
  const submitted = here.one('eodReport', id)

  return {
    day,
    seller: sellerId,
    sellerName: here.one('person', sellerId)?.name || sellerId,
    currency: cur,
    orders,
    gross,
    returns,
    net: gross - returns,
    byChannel,
    bySubSource,
    chatsHandled: reply.chatsHandled,
    unansweredChats: reply.unansweredChats,
    ...(reply.medianReplyMin !== undefined ? { medianReplyMin: reply.medianReplyMin } : {}),
    ...(reply.maxReplyMin !== undefined ? { maxReplyMin: reply.maxReplyMin } : {}),
    ...(submitted ? { submitted } : {}),
  }
}

export interface EodSummaryResponse {
  day: string
  currency: string
  sellers: ComputedSellerEod[]
  team: {
    orders: number
    gross: number
    returns: number
    net: number
    chatsHandled: number
    unansweredChats: number
    medianReplyMin?: number
    maxReplyMin?: number
  }
}

/** Reads EOD reports for a day: non-owners see only themselves; owners see all active sellers + team rollup. */
export function readEodReports(
  here: Here,
  me: Person,
  input: { day?: string; seller?: string; currency?: string },
  now = Date.now(),
): { ok: true; value: EodSummaryResponse } | { ok: false; stop: EodStop } {
  const day = clean(input.day) || dayKey(now)
  if (!DAY_RE.test(day)) return { ok: false, stop: 'day' }
  const cur = clean(input.currency) || here.one('house', 'house')?.currency || 'USD'
  const owner = isOwner(me)
  const reqSeller = clean(input.seller)
  if (!owner && reqSeller && reqSeller !== me.id) return { ok: false, stop: 'owner' }

  const ids = new Set<string>()
  if (!owner) {
    ids.add(me.id)
  } else if (reqSeller) {
    ids.add(reqSeller)
  } else {
    for (const o of here.all('order')) if (isBought(o) && dayKey(o.at) === day) ids.add(sellerOf(o))
    for (const b of here.all('bill')) if (b.way === 'in' && (b.state === 'sent' || b.state === 'paid') && b.sent === day) ids.add(b.seller?.trim() || b.by)
    for (const r of here.all('eodReport')) if (r.day === day) ids.add(r.seller)
    for (const t of here.all('turn')) if (t.way === 'out' && !t.auto && dayKey(t.at) === day && t.by) ids.add(t.by)
    for (const th of here.all('thread')) if (th.whose) ids.add(th.whose)
    if (!ids.size) ids.add(me.id)
  }

  const sellers = [...ids].map((id) => computeSellerEod(here, id, day, cur)).sort((a, z) => z.net - a.net || a.seller.localeCompare(z.seller))
  const allSamples = [...ids].flatMap((id) => computeReplyTimes(here, id, day).samples).sort((a, z) => a - z)
  const mid = Math.floor(allSamples.length / 2)
  const teamMedian =
    allSamples.length === 0
      ? undefined
      : allSamples.length % 2 === 1
        ? allSamples[mid]!
        : round1((allSamples[mid - 1]! + allSamples[mid]!) / 2)
  const teamMax = allSamples.length ? allSamples[allSamples.length - 1]! : undefined

  const team = {
    orders: sellers.reduce((n, s) => n + s.orders, 0),
    gross: sellers.reduce((n, s) => n + s.gross, 0),
    returns: sellers.reduce((n, s) => n + s.returns, 0),
    net: sellers.reduce((n, s) => n + s.net, 0),
    chatsHandled: sellers.reduce((n, s) => n + s.chatsHandled, 0),
    unansweredChats: sellers.reduce((n, s) => n + s.unansweredChats, 0),
    ...(teamMedian !== undefined ? { medianReplyMin: teamMedian } : {}),
    ...(teamMax !== undefined ? { maxReplyMin: teamMax } : {}),
  }

  return { ok: true, value: { day, currency: cur, sellers, team } }
}

/** Plans submitting (or updating) a seller's EOD handover report for a given day. */
export function planSubmitEodReport(
  here: Here,
  me: Person,
  input: { day?: string; seller?: string; note?: string; currency?: string },
  now = Date.now(),
): { ok: true; report: SellerEodReport; changes: Change[] } | { ok: false; stop: EodStop } {
  const day = clean(input.day) || dayKey(now)
  if (!DAY_RE.test(day)) return { ok: false, stop: 'day' }
  const owner = isOwner(me)
  const targetSeller = clean(input.seller) || me.id
  if (!owner && targetSeller !== me.id) return { ok: false, stop: 'owner' }
  if (!here.one('person', targetSeller)) return { ok: false, stop: 'gone' }

  const computed = computeSellerEod(here, targetSeller, day, input.currency)
  const id = `${day}:${targetSeller}`
  const was = here.one('eodReport', id) ?? null
  const note = clean(input.note).slice(0, 1000) || undefined
  const report: SellerEodReport = {
    id,
    day,
    seller: targetSeller,
    currency: computed.currency,
    orders: computed.orders,
    gross: computed.gross,
    returns: computed.returns,
    net: computed.net,
    byChannel: computed.byChannel,
    bySubSource: computed.bySubSource,
    chatsHandled: computed.chatsHandled,
    unansweredChats: computed.unansweredChats,
    ...(computed.medianReplyMin !== undefined ? { medianReplyMin: computed.medianReplyMin } : {}),
    ...(computed.maxReplyMin !== undefined ? { maxReplyMin: computed.maxReplyMin } : {}),
    ...(note ? { note } : {}),
    by: me.id,
    at: now,
  }
  return {
    ok: true,
    report,
    changes: [{ id: newId(), of: 'eodReport', item: id, was, now: report, by: me.id, at: now }],
  }
}

export function wrongEodReport(
  me: Person,
  was: SellerEodReport | null,
  now: SellerEodReport | null,
): 'fixed' | 'name' | 'owner' | undefined {
  if (!now) return 'fixed'
  if (!DAY_RE.test(now.day) || now.id !== `${now.day}:${now.seller}`) return 'fixed'
  const owner = isOwner(me)
  if (!owner && now.seller !== me.id) return 'owner'
  if (now.by !== me.id) return 'name'
  if (was && (was.day !== now.day || was.seller !== now.seller)) return 'fixed'
  return undefined
}
