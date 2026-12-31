// origin: siso build. The webhook desk of one web shop: who may send orders in, what came already, and what still has to be told outside.
// The rules are in verify.ts and sync.ts. This file only keeps their state beside the workspace, never in it, so no page ever sees a secret.
import type { Keep, Run } from '../server/sql.ts'
import type { Post } from '../server/reach.ts'
import { StorefrontWebhookError, type InboundWebhookEvent, type OutboundEventPayload, type OutboundQueueItem, type WebhookSyncState } from './model.ts'
import { assertValidWebhookSignature, signWebhookPayload } from './verify.ts'
import { computeInboundPayloadHash, emptyWebhookSyncState, enqueueOutboundEvent, markOutboundDelivered, parseInboundWebhookJson, processInboundWebhookEvent, recordOutboundFailure, selectDueOutboundEvents } from './sync.ts'

export const WEBHOOK_HEADERS = { id: 'x-webhook-id', at: 'x-webhook-timestamp', signature: 'x-webhook-signature' } as const
/** What stands in the shop under one code, as far as another storefront has to know it. */
export interface Offered { sku: string; price: number | null; currency: string; /** Nothing: nobody counts them. */ free?: number }
export interface ChannelStatus { id: string; made: number; url: string | null; waiting: number; failed: number; sent: number; lastSent: number | null; lastError: string | null }
/** What a delivery already did, so the same one does it once. */
interface Came { hash: string; order: string; did: Did }
export type Did = 'created' | 'cancelled' | 'asked'
/** The order of ours that goes by a number of theirs. */
export interface Linked { order: string; lines: string; /** The newest of what they said about its money. */ at?: number; sum?: string }

interface Channel { id: string; secret: string; made: number; url?: string; sent: number; lastSent?: number }
interface Kept { channels: Record<string, Channel>; /** What was last put in line, by channel, code and kind. */ told: Record<string, string>; sync: WebhookSyncState }

const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/, MOST_CHANNELS = 20, LONGEST = 128, AT_ONCE = 50
const pack = (value: unknown) => JSON.stringify(value, (_, one: unknown) => (typeof one === 'bigint' ? { $n: String(one) } : one))
const unpack = <T>(text: string): T => JSON.parse(text, (_, one: unknown) => (one && typeof one === 'object' && typeof (one as { $n?: unknown }).$n === 'string' ? BigInt((one as { $n: string }).$n) : one)) as T
const newSecret = () => [...crypto.getRandomValues(new Uint8Array(32))].map((one) => one.toString(16).padStart(2, '0')).join('')
/** The same goods in the same number, whatever order they are named in. */
export const linesOf = (event: Pick<InboundWebhookEvent, 'lines'>): string => { const all = new Map<string, bigint>(); for (const { sku, quantity } of event.lines) all.set(sku, (all.get(sku) ?? 0n) + quantity); return JSON.stringify([...all].sort(([a], [z]) => (a < z ? -1 : 1)).map(([sku, n]) => [sku, String(n)])) }

