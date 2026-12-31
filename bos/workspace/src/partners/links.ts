// origin: siso build. Partner links stats, spoken codes, shelf material (sorted by moment, with end date & disclosure), and outside course wrapper.
import type { KitPiece, Order, Route } from '../base/model.ts'
import { tapsIn } from '../came/route.ts'
import { dayKey } from '../fields/values.ts'
import { partnerCredit } from '../trade/sent.ts'
import { worthOf } from '../order-rules/order.ts'
import type { Here } from '../trade/terms.ts'

export const CODE_RE = /^[A-Z0-9]{4,16}$/
export const cleanCode = (raw: string) => raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
export const isValidCode = (raw: string) => CODE_RE.test(raw)

export function makePartnerCode(name: string, existing: readonly string[]): string {
  const base = name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'PART'
  const taken = new Set(existing.map((c) => c.toUpperCase()))
  for (let n = 10; n < 999; n++) {
    const candidate = `${base}${n}`
    if (!taken.has(candidate)) return candidate
  }
  return `${base}${String(Date.now()).slice(-4)}`
}

export interface LinkStats { route: Route; taps: number; orders: number; sold: number }

export function linkStatsFor(here: Here, partnerRow: string): LinkStats[] {
  const routes = here.all('route').filter((r) => r.partner === partnerRow || r.id === here.one('buyer', partnerRow)?.partner?.route)
  const orders = here.all('order').filter((o) => o.state !== 'draft' && o.state !== 'cancelled')
  const byRoute = new Map<string, Order[]>()
  for (const order of orders) {
    const hit = partnerCredit(here, order)
    if (hit?.row === partnerRow && hit.route) {
      byRoute.set(hit.route, [...(byRoute.get(hit.route) ?? []), order])
    }
  }
  return routes.map((route) => {
    const list = byRoute.get(route.id) ?? []
    return {
      route,
      taps: tapsIn(route),
      orders: list.length,
      sold: list.reduce((n, o) => n + worthOf(o), 0),
    }
  })
}

/** Shelf material filtered by moment and expiry date so nobody shares last year's price. */
export function kitFor(here: Here, moment?: KitPiece['moment'], today = dayKey(Date.now()), includeExpired = false): KitPiece[] {
  return here.all('kit')
    .filter((k) => (!moment || k.moment === moment) && (includeExpired || !k.until || k.until >= today))
    .sort((a, z) => (a.order ?? 99) - (z.order ?? 99) || a.title.localeCompare(z.title))
}

/** Fill `{link}`, `{code}`, and disclosure into a shelf piece in one press. */
export function fillKitBody(piece: Pick<KitPiece, 'body'>, opts: { link?: string; code?: string; disclosure: string }): string {
  const raw = piece.body ?? ''
  const replaced = raw
    .replaceAll('{link}', opts.link ?? '')
    .replaceAll('{code}', opts.code ?? '')
    .replaceAll('{disclosure}', opts.disclosure)
  if (!raw.includes('{disclosure}') && !replaced.toLowerCase().includes(opts.disclosure.toLowerCase())) {
    return `${replaced.trim()}\n\n${opts.disclosure}`
  }
  return replaced.trim()
}

export const isKitExpired = (piece: Pick<KitPiece, 'until'>, today = dayKey(Date.now())) => !!piece.until && piece.until < today
