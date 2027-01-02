// origin: siso build. The door other shops read our goods at, and the job that brings them to a shop which wants to be told (`goods/stalls.ts`). Whoever has
// the address reads what is for sale there and nothing else: no cost, no supplier, no customer.
import { minorDigits } from '@siso-blocks/bos'
import { fingerprint } from './effect.ts'
import { isOwner } from '../base/line.ts'
import type { Box } from '../base/box.ts'
import { newId, type House, type Stall } from '../base/model.ts'
import { thingOf } from '../goods/list.ts'
import { stockReview } from '../shop/goods.ts'
import { freshFor, themFor } from '../supply/theirs.ts'
import { feedCsv, feedJson, offerOf, offersFor, sendOut, type Known, type Outway, type Offer, type Theirs } from '../goods-stalls/stalls.ts'
import { slowed } from '../wires/web.ts'
import { houseAt } from './outside.ts'
import type { Keep } from './sql.ts'

const MINUTE = 60_000, ROUTE = /^\/([\w-]{22,64})\.(json|csv)$/
const HEADS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' }
interface Side { blocked?: () => boolean; keep: Pick<Keep, 'secrets'>; box: Box; inTurn: <T>(run: () => Promise<T>) => Promise<T>; ways: () => Promise<Outway[]> | Outway[] }
/** Five looks, about half an hour: long enough for a blip to pass. */
const MUTE_TELL = 5
export function openStalls({ keep: { secrets }, box, inTurn, ways, blocked = () => false }: Side) {
  const asking = slowed(30, MINUTE), reading = slowed(120, MINUTE), house = (): House => box.one('house', 'house')!, digits = () => minorDigits(house().currency), at = (id: string) => `stall/${id}`
  const said = (id: string, part: Partial<Stall>) => inTurn(async () => { if (box.one('stall', id)) { box.patch('stall', id, part); await box.settled() } })
  const busy = new Set<string>(), resting = new Map<string, number>()
  /** It goes on trying, but what they show there is old by now, and only a person can stop selling there. */
  const unheard = (stall: Stall) => inTurn(async () => {
    const vi = house().lang === 'vi', words = vi ? `${stall.name}: ${MUTE_TELL} lần liền không báo được tồn kho và giá. Bên đó có thể đang bán hàng đã hết hoặc giá cũ. Hệ thống vẫn thử lại; hãy xem kết nối và trang bên đó.` : `${stall.name}: ${MUTE_TELL} times in a row stock and prices did not get through. They may be selling what is gone, or at an old price. It keeps trying; look at the connection and at the shop there.`
    for (const to of box.all('person').filter(one => isOwner(one) && !one.agent && !one.left)) box.put('notice', { id: newId(), to: to.id, by: to.id, at: Date.now(), words })
    await box.settled()
  })
  const read = async (id: string): Promise<Known> => Object.assign(Object.create(null), JSON.parse((await secrets.get(at(id))) ?? '{}'))
  const save = (id: string, known: Known) => secrets.put(at(id), JSON.stringify(known))
  // Only channels bound to a reviewed storefront inherit its decisions. A channel
  // cannot take an order for an uncertain quantity, so "ask us" exports zero.
  const cached = new Map<string, { until: number; rows: Map<string, number> }>()
  box.subscribe(() => cached.clear())
  const policyOf = (id: string) => {
    const site = box.one('site', id)
    return site?.kind === 'shop' && house().sellsTheirs ? site.shop?.availability : undefined
  }
  function stockFor(offer: Offer, id?: string): Offer {
    if (!id) return offer
    const policy = policyOf(id)
    if (!policy) throw new Error('Shop rules unavailable')
    const now = Date.now()
    let data = cached.get(id)
    if (!data || data.until <= now) {
      const { rows } = stockReview(box, policy, box.one('site', id)?.shop?.only)
      let until = Infinity
      for (const list of box.all('supply')) if (list.read && list.read + freshFor(list) >= now) until = Math.min(until, list.read + freshFor(list) + 1)
      data = { rows: new Map(rows.map(row => [row.id, row.qty])), until }
      cached.set(id, data)
    }
    const qty = data.rows.get(offer.id)
    return qty === undefined ? offer : { ...offer, n: qty }
  }
  const current = (stall: Stall) => {
    const now = box.one('stall', stall.id)
    return !blocked() && (!stall.sync?.shop || !!policyOf(stall.sync.shop)) && now?.way === stall.way && now.on === stall.on && now.sync?.revision === stall.sync?.revision
  }
  const liveOwner = (by: string) => isOwner(box.one('person', by))
  const failed = (status: number) => new Response(null, { status })
  const running = (stall: Stall) => stall.sync?.test?.state === 'pending' && stall.sync.test.expires > Date.now()
  const baseline = (one: Offer): Known[string] => ({ cents: one.cents, n: one.n, at: Date.now(), is: 'sent', tries: 0 })

  // Only the reservation holds the workspace lock. A slow remote read must never prevent a pause.
  async function review(by: string, input: Record<string, unknown>): Promise<Response> {
    const { id, action, prices, stock, stamp, code } = input
    if (!liveOwner(by)) return failed(403)
    if (typeof id !== 'string') return failed(400)
    const routes = action === 'pause' ? [] : await ways()
    const result = await inTurn(async () => {
      const stall = box.one('stall', id)
      if (!stall || stall.way === 'feed') return failed(404)
      if (!liveOwner(by)) return failed(403)
      if (action === 'pause') {
        if (stall.on) {
          box.patch('stall', id, { on: false })
          await box.settled()
        }
        return Response.json({ on: false })
      }
      const way = routes.find(one => one.id === stall.way)
      if (!way || blocked()) return failed(503)
      if (typeof prices !== 'boolean' || typeof stock !== 'boolean' || (!prices && !stock)) return failed(400)
      if ((!prices || !stock) && !way.sendFields) return failed(400)
      if (stall.on || busy.has(id) || running(stall)) return failed(409)
      const shop = stock && typeof input.shop === 'string' ? input.shop : ''
      if (shop && !policyOf(shop)) return failed(409)
      const known = await read(id), list = offersFor(box, stall).map(offer => stockFor(offer, shop))
      const before = new Map(Object.entries(known)), changes = [], first: Offer[] = []
      for (const item of list) {
        const was = before.get(item.code)
        before.delete(item.code)
        if (!was) first.push(item)
        else if (was.is !== 'sent' || (prices && was.cents !== item.cents) || (stock && was.n !== item.n))
          changes.push({ code: item.code, cents: item.cents, n: item.n, was })
      }
      if (stock) for (const [sku, was] of before)
        if (was.n !== 0 || was.is !== 'sent') changes.push({ code: sku, cents: was.cents, n: 0, was })
      const digest = fingerprint([id, stall.way, stall.price, stall.keep, stall.sync?.revision, prices, stock, shop, shop && policyOf(shop), list, known])
      if (action === 'preview') return Response.json({ stamp: digest, changes, baseline: first.length,
        selective: !!way.sendFields, currency: house().currency, offers: list.map(({ code, cents }) => ({ code, cents })) })
      if (!stamp) return failed(400)
      if (stamp !== digest) return failed(409)
      const sync = { by, ...(shop ? { shop } : {}), revision: crypto.randomUUID(), prices, stock }
      if (action === 'enable') {
        // Adopt existing rows as the starting point. A first connection must never rewrite a whole shop.
        for (const item of first) known[item.code] = baseline(item)
        await save(id, known)
        box.patch('stall', id, { on: true, sync })
        await box.settled()
        return Response.json({ on: true })
      }
      const item = list.find(one => one.code === code)
      if (action !== 'test' || !prices || !item || !way.sendFields) return failed(400)
      const test = { code: item.code, cents: item.cents, expires: Date.now() + 30 * MINUTE, state: 'pending' as const }
      box.patch('stall', id, { sync: { ...sync, test } })
      await box.settled()
      return { way, item, pending: box.one('stall', id)!, test, sync }
    })
    if (result instanceof Response) return result
    const { way, item, pending, test, sync } = result
    const signal = AbortSignal.timeout(30_000)
    let verified = false
    try {
      const was = await way.readBack(item.code, signal)
      const now = offersFor(box, pending).find(one => one.code === item.code)
      if (was && now?.id === item.id && now.cents === item.cents && now.currency === item.currency &&
        test.expires > Date.now() && current(pending) && liveOwner(by) && !signal.aborted) {
        if (was.cents !== item.cents)
          await way.sendFields!({ code: item.code, currency: item.currency, cents: item.cents, command: sync.revision }, signal)
        verified = (await way.readBack(item.code, signal))?.cents === item.cents
      }
    } catch { /* A missing reply never authorises a second write. */ }
    return inTurn(async () => {
      if (box.one('stall', id)?.sync?.revision !== sync.revision) return failed(409)
      const state = verified && test.expires > Date.now() ? 'verified' : 'failed'
      box.patch('stall', id, { sync: { ...sync, test: { ...test, state } } })
      await box.settled()
      return state === 'verified' ? Response.json({ state }) : failed(502)
    })
  }
  return {
    review,
    async feed(request: Request, path: string, from: string): Promise<Response> {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
      if (asking(houseAt(from))) return new Response(null, { status: 429, headers: { ...HEADS, 'retry-after': '60' } })
      const [, key, kind] = ROUTE.exec(path) ?? [], stall = key ? box.all('stall').find((one) => one.on && one.way === 'feed' && one.key === key) : undefined
      if (!stall) return new Response(null, { status: 404, headers: HEADS })
      if (reading(stall.id)) return new Response(null, { status: 429, headers: { ...HEADS, 'retry-after': '60' } })
      const now = Date.now(), all = offersFor(box, stall), text = kind === 'csv' ? feedCsv(all, digits()) : feedJson(all, { shop: house().name, digits: digits(), at: now })
      if (!stall.read || stall.read < now - 10 * MINUTE) void said(stall.id, { read: now }).catch((error: unknown) => { console.error(error) })
      return new Response(request.method === 'HEAD' ? null : text, { headers: { ...HEADS, 'content-type': kind === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8', ...(kind === 'csv' ? { 'content-disposition': 'attachment; filename="stock.csv"' } : {}) } })
    },
    /** Tells every shop that wants to be told what changed. Gives how many things were sent. */
    async run(signal: AbortSignal): Promise<number> {
      let n = 0
      for (const stall of box.all('stall').filter(one => one.on && one.way !== 'feed')) {
        if (signal.aborted || busy.has(stall.id) || !current(stall) || (resting.get(stall.id) ?? 0) > Date.now()) continue
        busy.add(stall.id)
        try {
          const way = (await ways()).find(one => one.id === stall.way)
          if (!way || !current(stall)) continue
          const known = await read(stall.id)
          if (!current(stall)) continue
          const list = offersFor(box, stall).map(offer => stockFor(offer, stall.sync?.shop))
          const { prices = true, stock = true } = stall.sync ?? {}
          if ((!prices || !stock) && !way.sendFields) continue
          const before = new Map(Object.entries(known))
          const selected = (code: string, value: Theirs) => ({
            cents: prices ? value.cents : before.get(code)?.cents ?? value.cents,
            n: stock ? value.n : before.get(code)?.n ?? value.n,
          })
          // Preserve the original command lineage across retries and price reversals.
          const gated: Outway = {
            ...way,
            async readBack(code, signal) {
              if (!current(stall)) throw new Error('paused')
              const value = await way.readBack(code, signal)
              return value && selected(code, value)
            },
            async send(offer, signal) {
              if (signal.aborted || !current(stall)) throw new Error('paused')
              // The intent was saved asynchronously. Never dispatch the stale value if it changed during that write.
              const fresh = offer.id ? look(offer.id) : offersFor(box, stall).find(item => item.code === offer.code)
              if (offer.id ? !fresh || fresh.code !== offer.code || fresh.n !== offer.n || fresh.cents !== offer.cents : !!fresh)
                throw new Error('catalogue changed')
              if (!way.sendFields) return way.send(offer, signal)
              const command = known[offer.code]!.command!
              return way.sendFields({ code: offer.code, currency: offer.currency || house().currency, command,
                ...(prices && offer.id ? { cents: offer.cents } : {}), ...(stock ? { n: offer.n } : {}) }, signal)
            },
          }
          const look = (id: string) => {
            const row = box.one('row', id), table = box.one('table', row?.table)
            const one = row && !row.bin && table?.sell ? thingOf(box, house(), table, row) : undefined
            const offer = one && offerOf(one, stall, themFor(box)(one.row))
            return offer && { ...offer, ...selected(offer.code, stockFor(offer, stall.sync?.shop)) }
          }
          if (!current(stall)) continue
          if (!stall.sync && !Object.keys(known).length) {
            for (const item of list) known[item.code] = baseline(item)
            await save(stall.id, known)
            continue
          }
          const went = await sendOut(gated, { list, look, known, keep: next => save(stall.id, next), signal,
            active: () => current(stall), retire: stock,
            command: (one, previous) => fingerprint([stall.id, stall.sync?.revision, one.code, previous, one.cents, one.n]) })
          n += went.sent
          const wrong = went.unsure + went.failed + went.needs
          if (went.wait) resting.set(stall.id, Date.now() + went.wait); else resting.delete(stall.id)
          const mute = went.unsure && !went.sent ? (stall.went?.mute ?? 0) + 1 : 0
          if (went.sent || wrong || stall.went?.wrong) await said(stall.id, { went: { at: Date.now(), n: went.sent, wrong, ...(mute ? { mute } : {}) } })
          if (mute === MUTE_TELL) await unheard(stall)
        } finally { busy.delete(stall.id) }
      }
      return n
    },
  }
}
