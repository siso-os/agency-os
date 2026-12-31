// origin: a partner's consent rules, made to hold for any shop or agency.
// Who agreed to appear in a picture, clip or customer review, for which uses, and until when.
// Rules: C-need (cannot publish feedback/covered items without active consent), C-end (expiry date is inclusive),
// C-out (withdrawal cascades across all items sharing a consent file and holds everything using them),
// C-file (signed release files are restricted, neutrally named, hidden from normal routes), H-who/H-when (PII-free expiry notices).
import type { Box } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import { newId, type Clip, type Kept, type Order, type Person, type Pitch } from '../base/model.ts'
import type { Consent, ConsentMethod, ConsentUse } from './kinds.ts'
import { limitsOf } from '../roles/rights.ts'

export const CONSENT_METHODS: readonly ConsentMethod[] = ['signed_doc', 'message', 'form']
export const CONSENT_USES: readonly ConsentUse[] = ['shop', 'social', 'ads', 'web', 'print', 'review']
export const DEFAULT_NOTICE_DAYS = 14
export const MIN_NOTICE_DAYS = 1
export const MAX_NOTICE_DAYS = 90

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
export const todayDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10)
export const shiftDay = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
export const daysBetween = (fromIso: string, toIso: string) => Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000)

export function noticeDaysOf(here: Pick<World, 'one'>): number {
  const raw = here.one('house', 'house')?.consentNoticeDays
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= MIN_NOTICE_DAYS && raw <= MAX_NOTICE_DAYS ? raw : DEFAULT_NOTICE_DAYS
}

/** Neutral filename for a restricted release file so customer names never appear in storage paths. */
export function neutralConsentFilename(id: string, originalName: string): string {
  const ext = /\.([a-z0-9]{1,8})$/i.exec(originalName.trim())?.[1]?.toLowerCase() ?? 'bin'
  return `consent-file-${id}.${ext}`
}

/** Owner or staff whose role may change marketing or files (never agents or guests). */
export function mayManageConsent(here: Pick<World, 'one' | 'all'>, me: Person | undefined): boolean {
  if (!me || me.agent || me.access === 'guest' || me.left) return false
  if (isOwner(me)) return true
  return limitsOf(here as never, me).some(({ roles }) => roles.some((role) => role.parts.marketing?.change || role.parts.files?.change))
}

/** Whether `me` has full marketing oversight (sees all expiring consents) vs recorder-only visibility. */
export function seesAllConsents(here: Pick<World, 'one' | 'all'>, me: Person | undefined): boolean {
  if (!me || me.agent || me.access === 'guest' || me.left) return false
  return isOwner(me) || limitsOf(here as never, me).some(({ roles }) => roles.some((role) => role.parts.marketing?.change))
}

export type ConsentState = 'active' | 'soon' | 'expired' | 'withdrawn'
/** C-end inclusive: `until` is the LAST valid day; the day after (`until < todayIso`) it is expired. */
export function consentState(one: Pick<Consent, 'until' | 'withdrawn'>, todayIso = todayDay(), noticeDays = DEFAULT_NOTICE_DAYS): ConsentState {
  if (one.withdrawn) return 'withdrawn'
  if (!one.until) return 'active'
  if (one.until < todayIso) return 'expired'
  if (one.until <= shiftDay(todayIso, noticeDays)) return 'soon'
  return 'active'
}

export const isConsentLive = (one: Pick<Consent, 'until' | 'withdrawn'>, todayIso = todayDay()): boolean =>
  !one.withdrawn && (!one.until || one.until >= todayIso)

export type PublishCheck = { ok: true } | { ok: false; reason: 'missing' | 'withdrawn' | 'expired' | 'wrong_use' }

