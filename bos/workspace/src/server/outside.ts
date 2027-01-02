// origin: siso build. The door of the pages outside (`outside/answer.ts`): what comes in is counted, measured and slowed, what goes out is
// one page with its own small script and nothing of ours in it. Nobody signs in here; the address is the key.
/// <reference path="../base/raw.d.ts" />
import { wornTag } from '@siso-blocks/bos'
import tokens from '@siso-blocks/ui/tokens/default.css?raw'
import looks from '@siso-blocks/bos/looks.css?raw'
import { isOwnDrawing } from '../base/cover.ts'
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { spoken } from '../base/spoken.ts'
import { MOST_TROUBLE, trouble } from '../outside/trouble.ts'
import { safe } from '../base/html.ts'
import { slowed } from '../wires/web.ts'
import { noticed } from '../snags/snags.ts'
import { heldFile, isOdd } from '../hatch/hatch.ts'
import { answer, FILE_BYTES, mayOpen, MOST_FILES, pictures as shownOn, type Answer, type Form } from '../outside/answer.ts'
import { saysNot, typeFor, whyNot, type NotTaken } from '../outside/take.ts'
import { sorry, tooMuch, tr, type Ctx } from '../outside/draw.ts'
import { maySay } from '../outside/after.ts'
import { behind, newKey } from '../doors/keys.ts'
import { formOf } from '../outside/pages.ts'
import css from '../outside/out.css?raw'
import { run } from '../outside/run.ts'
import { deviceOf } from '../print/letters.ts'
import type { Load } from '../print/make.ts'
import { fits, inAddress } from '../print/pictures.ts'
import { fileOf } from '../print/sheet.ts'
import { readsOn } from '../outside/say.ts'
import { limits } from './limits.ts'
import { cameBy, remembers } from '../came/door.ts'
import { answered, keepAnswer, ONCE } from './once.ts'
import type { Keep, Run } from './sql.ts'
import type { StripeDoor } from './stripe.ts'
import { file, type Pictures } from './web.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, KNOWN_FOR = 180 * 86_400, WORDS = 256 * 1024, MB = 1024 * 1024
/** One house has a whole street of addresses of the newer kind: the first half of it is the house. */
export const houseAt = (from: string) => { if (!from.includes(':') || /^::ffff:[\d.]+$/i.test(from)) return from; const [head = '', tail = ''] = from.split('::'), a = head.split(':').filter(Boolean), z = tail.split(':').filter(Boolean); return [...a, ...Array.from({ length: Math.max(0, 8 - a.length - z.length) }, () => '0'), ...z].slice(0, 4).map((one) => one.replace(/^0+(?=.)/, '').toLowerCase()).join(':') }
/** So much in a while, then no more of it. */
function weighed(most: number, per: number) { const seen = new Map<string, { n: number; from: number }>(); return (of: string, size: number, now = Date.now()): boolean => { for (const [key, one] of seen) if (now - one.from > per) seen.delete(key); const one = seen.get(of) ?? { n: 0, from: now }; if (one.n + size > most) return true; one.n += size; seen.set(of, one); return false } }
const hex = async (words: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words)))].map((one) => one.toString(16).padStart(2, '0')).join('')
/** The words and files somebody sent, the same however they are ordered: not the key, and not the clock of the device. */
async function printOf(parts: string[], { form, blobs }: { form: Form; blobs: Map<string, Blob> }) {
  const words = Object.entries(form.values).filter(([name]) => name !== 'once' && name !== 'zone').sort(([a], [z]) => a.localeCompare(z))
  const files = await Promise.all([...blobs.values()].map(async (blob) => new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())).join('.')))
  return JSON.stringify([parts.slice(1), words, files.sort()])
}
/** The pictures of a paper, out of what the server keeps. */
export const pictureIn = (keep: Pick<Keep, 'file'>): Load => async (url) => fits(url.startsWith('kept:') ? await keep.file(url.slice(5)) : inAddress(url))
/** A short name for a picture's address, so the page never says where it came from. */
export const nameFor = (ref: string) => { let a = 0xdeadbeef, z = 0x41c6ce57; for (let i = 0; i < ref.length; i++) { const at = ref.charCodeAt(i); a = Math.imul(a ^ at, 2654435761); z = Math.imul(z ^ at, 1597334677) } return `${(z >>> 0).toString(36)}${(a >>> 0).toString(36)}` }
const SCRIPT = `${spoken(trouble)}('/in/trouble',${MOST_TROUBLE});${spoken(run)}(document.getElementById('o'),{every:20,ask:async(to,form)=>{const got=await fetch('/o/'+to,{headers:{'x-out':'1'},...(form?{method:'POST',body:form}:{})});return got.headers.get('content-type')?.includes('json')?got.json():null},most:${FILE_BYTES},many:${MOST_FILES},lost:(to)=>location.assign('/o/'+to),went:(to,how)=>{if(location.pathname+location.search!=='/o/'+to)history[how==='new'?'pushState':'replaceState'](null,'','/o/'+to)}},location.pathname.slice(3)+location.search);addEventListener('popstate',()=>location.reload());document.getElementById('o').addEventListener('titled',(event)=>{document.title=event.detail});`
/** A file, or the part of it that was asked for. */
function part(one: { bytes: Uint8Array<ArrayBuffer>; type: string }, asked: string | null): Response {
  const whole = file(one), found = /^bytes=(\d*)-(\d*)$/.exec(asked ?? ''), size = one.bytes.byteLength; whole.headers.set('accept-ranges', 'bytes'); if (!found || (!found[1] && !found[2])) return whole
  const from = found[1] ? Number(found[1]) : Math.max(0, size - Number(found[2])), until = found[1] && found[2] ? Math.min(size - 1, Number(found[2])) : size - 1; if (from > until) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
  const headers = new Headers(whole.headers); headers.set('content-range', `bytes ${from}-${until}/${size}`); return new Response(one.bytes.slice(from, until + 1), { status: 206, headers })
}
const STYLE = 'html{background:var(--sys-surface)}body{margin:0}.ws-o{min-block-size:100svh}'
export const DATA = /^data:(image\/(?:png|jpeg|gif|webp|avif));base64,([\w+/=]+)$/
interface Side { keep: Keep; box: Box; inTurn: <T>(run: () => Promise<T>) => Promise<T>; /** Writes this with the next step of the box, or not at all; nothing takes it back. */ beside: (also?: (run: Run) => void) => void; body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>; ours: (request: Request) => boolean; pictures?: Pictures; fonts?: string; /** Who of the house asks, if anybody. */ staff?: (request: Request) => Promise<string | null>; /** Optional Stripe card payment door (off until connected). */ stripe?: StripeDoor }

