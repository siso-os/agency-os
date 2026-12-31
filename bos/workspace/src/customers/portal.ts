// origin: siso build. Customer self-service portal (/k) by one-time link: orders, open balance, warranties, and points.
// Privacy first: every token/session is hashed at rest (SHA-256) and strictly pinned to ONE customer row. Another customer's link never reveals a single byte of theirs.
/// <reference path="../base/raw.d.ts" />
import { createHash, randomBytes } from 'node:crypto'
import { wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import { coverOf, handedOn, inCover, today as afterToday } from '../after/sold.ts'
import { defaultShipping, endExchangeHolds, exchangeOptions, previewReturnMoney, RETURN_REASONS, returnableLines, returnWindow, submitReturnRequest, type ReturnReason } from '../after/returns.ts'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import { newId } from '../base/model.ts'
import { debtors } from '../debts/owed.ts'
import { safe } from '../docs/html.ts'
import { dayKey } from '../fields/values.ts'
import { tillOf } from '../order-rules/pay.ts'
import { CUSTOMER_PORTAL_CSS, customerPortalDoorSheet, customerPortalLockedSheet, customerPortalSheet, returnPreviewSheet, type CustomerPortalClaim, type CustomerPortalOrder, type CustomerPortalReturn, type CustomerPortalView, type CustomerPortalWarranty } from '../outside/customer-page.ts'
import { sniff } from '../server/bytes.ts'
import { houseAt } from '../server/outside.ts'
import type { Keep } from '../server/sql.ts'
import { pagesOf } from './join.ts'
import { planOf, pointsOf } from './points.ts'

const STORE_KEY = 'customer-portal/door'
const COOKIE_NAME = 'cp_sess'
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const LINK_TTL_MS = 3 * DAY_MS
const SESSION_TTL_MS = 30 * DAY_MS
const MAX_ENTRIES = 5_000
const DEFAULT_PER_IP_HOUR = 60

const RULES = "default-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
const HEADERS = {
  'cache-control': 'no-store',
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex',
  'content-security-policy': RULES,
}

const sha256b64 = (raw: string): string => createHash('sha256').update(raw).digest('base64url')
const randomToken = (): string => randomBytes(32).toString('base64url')

function cookieOf(request: Request, name: string): string | null {
  const raw = request.headers.get('cookie') ?? ''
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim())
  }
  return null
}

