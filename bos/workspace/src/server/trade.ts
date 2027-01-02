// origin: siso build. The door of the page of a customer who buys all year (`trade/sheet.ts`). They come in with a code that was sent to the address we
// have, or a link that works once. From then on one row is theirs, and every answer is worked out for that row alone: what is somebody else's is
// answered like what never was. No page of it has a script.
/// <reference path="../base/raw.d.ts" />
import { minorDigits, wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import type { Box } from '../base/box.ts'
import type { BuyerRole } from '../base/model.ts'
import { safe } from '../base/html.ts'
import { samePhone, sureOf } from '../base/phones.ts'
import { newKey } from '../doors/keys.ts'
import { deviceOf, sha256 } from '../print/letters.ts'
import { dayKey } from '../fields/values.ts'
import { again, BULK_MOST, MOST, previewBalance, send as sendIn, sign, take, type Said } from '../trade/acts.ts'
import { BULK_MAX_BYTES, readBulk } from '../trade/bulk.ts'
import { addCompanyPerson, approveCompanyOrder, BUYER_ROLES, companyApprovalsOf, companyPeopleOf, editCompanyPerson, hasTeam, roleOf } from '../trade/company.ts'
import { accordOf, frontOf, isIn, isPartner, orderOf, ordersOf, placesOf, pricesOf, quoteOf, sentOf, statementOf } from '../trade/mine.ts'
import { applyPartner, askQuery, requestPayoutChange, setOnBoard } from '../partners/acts.ts'
import { registerKnown } from '../partners/known.ts'
import { buyerOf } from '../trade/terms.ts'
import { stateAt } from '../trade/sent.ts'
import css from '../trade/page.css?raw'
import { accordSheet, approvalsSheet, BACK, companySheet, doorSheet, frontSheet, goneSheet, joinOf, joinSheet, linkSheet, orderSheet, ordersSheet, placesSheet, pricesSheet, quoteSheet, sentSheet, slowSheet, statementSheet, type On, type Sheet } from '../trade/sheet.ts'
import { CODE_LASTS, IN_LASTS, type Latch } from './latch.ts'
import { limits } from './limits.ts'
import { houseAt } from './outside.ts'
import type { Post } from './send.ts'
import type { Keep } from './sql.ts'
import type { StripeDoor } from './stripe.ts'
import { openTries } from './tries.ts'

/** So many may wait for an answer at once: more than that is no person asking. */
const WAITING = 100
const MINUTE = 60_000, HOUR = 60 * MINUTE, WORDS = 32 * 1024, BULK_WORDS = 140 * 1024, TOKEN = /^[\w-]{43}$/, ID = /^[\w-]{1,80}$/
const RULES = "default-src 'none'; img-src 'self' data: https:; font-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
/** Told to nobody else, and still said to us: with no referrer at all a browser hides from us that a form came from our own page. */
const LINES = { 'cache-control': 'no-store', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex', 'content-security-policy': RULES }
interface Side { keep: Pick<Keep, 'secrets'>; box: Box; latch: Latch; inTurn: <T>(run: () => Promise<T>) => Promise<T>; body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>; ours: (request: Request) => boolean; /** Sends it off, whenever that is. */ send: (one: Post) => Promise<unknown>; owner: () => string; fonts?: string; stripe?: StripeDoor }

/** Whose address it is. One that two of them have opens neither: nobody comes in as somebody else by it.
 *  Checks both active company people (for multi-buyer roles/limits) and the company's own row contact fields. */
export function knownBy(box: Box, said: string): { row: string; person?: string; way: 'email' | 'sms'; to: string } | undefined {
  const who = said.trim(), mail = who.toLowerCase(), isMail = who.includes('@'), sure = isMail ? undefined : sureOf(box, who), found: { row: string; person?: string; to: string }[] = []
  if (!who || who.length > 120 || (!isMail && !sure)) return
  const to = isMail ? mail : `+${sure!.replace(/\D/g, '')}`
  for (const buyer of box.all('buyer')) {
    const { id } = buyer
    if (!isIn(box, id)) continue
    const peopleHits = (buyer.people ?? []).filter((one) => !one.off && (isMail ? !!one.email?.trim() && one.email.trim().toLowerCase() === mail : !!one.phone?.trim() && samePhone(sureOf(box, one.phone) ?? one.phone, sure!)))
    if (peopleHits.length > 1) return undefined
    if (peopleHits.length === 1) { found.push({ row: id, person: peopleHits[0]!.id, to }); continue }
    const row = box.one('row', id)!, fields = box.one('table', row.table)?.fields ?? []
    if (fields.some((one) => { const value = row.values[one.id]; return typeof value === 'string' && !!value.trim() && (isMail ? one.type === 'email' && value.trim().toLowerCase() === mail : one.type === 'phone' && samePhone(sureOf(box, value) ?? value, sure!)) })) found.push({ row: id, to })
  }
  return found.length === 1 ? { ...found[0]!, way: isMail ? 'email' : 'sms' } : undefined
}

function parseMinorLimit(raw: string, currency: string): number | undefined | 'bad' {
  const clean = raw.trim()
  if (!clean) return undefined
  const digits = minorDigits(currency)
  const m = digits === 0 ? /^(\d+)$/.exec(clean) : new RegExp(`^(\\d+)(?:\\.(\\d{1,${digits}}))?$`).exec(clean)
  if (!m) return 'bad'
  const whole = m[1]!, frac = (m[2] ?? '').padEnd(digits, '0')
  const minor = BigInt(whole) * 10n ** BigInt(digits) + BigInt(frac || '0')
  const cents = Number(minor)
  return minor <= BigInt(Number.MAX_SAFE_INTEGER) && Number.isSafeInteger(cents) && cents >= 0 ? cents : 'bad'
}

export async function openTrade({ keep, box, latch, inTurn, body, ours, send, owner, fonts = '', stripe }: Side) {
  const tries = await openTries(keep, 'trade'), kept = limits(keep, 'trade'), looking = kept.slowed('look', 600, 5 * MINUTE), sending = kept.slowed('send', 120, 10 * MINUTE), asking = kept.slowed('ask', 10, HOUR), written = kept.slowed('code', 3, HOUR), many = kept.slowed('codes', 8, HOUR), ordering = kept.slowed('order', 20, HOUR), joining = kept.slowed('join', 5, HOUR), knowning = kept.slowed('known', 10, HOUR)
  /** Per-session staged counts so searching My prices keeps picked items. Scoped strictly to (session hash, row). */
  const staged = new Map<string, { row: string; counts: Map<string, number> }>()
  const stagedFor = (key: string | null, row: string): Map<string, number> | undefined => { if (!key) return; const one = staged.get(key); return one && one.row === row && one.counts.size ? new Map(one.counts) : undefined }
  const setStaged = (key: string | null, row: string, counts: Map<string, number>) => { if (!key) return; if (!counts.size) { staged.delete(key); return } if (staged.size >= 500) staged.delete(staged.keys().next().value!); staged.set(key, { row, counts: new Map(counts) }) }
  const words = (en: string, vi: string) => (box.one('house', 'house')!.lang === 'vi' ? vi : en)
  const SAID: Record<Said, [string, string]> = {
    moved: ['A price has changed since you opened this page. Look again, then send it.', 'Giá đã thay đổi từ khi bạn mở trang. Hãy xem lại rồi gửi.'], gone: ['It is not here any more.', 'Không còn nữa.'], old: ['There is a newer one. Read it again below.', 'Đã có bản mới hơn. Hãy đọc lại bên dưới.'], over: ['Its last day is over.', 'Đã hết hiệu lực.'], closed: ['That is answered already.', 'Đã được trả lời rồi.'], name: ['Write your name, and tick the box.', 'Hãy ghi họ tên và đánh dấu vào ô.'], none: ['Say how many you want.', 'Hãy ghi số lượng.'],
    yes: ['Thank you. It is an order now.', 'Cảm ơn bạn. Đây đã là đơn hàng.'], took: ['Thank you. We look at it and write to you.', 'Cảm ơn bạn. Chúng tôi xem và sẽ báo lại.'], signed: ['Thank you. It is signed.', 'Cảm ơn bạn. Đã ký xong.'],
    company: ['This total is above your spending limit. Ask an approver in your company to approve it first.', 'Tổng tiền này vượt hạn mức chi tiêu của bạn. Hãy nhờ người duyệt trong công ty duyệt trước.'],
  }
  const DONE = {
    ordered: ['We have your order, and will confirm it.', 'Chúng tôi đã nhận đơn và sẽ xác nhận.'], asked: ['Thank you. We look at that sale and answer within five days.', 'Cảm ơn bạn. Chúng tôi xem lại đơn đó và trả lời trong năm ngày.'], account: ['Thank you. We check the new account with you before we use it.', 'Cảm ơn bạn. Chúng tôi sẽ xác nhận tài khoản mới với bạn trước khi dùng.'],
    listed: ['Your name is on the list.', 'Tên bạn đã có trong danh sách.'], unlisted: ['Your name is off the list.', 'Tên bạn đã được bỏ khỏi danh sách.'],
    approved: ['Approved for your company.', 'Đã duyệt cho công ty của bạn.'], added: ['Person added to your company.', 'Đã thêm người vào công ty của bạn.'], saved: ['Saved.', 'Đã lưu.'],
    needsApproval: ['Saved and waiting for approval inside your company.', 'Đã lưu và đang chờ duyệt nội bộ trong công ty của bạn.'],
  } as const
  return async function trade(request: Request, path: string, address: string): Promise<Response> {
    const { method } = request, post = method === 'POST', bare = (status: number, more: Record<string, string> = {}) => new Response(null, { status, headers: { ...LINES, ...more } })
    if (!['GET', 'HEAD', 'POST'].includes(method)) return bare(405, { allow: 'GET, HEAD, POST' })
    const from = houseAt(address), url = new URL(request.url), house = box.one('house', 'house'); if (!house) return bare(404)
    // Until one customer has a page there is nothing here, and no door to it.
    const joins = path.replaceAll('/', '') === 'join' ? joinOf(house) : undefined
    if (!joins && !box.all('buyer').some((one) => isIn(box, one.id))) return bare(404)
    await kept.ready()
    if (looking(from)) return bare(429, { 'retry-after': '60' })
    if (post && !ours(request)) return bare(403)
    const on: On = { house, href: (to) => (to ? `/t/${to}` : '/t'), once: newKey() }, secure = url.protocol === 'https:' ? '; Secure' : ''
    const cookie = (name: string) => new RegExp(`(?:^|;\\s*)${name}=([\\w-]{43})(?:;|$)`).exec(request.headers.get('cookie') ?? '')?.[1]
    const hold = (name: string, value: string, where: string, ms: number) => `${name}=${value}; Path=${where}; Max-Age=${value ? Math.floor(ms / 1000) : 0}; HttpOnly; SameSite=Lax${secure}`
    const turn = (to: string, ...set: string[]) => { const said = bare(303, { location: to }); for (const one of set) said.headers.append('set-cookie', one); return said }
    const draw = ({ html, title, status }: Sheet, ...set: string[]) => {
      const text = `<!doctype html><html lang="${house.lang}" ${wornTag(house.look, house.letters, house)}${house.mode === 'system' ? '' : ` data-mode="${safe(house.mode)}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${safe(title)}</title><style>${fonts}${tokens}${looks}${css}body{margin:0}</style></head><body>${html}</body></html>`
      const said = new Response(method === 'HEAD' ? null : text, { status, headers: { ...LINES, 'content-type': 'text/html; charset=utf-8' } }); for (const one of set) said.headers.append('set-cookie', one); return said
    }
    let parts: string[]; try { parts = path.split('/').filter(Boolean).map(decodeURIComponent) } catch { parts = ['?', '?', '?'] }
    const token = cookie('trade'), sessionKey = token ? sha256(token) : null, sess = token ? await latch.session(token) : null
    const rawRow = sess && isIn(box, sess.row) ? sess.row : null
    const actor = rawRow && sess?.person ? buyerOf(box, rawRow)?.people?.find((one) => one.id === sess.person && !one.off) : undefined
    const row = rawRow && (!sess?.person || !!actor) ? rawRow : null, [at = '', id = ''] = parts, device = deviceOf(request.headers.get('user-agent') ?? '')
    if (post && sending(from)) return draw(slowSheet(on, !!row))
    const isBulkCheck = post && at === 'prices' && id === 'bulk' && parts.length === 2
    const bytes = post ? await body(request, isBulkCheck ? BULK_WORDS : WORDS) : undefined
    if (bytes === null) {
      if (isBulkCheck && row) return draw(pricesSheet(on, pricesOf(box, row), '', house.currency, { places: placesOf(box, row), bulk: { ok: [], bad: [], total: 0, currency: house.currency, text: '', tooBig: true } }))
      return bare(413)
    }
    const contentType = request.headers.get('content-type') ?? ''
    const form = new URLSearchParams(bytes && /^application\/x-www-form-urlencoded/.test(contentType) ? new TextDecoder().decode(bytes) : ''), said = (name: string, most = 120) => (form.get(name) ?? '').slice(0, most)
    const begin = (made: string) => turn('/t', hold('trade', made, '/', IN_LASTS), hold('trade-ask', '', '/t', 0))

    // Anybody may ask to be a partner. Who is known already is told the same as everybody, and nobody is let in by it: an owner says yes first.
    if (joins) {
      if (!post) return draw(joinSheet(on, joins, { done: url.searchParams.get('said') === 'joined' }))
      if (joining(from)) return draw(slowSheet(on, false))
      const name = said('name', 100).trim(), contact = said('contact').trim(), why = said('why', 500).trim()
      if (name.length < 2 || !(contact.includes('@') ? /^\S+@\S+\.\S+$/.test(contact) : contact.replace(/\D/g, '').length >= 7)) return draw(joinSheet(on, joins, { said: words('Write your name, and an email or a phone number that reaches you.', 'Hãy ghi tên và email hoặc số điện thoại liên hệ được.') }))
      return inTurn(async () => {
        await box.settled(); if (box.all('buyer').filter((one) => stateAt(one.partner) === 'asked').length >= WAITING) return draw(slowSheet(on, false))
        applyPartner(box, { name, contact, ...(why ? { why } : {}) }); await box.settled(); return turn('/t/join?said=joined')
      })
    }
    // Coming in. A link is only looked at when it is opened: whatever reads a letter before they do must not use it up.
    if (at === 'in' && parts.length === 2 && TOKEN.test(id)) {
      if (!post) return draw((await latch.isLink(id)) ? linkSheet(on, id) : doorSheet(on, { said: words('That link was used already, or is too old. Ask us for a new one, or have a code sent.', 'Đường dẫn đã dùng hoặc quá cũ. Hãy xin đường dẫn mới, hoặc nhận mã.') }))
      const made = await latch.use(id, device); return made && isIn(box, made.row) ? begin(made.token) : turn('/t')
    }
    if (post && at === 'ask' && parts.length === 1) {
      if (asking(from)) return draw(slowSheet(on, false))
      const known = knownBy(box, said('who')), { ticket, code } = await latch.ask(known?.row ?? null, known?.person)
      // Whoever asks is answered before anything is sent, and in the same words: how long it takes says nothing either.
      // Whoever asks over and over uses up their own turns, not those of the firm: that has more of them, for all who ask together.
      if (known && !written(`${from} ${known.row}`) && !many(known.row)) void send({ once: `trade.${sha256(ticket).slice(0, 24)}`, way: known.way, to: known.to, head: words('Your code', 'Mã của bạn'), words: words(`${code} is your code for ${house.name}. It works for ten minutes. Nobody here will ever ask you for it.`, `${code} là mã của bạn tại ${house.name}. Mã dùng được trong mười phút. Không ai ở đây hỏi bạn mã này.`), kind: 'code', about: known.row, by: owner(), alone: false, until: Date.now() + CODE_LASTS }).catch((error) => console.error(error))
      return draw(doorSheet(on, { step: 'code' }), hold('trade-ask', ticket, '/t', CODE_LASTS))
    }
    if (post && at === 'code' && parts.length === 1) {
      const ticket = cookie('trade-ask'), tried = await tries.take(ticket ?? 'none', address)
      if (tried.wait) return draw(slowSheet(on, false))
      const made = ticket ? await latch.enter(ticket, said('code', 20).replace(/\D/g, ''), device) : null
      if (!made || !isIn(box, made.row)) return draw(doorSheet(on, { step: 'code', said: words('That is not the code, or it is too old.', 'Mã không đúng hoặc đã hết hạn.') }))
      tried.right(); return begin(made.token)
    }
    if (post && at === 'out') { if (sessionKey) staged.delete(sessionKey); if (token) await latch.leave(token); return turn('/t', hold('trade', '', '/', 0)) }
    if (!row) return at || post ? turn('/t') : draw(doorSheet(on))

    // From here on they are in, and `row` is all they are.
    on.sends = isPartner(box, row); on.onlyPartner = on.sends && !ordersOf(box, row).length; on.origin = url.origin; on.cardOn = (await stripe?.isOn()) ?? false
    on.team = hasTeam(buyerOf(box, row)) || !!actor
    if (actor) on.actor = { id: actor.id, name: actor.name, role: roleOf(actor), ...(actor.limit !== undefined ? { limit: actor.limit } : {}) }
    const none = () => draw(goneSheet(on)), told = url.searchParams.get('said') ?? ''
    const message: readonly [string, string] | undefined = Object.hasOwn(SAID, told) ? SAID[told as Said] : Object.hasOwn(DONE, told) ? DONE[told as keyof typeof DONE] : undefined
    const saying = message && words(...message)
    if (post && parts.length === 3 && at === 'orders' && ID.test(id) && parts[2] === 'pay') {
      if (!stripe || !on.cardOn || !orderOf(box, row, id)) return none()
      const started = await stripe.startCheckout({ kind: 'order', id, all: said('all') === '1', origin: url.origin, returnPath: `/t/orders/${id}` }).catch(() => null)
      return started ? turn(started.url) : draw(orderSheet(on, orderOf(box, row, id)!, placesOf(box, row), words('Could not open card payment right now. Try again in a moment.', 'Chưa mở được trang thanh toán thẻ lúc này. Hãy thử lại sau ít phút.')))
    }
    if (parts.length > 2 || (parts.length === 2 && !ID.test(id))) return none()
    if (post) {
      const yes = said('yes') === '1', name = said('name'), after = (to: string, what: Said | keyof typeof DONE) => (what === 'gone' ? none() : turn(`/t/${to}?said=${what}`))
      const nOf = (lead: string) => new Map([...form].flatMap(([key, value]) => (key.startsWith(lead) && /^\d{1,12}$/.test(value) ? [[key.slice(2), Number(value)] as const] : []))), once = said('once', 64), as = once ? { as: `t${sha256(`${row} ${once}`).slice(0, 32)}` } : {}
      if (at === 'sent' && id === 'known') return inTurn(async () => {
        await box.settled()
        const view = sentOf(box, row); if (!view) return none()
        if (knowning(row)) return draw(slowSheet(on, true))
        const res = registerKnown(box, row, { name: said('name', 100), contact: said('contact', 120), need: said('need', 200), knows: said('knows') === '1' })
        if (!res.ok && res.error === 'empty') return draw(sentSheet(on, view, words('Write their name and phone or email.', 'Hãy ghi tên và số điện thoại hoặc email.')))
        return draw(sentSheet(on, view, words('Thank you. We received it.', 'Cảm ơn bạn. Chúng tôi đã nhận thông tin.')))
      })
      if (at === 'sent' && ['query', 'payout', 'board'].includes(id)) return inTurn(async () => {
        await box.settled(); const view = sentOf(box, row); if (!view) return none(); if (ordering(row)) return draw(slowSheet(on, true))
        const again = (text: string) => draw(sentSheet(on, sentOf(box, row)!, text)), done = async (what: keyof typeof DONE) => ((await box.settled()).state === 'refused' ? again(words('That did not work. Please tell us directly.', 'Chưa gửi được. Hãy báo trực tiếp cho chúng tôi.')) : turn(`/t/sent?said=${what}`))
        if (id === 'query') {
          // Only a sale of theirs, and one question at a time about it.
          const line = view.lines?.find((one) => one.order === said('order', 80)); if (!line) return none()
          if (line.status === 'disputed') return done('asked')
          return askQuery(box, row, line.order, said('why', 500)) ? done('asked') : again(words('Write what is wrong.', 'Hãy ghi chỗ chưa đúng.'))
        }
        if (id === 'board') { if (!view.board) return none(); const yes = said('on') === '1'; setOnBoard(box, row, yes, said('alias', 40)); return done(yes ? 'listed' : 'unlisted') }
        const holder = said('holder', 100).trim(), bank = said('bank', 100).trim(), account = said('account', 40).trim()
        if (!holder || !bank || account.replace(/\W/g, '').length < 4) return again(words('Write the name, the bank and the number.', 'Hãy ghi chủ tài khoản, ngân hàng và số tài khoản.'))
        requestPayoutChange(box, row, { how: 'bank', holder, bank, account }); return done('account')
      })
      if (at === 'prices' && id === 'bulk') {
        let rawBulk = '', tooBig = false
        if (/^multipart\/form-data/i.test(contentType) && bytes) {
          try {
            const fd = await new Response(bytes, { headers: { 'content-type': contentType } }).formData()
            const file = fd.get('file')
            if (file instanceof File && file.size > 0) { if (file.size > BULK_MAX_BYTES) tooBig = true; else rawBulk = await file.text() }
            else rawBulk = String(fd.get('bulk') ?? '')
          } catch { rawBulk = '' }
        } else {
          rawBulk = form.get('bulk') ?? ''
        }
        const bulk = tooBig ? { ok: [], bad: [], total: 0, currency: house.currency, text: '', tooBig: true as const } : readBulk(box, row, rawBulk)
        const allPrices = pricesOf(box, row), counts = stagedFor(sessionKey, row)
        const bulkCounts = new Map(bulk.ok.map(one => [one.id, one.count]))
        return draw(pricesSheet(on, allPrices, '', house.currency, {
          places: placesOf(box, row), counts, staged: allPrices, bulk,
          bulkBalance: previewBalance(box, row, bulkCounts, BULK_MOST),
          balance: previewBalance(box, row, counts ?? new Map()),
        }))
      }
      if (at === 'prices' && !id) return inTurn(async () => {
        await box.settled()
        const isBulk = form.get('bulk') === '1', limit = isBulk ? BULK_MOST : MOST
        const counts = new Map([...nOf('n-')].filter(([, n]) => n > 0 && n <= limit))
        if (form.get('step') === 'keep') {
          setStaged(sessionKey, row, counts)
          const allPrices = pricesOf(box, row)
          return draw(pricesSheet(on, allPrices, '', house.currency, { places: placesOf(box, row), counts, staged: allPrices, balance: previewBalance(box, row, counts), said: words('Kept in your order. You can search for more items.', 'Đã giữ trong đơn. Bạn có thể tìm thêm sản phẩm.') }))
        }
        if (ordering(row)) return draw(slowSheet(on, true))
        if (said('preview') === '1') {
          const allPrices = pricesOf(box, row)
          return draw(pricesSheet(on, allPrices, '', house.currency, { places: placesOf(box, row), place: said('place'), note: said('note', 300), counts, staged: allPrices, balance: previewBalance(box, row, counts, limit) }))
        }
        const made = sendIn(box, row, { counts, seen: nOf('s-'), place: said('place'), note: said('note', 300), most: limit, ...(actor ? { actor } : {}), ...as })
        if (typeof made === 'string') return made === 'gone' ? none() : draw(pricesSheet(on, pricesOf(box, row), '', house.currency, { places: placesOf(box, row), counts, said: words(...SAID[made]) }))
        if ((await box.settled()).state === 'refused') return draw(pricesSheet(on, pricesOf(box, row), '', house.currency, { places: placesOf(box, row), counts, said: words(...SAID.closed) }))
        if (sessionKey) staged.delete(sessionKey)
        return turn(`/t/orders/${made.id}?said=${made.company?.need ? 'needsApproval' : 'ordered'}`)
      })
      if (at === 'approvals' && id) return inTurn(async () => {
        await box.settled()
        const res = approveCompanyOrder(box, row, id, actor)
        if (res === 'gone' || res === 'role' || res === 'self') {
          const msg = res === 'self' ? words('You cannot approve your own order. Ask another approver in your company.', 'Bạn không thể tự duyệt đơn của mình. Hãy nhờ người duyệt khác trong công ty.') : words('You are not allowed to approve this.', 'Bạn không có quyền duyệt mục này.')
          return draw(approvalsSheet(on, companyApprovalsOf(box, row), msg, 403))
        }
        if (res === 'closed') return draw(approvalsSheet(on, companyApprovalsOf(box, row), words('This is already settled.', 'Mục này đã xử lý xong.'), 409))
        if ((await box.settled()).state === 'refused') return draw(approvalsSheet(on, companyApprovalsOf(box, row), words(...SAID.closed), 409))
        const backTo = said('back', 20)
        return turn(backTo === 'order' ? `/t/orders/${id}?said=approved` : backTo === 'quote' ? `/t/quotes/${id}?said=approved` : '/t/approvals?said=approved')
      })
      if (at === 'company' && id === 'add') return inTurn(async () => {
        await box.settled()
        const limit = parseMinorLimit(said('limit', 40), house.currency)
        if (limit === 'bad') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words('Spending limit must be a non-negative number.', 'Hạn mức phải là số từ 0 trở lên.'), 400))
        const roleRaw = said('role', 20) as BuyerRole, role = BUYER_ROLES.includes(roleRaw) ? roleRaw : 'buyer'
        const res = addCompanyPerson(box, row, actor, { name: said('name', 100), email: said('email', 120), phone: said('phone', 40), role, ...(limit !== undefined ? { limit } : {}) })
        if (res === 'role') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words('Only a company admin can add people.', 'Chỉ quản trị công ty mới thêm được người.'), 403))
        if (typeof res === 'string') {
          const msgs: Record<string, [string, string]> = {
            name: ['Write a name (at least 2 letters).', 'Hãy ghi họ tên (ít nhất 2 ký tự).'],
            contact: ['Write a valid email or phone number.', 'Hãy ghi email hoặc số điện thoại hợp lệ.'],
            limit: ['Spending limit must be a non-negative number.', 'Hạn mức phải là số từ 0 trở lên.'],
            many: ['Twenty people at one company is the most.', 'Tối đa hai mươi người trong một công ty.'],
            dup: ['Someone in your company already uses that email or phone.', 'Email hoặc số điện thoại này đã có người trong công ty dùng.'],
          }
          return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words(...(msgs[res] ?? msgs.name!)), 400))
        }
        if ((await box.settled()).state === 'refused') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words(...SAID.closed), 409))
        return turn('/t/company?said=added')
      })
      if (at === 'company' && id) return inTurn(async () => {
        await box.settled()
        const limit = parseMinorLimit(said('limit', 40), house.currency)
        if (limit === 'bad') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words('Spending limit must be a non-negative number.', 'Hạn mức phải là số từ 0 trở lên.'), 400))
        const roleRaw = said('role', 20) as BuyerRole
        const res = editCompanyPerson(box, row, actor, id, { role: roleRaw, ...(limit !== undefined ? { limit } : {}), off: said('off', 5) === '1' })
        if (res === 'role' || res === 'gone') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words('You are not allowed to edit this person.', 'Bạn không có quyền sửa người này.'), 403))
        if (res === 'admin') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words('Your company must keep at least one active admin.', 'Công ty phải giữ ít nhất một quản trị đang hoạt động.'), 409))
        if (res === 'limit') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words('Spending limit must be a non-negative number.', 'Hạn mức phải là số từ 0 trở lên.'), 400))
        if ((await box.settled()).state === 'refused') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, words(...SAID.closed), 409))
        return turn('/t/company?said=saved')
      })
      if (!id) return none()
      return inTurn(async () => {
        await box.settled(); let answer: Response
        if (at === 'quotes') {
          if (!quoteOf(box, row, id)) answer = none()
          else {
            const res = yes ? take(box, row, id, { n: Number(said('n', 9)), name, ...(actor ? { actor } : {}) }) : 'name'
            if (res === 'company') {
              await box.settled()
              return draw(quoteSheet(on, quoteOf(box, row, id)!, words(...SAID.company), 409))
            }
            answer = after(`quotes/${id}`, res)
          }
        }
        else if (at === 'agreements') answer = after(`agreements/${id}`, !accordOf(box, row, id) ? 'gone' : yes ? sign(box, row, id, { seal: said('seal'), name, from: address, on: device }) : 'name')
        else if (at === 'orders') {
          if (!orderOf(box, row, id)) return none()
          const counts = new Map([...form].flatMap(([key, value]) => (key.startsWith('n-') && /^[1-9]\d{0,3}$/.test(value) && Number(value) <= MOST ? [[key.slice(2), Number(value)] as const] : [])))
          if (counts.size && ordering(row)) return draw(slowSheet(on, true))
          const made = again(box, row, id, { counts, seen: nOf('s-'), place: said('place'), ...(actor ? { actor } : {}), ...as }); answer = typeof made === 'string' ? after(`orders/${id}`, made) : after(`orders/${made.id}`, made.company?.need ? 'needsApproval' : 'ordered')
        } else answer = none()
        if ((await box.settled()).state === 'refused') return turn(`/t/${at}/${id}?said=closed`)
        return answer
      })
    }
    if (!at) return draw(on.onlyPartner ? sentSheet(on, sentOf(box, row)!, saying) : frontSheet(on, frontOf(box, row), saying))
    if (id) {
      if (at === 'orders') {
        if (stripe && on.cardOn && orderOf(box, row, id)) await stripe.checkPending('order', id, url.searchParams.get('session_id') ?? undefined)
        const one = orderOf(box, row, id); return one ? draw(orderSheet(on, one, placesOf(box, row), saying)) : none()
      }
      if (at === 'quotes') {
        if (stripe && on.cardOn && orderOf(box, row, id)) await stripe.checkPending('order', id, url.searchParams.get('session_id') ?? undefined)
        const one = quoteOf(box, row, id); return one ? draw(quoteSheet(on, one, saying)) : none()
      }
      if (at === 'agreements') { const one = accordOf(box, row, id); return one ? draw(accordSheet(on, one, saying)) : none() }
      return none()
    }
    if (at === 'orders') return draw(ordersSheet(on, ordersOf(box, row)))
    if (at === 'prices') { const q = (url.searchParams.get('q') ?? '').slice(0, 80), keptCounts = stagedFor(sessionKey, row); return draw(pricesSheet(on, pricesOf(box, row, q), q, house.currency, { places: placesOf(box, row), balance: previewBalance(box, row, keptCounts ?? new Map()), ...(keptCounts ? { counts: keptCounts, staged: pricesOf(box, row) } : {}) })) }
    if (at === 'approvals') return draw(approvalsSheet(on, companyApprovalsOf(box, row), saying))
    if (at === 'company') return draw(companySheet(on, companyPeopleOf(box, row), house.currency, saying))
    if (at === 'sent') { const one = sentOf(box, row); return one ? draw(sentSheet(on, one, saying)) : none() }
    if (at === 'statement') { const m = Number(url.searchParams.get('m')), months = BACK.includes(m) ? m : 3, day = new Date(); day.setMonth(day.getMonth() - months); return draw(statementSheet(on, statementOf(box, row, dayKey(day.getTime())), months)) }
    if (at === 'places') return draw(placesSheet(on, placesOf(box, row)))
    return none()
  }
}
