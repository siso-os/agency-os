// origin: siso build. The server side of a Haravan shop beside our own: its orders come in at the web shop's `/webhooks/haravan`, what was missed is fetched,
// and what is left and what it costs goes out by a way the owner turns on under the other places that sell our goods. All of it is off until then.
import { door, type OwnDoor } from '../../src/server/own.ts'
import type { OwnBridge } from '../../src/own/sdk.ts'
import { mainShop, pathOf } from '../../src/shop/shops.ts'
import { readFacts } from './facts.ts'
import { createPhotoDesk } from './photos.ts'
import { API, API_SHAPE, askerOf, eventOf, haravanWay, lately, readSaid, SINCE_SHAPE, sinceOf } from './wire.ts'

export const keys: NonNullable<OwnDoor['keys']> = {
  name: 'Haravan',
  line: ['Orders of your Haravan shop come in here, and it hears what is left and what it costs', 'Đơn của cửa hàng Haravan vào đây, và Haravan biết còn bao nhiêu, giá bao nhiêu'],
  fields: [
    { id: 'secret', label: ['Webhook secret', 'Mã bí mật của webhook'], secret: true, env: 'HARAVAN_WEBHOOK_SECRET' },
    { id: 'since', label: ['Take orders made from this moment on', 'Nhận đơn đặt từ thời điểm này'], shape: SINCE_SHAPE, like: '2027-01-02T22:00+07:00', env: 'HARAVAN_SINCE' },
    { id: 'token', label: ['Access token (optional: to fetch what was missed, and to tell stock and prices)', 'Mã truy cập (không bắt buộc: để lấy đơn bị lỡ, và báo tồn kho, giá)'], secret: true, optional: true, env: 'HARAVAN_ACCESS_TOKEN' },
    { id: 'location', label: ['Number of the place that counts the goods (optional)', 'Mã kho trên Haravan (không bắt buộc)'], shape: /^\d{1,20}$/, optional: true, env: 'HARAVAN_LOCATION_ID' },
    { id: 'api', label: ['Address of its API (optional)', 'Địa chỉ API (không bắt buộc)'], shape: API_SHAPE, like: API, optional: true, env: 'HARAVAN_API' },
  ],
}

export const storefront: NonNullable<OwnDoor['storefront']> = (getKeys, lang) => ({
  read: async (headers, raw) => { const held = await getKeys(); return readSaid(headers, raw, held && { secret: held.secret ?? '', since: held.since ?? '' }, lang) },
})

export const outways: NonNullable<OwnDoor['outways']> = (getKeys) => [haravanWay(async () => { const held = await getKeys(); return { ask: askerOf({ token: held?.token, api: held?.api || API }), location: held?.location ?? '' } })]

/** What the shop says of its products, for the cells that are still empty here. */
export const facts: NonNullable<OwnDoor['facts']> = async (getKeys, signal, way) => { const held = await getKeys(); return held?.token ? readFacts(askerOf({ token: held.token, api: held.api || API, fetch: way }), signal) : null }

export const jobs: NonNullable<OwnDoor['jobs']> = [{
  id: 'fetch', name: ['Fetch missed Haravan orders', 'Lấy đơn Haravan bị lỡ'], every: 5,
  async run(box, getKeys, signal, { takeOrder, fetch: way } = {}) {
    const held = await getKeys(); if (!held?.token || !takeOrder) return 0
    const since = sinceOf(held.since), lang = box.one('house', 'house')?.lang; let took = 0, wrong = 0
    for await (const one of lately(askerOf({ token: held.token, api: held.api || API, fetch: way }), since, signal)) {
      if (signal.aborted) break
      // One that cannot be read must not keep the others out.
      try { const event = eventOf(one, { since, lang }); if (!event) continue; const got = await takeOrder(event); if (got.status >= 500) throw new Error(String(got.status)); if (((await got.json()) as { status?: string }).status === 'applied') took += 1 } catch (error) { console.error('haravan:', error instanceof Error ? error.message : 'an order was not read'); wrong += 1 }
    }
    if (wrong) throw new Error(`${wrong} Haravan orders could not be read.`)
    return took
  },
}]

const statusDoor = door(async (request, who, box, getKeys) => {
  if (request.method !== 'GET' || new URL(request.url).pathname !== '/status') return Response.json({ why: 'Not found.' }, { status: 404 })
  if (who.access !== 'owner') return Response.json({ why: 'An owner sets up Haravan.' }, { status: 403 })
  const held = await getKeys(), site = mainShop(box)
  return Response.json({ ready: !!held, since: held?.since ?? null, fetches: !!held?.token, tells: !!held?.token && !!held.location, path: site ? `${pathOf(site)}/webhooks/haravan` : null })
})

export const bridge: OwnBridge = ({ box, inTurn, changed, getKeys, fetch: way, media, kv, reach }) => {
  const photos = createPhotoDesk({ box, inTurn, changed, getKeys, fetch: way, media, kv, reach })
  return {
    open: door(async (request, who, seatBox, seatKeys) => {
      const path = new URL(request.url).pathname
      if (path === '/photos' || path.startsWith('/photos/')) {
        return photos.handle(request, who.id, request.signal)
      }
      return statusDoor(request, who, seatBox, seatKeys)
    }),
  }
}

export default statusDoor