/** Checks whether a covered item (`file:<id>`, `clip:<id>`, `order:<id>`) may be published for `use` today. */
export function canPublishItem(here: Pick<World, 'one' | 'all'>, ref: string, use: ConsentUse, todayIso = todayDay()): PublishCheck {
  const consents = here.all('consent').filter((one) => one.items.includes(ref))
  const isFeedbackFile = ref.startsWith('file:') && here.one('file', ref.slice(5))?.scope === 'customer_feedback'
  if (!consents.length) return isFeedbackFile ? { ok: false, reason: 'missing' } : { ok: true }
  // If ANY consent for this item is live and allows `use`, and none is actively withdrawn without a newer live consent:
  const live = consents.filter((one) => isConsentLive(one, todayIso))
  if (live.some((one) => one.uses.includes(use))) return { ok: true }
  if (live.length) return { ok: false, reason: 'wrong_use' }
  if (consents.some((one) => one.withdrawn)) return { ok: false, reason: 'withdrawn' }
  return { ok: false, reason: 'expired' }
}

/** Everything that uses the items covered by one consent (or sharing its restricted release file). */
export interface LiveUrl { kind: 'file' | 'clip' | 'post'; id: string; title: string; channel?: string; url: string }
export interface ConsentUsages {
  consentIds: string[]
  itemRefs: string[]
  files: Kept[]
  products: { id: string; name: string }[]
  clips: Clip[]
  posts: Pitch[]
  reviews: Order[]
  liveUrls: LiveUrl[]
}

export function relatedConsents(here: Pick<World, 'all'>, consent: Consent): Consent[] {
  const all = here.all('consent')
  return consent.fileId ? all.filter((one) => one.id === consent.id || one.fileId === consent.fileId) : [consent]
}

export function usagesOf(here: Pick<World, 'one' | 'all'>, consent: Consent): ConsentUsages {
  const group = relatedConsents(here, consent)
  const itemRefs = [...new Set(group.flatMap((one) => one.items))]
  const fileIds = new Set(itemRefs.filter((r) => r.startsWith('file:')).map((r) => r.slice(5)))
  const clipIds = new Set(itemRefs.filter((r) => r.startsWith('clip:')).map((r) => r.slice(5)))
  const orderIds = new Set(itemRefs.filter((r) => r.startsWith('order:')).map((r) => r.slice(6)))

  const files = [...fileIds].map((id) => here.one('file', id)).filter((f): f is Kept => !!f && !f.bin)
  const fileRefs = new Set(files.flatMap((f) => [f.id, `kept:${f.id}`, ...(f.url ? [f.url] : [])]))

  // Products referencing any covered file
  const products: { id: string; name: string }[] = []
  for (const row of here.all('row')) {
    if (row.bin) continue
    const table = here.one('table', row.table)
    if (!table) continue
    const picField = table.sell?.picture
    const vals = picField ? [row.values[picField] ?? []].flat().map(String) : []
    if (vals.some((v) => fileRefs.has(v)) || files.some((f) => f.shows?.includes(row.id))) {
      products.push({ id: row.id, name: String(row.values[table.fields[0]!.id] ?? row.id) })
    }
  }

  // Studio clips directly covered OR referencing any covered file
  const clips = here.all('clip').filter((clip) => {
    if (clip.bin) return false
    if (clipIds.has(clip.id)) return true
    if (clip.still && fileRefs.has(clip.still)) return true
    if (clip.shots.some((s) => (s.file && fileIds.has(s.file)) || (s.still && fileRefs.has(s.still)))) return true
    return clip.versions.some((v) => (v.file && fileIds.has(v.file)) || (v.poster && fileRefs.has(v.poster)))
  })

  // Marketing posts referencing any covered file, clip, or affected product
  const productIds = new Set(products.map((p) => p.id))
  const posts = here.all('pitch').filter((post) =>
    ((post as Pitch & { files?: string[] }).files ?? []).some((id: string) => fileIds.has(id) || fileRefs.has(id))
    || (post.clip ? clipIds.has(post.clip) : false)
    || (post.good ? productIds.has(post.good) : false),
  )

  // Customer order reviews directly covered OR attaching a covered photo
  const reviews = here.all('order').filter((order) =>
    orderIds.has(order.id) || (order.asked?.photos ?? []).some((p) => fileRefs.has(p)),
  )

  // Live external URLs that staff must take down
  const liveUrls: LiveUrl[] = []
  for (const f of files) if (f.shelf === 'final_posts' && f.url) liveUrls.push({ kind: 'file', id: f.id, title: f.name, ...(f.channel ? { channel: f.channel } : {}), url: f.url })
  for (const c of clips) for (const p of c.posted ?? []) if (p.url) liveUrls.push({ kind: 'clip', id: c.id, title: c.title, ...(p.outlet ? { channel: p.outlet } : {}), url: p.url })
  for (const p of posts) for (const to of p.to) if (to.state === 'out' && to.url) liveUrls.push({ kind: 'post', id: p.id, title: p.words.slice(0, 60), channel: to.outlet, url: to.url })

  return { consentIds: group.map((one) => one.id), itemRefs, files, products, clips, posts, reviews, liveUrls }
}