/** Strictly allowlisted view for ONE customer row (`rowId`). Never reads or returns any other customer's records. */
export function customerPortalView(here: Pick<World, 'all' | 'one'>, rowId: string, now = Date.now()): CustomerPortalView | null {
  const row = here.one('row', rowId)
  const house = here.one('house', 'house')
  if (!row || row.bin || !house) return null

  const pages = pagesOf(here as unknown as Box, rowId)
  const todayStr = afterToday(here as unknown as World, now)
  const till = tillOf(here)

  // 1. Orders belonging strictly to this customer's row(s)
  const ownOrders = here.all('order')
    .filter((one) => !!one.row && pages.has(one.row) && one.state !== 'draft')
    .sort((a, z) => z.at - a.at)
  const ownOrderIds = new Set(ownOrders.map((one) => one.id))

  const returnsEnabled = Boolean(house.returns?.days && house.returns.days > 0)
  const returnWindowDays = returnsEnabled ? house.returns!.days! : 0

  const orders: CustomerPortalOrder[] = ownOrders.map((ord) => {
    const pot = till.order(ord)
    const win = returnsEnabled ? returnWindow(here, ord, now) : { open: false, days: 0 }
    const retLines = returnsEnabled && win.open ? new Map(returnableLines(here, ord).map((e) => [e.line.id, e.available])) : undefined
    const anyReturnable = Boolean(retLines && [...retLines.values()].some((n) => n > 0))
    return {
      ...(returnsEnabled ? { id: ord.id } : {}),
      number: ord.number,
      on: dayKey(ord.at),
      state: ord.state,
      total: pot.worth,
      paid: pot.paid,
      owes: pot.owes,
      currency: ord.currency,
      ...(returnsEnabled ? { returnable: anyReturnable, ...(win.until ? { returnUntil: win.until } : {}) } : {}),
      items: ord.lines.map((line) => ({
        ...(returnsEnabled ? { id: line.id, returnable: retLines?.get(line.id) ?? 0 } : {}),
        name: line.words,
        count: line.count,
        price: line.price,
      })),
    }
  })

  // 2. Open balance derived from debts/owed.ts (orders, invoices, AND counted openingDebt rows)
  const ownDebtor = debtors(here, todayStr).find((d) => d.row?.id === rowId && d.currency === house.currency)
    ?? debtors(here, todayStr).find((d) => d.row?.id === rowId)
  const debt = ownDebtor
    ? {
        currency: ownDebtor.currency,
        total: ownDebtor.owes,
        overdue: ownDebtor.over,
        coming: ownDebtor.coming,
        items: ownDebtor.pieces.map((p) => ({
          number: p.number,
          of: p.of,
          on: p.on,
          ...(p.due ? { due: p.due } : {}),
          owes: p.owes,
          late: p.late,
        })),
      }
    : { currency: house.currency, total: 0, overdue: 0, coming: 0, items: [] }

  // 3. Warranties (derived from this customer's handed-over orders & pieces via after/sold.ts)
  const warranties: CustomerPortalWarranty[] = []
  const seenWarranty = new Set<string>()
  for (const ord of ownOrders) {
    if (ord.state !== 'over') continue
    const boughtOn = handedOn(here as unknown as World, ord)
    if (!boughtOn) continue
    for (const line of ord.lines) {
      if (line.pieces?.length) {
        for (const pieceId of line.pieces) {
          const piece = here.one('piece', pieceId)
          const cover = coverOf(here as unknown as World, { piece: pieceId, order: ord.id, line: line.id, good: line.stock }, todayStr)
          if (!cover.until) continue
          const key = `p:${pieceId}`
          if (seenWarranty.has(key)) continue
          seenWarranty.add(key)
          warranties.push({
            item: line.words,
            ...(piece?.code ? { code: piece.code } : {}),
            boughtOn: cover.from ?? boughtOn,
            until: cover.until,
            inWarranty: cover.until >= todayStr,
          })
        }
      } else if (line.stock) {
        const cover = coverOf(here as unknown as World, { order: ord.id, line: line.id, good: line.stock }, todayStr)
        if (!cover.until) continue
        const key = `l:${ord.id}:${line.id}`
        if (seenWarranty.has(key)) continue
        seenWarranty.add(key)
        warranties.push({
          item: line.words,
          boughtOn: cover.from ?? boughtOn,
          until: cover.until,
          inWarranty: cover.until >= todayStr,
        })
      }
    }
  }

  // 4. Warranty claims belonging strictly to this customer
  const claims: CustomerPortalClaim[] = here.all('claim')
    .filter((c) => (!!c.row && pages.has(c.row)) || (!!c.order && ownOrderIds.has(c.order)))
    .sort((a, z) => z.at - a.at)
    .map((c) => ({
      number: c.number,
      item: c.what,
      state: c.state,
      underWarranty: inCover(c),
      ...(c.cover.until ? { until: c.cover.until } : {}),
    }))

  // 5. Loyalty points (derived via customers/points.ts)
  const plan = planOf(here)
  const points = plan
    ? (() => {
        const p = pointsOf(here, rowId, plan, now)
        return {
          balance: p.has,
          ...(p.ends ? { ends: { points: p.ends.points, on: dayKey(p.ends.at) } } : {}),
          history: p.lines.slice(0, 30).map((l) => ({
            on: dayKey(l.at),
            why: l.why,
            points: l.points,
            ref: l.number,
          })),
        }
      })()
    : null

  // 6. Membership tier (derived via tierPlan + memberTier for this row only)
  const tierPlan = here.one('tierPlan', 'tiers')
  const memberTier = here.one('memberTier', rowId)
  const tier = tierPlan && memberTier
    ? (() => {
        const idx = tierPlan.levels.findIndex((lv) => lv.id === memberTier.level)
        const cur = idx >= 0 ? tierPlan.levels[idx]! : tierPlan.levels[0]
        const next = idx >= 0 && idx + 1 < tierPlan.levels.length ? tierPlan.levels[idx + 1] : undefined
        return cur
          ? {
              name: cur.name,
              spend: memberTier.spend,
              currency: tierPlan.currency,
              ...(next ? { next: { name: next.name, remaining: Math.max(0, next.min - memberTier.spend) } } : {}),
            }
          : null
      })()
    : null

  // 7. Single-use coupons locked strictly to this customer's row
  const coupons = here.all('coupon')
    .filter((cp) => !!cp.row && pages.has(cp.row))
    .sort((a, z) => z.at - a.at)
    .map((cp) => ({
      code: cp.code,
      name: cp.name,
      ...(cp.until ? { until: cp.until } : {}),
      state: cp.state,
    }))

  // 8. Customer's own return & exchange requests + in-stock exchange options (only when enabled)
  const ownReturns: CustomerPortalReturn[] = here.all('returnRequest')
    .filter((r) => pages.has(r.row) || ownOrderIds.has(r.order))
    .sort((a, z) => z.at - a.at)
    .map((r) => {
      const ord = here.one('order', r.order)
      const exOrd = r.settled?.exchangeOrderId ? here.one('order', r.settled.exchangeOrderId) : undefined
      const liveMoney = ord && (r.state === 'asked' || r.state === 'approved')
        ? previewReturnMoney(here, ord, r.lines, { reason: r.reason, exchange: r.exchange, shippingPayer: r.shippingPayer, shippingFee: r.shippingFee }, now) ?? undefined
        : undefined
      return {
        id: r.id,
        number: r.number,
        orderNumber: ord?.number ?? '',
        kind: r.kind,
        state: r.state,
        reason: r.reason,
        words: r.words,
        photoCount: r.photos?.length ?? 0,
        lines: r.lines.map((l) => ({ line: l.line, words: l.words, count: l.count, price: l.price })),
        ...(r.exchange ? { exchange: r.exchange } : {}),
        ...(r.hold ? { holdUntil: dayKey(r.hold.until), holdActive: !r.hold.ended && r.hold.until > now } : {}),
        shippingPayer: r.shippingPayer,
        shippingFee: r.shippingFee,
        ...(r.refuseWhy ? { refuseWhy: r.refuseWhy } : {}),
        ...(r.inspection ? { inspection: r.inspection.items.map((i) => ({ line: i.line, count: i.count, condition: i.condition })) } : {}),
        ...(r.settled ? { settled: { refundCents: r.settled.refundCents, debtReduced: r.settled.debtReduced, ...(exOrd ? { exchangeOrderNumber: exOrd.number } : {}) } } : {}),
        ...(liveMoney ? { money: liveMoney } : {}),
        steps: r.steps.map((s) => ({ to: s.to, on: dayKey(s.at), ...(s.why ? { why: s.why } : {}) })),
      }
    })

  return {
    shopName: house.name,
    customerName: rowName(here as unknown as Box, rowId) || '',
    currency: house.currency,
    orders,
    debt,
    warranties,
    claims,
    points,
    tier,
    coupons,
    ...(returnsEnabled ? { returnsEnabled: true, returnWindowDays, exchangeOptions: exchangeOptions(here, rowId, now) } : {}),
    ...(returnsEnabled || ownReturns.length ? { returns: ownReturns } : {}),
  }
}