/** What a page of ours was sent: its words and its files, each looked at before any of it is kept. */
export const sentBy = (body: Side['body']) => async (request: Request, most: number): Promise<{ form: Form; blobs: Map<string, File>; size: number; /** The files we do not take: none of it is kept then, and they are told which and why. */ lost: { name: string; why: NotTaken }[] } | null> => {
  const type = request.headers.get('content-type') ?? '', bytes = /^(multipart\/form-data|application\/x-www-form-urlencoded)/.test(type) ? await body(request, most) : null, given = bytes && (await new Response(bytes, { headers: { 'content-type': type } }).formData().catch(() => null))
  if (!given) return null
  const form: Form = { values: {}, files: {} }, blobs = new Map<string, File>(), lost: { name: string; why: NotTaken }[] = []
  for (const [name, value] of given) {
    if (typeof value === 'string') { const all = (form.values[name] ??= []); if (all.length < 80) all.push(value); continue }
    const type = typeFor(value), all = (form.files[name] ??= [])
    if (!value.size) continue
    const not = whyNot(value, blobs.size >= 12 ? MOST_FILES : all.length, MOST_FILES)
    if (not) { lost.push({ name: value.name.replace(/[\p{Cc}/\\]/gu, ' '), why: not }); continue }
    const id = newId() + newId(); all.push({ id, name: value.name.replace(/[\p{Cc}/\\]/gu, ' ').slice(0, 120), type, size: value.size, ...(isOdd(type, new Uint8Array(await value.slice(0, 400).arrayBuffer())) ? { odd: true } : {}) }); blobs.set(id, value)
  }
  return { form, blobs, size: [...blobs.values()].reduce((sum, one) => sum + one.size, 0), lost }
}
export function openSide({ keep, box, inTurn, beside, body, ours, pictures = async () => null, fonts = '', staff = async () => null, stripe }: Side) {
  const looking = slowed(400, MINUTE), drawing = slowed(20, MINUTE), knocking = slowed(150, 10 * MINUTE), kept = limits(keep, 'out'), sending = kept.fair('send', 100, 800, HOUR), booking = kept.fair('book', 15, 120, HOUR), trying = kept.slowed('try', 6, 15 * MINUTE), tried = kept.slowed('tried', 30, HOUR), visits = kept.ahead('visits'), theirs = weighed(60 * MB, HOUR), all = weighed(1024 * MB, 24 * HOUR)
  let policy: Promise<string> | undefined
  /** `chat`: where the one other script of a page comes from. */
  const headers = async (chat = '') => ({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'content-security-policy': await (policy ??= crypto.subtle.digest('SHA-256', new TextEncoder().encode(SCRIPT)).then((sum) => `default-src 'none'; img-src 'self' https: data:; font-src 'self'; style-src 'unsafe-inline'; script-src 'sha256-${btoa(String.fromCharCode(...new Uint8Array(sum)))}'; connect-src 'self'; media-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`)).then((rules) => (chat ? rules.replace("script-src ", `script-src ${chat} `) : rules)) })
  const paper = (got: Answer, front: boolean, chat = '') => { const house = box.one('house', 'house')!; return `<!doctype html><html lang="${house.lang}" ${wornTag(house.look, house.letters, house)}${house.mode === 'system' ? '' : ` data-mode="${safe(house.mode)}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${front ? '' : '<meta name="robots" content="noindex">'}<title>${safe(got.title)}</title><style>${fonts}${tokens}${looks}${css}${STYLE}</style></head><body><div id="o">${got.html}</div><script>${SCRIPT}</script>${chat && '<script src="/in/web.js" async></script>'}</body></html>` }
  /** Whose page this device may open: a cookie that goes nowhere but to that one address. */
  async function knows(request: Request, key: string): Promise<string | null> {
    const token = /(?:^|;\s*)out=([\w-]{24})/.exec(request.headers.get('cookie') ?? '')?.[1], kept = token && (await keep.secrets.get(`out/${await hex(token)}`))
    if (!kept) return null
    const one = JSON.parse(kept) as { thread: string; key: string; at: number }
    return one.key === key && Date.now() - one.at < KNOWN_FOR * 1000 ? one.thread : null
  }
  return async function outside(request: Request, path: string, address: string): Promise<Response> {
    if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { allow: 'GET, HEAD, POST' } })
    const url = new URL(request.url), script = request.headers.get('x-out') === '1', bare = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } }); let parts: string[]
    try { parts = path.split('/').filter(Boolean).map(decodeURIComponent) } catch { return bare(404) }
    const key = parts[0] ?? '', q = Object.fromEntries(url.searchParams)
    // Whoever is signed in has a budget of their own; the others share the one of their address.
    const from = houseAt(address), one_ = await staff(request), whom = one_ ? `me ${one_}` : from
    if (looking(whom)) return new Response(null, { status: 429, headers: { 'retry-after': '60' } })
    if (request.method === 'POST' && !ours(request)) return bare(403)
    await kept.ready()
    const found = behind(box, key), known = found && 'thread' in found ? await knows(request, key) : null, files = (!!found && 'site' in found && !!formOf({ box }, found.site)?.fields.some((one) => one.type === 'file' || one.type === 'picture')) || !!known || (!!found && 'hatch' in found) || (!!found && 'made' in found) || (!!found && 'bought' in found && parts[1] === 'wrong' && maySay(found.bought))
    const cardOn = (await stripe?.isOn()) ?? false
    // If a Stripe webhook never arrived, check pending payment on the next look.
    if (stripe && cardOn && !parts[1] && request.method === 'GET' && found) {
      const hint = q.session_id
      if ('letter' in found && found.letter.on.of === 'bill') await stripe.checkPending('bill', found.letter.on.id, hint)
      else if ('visit' in found) await stripe.checkPending('visit', found.visit.id, hint)
      else if ('thread' in found && known === found.thread.id && found.thread.row) {
        for (const bill of box.all('bill')) if (bill.way === 'in' && bill.row === found.thread.row && bill.state === 'sent') await stripe.checkPending('bill', bill.id, hint)
      }
    }
    let zone = q.zone
    const on = (): Ctx => ({ box, now: Date.now(), key, zone: readsOn(box, zone), href: (to) => `/o/${to}`, known: (thread) => thread === known, mine: (visit) => visits.has(from, visit), file: (id) => `/o/${key}/f/${id}`, from: address, device: deviceOf(request.headers.get('user-agent') ?? ''), staff: !!one_, came: cameBy(request, remembers(box)), cardOn,
      pic: (ref) => (!ref || isOwnDrawing(ref) ? undefined : /^(https:\/\/|\/(?!\/))[^\s"'<>]+$/.test(ref) ? ref : `/o/${key}/i/${nameFor(ref)}`),
      slow: (what) => (what === 'gate' ? trying(`${whom} ${key}`) || tried(key) : (what === 'book' ? booking : sending)(whom, key, !!one_)) })
    /** Said to a person: on a page of its own, or beside what they wrote. */
    const no = async (status: number, words: string) => (script ? new Response(JSON.stringify({ why: words }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }) : new Response(paper({ html: sorry(on(), words, found ? key : undefined), title: words, status }, false), { status, headers: await headers() }))
    // Nothing is read for an address where nothing is, nor for somebody who has sent too much already.
    if (request.method === 'POST' && !found) return no(404, tr(on())('This page is not open, or not any more.', 'Trang này không mở, hoặc không còn mở nữa.'))
    if (request.method === 'POST' && knocking(whom)) return no(429, tooMuch(on()))
    const sent = request.method === 'POST' ? await sentBy(body)(request, files ? MOST_FILES * FILE_BYTES + WORDS : WORDS) : undefined
    // Whoever works here hears of it: that customer wanted something and did not get it here.
    if (files && (sent === null || sent?.lost.length)) void inTurn(async () => { noticed(box, 'outside', '/o', 'Upload', box.one('house', 'house')!.lang === 'vi' ? 'Tệp của khách không vào được' : 'A file from a customer did not come in', '', Date.now(), { who: from, sent: true }); await box.settled() }).catch((error) => console.error(error))
    if (sent === null) return no(413, tr(on())('That is too big to send here.', 'Nội dung này quá lớn để gửi tại đây.'))
    if (sent?.lost.length) return no(415, saysNot(sent.lost, MOST_FILES, tr(on())('en', 'vi') === 'vi'))
    if (sent?.size && (theirs(whom, sent.size) || all('', sent.size))) return no(429, tooMuch(on()))
    zone = sent?.form.values.zone?.[0] ?? q.zone
    if (!sent && parts.length === 3 && parts[1] === 'i') {
      const ref = [...shownOn(on(), key)].find((one) => nameFor(one) === parts[2]), own = ref && DATA.exec(ref), one = !ref ? null : own ? { type: own[1]!, bytes: Uint8Array.from(atob(own[2]!), (each) => each.charCodeAt(0)) } : ref.startsWith('kept:') ? await keep.file(ref.slice(5)) : await pictures(ref)
      return one && /^image\/(png|jpeg|gif|webp|avif)$/.test(one.type) ? file(one) : bare(404)
    }
    if (!sent && parts.length === 2 && parts[1] === 'pdf') {
      if (!found || !('letter' in found)) return bare(404)
      if (drawing(whom)) return new Response(null, { status: 429, headers: { 'retry-after': '60' } })
      const { letterFile } = await import('../print/make.ts'), { sheet } = found.letter, bytes = await letterFile(box, found.letter, pictureIn(keep))
      return new Response(request.method === 'HEAD' ? null : bytes, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileOf(sheet))}`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } })
    }
    if (!sent && parts.length === 3 && parts[1] === 'f') {
      const one = mayOpen(on(), key, parts[2]!) ? await keep.file(parts[2]!) : null
      if (!one) return bare(404)
      // The film that was made for them plays where it stands, and a phone asks for it piece by piece.
      if (found && 'commission' in found && /^video\/(mp4|webm|quicktime)$/.test(one.type)) return part(one, request.headers.get('range'))
      const answer = file(one)
      // Only a picture is shown; anything else is saved, never opened as a page of ours.
      if (!/^image\/(png|jpeg|gif|webp|avif)$/.test(one.type)) { answer.headers.set('content-type', 'application/octet-stream'); answer.headers.set('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(box.one('file', parts[2]!)?.name ?? 'file')}`) }
      return answer
    }
    // Start a Stripe Hosted Checkout session for a bill link, booking deposit, or customer bill.
    if (sent && parts.length === 2 && parts[1] === 'pay') {
      if (!stripe || !cardOn || !found) return no(404, tr(on())('Card payment is not set up here.', 'Thanh toán bằng thẻ chưa được bật tại đây.'))
      let target: { kind: 'bill' | 'visit'; id: string } | null = null
      if ('letter' in found && found.letter.on.of === 'bill') target = { kind: 'bill', id: found.letter.on.id }
      else if ('visit' in found) target = { kind: 'visit', id: found.visit.id }
      else if ('thread' in found && known === found.thread.id && found.thread.row) {
        const billId = sent.form.values.bill?.[0] ?? ''
        const bill = box.one('bill', billId)
        if (bill && bill.way === 'in' && bill.row === found.thread.row) target = { kind: 'bill', id: bill.id }
      }
      if (!target) return no(404, tr(on())('Nothing left to pay here.', 'Không còn khoản nào cần trả tại đây.'))
      const started = await stripe.startCheckout({ kind: target.kind, id: target.id, all: sent.form.values.all?.[0] === '1', origin: url.origin, returnPath: `/o/${key}` }).catch(() => null)
      if (!started) return no(502, tr(on())('Could not open card payment right now. Try again in a moment.', 'Chưa mở được trang thanh toán thẻ lúc này. Hãy thử lại sau ít phút.'))
      return new Response(null, { status: 303, headers: { location: started.url, 'cache-control': 'no-store' } })
    }
    // One after another: of two who press the same hour at once, the second finds it taken. The same form sent again gets the same answer.
    const got = sent ? await inTurn(async () => {
      const once = sent.form.values.once?.[0] ?? '', ask = found && ONCE.test(once) ? { key: `${key}/${once}`, fingerprint: await printOf(parts, sent) } : null
      const before = ask && await answered<Answer>(keep, ask)
      if (before) return before === 'other' ? null : before.kept
      await box.settled()
      const was = box.saving
      let said!: Answer
      // One step of the box: the rows and the answer to them are written together, or neither.
      box.together(() => {
        said = answer(on(), parts, q, sent.form)
        if (ask && said.status < 400) beside(keepAnswer(ask, said))
      })
      beside()
      for (const [id, blob] of sent.blobs) if (box.one('file', id) || heldFile(box, id)) await keep.putFile(id, { bytes: new Uint8Array(await blob.arrayBuffer()), type: typeFor(blob), by: '' })
      const saved = await box.settled(), made = said.status === 200 && box.all('visit').find((one) => one.key === said.to)
      if (made) visits.add(from, made.id, made.end)
      // Nothing is promised that is not written down.
      if (saved !== was && saved.state !== 'saved') throw new Error(`From outside, not kept: ${saved.state === 'refused' ? saved.why : saved.state}`)
      return said
    }) : answer(on(), parts, q)
    if (!got) return no(409, tr(on())('This was already sent. Open the page again to send something else.', 'Nội dung này đã được gửi. Hãy mở lại trang để gửi nội dung khác.'))
    if (got.ics) return new Response(got.ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="booking.ics"', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })
    const more: Record<string, string> = {}
    if (got.knows) { const token = newKey(); await keep.secrets.put(`out/${await hex(token)}`, JSON.stringify({ thread: got.knows, key, at: Date.now() })); more['set-cookie'] = `out=${token}; Path=/o/${key}; HttpOnly; SameSite=Lax; Max-Age=${KNOWN_FOR}${url.protocol === 'https:' ? '; Secure' : ''}` }
    if (script) return new Response(JSON.stringify({ html: got.html, title: got.title, to: got.to }), { status: got.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...more } })
    // Without the script a form that was taken leads on, so that looking again does not send it again.
    if (sent && got.to && got.status === 200) return new Response(null, { status: 303, headers: { location: `/o/${got.to}`, 'cache-control': 'no-store', ...more } })
    const front = !!found && 'site' in found && found.site.kind === 'front'
    const chat = front && await keep.secrets.get('wire/web') !== null ? `${url.origin}/in/web.js` : ''
    return new Response(request.method === 'HEAD' ? null : paper(got, front, chat), { status: got.status, headers: { ...(await headers(chat)), ...(front ? {} : { 'x-robots-tag': 'noindex, nofollow' }), ...more } })
  }
}
