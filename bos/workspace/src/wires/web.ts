// origin: siso build. The small chat window for the business's own website: `<script src="…/in/web.js" async></script>`, and nothing else. `web.js?to=nova`, or
// `?to=nova` in the address of the page, says which account of the house they mean.
// The visitor's browser makes a name nobody can guess (32 random bytes) and shows it each time; we keep only what it hashes to.
import { actOf, inOklch } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Lang, Thread, Turn } from '../base/model.ts'
import { spoken } from '../base/spoken.ts'
import { turnsOf } from '../inbox/threads.ts'
import { touchIn } from '../came/touch.ts'
import type { Came, Mail } from './wire.ts'

/** So many in a while from one address, then a pause. */
export function slowed(most: number, per: number) {
  const seen = new Map<string, { n: number; from: number }>()
  return (address: string, now = Date.now()): boolean => {
    if (seen.size > 10_000) for (const [key, one] of seen) if (now - one.from > per) seen.delete(key)
    const one = seen.get(address)
    if (!one || now - one.from > per) { seen.set(address, { n: 1, from: now }); return false }
    one.n += 1
    return one.n > most
  }
}
const TOKEN = /^[\w-]{43}$/
export async function visitor(request: Request): Promise<string | null> {
  const token = request.headers.get('x-visitor') ?? ''
  return TOKEN.test(token) ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map((one) => one.toString(16).padStart(2, '0')).join('') : null
}
/** Any site may ask: there is no cookie in it, only the visitor's own name. */
export const OPEN = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-visitor', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400', 'cross-origin-resource-policy': 'cross-origin', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }

const line = (said: unknown, most: number) => (typeof said === 'string' ? said.trim().slice(0, most) : '')
/** What a visitor sent, or nothing when it is not a message. `id` is theirs, so sent twice it is one. */
export function readWeb(user: string, body: Record<string, unknown>, now = Date.now()): Came | null {
  const words = line(body.words, 4_000), id = line(body.id, 60), name = line(body.name, 80), reach = line(body.reach, 120)
  if (!words || !/^[\w-]{8,60}$/.test(id)) return null
  const phone = reach.includes('@') ? '' : reach.replace(/\D/g, '')
  const link = line(body.to, 60)
  const touch = touchIn(new URLSearchParams(line(body.from, 1_500)), now)
  return { id: `${user.slice(0, 16)}.${id}`, at: now, words, ...(/^[\w-]+$/.test(link) ? { link } : {}), ...(touch ? { touch } : {}), who: { user, ...(name ? { name } : {}), ...(reach.includes('@') ? { handle: reach } : {}), ...(phone.length >= 7 && phone.length <= 15 ? { phone } : {}) } }
}
/** What the visitor may see of it: who answered by the first name, never a note. */
export function shownTo(box: Pick<Box, 'one' | 'all'>, thread: Thread | undefined, after = 0) {
  if (!thread) return []
  return turnsOf(box.all('turn'), thread.id).filter((one) => one.way !== 'note' && one.state !== 'failed' && one.at > after).slice(-200).map((one: Turn) => ({ id: one.id, in: one.way === 'in', at: one.at, words: one.words, ...(one.way === 'out' ? { by: called(box.one('person', one.by)) } : {}), ...(one.files?.length ? { files: one.files.flatMap((id) => { const file = box.one('file', id); return file ? [{ id, name: file.name, type: file.type }] : [] }) } : {}) }))
}
/** They have looked: what we sent is read. */
export const seenUp = (box: Pick<Box, 'all'>, thread: Thread, looked: boolean): NonNullable<Mail['became']> => box.all('turn').filter((one) => one.thread === thread.id && one.way === 'out' && (one.state === 'sent' || (looked && one.state === 'delivered'))).map((one) => ({ id: one.from ?? one.id, key: one.id, state: looked ? 'read' as const : 'delivered' as const }))