interface StoredLink { row: string; by: string; until: number }
interface StoredSession { row: string; at: number; until: number }
interface StoredDoor { links: [string, StoredLink][]; sessions: [string, StoredSession][] }

const MAX_RETURN_PHOTOS = 5
const MAX_RETURN_PHOTO_BYTES = 500_000
const MAX_RETURN_BODY_BYTES = 3_500_000
const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export async function openCustomerPortal({ keep, box, inTurn, body, ours, fonts = '', limitPerHour }: {
  keep: Pick<Keep, 'secrets' | 'putFile'>
  box: Box
  inTurn?: <T>(run: () => Promise<T>) => Promise<T>
  body?: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>
  ours: (request: Request) => boolean
  fonts?: string
  limitPerHour?: number
}) {
  const held = JSON.parse((await keep.secrets.get(STORE_KEY)) ?? '{"links":[],"sessions":[]}') as StoredDoor
  const links = new Map<string, StoredLink>(held.links)
  const sessions = new Map<string, StoredSession>(held.sessions)
  let saving: Promise<unknown> = Promise.resolve()

  const sweep = <T extends { until: number }>(map: Map<string, T>, now: number) => {
    for (const [k, v] of map) if (v.until <= now) map.delete(k)
    for (const k of map.keys()) {
      if (map.size <= MAX_ENTRIES) break
      map.delete(k)
    }
  }
  const save = (now = Date.now()) => {
    sweep(links, now)
    sweep(sessions, now)
    const next = saving.catch(() => {}).then(() => keep.secrets.put(STORE_KEY, JSON.stringify({ links: [...links], sessions: [...sessions] })))
    saving = next
    return next
  }

  const hits = new Map<string, number[]>()
  const overLimit = (ip: string, now: number): boolean => {
    const cap = limitPerHour ?? DEFAULT_PER_IP_HOUR
    const subnet = houseAt(ip) || 'local'
    const list = (hits.get(subnet) ?? []).filter((t) => now - t < HOUR_MS)
    list.push(now)
    hits.set(subnet, list)
    return list.length > cap
  }

  const renderHtml = (title: string, htmlBody: string, status: number, extra: Record<string, string> = {}): Response => {
    const house = box.one('house', 'house')!
    const html = `<!doctype html><html lang="${house.lang}" ${wornTag(house.look, house.letters, house)}${house.mode === 'system' ? '' : ` data-mode="${safe(house.mode)}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><link rel="icon" href="data:,"><title>${safe(title)}</title><style>${fonts}${tokens}${looks}${CUSTOMER_PORTAL_CSS}</style></head><body>${htmlBody}</body></html>`
    return new Response(html, { status, headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8', ...extra } })
  }

  const jsonRes = (data: unknown, status: number, extra: Record<string, string> = {}): Response =>
    new Response(JSON.stringify(data), { status, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8', ...extra } })

  return {
    /** Issue a single-use random link for one customer row. Only its SHA-256 hash is persisted. */
    async issueLink(rowId: string, by: string, now = Date.now()): Promise<{ token: string; path: string; until: number }> {
      const token = randomToken()
      const until = now + LINK_TTL_MS
      links.set(sha256b64(token), { row: rowId, by, until })
      await save(now)
      return { token, path: `/k/in/${encodeURIComponent(token)}`, until }
    },
    /** Revoke all pending one-time links and all active sessions for one customer row. */
    async shut(rowId: string): Promise<void> {
      let changed = false
      for (const [k, v] of links) if (v.row === rowId) { links.delete(k); changed = true }
      for (const [k, v] of sessions) if (v.row === rowId) { sessions.delete(k); changed = true }
      if (changed) await save()
    },
    async handle(request: Request, rawPath: string, from: string): Promise<Response> {
      if (!['GET', 'HEAD', 'POST'].includes(request.method)) {
        return new Response(null, { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD, POST' } })
      }
      const now = Date.now()
      const url = new URL(request.url)
      const wantsJson = url.searchParams.get('format') === 'json' || (request.headers.get('accept') ?? '').includes('application/json')
      if (overLimit(from, now)) {
        return wantsJson ? jsonRes({ error: 'too_many_requests' }, 429) : new Response('Too many requests', { status: 429, headers: { ...HEADERS, 'retry-after': '60' } })
      }
      const house = box.one('house', 'house')
      if (!house) return new Response(null, { status: 404, headers: HEADERS })

      const parts = rawPath.split('/').filter(Boolean)
      const secureCookie = url.protocol === 'https:' ? '; Secure' : ''

      // POST /k/out: sign out & revoke current session cookie
      if (request.method === 'POST' && parts[0] === 'out') {
        if (!ours(request)) return jsonRes({ error: 'forbidden' }, 403)
        const rawCookie = cookieOf(request, COOKIE_NAME)
        if (rawCookie && sessions.delete(sha256b64(rawCookie))) await save(now)
        const clear = `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/k; Max-Age=0${secureCookie}`
        return wantsJson
          ? jsonRes({ ok: true }, 200, { 'set-cookie': clear })
          : new Response(null, { status: 303, headers: { ...HEADERS, location: '/k', 'set-cookie': clear } })
      }

      // POST /k/returns/preview and POST /k/returns (customer self-service return/exchange from /k)
      if (request.method === 'POST' && parts[0] === 'returns' && (parts.length === 1 || (parts.length === 2 && parts[1] === 'preview'))) {
        if (!ours(request)) return jsonRes({ error: 'forbidden' }, 403)
        const rawCookie = cookieOf(request, COOKIE_NAME)
        const sess = rawCookie ? sessions.get(sha256b64(rawCookie)) : undefined
        if (!sess || sess.until <= now) return jsonRes({ error: 'unauthorized' }, 401)
        const custRow = box.one('row', sess.row)
        if (!custRow || custRow.bin) return jsonRes({ error: 'unauthorized' }, 401)

        const isPreview = parts[1] === 'preview'
        const ctype = request.headers.get('content-type') ?? ''
        const readBytes = async (max: number) => (body ? body(request, max) : new Uint8Array(await request.arrayBuffer()) as Uint8Array<ArrayBuffer>)
        let orderId = ''
        let kind: 'return' | 'exchange' = 'return'
        let reason: ReturnReason = 'other'
        let words = ''
        let linePicks: { line: string; count: number }[] = []
        let exchangePick: { row: string; count: number } | undefined
        const uploadedPhotos: { id: string; bytes: Uint8Array<ArrayBuffer>; type: string }[] = []

        if (ctype.startsWith('application/json')) {
          const raw = await readBytes(100_000)
          if (!raw) return jsonRes({ error: 'too_large' }, 413)
          let parsed: Record<string, unknown>
          try { parsed = JSON.parse(new TextDecoder().decode(raw)) as Record<string, unknown> } catch { return jsonRes({ error: 'bad_json' }, 400) }
          orderId = typeof parsed.order === 'string' ? parsed.order : ''
          kind = parsed.kind === 'exchange' ? 'exchange' : 'return'
          reason = typeof parsed.reason === 'string' && RETURN_REASONS.includes(parsed.reason as ReturnReason) ? (parsed.reason as ReturnReason) : 'other'
          words = typeof parsed.words === 'string' ? parsed.words : ''
          if (Array.isArray(parsed.lines)) {
            linePicks = parsed.lines.flatMap((x) => (x && typeof x === 'object' && typeof (x as { line?: unknown }).line === 'string' && typeof (x as { count?: unknown }).count === 'number'
              ? [{ line: (x as { line: string }).line, count: (x as { count: number }).count }]
              : []))
          }
          if (parsed.exchange && typeof parsed.exchange === 'object') {
            const ex = parsed.exchange as { row?: unknown; count?: unknown }
            if (typeof ex.row === 'string' && ex.row.trim()) exchangePick = { row: ex.row.trim(), count: typeof ex.count === 'number' ? ex.count : 1 }
          }
        } else if (ctype.startsWith('multipart/form-data') || ctype.startsWith('application/x-www-form-urlencoded')) {
          const raw = await readBytes(MAX_RETURN_BODY_BYTES)
          if (!raw) return jsonRes({ error: 'too_large' }, 413)
          const form = await new Response(raw, { headers: { 'content-type': ctype } }).formData().catch(() => null)
          if (!form) return jsonRes({ error: 'invalid_form' }, 400)
          orderId = String(form.get('order') ?? '')
          kind = form.get('kind') === 'exchange' ? 'exchange' : 'return'
          const rRaw = String(form.get('reason') ?? 'other')
          reason = RETURN_REASONS.includes(rRaw as ReturnReason) ? (rRaw as ReturnReason) : 'other'
          words = String(form.get('words') ?? '')
          const pickedIds = form.getAll('line').filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          linePicks = pickedIds.map((lid) => ({ line: lid, count: Math.trunc(Number(form.get(`qty-${lid}`) ?? 1)) || 1 }))
          const exRow = String(form.get('exchangeRow') ?? '').trim()
          if (exRow) exchangePick = { row: exRow, count: Math.max(1, Math.trunc(Number(form.get('exchangeCount') ?? 1)) || 1) }

          if (!isPreview) {
            for (const entry of form.getAll('photos')) {
              if (typeof entry === 'string' || entry.size === 0) continue
              if (uploadedPhotos.length >= MAX_RETURN_PHOTOS) return jsonRes({ error: 'too_many_photos' }, 400)
              if (entry.size > MAX_RETURN_PHOTO_BYTES) return jsonRes({ error: 'photo_too_large' }, 413)
              const buf = new Uint8Array(await entry.arrayBuffer()) as Uint8Array<ArrayBuffer>
              if (buf.byteLength > MAX_RETURN_PHOTO_BYTES) return jsonRes({ error: 'photo_too_large' }, 413)
              const realType = sniff(buf)
              if (!realType || !ALLOWED_PHOTO_TYPES.has(realType)) return jsonRes({ error: 'unsupported_image' }, 415)
              if (entry.type && entry.type.toLowerCase() !== 'application/octet-stream' && entry.type.toLowerCase() !== realType) {
                return jsonRes({ error: 'image_type_mismatch' }, 415)
              }
              uploadedPhotos.push({ id: `rt-${newId()}`, bytes: buf, type: realType })
            }
          }
        } else {
          return jsonRes({ error: 'unsupported_media_type' }, 415)
        }

        // Strict row ownership check: customer can NEVER preview or submit on another customer's order!
        const ownPages = pagesOf(box, sess.row)
        const order = box.one('order', orderId)
        if (!order || !order.row || !ownPages.has(order.row)) return jsonRes({ error: 'not_found' }, 404)

        const win = returnWindow(box, order, now)
        if (!win.open) return jsonRes({ error: win.why ?? 'off' }, win.why === 'off' ? 403 : 409)

        if (isPreview) {
          endExchangeHolds(box, now)
          const eligible = new Map(returnableLines(box, order).map((e) => [e.line.id, e]))
          const picked = linePicks.filter((l) => { const e = eligible.get(l.line); return e && Number.isSafeInteger(l.count) && l.count >= 1 && l.count <= e.available })
          if (!picked.length || picked.length !== linePicks.length) return jsonRes({ error: 'bad_lines' }, 422)
          let exChoice: { row: string; name: string; count: number; price: number; currency: string } | undefined
          if (kind === 'exchange') {
            const opt = exchangePick ? exchangeOptions(box, sess.row, now).find((o) => o.row === exchangePick!.row) : undefined
            if (!opt || !exchangePick || opt.available < exchangePick.count) return jsonRes({ error: 'out_of_stock' }, 409)
            exChoice = { row: opt.row, name: opt.name, count: exchangePick.count, price: opt.price, currency: opt.currency }
          }
          const ship = defaultShipping(house, reason)
          const money = previewReturnMoney(box, order, picked, { reason, exchange: exChoice, shippingPayer: ship.payer, shippingFee: ship.fee }, now)
          if (!money) return jsonRes({ error: 'bad_lines' }, 422)
          if (wantsJson) return jsonRes({ ok: true, money, exchange: exChoice ?? null }, 200)
          const portalOrder = customerPortalView(box, sess.row, now)?.orders.find((o) => o.id === order.id)
          if (!portalOrder) return jsonRes({ error: 'not_found' }, 404)
          const draftLines = picked.map((l) => ({ ...l, words: eligible.get(l.line)!.line.words }))
          const sheet = returnPreviewSheet(house, portalOrder, money, { kind, lines: draftLines, reason, words, exchange: exChoice })
          return renderHtml(sheet.title, sheet.html, 200)
        }

        // Submit return/exchange request
        const runSubmit = async () => {
          const photoIds: string[] = []
          for (const ph of uploadedPhotos) {
            await keep.putFile(ph.id, { bytes: ph.bytes, type: ph.type, by: 'customer' })
            photoIds.push(ph.id)
          }
          const result = submitReturnRequest(box, {
            row: sess.row,
            order: order.id,
            kind,
            lines: linePicks,
            reason,
            words,
            ...(photoIds.length ? { photos: photoIds } : {}),
            ...(kind === 'exchange' && exchangePick ? { exchange: exchangePick } : {}),
          }, Date.now())
          if (result.ok) await box.settled()
          return result
        }
        const submitted = inTurn ? await inTurn(runSubmit) : await runSubmit()
        if (!submitted.ok) {
          const status = submitted.why === 'off' || submitted.why === 'expired' || submitted.why === 'not_delivered' ? 403
            : submitted.why === 'not_found' ? 404
            : submitted.why === 'bad_lines' || submitted.why === 'bad_reason' ? 422
            : 409
          return jsonRes({ error: submitted.why }, status)
        }
        if (wantsJson) return jsonRes({ ok: true, request: submitted.request, money: submitted.money }, 201)
        return new Response(null, { status: 303, headers: { ...HEADERS, location: '/k' } })
      }

      // /k/in/<one-time-token>. Whoever only looks (a chat app that draws a preview, a mail scanner, HEAD) uses nothing up: they get a page with one
      // button. Pressing it, a POST from that page, consumes the token ONCE and issues an HttpOnly session cookie pinned to ONE row.
      if (parts[0] === 'in' && parts.length === 2) {
        const rawToken = decodeURIComponent(parts[1]!)
        const key = sha256b64(rawToken)
        const pending = links.get(key)
        if (!pending || pending.until <= now) {
          if (pending) { links.delete(key); await save(now) }
          if (wantsJson) return jsonRes({ error: 'not_found' }, 404)
          const locked = customerPortalLockedSheet(house, 404)
          return renderHtml(locked.title, locked.html, 404)
        }
        if (request.method !== 'POST') {
          if (wantsJson) return jsonRes({ ok: true, press: true }, 200)
          const door = customerPortalDoorSheet(house, rawToken)
          return renderHtml(door.title, door.html, 200)
        }
        if (!ours(request)) return jsonRes({ error: 'forbidden' }, 403)
        // Consume immediately (one-time use!) BEFORE issuing session
        links.delete(key)
        const row = box.one('row', pending.row)
        if (!row || row.bin) {
          await save(now)
          if (wantsJson) return jsonRes({ error: 'not_found' }, 404)
          const locked = customerPortalLockedSheet(house, 404)
          return renderHtml(locked.title, locked.html, 404)
        }
        const sessToken = randomToken()
        sessions.set(sha256b64(sessToken), { row: pending.row, at: now, until: now + SESSION_TTL_MS })
        await save(now)
        const cookie = `${COOKIE_NAME}=${encodeURIComponent(sessToken)}; HttpOnly; SameSite=Lax; Path=/k; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secureCookie}`
        if (wantsJson) {
          const view = customerPortalView(box, pending.row, now)
          if (!view) return jsonRes({ error: 'not_found' }, 404)
          return jsonRes({ ok: true, view }, 200, { 'set-cookie': cookie })
        }
        return new Response(null, { status: 303, headers: { ...HEADERS, location: '/k', 'set-cookie': cookie } })
      }

      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD' } })
      }

      // GET /k (with HttpOnly session cookie): strictly pinned to session.row; ignores all query params
      if (parts.length === 0) {
        const rawCookie = cookieOf(request, COOKIE_NAME)
        const sess = rawCookie ? sessions.get(sha256b64(rawCookie)) : undefined
        if (!sess || sess.until <= now) {
          if (wantsJson) return jsonRes({ error: 'unauthorized' }, 401)
          const locked = customerPortalLockedSheet(house, 401)
          return renderHtml(locked.title, locked.html, 401)
        }
        const view = customerPortalView(box, sess.row, now)
        if (!view) {
          if (wantsJson) return jsonRes({ error: 'unauthorized' }, 401)
          const locked = customerPortalLockedSheet(house, 401)
          return renderHtml(locked.title, locked.html, 401)
        }
        if (wantsJson) return jsonRes(view, 200)
        const sheet = customerPortalSheet(house, view)
        return renderHtml(sheet.title, sheet.html, 200)
      }

      if (wantsJson) return jsonRes({ error: 'not_found' }, 404)
      const locked = customerPortalLockedSheet(house, 404)
      return renderHtml(locked.title, locked.html, 404)
    },
  }
}