export type RecordConsentStop = 'may' | 'who' | 'method' | 'uses' | 'until' | 'past_expiry' | 'file' | 'items'
export interface RecordConsentInput {
  id?: string
  who: string
  method: ConsentMethod
  fileId?: string
  uses: ConsentUse[]
  until?: string
  items: string[]
}

/** Records a new consent (or refreshes an existing one, clearing any prior withdrawal). */
export function recordConsent(box: Box, input: RecordConsentInput, now = Date.now()): { ok: true; consent: Consent } | { ok: false; stop: RecordConsentStop } {
  const me = box.one('person', box.me)
  if (!mayManageConsent(box, me)) return { ok: false, stop: 'may' }
  const who = input.who.trim()
  if (!who) return { ok: false, stop: 'who' }
  if (!CONSENT_METHODS.includes(input.method)) return { ok: false, stop: 'method' }
  const uses = [...new Set(input.uses.filter((u) => CONSENT_USES.includes(u)))]
  if (!uses.length) return { ok: false, stop: 'uses' }
  const items = [...new Set(input.items.map((x) => x.trim()).filter(Boolean))]
  if (!items.length) return { ok: false, stop: 'items' }
  const until = input.until?.trim() || undefined
  const todayIso = todayDay(now)
  if (until) {
    if (!ISO_DAY.test(until)) return { ok: false, stop: 'until' }
    if (until < todayIso) return { ok: false, stop: 'past_expiry' }
  }
  if (input.fileId) {
    const file = box.one('file', input.fileId)
    if (!file || file.bin || !file.of?.startsWith('consent/')) return { ok: false, stop: 'file' }
  }
  const id = input.id || newId()
  const consent: Consent = {
    id, who, method: input.method, ...(input.fileId ? { fileId: input.fileId } : {}),
    uses, ...(until ? { until } : {}), items, by: box.me, at: now,
  }
  box.put('consent', consent)
  return { ok: true, consent }
}

/** Creates a restricted release file record with a neutral stored name (`of: 'consent/<id>'`). */
export function putConsentFile(box: Box, file: { id?: string; originalName: string; type: string; size: number }, now = Date.now()): Kept | undefined {
  if (!mayManageConsent(box, box.one('person', box.me))) return undefined
  const id = file.id || newId()
  return box.put('file', {
    id, name: neutralConsentFilename(id, file.originalName), folder: null,
    type: file.type, size: file.size, by: box.me, at: now, of: `consent/${id}`,
  })
}

export interface WithdrawResult {
  withdrawnIds: string[]
  heldClips: string[]
  heldPosts: string[]
  heldReviews: string[]
  usages: ConsentUsages
}

/**
 * C-out cascading withdrawal: withdraws this consent and every active consent sharing the same release file,
 * holds every Studio clip, scheduled/pending Marketing post, and visible customer review using those assets,
 * and returns the full usage & live-URL take-down checklist.
 */
