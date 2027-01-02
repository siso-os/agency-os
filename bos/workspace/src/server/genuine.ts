// origin: siso build. Signed HMAC-SHA256 product authenticity QR verification, sticker generation reprinting,
// clone detection across distinct keyed-IP hashes, and rate-limited owner registration with staff transfer review.
// Server-only: never imported by browser code.
/// <reference path="../base/raw.d.ts" />
import { createHmac, timingSafeEqual } from 'node:crypto'
import { wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import { coverOf, monthsFor, pieceNow, today } from '../after/sold.ts'
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { newId, type Serial } from '../base/model.ts'
import { samePhone, sureOf } from '../base/phones.ts'
import { wallOf } from '../base/clock.ts'
import { safe } from '../base/html.ts'
import { GENUINE_CSS, genuineSheet, type PublicGenuine, type RegOutcome } from '../outside/genuine.ts'
import { sameCode } from '../stock/pieces.ts'
import { houseAt } from './outside.ts'
import { openSigningKey, type SigningKey, type SigningKeyKeep } from './signing-key.ts'
import type { Keep } from './sql.ts'

const DAY = 86_400_000, HOUR = 3_600_000
const DEFAULT_CLONE_AT = 20, REG_PER_IP_HOUR = 5, REG_PER_PIECE_DAY = 3, INVALID_PER_IP_HOUR = 20, MAX_LOGS = 20_000
const KEY_NAME = 'genuine/key', SCANS_KEY = 'genuine/scans', REGS_KEY = 'genuine/regs'
const RULES = "default-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
const HEADERS = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex', 'content-security-policy': RULES }

/** Normalize a piece code for signing: uppercase, no internal spaces. */
export const normPieceCode = (code: string) => code.trim().replace(/\s+/g, '').toUpperCase()

/** 132-bit base64url HMAC-SHA256 signature for `<CODE>.<gen>`. */
export function signMac(key: string, code: string, gen: number): string {
  return createHmac('sha256', key).update(`v1:${normPieceCode(code)}:${gen}`).digest('base64url').slice(0, 22)
}

/** Build a tamper-proof token `<CODE>.<gen>.<mac>`. */
export function signToken(key: string, code: string, gen: number): string {
  const clean = normPieceCode(code)
  return `${clean}.${gen}.${signMac(key, clean, gen)}`
}

export type VerifiedToken = { ok: true; code: string; gen: number } | { ok: false; why: 'format' | 'bad_sig' }
/** Constant-time token verification. Rejects any flipped character in code, generation, or signature. */
export function verifyToken(key: string, token: string): VerifiedToken {
  const m = /^([A-Za-z0-9][A-Za-z0-9._-]{0,63})\.(\d{1,6})\.([A-Za-z0-9_-]{22})$/.exec(token ?? '')
  if (!m) return { ok: false, why: 'format' }
  const code = normPieceCode(m[1]!), gen = Number(m[2]!), sig = m[3]!
  if (!Number.isSafeInteger(gen) || gen < 1) return { ok: false, why: 'format' }
  const expected = Buffer.from(signMac(key, code, gen))
  const given = Buffer.from(sig)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, why: 'bad_sig' }
  return { ok: true, code, gen }
}

/** Keyed HMAC of caller IP subnet; raw IPs are never stored. */
export function hashIp(key: string, ip: string): string {
  return createHmac('sha256', key).update(`ip:${houseAt(ip)}`).digest('base64url').slice(0, 22)
}

interface ScanEntry { pieceId?: string; gen?: number; result: 'valid' | 'bad_sig' | 'old_gen' | 'not_found'; ipHash: string; at: number }
interface RegEntry { pieceId: string; ipHash: string; result: RegOutcome; at: number }
interface Side { keep: SigningKeyKeep; box: Box; inTurn: <T>(run: () => Promise<T>) => Promise<T>; body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>; ours: (request: Request) => boolean; fonts?: string; /** Optional signing key override (for tests or env). */ key?: string }