const SAYS = {
  en: { open: 'Write to us', send: 'Send', write: 'Write a message', name: 'Your name (optional)', reach: 'Phone or email for follow-up', askPhone: 'Leave a phone number if you would like us to confirm price, stock or delivery.', shut: 'Close', off: 'That did not go. Try again.', here: 'We are here', away: 'We answer as soon as we are back' },
  vi: { open: 'Nhắn cho chúng tôi', send: 'Gửi', write: 'Viết tin nhắn', name: 'Tên của bạn (không bắt buộc)', reach: 'Số điện thoại để shop liên hệ lại', askPhone: 'Để lại số điện thoại nếu bạn muốn shop báo giá, giữ hàng hoặc gọi lại nhé.', shut: 'Đóng', off: 'Chưa gửi được. Hãy thử lại.', here: 'Chúng tôi đang trực tuyến', away: 'Chúng tôi sẽ trả lời ngay khi quay lại' },
}
/** Ask for a phone number only when needed: shop is away or visitor asks about order, price, delivery, stock, warranty or callback. */
const CONTACT_NEEDED_RE = /(?<![\p{L}\p{N}])(?:đặt|dat|mua|lên\s*đơn|len\s*don|chốt|chot|giá|gia|báo\s*giá|bao\s*gia|giao|ship|vận\s*chuyển|van\s*chuyen|bảo\s*hành|bao\s*hanh|đổi\s*trả|doi\s*tra|gọi\s*lại|goi\s*lai|liên\s*hệ|lien\s*he|tư\s*vấn|tu\s*van|tồn\s*kho|ton\s*kho|còn\s*hàng|con\s*hang|order|buy|price|quote|deliver|delivery|shipping|warranty|return|callback|call\s+me|contact)(?![\p{L}\p{N}])/iu
export function needsContact(text: string, here: boolean, hasContact: boolean): boolean {
  if (hasContact) return false
  if (!here) return true
  return CONTACT_NEEDED_RE.test(text)
}
export interface Dress { name: string; look: string; lang: Lang; mark?: string }
/** The whole of it as one script. It draws in a shadow root, so neither the site's styles nor ours touch each other. */
export function script({ name, look, lang, mark }: Dress): string {
  const { fill, on } = actOf(look), given = { name, says: SAYS[lang], mark: mark && /^(https:|data:image\/)/.test(mark) ? mark : '' }
  // "<" is written out, so a name can never end the script it stands in.
  return `${spoken(run)}(${JSON.stringify(given).replace(/</g, '\\u003c')}, ${JSON.stringify(CSS.replace('$ACT', inOklch(fill)).replace('$ON', inOklch(on)).replace('$TINT', `oklch(.955 ${Math.min(fill.c * .18, .03).toFixed(3)} ${fill.h})`))}, document.currentScript && document.currentScript.src)`
}
const CSS = `:host{all:initial;--a:$ACT;--o:$ON;--t:$TINT;--i:#17191d;--m:#667;--g:#fff;--s:#f3f4f6;--h:rgb(23 25 29/.09);position:fixed;inset-inline-end:20px;inset-block-end:calc(20px + var(--lift,0px));z-index:2147483000}
.r{all:initial;display:block;font:15px/1.45 var(--f,system-ui),system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--i)}
*{box-sizing:border-box;font:inherit;color:inherit;margin:0}button{border:0;background:none;cursor:pointer;padding:0}:focus-visible{outline:2px solid var(--a);outline-offset:2px}[hidden]{display:none!important}
.o{width:60px;height:60px;border-radius:50%;background:var(--a);color:var(--o);display:grid;place-items:center;box-shadow:0 6px 24px rgb(0 0 0/.18);margin-inline-start:auto;transition:transform .18s cubic-bezier(.2,.8,.2,1);position:relative}.o:active{transform:scale(.94)}.o svg{width:27px;height:27px}.o b{position:absolute;inset-block-start:-2px;inset-inline-end:-2px;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#d5304f;font-weight:650;font-size:12px;line-height:22px}
.w{width:372px;height:min(600px,calc(100dvh - 116px - var(--lift,0px)));margin-block-end:14px;border-radius:22px;background:var(--g);box-shadow:0 0 0 1px var(--h),0 18px 60px rgb(0 0 0/.2);display:flex;flex-direction:column;overflow:hidden}
header{display:flex;align-items:center;gap:12px;padding:18px 14px 16px 20px;border-block-end:1px solid var(--h)}header img{width:38px;height:38px;border-radius:10px;object-fit:cover}header div{flex:1;min-width:0}header strong{display:block;font-size:19px;font-weight:650;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}header small{font-size:13px;color:var(--m)}header button{width:44px;height:44px;display:grid;place-items:center;border-radius:50%}header button:hover{background:var(--s)}svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
ol{flex:1;overflow-y:auto;list-style:none;padding:18px 16px;display:flex;flex-direction:column;gap:3px;overscroll-behavior:contain}li{max-width:82%;padding:9px 14px;border-radius:19px;background:var(--s);align-self:flex-start;white-space:pre-wrap;overflow-wrap:anywhere}li[data-me]{align-self:flex-end;background:var(--a);color:var(--o)}li[data-new]{margin-block-start:12px}li small{display:block;font-size:12px;color:var(--m);margin-block-end:1px}li img{display:block;max-width:100%;border-radius:12px;margin-block:4px}li a{text-decoration:underline}
form{border-block-start:1px solid var(--h);padding:10px 12px 12px}.n{display:grid;gap:8px;margin-block-end:10px}.n small{font-size:13px;color:var(--m);line-height:1.35}.n input{height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--h);background:var(--g);font-size:16px}.l{display:flex;gap:8px;align-items:flex-end}textarea{flex:1;resize:none;min-height:44px;max-height:120px;padding:10px 14px;border-radius:22px;border:1px solid var(--h);background:var(--g);font-size:16px;field-sizing:content}.l button{width:44px;height:44px;border-radius:50%;background:var(--a);color:var(--o);display:grid;place-items:center;flex:none}form p{color:#b3261e;font-size:13px;padding:0 4px 8px}
@media(max-width:480px){:host([data-up]){inset:0}:host([data-up]) .w{width:100%;height:100dvh;margin:0;border-radius:0}:host([data-up]) .o{display:none}}
@media(prefers-color-scheme:dark){:host{--i:#eceef2;--m:#9aa0ab;--g:#17191d;--s:#24272d;--h:rgb(255 255 255/.1)}}
@media(prefers-reduced-motion:no-preference){.w{animation:w .22s cubic-bezier(.2,.8,.2,1)}@keyframes w{from{opacity:0;transform:translateY(12px) scale(.98)}}}`