export type WebhookDesk = ReturnType<typeof openWebhookDesk>
export function openWebhookDesk({ keep, post, offered }: { keep: Pick<Keep, 'secrets' | 'beside' | 'writersOpen'>; post: Post; /** What stands in this shop now; nothing: it is shut. */ offered: (site: string) => Offered[] | undefined }) {
  const at = (site: string) => `webhooks/${site}`, cameAt = (site: string, channel: string, event: string) => `webhook-in/${site}/${channel}/${event}`, linkAt = (site: string, channel: string, order: string) => `webhook-order/${site}/${channel}/${order}`
  const secret = async <T>(key: string): Promise<T | undefined> => { const text = await keep.secrets.get(key); return text === null ? undefined : unpack<T>(text) }
  const load = async (site: string): Promise<Kept> => (await secret<Kept>(at(site))) ?? { channels: {}, told: {}, sync: emptyWebhookSyncState() }
  // One after the other: a delivery that is marked must not write over an address the owner changed meanwhile.
  let line: Promise<unknown> = Promise.resolve()
  const alone = <T>(work: () => Promise<T>): Promise<T> => { const next = line.then(work); line = next.catch(() => {}); return next }
  const change = <T>(site: string, work: (kept: Kept) => T): Promise<T> => alone(async () => { const kept = await load(site), was = pack(kept), got = work(kept), now = pack(kept); if (now !== was) await keep.secrets.put(at(site), now); return got })

  const statusOf = (kept: Kept): ChannelStatus[] => Object.values(kept.channels).map((one) => {
    const items = Object.values(kept.sync.outboundQueue).filter((item) => item.channelId === one.id), failing = items.filter((item) => item.lastError).sort((a, z) => z.updatedAtMs - a.updatedAtMs)[0]
    return { id: one.id, made: one.made, url: one.url ?? null, waiting: items.filter((item) => item.status === 'pending').length, failed: items.filter((item) => item.status === 'dead_letter').length, sent: one.sent, lastSent: one.lastSent ?? null, lastError: failing?.lastError ?? null }
  })
  const forgetOut = (kept: Kept, channel: string, which: (item: OutboundQueueItem) => boolean = () => true) => {
    kept.sync = { ...kept.sync, outboundQueue: Object.fromEntries(Object.entries(kept.sync.outboundQueue).filter(([, item]) => item.channelId !== channel || !which(item))) }
  }
  /** What is different from what this channel was last told goes in line. */
  function lineUp(kept: Kept, now: number, all: Offered[]) {
    for (const channel of Object.values(kept.channels)) {
      if (!channel.url) continue
      const put = (sku: string, payload: OutboundEventPayload) => {
        const key = `${channel.id}\0${sku}\0${payload.eventType}`, value = pack(payload); if (kept.told[key] === value) return
        const sequence = (kept.sync.outboundSequences[`${channel.id}\0${sku}`] ?? 0n) + 1n
        kept.sync = enqueueOutboundEvent(kept.sync, { channelId: channel.id, sku, sequence, occurredAtMs: now, payload }).state; kept.told[key] = value
      }
      const here = new Set<string>()
      for (const one of all) {
        here.add(one.sku); delete kept.told[`${channel.id}\0${one.sku}\0sku_unpublished`]
        if (one.price !== null) put(one.sku, { eventType: 'price_updated', priceMinor: BigInt(one.price), currency: one.currency })
        if (one.free !== undefined) put(one.sku, { eventType: 'stock_updated', availableQty: BigInt(Math.max(0, Math.floor(one.free))) })
      }
      for (const key of Object.keys(kept.told)) {
        const [of, sku, kind] = key.split('\0'); if (of !== channel.id || !sku || here.has(sku) || kind === 'sku_unpublished') continue
        delete kept.told[key]; put(sku, { eventType: 'sku_unpublished', reason: 'not_for_sale' })
      }
    }
  }
  const letter = (item: OutboundQueueItem) => { const { eventType, ...more } = item.payload; return JSON.stringify({ eventId: item.itemId, channelId: item.channelId, sku: item.sku, sequence: String(item.sequence), occurredAtMs: item.updatedAtMs, eventType, ...Object.fromEntries(Object.entries(more).map(([name, value]) => [name, typeof value === 'bigint' ? String(value) : value])) }) }
  /** Tells every channel of this shop what changed. Gives the moment the next try is due, if any. */
  async function tellOut(site: string): Promise<number | undefined> {
    if (keep.writersOpen?.() === false) return undefined
    const all = offered(site), tried = new Set<string>()
    if (all) await change(site, (kept) => lineUp(kept, Date.now(), all))
    for (;;) {
      const kept = await alone(() => load(site)), due = selectDueOutboundEvents(kept.sync, Date.now(), AT_ONCE).filter((item) => !tried.has(`${item.itemId}\0${item.sequence}`))
      if (!due.length) { const next = Object.values(kept.sync.outboundQueue).flatMap((item) => (item.status === 'pending' && item.nextAttemptAtMs !== null ? [item.nextAttemptAtMs] : [])); return next.length ? Math.min(...next) : undefined }
      for (const item of due) {
        tried.add(`${item.itemId}\0${item.sequence}`)
        const channel = kept.channels[item.channelId]; if (!channel?.url) continue
        const rawBody = letter(item), timestampMs = Date.now(), said = await post(new URL(channel.url), { 'content-type': 'application/json', [WEBHOOK_HEADERS.id]: item.itemId, [WEBHOOK_HEADERS.at]: String(timestampMs), [WEBHOOK_HEADERS.signature]: signWebhookPayload({ secret: channel.secret, timestampMs, rawBody }) }, rawBody).catch((error: unknown) => (error instanceof Error ? error.message : 'failed').slice(0, 120))
        await change(site, (now) => {
          const still = now.sync.outboundQueue[item.itemId], to = now.channels[item.channelId]
          // It changed while this one was on its way: the newer number is still to be told.
          if (!still || still.status !== 'pending' || still.sequence !== item.sequence || !to) return
          if (typeof said === 'number' && said >= 200 && said < 300) { now.sync = markOutboundDelivered(now.sync, item.itemId, Date.now()).state; forgetOut(now, to.id, (one) => one.itemId === item.itemId); to.sent += 1; to.lastSent = Date.now() }
          else now.sync = recordOutboundFailure(now.sync, item.itemId, typeof said === 'number' ? `HTTP ${said}` : said || 'failed', Date.now()).state
        })
      }
    }
  }

  return {
    status: async (site: string) => statusOf(await alone(() => load(site))),
    /** A channel, or a new secret for one there is. The secret is said this once. */
    async open(site: string, id: string, { url, fresh }: { url?: string; fresh?: boolean } = {}): Promise<{ secret?: string } | 'name' | 'many'> {
      if (!NAME.test(id)) return 'name'
      return change(site, (kept) => {
        const had = kept.channels[id]; if (!had && Object.keys(kept.channels).length >= MOST_CHANNELS) return 'many' as const
        const one: Channel = had ?? { id, secret: newSecret(), made: Date.now(), sent: 0 }; if (had && fresh) one.secret = newSecret()
        if (url !== undefined && url !== (one.url ?? '')) { forgetOut(kept, id); for (const key of Object.keys(kept.told)) if (key.startsWith(`${id}\0`)) delete kept.told[key]; if (url) one.url = url; else delete one.url }
        kept.channels[id] = one; return !had || fresh ? { secret: one.secret } : {}
      })
    },
    shut: (site: string, id: string) => change(site, (kept) => { if (!kept.channels[id]) return false; delete kept.channels[id]; forgetOut(kept, id); for (const key of Object.keys(kept.told)) if (key.startsWith(`${id}\0`)) delete kept.told[key]; return true }),
    /** What was given up on is told again, as it stands now. */
    again: (site: string, id: string) => change(site, (kept) => { for (const item of Object.values(kept.sync.outboundQueue)) if (item.channelId === id && item.status === 'dead_letter') delete kept.told[`${id}\0${item.sku}\0${item.eventType}`]; forgetOut(kept, id, (item) => item.status === 'dead_letter') }),
    tellOut,
    /** Shops that have a channel to tell something. */
    sites: async () => (await keep.secrets.list('webhooks/')).filter(([, text]) => Object.values(unpack<Kept>(text).channels).some((one) => one.url)).map(([key]) => key.slice('webhooks/'.length)),
    /** Who sent this, and what it says. Throws before a word of it is read when the seal does not hold. */
    async verified(site: string, id: string, headers: Headers, rawBody: Uint8Array): Promise<InboundWebhookEvent> {
      const channel = NAME.test(id) ? (await load(site)).channels[id] : undefined, stamp = headers.get(WEBHOOK_HEADERS.at) ?? ''
      if (!channel || !/^\d{1,16}$/.test(stamp)) throw new StorefrontWebhookError('WEBHOOK_SIGNATURE_INVALID', 'No such signed channel.')
      assertValidWebhookSignature({ secret: channel.secret, signature: headers.get(WEBHOOK_HEADERS.signature) ?? '', timestampMs: Number(stamp), rawBody, nowMs: Date.now() })
      const event = parseInboundWebhookJson(rawBody)
      if (event.channelId !== id) throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', 'The event names another channel.')
      if (event.eventId.length > LONGEST || event.orderId.length > LONGEST) throw new StorefrontWebhookError('WEBHOOK_PAYLOAD_INVALID', 'eventId and orderId are at most 128 characters.')
      return event
    },
    /** What this delivery did before, if it came before. The same id with other words is refused. */
    async before(site: string, event: InboundWebhookEvent): Promise<{ order: string; did: Did } | undefined> {
      const had = await secret<Came>(cameAt(site, event.channelId, event.eventId)); if (!had) return undefined
      const { eventId, channelId, eventType, orderId } = event, state = { ...emptyWebhookSyncState(), processedInbound: { [eventId]: { eventId, channelId, eventType, orderId, payloadHash: had.hash, processedAtMs: 0, stockDeltas: [] } } }
      processInboundWebhookEvent(state, event, Date.now()); return { order: had.order, did: had.did }
    },
    linked: (site: string, event: InboundWebhookEvent) => secret<Linked>(linkAt(site, event.channelId, event.orderId)),
    /** Written in the same breath as the order it is about, or not at all. */
    done: (site: string, event: InboundWebhookEvent, order: string, did: Did, /** It is not here and does not come in later by itself either. */ never = false) => (run: Run) => {
      const put = (key: string, value: Came | Linked) => { for (const _ of run('INSERT OR REPLACE INTO secrets (key, value) VALUES (?, ?)', key, pack(value))) void _ }
      put(cameAt(site, event.channelId, event.eventId), { hash: computeInboundPayloadHash(event), order, did })
      if (did === 'created' || never) put(linkAt(site, event.channelId, event.orderId), { order, lines: linesOf(event), ...(event.news ? { at: event.news.at, sum: event.news.sum } : {}) })
    },
  }
}