export async function openGenuine({ keep, box, inTurn, body, ours, fonts = '', key: explicitKey }: Side) {
  const override = explicitKey ?? process.env.GENUINE_QR_KEY ?? null
  let keys: SigningKey
  if (override !== null) {
    // Explicitly configured short key fails closed (503).
    const fixed = override.length >= 32 ? override : null
    keys = { current: () => fixed, get: async () => fixed }
  } else {
    keys = await openSigningKey(keep, KEY_NAME)
  }
  const scans: ScanEntry[] = JSON.parse((await keep.secrets.get(SCANS_KEY)) ?? '[]') as ScanEntry[]
  const regs: RegEntry[] = JSON.parse((await keep.secrets.get(REGS_KEY)) ?? '[]') as RegEntry[]
  let saving: Promise<unknown> = Promise.resolve()
  const persist = () => {
    while (scans.length > MAX_LOGS) {
      const drop = scans.findIndex((s) => s.result !== 'valid')
      scans.splice(drop >= 0 ? drop : 0, 1)
    }
    while (regs.length > MAX_LOGS) regs.shift()
    if (keep.writersOpen?.() === false) return Promise.resolve()
    const next = saving.catch(() => {}).then(async () => {
      if (keep.writersOpen?.() === false) return
      await keep.secrets.put(SCANS_KEY, JSON.stringify(scans))
      await keep.secrets.put(REGS_KEY, JSON.stringify(regs))
    })
    saving = next
    return next
  }
  const logBadScan = async (entry: ScanEntry) => {
    const recent = scans.filter((s) => s.result !== 'valid' && s.ipHash === entry.ipHash && entry.at - s.at < HOUR).length
    if (recent >= INVALID_PER_IP_HOUR) return
    scans.push(entry)
    await persist()
  }

  const findPieceByCode = (code: string): Serial | undefined => {
    const target = sameCode(code)
    const hits = box.all('piece').filter((one) => sameCode(one.code) === target)
    return hits.length === 1 ? hits[0] : undefined
  }
  const genOf = (piece: Serial) => piece.genuine?.gen ?? 1
  const cloneAt = () => box.one('house', 'house')?.care?.cloneAt ?? DEFAULT_CLONE_AT

  const statsFor = (piece: Serial) => {
    const curGen = genOf(piece)
    let valid = 0, invalid = 0
    const ips = new Set<string>()
    for (const s of scans) {
      if (s.pieceId !== piece.id) continue
      if (s.result === 'valid' && s.gen === curGen) { valid += 1; ips.add(s.ipHash) }
      else if (s.result !== 'valid') invalid += 1
    }
    const distinctPlaces = ips.size
    return { valid, invalid, distinctPlaces, cloneWarning: distinctPlaces >= cloneAt() }
  }

  /** Strictly allowlisted public view of one verified piece (no customer name/phone, no price, no cost/supplier/invoice). */
  const buildPublicView = (piece: Serial): PublicGenuine => {
    const nowDay = today(box), at = pieceNow(box, piece.id), row = box.one('row', piece.row), batch = box.one('batch', piece.batch)
    const cover = coverOf(box, { piece: piece.id }, nowDay)
    const months = piece.own?.months ?? monthsFor(row)
    const endDate = cover.until
    const inWarranty = !!endDate && endDate >= nowDay
    const daysLeft = endDate ? Math.round((wallOf(endDate) - wallOf(nowDay)) / DAY) : undefined
    const status: PublicGenuine['status'] = !at ? 'active' : at.here ? 'in_stock' : 'active'
    const st = statsFor(piece)
    return {
      state: 'valid',
      pieceCode: piece.code,
      productName: row ? rowName(box, row.id) : piece.code,
      ...(batch?.code ? { lotCode: batch.code } : {}),
      ...(cover.from ? { soldDate: cover.from } : {}),
      ...(months !== undefined ? { warrantyMonths: months } : {}),
      ...(endDate ? { endDate, inWarranty, ...(daysLeft !== undefined ? { daysLeft } : {}) } : {}),
      status,
      hasOwner: !!piece.genuine?.owner,
      scanCount: st.valid,
      distinctPlaces: st.distinctPlaces,
      cloneWarning: st.cloneWarning,
    }
  }

  const draw = (token: string, view: PublicGenuine, method: string, reg?: RegOutcome) => {
    const house = box.one('house', 'house')!
    const { title, html, status } = genuineSheet({ house, token }, view, reg)
    const text = `<!doctype html><html lang="${house.lang}" ${wornTag(house.look, house.letters, house)}${house.mode === 'system' ? '' : ` data-mode="${safe(house.mode)}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${safe(title)}</title><style>${fonts}${tokens}${looks}${GENUINE_CSS}body{margin:0}</style></head><body>${html}</body></html>`
    return new Response(method === 'HEAD' ? null : text, { status, headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8' } })
  }

  const findCustomerByPhone = (sure: string): string | undefined => {
    for (const row of box.all('row')) {
      if (row.bin) continue
      const table = box.one('table', row.table); if (!table || table.sell) continue
      for (const field of table.fields) {
        if (field.type !== 'phone') continue
        const val = row.values[field.id]
        if (typeof val === 'string' && val.trim() && samePhone(sureOf(box, val) ?? val, sure)) return row.id
      }
    }
  }

  return {
    async tokenFor(pieceId: string): Promise<{ token: string; gen: number; stats: ReturnType<typeof statsFor> } | null> {
      const signingKey = await keys.get()
      if (!signingKey) return null
      const piece = box.one('piece', pieceId); if (!piece) return null
      const gen = genOf(piece)
      return { token: signToken(signingKey, piece.code, gen), gen, stats: statsFor(piece) }
    },
    async reprint(pieceId: string): Promise<{ token: string; gen: number } | null> {
      const signingKey = await keys.get()
      if (!signingKey) return null
      const piece = box.one('piece', pieceId); if (!piece) return null
      const nextGen = genOf(piece) + 1
      box.quietly(() => { box.patch('piece', pieceId, { genuine: { ...(piece.genuine ?? { gen: 1 }), gen: nextGen } }) })
      return { token: signToken(signingKey, piece.code, nextGen), gen: nextGen }
    },
    decideTransfer(pieceId: string, requestId: string, yes: boolean, by: string): 'gone' | 'closed' | 'ok' {
      const piece = box.one('piece', pieceId), pending = piece?.genuine?.pending
      const req = pending?.find((one) => one.id === requestId)
      if (!piece || !req) return 'gone'
      if (req.state !== 'pending') return 'closed'
      const now = Date.now()
      const nextPending = pending!.map((one) => {
        if (one.id === requestId) return { ...one, state: yes ? 'approved' as const : 'rejected' as const, by, doneAt: now }
        if (yes && one.state === 'pending') return { ...one, state: 'rejected' as const, by, doneAt: now }
        return one
      })
      const sure = sureOf(box, req.phone)
      const matchedRow = sure ? findCustomerByPhone(sure) : undefined
      const nextOwner = yes ? { phone: req.phone, ...(req.name ? { name: req.name } : {}), ...(matchedRow ? { row: matchedRow } : {}), at: now } : piece.genuine!.owner
      box.quietly(() => { box.patch('piece', pieceId, { genuine: { ...piece.genuine!, ...(nextOwner ? { owner: nextOwner } : {}), pending: nextPending } }) })
      return 'ok'
    },
    async handle(request: Request, path: string, address: string): Promise<Response> {
      const { method } = request
      if (!['GET', 'HEAD', 'POST'].includes(method)) return new Response(null, { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD, POST' } })
      const house = box.one('house', 'house'); if (!house) return new Response(null, { status: 404, headers: HEADERS })
      let parts: string[]; try { parts = path.split('/').filter(Boolean).map(decodeURIComponent) } catch { parts = [] }
      const [token = '', sub = ''] = parts
      if (!token || parts.length > 2 || (sub && sub !== 'register')) return draw(token, { state: 'not_found' }, method)
      const signingKey = await keys.get()
      if (!signingKey) return draw(token, { state: 'offline' }, method)
      if (method === 'POST' && !ours(request)) return new Response(null, { status: 403, headers: HEADERS })

      const ipHash = hashIp(signingKey, address), now = Date.now()
      const verified = verifyToken(signingKey, token)
      if (!verified.ok) {
        await logBadScan({ result: 'bad_sig', ipHash, at: now })
        return draw(token, { state: 'bad_sig' }, method)
      }
      const piece = findPieceByCode(verified.code)
      if (!piece) {
        await logBadScan({ result: 'not_found', ipHash, at: now })
        return draw(token, { state: 'not_found' }, method)
      }
      const curGen = genOf(piece)
      if (verified.gen !== curGen) {
        await logBadScan({ pieceId: piece.id, gen: verified.gen, result: 'old_gen', ipHash, at: now })
        return draw(token, { state: 'old_gen' }, method)
      }

      if (method !== 'POST') {
        // HEAD is a program looking, not somebody with the thing in their hand: it counts as no scan.
        if (method !== 'HEAD') scans.push({ pieceId: piece.id, gen: curGen, result: 'valid', ipHash, at: now }); await persist()
        return draw(token, buildPublicView(piece), method)
      }

      // POST /v/<token>/register — rate limits commit EVERY attempt including bad_phone!
      if (sub !== 'register') return new Response(null, { status: 405, headers: { ...HEADERS, allow: 'GET, HEAD' } })
      const bytes = await body(request, 8 * 1024); if (bytes === null) return new Response(null, { status: 413, headers: HEADERS })
      const form = new URLSearchParams(new TextDecoder().decode(bytes))
      const rawPhone = (form.get('phone') ?? '').trim().slice(0, 32), rawName = (form.get('name') ?? '').trim().slice(0, 100)

      return inTurn(async () => {
        await box.settled()
        const ipCount = regs.filter((r) => r.ipHash === ipHash && now - r.at < HOUR).length
        const pieceCount = regs.filter((r) => r.pieceId === piece.id && now - r.at < DAY).length
        if (ipCount >= REG_PER_IP_HOUR || pieceCount >= REG_PER_PIECE_DAY) {
          regs.push({ pieceId: piece.id, ipHash, result: 'rate_limited', at: now }); await persist()
          return draw(token, buildPublicView(box.one('piece', piece.id)!), method, 'rate_limited')
        }
        const sure = sureOf(box, rawPhone)
        if (!sure) {
          regs.push({ pieceId: piece.id, ipHash, result: 'bad_phone', at: now }); await persist()
          return draw(token, buildPublicView(box.one('piece', piece.id)!), method, 'bad_phone')
        }
        const live = box.one('piece', piece.id)!
        const existing = live.genuine?.owner
        let outcome: RegOutcome
        if (!existing) {
          const matchedRow = findCustomerByPhone(sure)
          box.quietly(() => {
            box.patch('piece', live.id, {
              genuine: { ...(live.genuine ?? { gen: curGen }), gen: curGen, owner: { phone: rawPhone, ...(rawName ? { name: rawName } : {}), ...(matchedRow ? { row: matchedRow } : {}), at: now } },
            })
          })
          await box.settled()
          outcome = 'accepted'
        } else if (samePhone(sureOf(box, existing.phone) ?? existing.phone, sure)) {
          outcome = 'already_owner'
        } else {
          const pending = live.genuine?.pending ?? []
          box.quietly(() => {
            box.patch('piece', live.id, {
              genuine: { ...live.genuine!, pending: [...pending, { id: newId(), phone: rawPhone, ...(rawName ? { name: rawName } : {}), at: now, state: 'pending' as const }] },
            })
          })
          await box.settled()
          outcome = 'pending_review'
        }
        regs.push({ pieceId: live.id, ipHash, result: outcome, at: now }); await persist()
        return draw(token, buildPublicView(box.one('piece', live.id)!), method, outcome)
      })
    },
  }
}
export type GenuineDoor = Awaited<ReturnType<typeof openGenuine>>