/** Runs on somebody else's page, alone: it is sent as text, so it uses nothing from this file. */
function run(has: { name: string; mark: string; says: Record<string, string> }, css: string, src: string) {
  const { says } = has, at = src.replace(/web\.js.*$/, 'web'), own: Record<string, any> = {}, named = (where: string) => (/[?&]to=([\w-]{1,40})/.exec(where) || [])[1]?.toLowerCase()
  let KEY = 'web-chat'
  if (document.querySelector('web-chat')) return
  const keep = (name: string, value?: string) => { try { if (value !== undefined) localStorage.setItem(`${KEY}-${name}`, value); return localStorage.getItem(`${KEY}-${name}`) || own[name] || '' } catch { if (value !== undefined) own[name] = value; return own[name] || '' } }
  // Each account of the house has a talk of its own, and the one they came for stays theirs on the next page.
  const to = named(src) || (named(location.search) ? keep('to', named(location.search)) : keep('to'))
  if (to) KEY = `web-chat-${to}`
  let token = keep('is'), open = false, last = 0, fresh = 0, quick = 0, busy = false, askWho = false, gave = !!keep('gave'), isHere = true
  const needRe = /(?<![\p{L}\p{N}])(?:đặt|dat|mua|lên\s*đơn|len\s*don|chốt|chot|giá|gia|báo\s*giá|bao\s*gia|giao|ship|vận\s*chuyển|van\s*chuyen|bảo\s*hành|bao\s*hanh|đổi\s*trả|doi\s*tra|gọi\s*lại|goi\s*lai|liên\s*hệ|lien\s*he|tư\s*vấn|tu\s*van|tồn\s*kho|ton\s*kho|còn\s*hàng|con\s*hang|order|buy|price|quote|deliver|delivery|shipping|warranty|return|callback|call\s+me|contact)(?![\p{L}\p{N}])/iu
  const el = (tag: string, props: Record<string, any> = {}, ...kids: (Node | string)[]) => { const one = document.createElement(tag); for (const key in props) { if (key in one) (one as any)[key] = props[key]; else one.setAttribute(key, props[key]) } one.append(...kids); return one }
  const icon = (d: string) => { const box = el('span'); box.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return box.firstChild as Node }
  const list = el('ol', { 'aria-live': 'polite' }), wrong = el('p', { hidden: true, role: 'alert' }), here = el('small'), many = el('b', { hidden: true })
  const name = el('input', { placeholder: says.name, 'aria-label': says.name, autocomplete: 'name' }) as HTMLInputElement, reach = el('input', { placeholder: says.reach, 'aria-label': says.reach, autocomplete: 'tel' }) as HTMLInputElement, who = el('div', { className: 'n', hidden: true }, el('small', {}, says.askPhone!), name, reach)
  const text = el('textarea', { rows: 1, placeholder: says.write, 'aria-label': says.write }) as HTMLTextAreaElement
  const form = el('form', {}, wrong, who, el('div', { className: 'l' }, text, el('button', { type: 'submit', 'aria-label': says.send }, icon('M4 12h15M13 6l6 6-6 6')))) as HTMLFormElement
  const shut = el('button', { type: 'button', 'aria-label': says.shut, onclick: () => turn(false) }, icon('M6 6l12 12M18 6L6 18'))
  const pane = el('section', { className: 'w', hidden: true, role: 'dialog', 'aria-label': has.name }, el('header', {}, ...(has.mark ? [el('img', { src: has.mark, alt: '' })] : []), el('div', {}, el('strong', {}, has.name), here), shut), list, form)
  const button = el('button', { type: 'button', className: 'o', 'aria-label': says.open, onclick: () => turn(!open) }, icon('M21 12a8 8 0 0 1-8 8H4l2-3.2A8 8 0 1 1 21 12z'), many)
  const host = document.createElement('web-chat'), root = host.attachShadow({ mode: 'open' })
  host.style.setProperty('--f', getComputedStyle(document.body).fontFamily)
  // The site's own `* { … }` reaches the host and what it hands down; it stops at this one.
  root.append(el('style', {}, css), el('div', { className: 'r' }, pane, button))
  const ask = (path: string, more: RequestInit = {}) => fetch(at + path, { ...more, headers: { ...(token ? { 'x-visitor': token } : {}), ...(more.body ? { 'content-type': 'application/json' } : {}) } })
  const known = new Set<string>(); let before = ''
  const syncWho = () => { who.hidden = gave || !askWho }
  const show = (one: any) => {
    if (known.has(one.id)) return
    known.add(one.id); last = Math.max(last, one.at)
    const side = one.in ? 'me' : one.by || 'us', item = el('li', { ...(one.in ? { 'data-me': '' } : {}), ...(before !== side ? { 'data-new': '' } : {}) })
    if (!one.in && before !== side && one.by) item.append(el('small', {}, one.by))
    for (const part of String(one.words).split(/(https?:\/\/[^\s]+)/)) item.append(/^https?:\/\//.test(part) ? el('a', { href: part, target: '_blank', rel: 'noopener noreferrer' }, part) : part)
    for (const file of one.files || []) void ask(`/file/${file.id}`).then((answer) => (answer.ok ? answer.blob() : null)).then((blob) => { if (!blob) return; const url = URL.createObjectURL(blob); item.append(/^image\//.test(file.type) ? el('img', { src: url, alt: file.name }) : el('a', { href: url, download: file.name }, file.name)); list.scrollTop = list.scrollHeight })
    before = side; list.append(item); list.scrollTop = list.scrollHeight
    if (!one.in && !open) fresh += 1
  }
  const look = async () => {
    clearTimeout(quick)
    if (!busy) {
      busy = true
      try { const answer = await ask(`?after=${last}${open && document.visibilityState !== 'hidden' ? '&seen=1' : ''}`); if (answer.ok) { const { turns, here: on } = await answer.json(); isHere = !!on; here.textContent = on ? says.here! : says.away!; for (const one of turns) show(one); if (!isHere && known.size > 0 && !gave) askWho = true; syncWho(); many.hidden = !fresh; many.textContent = String(fresh) } } catch { /* The next look tries again. */ }
      busy = false
    }
    // Quick while it is open, slow while it waits, not at all for somebody who never wrote.
    if (open || token) quick = window.setTimeout(look, open ? 3500 : 30000)
  }
  function turn(on: boolean) { open = on; pane.hidden = !on; host.toggleAttribute('data-up', on); button.setAttribute('aria-expanded', String(on)); if (on) { fresh = 0; void look(); text.focus() } else button.focus() }
  form.onsubmit = async (event) => {
    event.preventDefault()
    const words = text.value.trim(), contact = reach.value.trim(); if (!words || form.dataset.busy) return
    form.dataset.busy = '1'; wrong.hidden = true
    if (!token) token = keep('is', btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''))
    // One name for one message, however often it is pressed; other words are another one.
    if (form.dataset.words !== words) { delete form.dataset.id; form.dataset.words = words }
    const id = form.dataset.id ||= Array.from(crypto.getRandomValues(new Uint8Array(12)), (one) => one.toString(16).padStart(2, '0')).join('')
    try { const answer = await ask('', { method: 'POST', body: JSON.stringify({ id, words, name: name.value, reach: contact, from: location.search.slice(0, 1500), to }) }); if (!answer.ok) throw new Error((await answer.json()).why); const payload = await answer.json(); isHere = !!payload.here; show(payload.turn); if (contact) { gave = true; keep('gave', '1') } if (!gave && (!isHere || needRe.test(words))) askWho = true; syncWho(); text.value = ''; delete form.dataset.id; void look() }
    catch (error) { wrong.textContent = says.off!; wrong.hidden = false; console.warn(error) }
    delete form.dataset.busy
  }
  text.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); form.requestSubmit() } })
  pane.addEventListener('keydown', (event) => { if (event.key === 'Escape') turn(false) })
  const put = () => { document.body.append(host); if (token) void look() }
  if (document.body) put(); else addEventListener('DOMContentLoaded', put)
}