export function withdrawConsent(box: Box, consentId: string, why = '', now = Date.now()): { ok: true; result: WithdrawResult } | { ok: false; stop: 'may' | 'gone' | 'already' } {
  const me = box.one('person', box.me)
  if (!mayManageConsent(box, me)) return { ok: false, stop: 'may' }
  const target = box.one('consent', consentId)
  if (!target) return { ok: false, stop: 'gone' }
  const group = relatedConsents(box, target)
  const active = group.filter((one) => !one.withdrawn)
  if (!active.length) return { ok: false, stop: 'already' }

  const usages = usagesOf(box, target)
  const reason = why.trim().slice(0, 200)
  const heldClips: string[] = [], heldPosts: string[] = [], heldReviews: string[] = []

  box.together(() => {
    for (const one of active) {
      box.patch('consent', one.id, { withdrawn: { at: now, by: box.me, ...(reason ? { why: reason } : {}) } })
    }
    // Hold Studio clips that are ready or out -> move back to 'check' so nothing goes out
    for (const clip of usages.clips) {
      if (clip.state === 'ready' || clip.state === 'out') {
        box.patch('clip', clip.id, { state: 'check', at: now })
        heldClips.push(clip.id)
      }
    }
    // Hold Marketing posts that are awaiting approval or approved but not yet sent out -> back to 'draft'
    for (const post of usages.posts) {
      const anyOut = post.to.some((t) => t.state === 'out')
      if (!anyOut && (post.state === 'asks' || post.state === 'yes')) {
        box.patch('pitch', post.id, { state: 'draft', price: undefined })
        heldPosts.push(post.id)
      }
    }
    // Hold visible customer order reviews -> show.yes = false
    for (const order of usages.reviews) {
      if (order.asked?.got && order.asked.show?.yes) {
        box.patch('order', order.id, {
          asked: { ...order.asked, show: { yes: false, why: reason || 'Consent withdrawn', by: box.me, at: now } },
        })
        heldReviews.push(order.id)
      }
    }
  })

  return { ok: true, result: { withdrawnIds: active.map((one) => one.id), heldClips, heldPosts, heldReviews, usages } }
}

/** PII-free expiry notice (H-who, H-when, B-wall): never exposes customer phone, email, or restricted file id/name. */
export interface ExpiryNotice {
  consentId: string
  until: string
  daysLeft: number
  assetCount: number
  liveCount: number
  liveUrls: LiveUrl[]
}

export function expiringConsents(here: Pick<World, 'one' | 'all'>, me: Person | undefined, todayIso = todayDay()): { noticeDays: number; items: ExpiryNotice[] } {
  const noticeDays = noticeDaysOf(here)
  if (!mayManageConsent(here, me)) return { noticeDays, items: [] }
  const allVis = seesAllConsents(here, me)
  const horizon = shiftDay(todayIso, noticeDays)
  const items: ExpiryNotice[] = []
  for (const one of here.all('consent')) {
    if (one.withdrawn || !one.until) continue
    if (!allVis && one.by !== me!.id) continue
    if (one.until > horizon) continue
    const usage = usagesOf(here, one)
    const liveCount = usage.liveUrls.length
      + usage.clips.filter((c) => c.state === 'out').length
      + usage.reviews.filter((r) => r.asked?.show?.yes).length
    // Past expiry is shown ONLY while at least one item is still live
    if (one.until < todayIso && liveCount === 0) continue
    items.push({
      consentId: one.id,
      until: one.until,
      daysLeft: daysBetween(todayIso, one.until),
      assetCount: usage.itemRefs.length,
      liveCount,
      liveUrls: usage.liveUrls,
    })
  }
  items.sort((a, b) => a.until.localeCompare(b.until) || a.consentId.localeCompare(b.consentId))
  return { noticeDays, items }
}
