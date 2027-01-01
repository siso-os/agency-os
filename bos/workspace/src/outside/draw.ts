// origin: siso build. What a customer sees, as HTML: the server sends it, a page of the workspace shows the same in a window. Everything a
// person wrote goes through `safe`, and only what is named here is ever shown.
import { faceDress } from '@siso-blocks/bos'
import { portraitOf } from '@siso-blocks/ui'
import { isOwnDrawing } from '../base/cover.ts'
import type { Box } from '../base/box.ts'
import type { Came, Field, House, Offer, Piece, Plan, Row, Site, Table } from '../base/model.ts'
import { safe } from '../docs/html.ts'
import { DAY, dayAfter, dayIn, wallOf } from '../calendar/times.ts'
import { shown } from '../base/phones.ts'
import { hoursOf } from '../inbox/threads.ts'
import { minor } from '../money/sums.ts'
import { empty, list, say } from '../fields/values.ts'
import { isWord, logoTag, weekdayOf, wornTag } from '@siso-blocks/bos'
import { DRAWINGS, ICON, drawing } from './art.ts'
import { isOpenNow, nextOpen, offered, timesFor, type Slot } from '../booking/free.ts'
import { renderStorefrontJsonLd } from './json-ld.ts'
import { HM, sayIn } from './say.ts'

export interface Ctx { box: Box; now: number; /** The clock the customer reads. */ zone: string; key: string
  /** Where an address of ours leads. */
  href: (to: string) => string
  /** Where a picture can be fetched from: a name of the kit, `kept:…`, an address. */
  pic: (ref: string | undefined) => string | undefined; file: (id: string) => string | undefined
  /** What brought this browser here (`came/`). */ came?: Came
  /** This device has said whose page it is. */
  known: (thread: string) => boolean
  /** So often from here, and then a pause. */
  slow: (what: 'gate' | 'send' | 'book') => boolean
  /** Where the one who asks sits, and in front of what: it stands under a signature. */
  from?: string; device?: string
  /** Somebody who works here looks at it: that is not the other side opening it. */
  staff?: boolean
  /** This booking came from where this one comes from. Not said: it did. */
  mine?: (visit: string) => boolean
  /** Somebody writes in it: names to press, handles to move. */
  edit?: boolean
  /** Card payments (Stripe) are connected on this server. Off until connected. */
  cardOn?: boolean }
export const PLANS: Plan[] = ['poster', 'split', 'letter', 'board', 'today', 'mosaic']
export const PIECES: Piece[] = ['about', 'book', 'photos', 'goods', 'faces', 'when', 'where', 'ask']
export const houseOf = (on: Ctx): House => on.box.one('house', 'house')!
export const tr = (on: Ctx) => (en: string, vi: string) => (houseOf(on).lang === 'vi' ? vi : en)
export const time = (on: Ctx, at: number, how: Intl.DateTimeFormatOptions = HM, zone = on.zone) => sayIn(houseOf(on).lang, zone, at, how)
export const go = (on: Ctx, to: string, inside: string, cls = '', more = '') => `<a${cls ? ` class="${cls}"` : ''} href="${safe(on.href(to))}" data-go="${safe(to)}"${more}>${inside}</a>`
export const price = (on: Ctx, cents: number | undefined) => (cents === undefined ? '' : cents ? safe(minor(cents, houseOf(on).currency, true)) : tr(on)('Free', 'Miễn phí'))
export const long = (on: Ctx, minutes: number) => { const t = tr(on), hours = Math.floor(minutes / 60), rest = minutes % 60; return hours ? `${hours} ${t('h', 'giờ')}${rest ? ` ${rest}` : ''}` : `${rest} ${t('min', 'phút')}` }
export const art = (on: Ctx, cover: string | undefined, at = 50, or = 'hills') => { const url = isOwnDrawing(cover) ? undefined : on.pic(cover); return url ? `<img src="${safe(url)}" alt="" style="object-position:50% ${Math.round(at)}%">` : drawing(cover?.startsWith('drawn:') ? cover.slice(6) : or) }
export const face = (on: Ctx, id: string | undefined, cls = '') => { const one = on.box.one('person', id); if (!one) return ''; const url = on.pic(one.photo) || portraitOf(one.name, faceDress(houseOf(on), () => true)); return `<span class="ws-o-face ${cls}"><img src="${safe(url)}" alt=""></span>` }
export const nameOf = (on: Ctx, site?: Site) => site?.title || houseOf(on).name
/** By day or by night, when somebody said which; else as the reader's own device has it. */
const modeOf = (house: House, own?: Site) => own?.mode ?? (house.mode === 'system' ? undefined : house.mode)
const mark = (on: Ctx) => logoTag(houseOf(on).logo, houseOf(on).name, isWord(houseOf(on).logo) ? 30 : 34, modeOf(houseOf(on), on.box.all('site').find((one) => one.kind === 'front'))) || `<i class="ws-o-mark" aria-hidden="true">${safe([...houseOf(on).name][0] ?? '')}</i>`
const pen = (on: Ctx, key: string, words: string, or: string) => (on.edit ? ` data-edit="${key}" data-or="${safe(or)}"` : '') + `>${safe(words)}`
/** How wide the longest word is, in letters: a name is set as large as it fits, and never cut in the middle. */
export const wide = (words: string) => ` style="--n:${Math.max(4, ...words.split(/[\s-]+/).map((one) => [...one.normalize('NFC')].reduce((sum, letter) => sum + (/[\p{Lu}mw&@]/u.test(letter) ? 1.25 : 1), 0))).toFixed(1)}"`
/** The page itself wears the look: it may be another than the one inside the house. */
export function page(on: Ctx, inside: string, { site, plan = 'plain', cls = '' }: { site?: Site; plan?: string; cls?: string } = {}) {
  const house = houseOf(on), front = on.box.all('site').find((one) => one.kind === 'front'), own = site?.look ? site : front, mode = modeOf(house, own)
  return `<div class="ws-o ${cls}" ${wornTag(own?.look ?? house.look, house.letters)}${mode ? ` data-mode="${mode}"` : ''} data-plan="${plan}" data-zone="${safe(on.zone)}" lang="${house.lang}"><div class="ws-o-in">${inside}</div></div>`
}
/** The way back, small, on every page behind the first. */
export function top(on: Ctx, to?: string) { const front = on.box.all('site').find((one) => one.kind === 'front' && one.on); const home = `${mark(on)}${isWord(houseOf(on).logo) ? '' : `<b>${safe(nameOf(on, front))}</b>`}`; return `<nav class="ws-o-top">${to ? go(on, to, ICON.back, 'ws-o-round', ` aria-label="${tr(on)('Back', 'Quay lại')}"`) : ''}${front ? go(on, front.key, home, 'ws-o-home') : `<span class="ws-o-home">${home}</span>`}</nav>` }

/** What of a row may ever be shown: never a link, a number to ring or an address, which could be somebody else's. */
const PLAIN = new Set<Field['type']>(['text', 'long', 'number', 'money', 'percent', 'date', 'choice', 'choices', 'check', 'url', 'rating', 'sum', 'person', 'picture'])
export const mayShow = (one: Field) => PLAIN.has(one.type)
export const tableOf = (on: Ctx, site: Site | undefined): Table | undefined => on.box.one('table', site?.table)
/** Rows shown on the front: those with a name, newest order as the table has it. */
export const goodsOf = (on: Ctx, site: Site): Row[] => { const table = tableOf(on, site), first = table?.fields[0]; return table && first ? on.box.all('row').filter((one) => one.table === table.id && !one.bin && !empty(one.values[first.id])).sort((a, z) => a.order - z.order).slice(0, 24) : [] }
/** Where a booking of this begins, from the page one stands on. */
const booking = (on: Ctx, site: Site, offer?: Offer) => `${site.key}${site.kind === 'front' ? '/book' : ''}${offer ? `/${offer.id}` : ''}`
const firstFree = (on: Ctx, offer: Offer, who?: string): Slot | undefined => { for (let day = 0; day < Math.min(offer.ahead, 28); day += 7) { const found = timesFor(on.box, offer, on.now + day * DAY, on.now + (day + 7) * DAY, { now: on.now, ...(who ? { who } : {}) })[0]; if (found) return found } }
/** "Today 14:30", "Fri 14:30". */
export const soonest = (on: Ctx, at: number) => `${dayWord(on, at)} ${time(on, at)}`
const dayWord = (on: Ctx, at: number) => { const today = dayIn(on.now, on.zone), day = dayIn(at, on.zone), t = tr(on); return day === today ? t('Today', 'Hôm nay') : day === dayAfter(today) ? t('Tomorrow', 'Ngày mai') : time(on, at, Math.abs(at - on.now) < 6 * DAY ? { weekday: 'short' } : { weekday: 'short', day: 'numeric', month: 'short' }) }

export function offers(on: Ctx, site: Site, who?: string): string {
  const t = tr(on)
  return `<div class="ws-o-offers">${offered(on.box).filter((one) => !who || one.who.includes(who)).map((one) => { const free = firstFree(on, one, who); return go(on, `${booking(on, site, one)}${who ? `?who=${encodeURIComponent(who)}` : ''}`, `<span class="ws-o-pic">${art(on, one.picture, 50, DRAWINGS[one.order % DRAWINGS.length])}</span><span class="ws-o-what"><b>${safe(one.name)}</b><small>${long(on, one.minutes)}${free ? ` · <em>${safe(soonest(on, free.at))}</em>` : ` · ${t('Full', 'Hết chỗ')}`}</small></span><span class="ws-o-price">${price(on, one.price)}</span><span class="ws-o-go">${ICON.on}</span>`, 'ws-o-offer') }).join('')}</div>`
}
export function status(on: Ctx): { open: boolean; words: string; short: string } {
  const house = houseOf(on), t = tr(on), now = isOpenNow(house, on.now), next = now ? undefined : nextOpen(house, on.now)
  return now ? { open: true, short: t('Open', 'Đang mở'), words: t(`Open until ${time(on, now.until, HM, house.zone)}`, `Mở đến ${time(on, now.until, HM, house.zone)}`) } : { open: false, short: t('Closed', 'Đang đóng'), words: next ? t(`Opens ${sayIn('en', house.zone, next.from, { weekday: 'long' })} ${time(on, next.from, HM, house.zone)}`, `Mở lại ${sayIn('vi', house.zone, next.from, { weekday: 'long' })} ${time(on, next.from, HM, house.zone)}`) : t('Closed', 'Đang đóng') }
}
const reach = (on: Ctx, site: Site) => { const t = tr(on), phone = site.phone?.replace(/[^\d+]/g, ''), place = site.place; return `<div class="ws-o-reach">${place ? `<a class="ws-o-btn" data-soft href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(place)}" target="_blank" rel="noopener noreferrer">${ICON.pin}${t('Directions', 'Chỉ đường')}</a>` : ''}${phone ? `<a class="ws-o-btn" data-soft href="tel:${safe(phone)}">${ICON.phone}${safe(/^\+?\d{9,}$/.test(phone) ? (phone.startsWith('+') ? shown(phone) : site.phone) : site.phone)}</a>` : ''}${site.email ? `<a class="ws-o-btn" data-soft href="mailto:${safe(site.email)}">${ICON.mail}${safe(site.email)}</a>` : ''}</div>` }
export const trap = '<div class="ws-o-nobody" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>'
export const field = (name: string, label: string, how: { type?: string; value?: string; need?: boolean; auto?: string; long?: boolean; most?: number; wrong?: string } = {}) => `<label class="ws-o-field"${how.wrong ? ' data-wrong' : ''}><span>${safe(label)}</span>${how.long ? `<textarea name="${name}" rows="3" maxlength="${how.most ?? 2000}"${how.need ? ' required' : ''}>${safe(how.value)}</textarea>` : `<input name="${name}" type="${how.type ?? 'text'}" value="${safe(how.value)}" maxlength="${how.most ?? 160}"${how.auto ? ` autocomplete="${how.auto}"` : ''}${how.type === 'tel' ? ' inputmode="tel"' : ''}${how.need ? ' required' : ''}>`}${how.wrong ? `<small role="alert">${safe(how.wrong)}</small>` : ''}</label>`

/** What one part of the front holds. Nothing to show, no part. */
function part(on: Ctx, site: Site, id: Piece): { head: string; html: string } | null {
  const t = tr(on), house = houseOf(on), box = on.box
  switch (id) {
    case 'about': return site.about || on.edit ? { head: '', html: `<p class="ws-o-about"${pen(on, 'about', site.about ?? '', t('What you do, in your own words', 'Bạn làm gì, bằng lời của bạn'))}</p>` } : null
    case 'book': return offered(box).length ? { head: t('Book', 'Đặt lịch'), html: offers(on, site) } : null
    case 'photos': { const all = (site.photos ?? []).flatMap((one) => { const url = on.pic(one); return url ? [url] : [] }); return all.length ? { head: '', html: `<div class="ws-o-photos" data-many="${Math.min(all.length, 5)}">${all.slice(0, 5).map((url) => `<img src="${safe(url)}" alt="" loading="lazy">`).join('')}</div>` } : null }
    case 'goods': {
      const table = tableOf(on, site), rows = goodsOf(on, site)
      if (!table || !rows.length) return null
      const may = table.fields.filter((one) => site.fields?.includes(one.id) && mayShow(one) && one.type !== 'person'), picture = may.find((one) => one.type === 'picture'), cost = may.find((one) => one.type === 'money'), rest = may.filter((one) => one !== picture && one !== cost && one !== table.fields[0]).slice(0, 2)
      return { head: safe(table.name), html: `<div class="ws-o-goods">${rows.map((row, n) => go(on, `${site.key}/ask/${row.id}`, `<span class="ws-o-pic">${art(on, picture && list(row.values[picture.id])[0], 50, DRAWINGS[n % DRAWINGS.length])}</span><b>${safe(say(box, table, row, table.fields[0]!))}</b>${rest.map((one) => { const words = say(box, table, row, one); return words ? `<small>${safe(words)}</small>` : '' }).join('')}${cost ? `<span class="ws-o-price">${safe(say(box, table, row, cost))}</span>` : ''}`)).join('')}</div>` }
    }
    case 'faces': { const all = (site.faces ?? []).flatMap((who) => { const one = box.one('person', who); return one && !one.left ? [one] : [] }); return all.length ? { head: t('Who you will meet', 'Người bạn sẽ gặp'), html: `<ul class="ws-o-faces">${all.map((one) => `<li>${face(on, one.id)}<b>${safe(one.name)}</b><small>${safe(one.role)}</small></li>`).join('')}</ul>` } : null }
    case 'when': {
      const hours = hoursOf(house), today = weekdayOf(dayIn(on.now, house.zone)), now = status(on)
      return { head: t('Opening hours', 'Giờ mở cửa'), html: `<p class="ws-o-now" data-open="${now.open}">${safe(now.words)}</p><ol class="ws-o-week">${[1, 2, 3, 4, 5, 6, 7].map((day) => `<li${day === today ? ' data-today' : ''}${hours.days.includes(day) ? '' : ' data-shut'}><span>${safe(sayIn(house.lang, 'UTC', wallOf('2024-01-01') + (day - 1) * DAY, { weekday: 'long' }))}</span><b>${hours.days.includes(day) ? `${hours.from}–${hours.until}` : t('Closed', 'Nghỉ')}</b></li>`).join('')}${Object.entries(hours.other ?? {}).filter(([day]) => day >= dayIn(on.now, house.zone) && day <= dayAfter(dayIn(on.now, house.zone), 30)).sort().map(([day, own]) => `<li data-other${own ? '' : ' data-shut'}><span>${safe(sayIn(house.lang, 'UTC', wallOf(day), { weekday: 'short', day: 'numeric', month: 'long' }))}</span><b>${own ? `${own.from}–${own.until}` : t('Closed', 'Nghỉ')}</b></li>`).join('')}</ol>` }
    }
    case 'where': return site.place || site.phone || site.email || on.edit ? { head: t('Where', 'Địa chỉ'), html: `<p class="ws-o-place"${pen(on, 'place', site.place ?? '', t('Your address', 'Địa chỉ của bạn'))}</p>${reach(on, site)}` } : null
    case 'ask': return { head: t('Write to us', 'Nhắn cho chúng tôi'), html: askForm(on, site) }
  }
}
/** Something did not go as it should: said in one line, on a page of ours. */
export const sorry = (on: Ctx, words: string, to?: string) => page(on, `${top(on, to)}<main class="ws-o-gone"><h1>${safe(words)}</h1></main>`)
export const tooMuch = (on: Ctx) => tr(on)('That was a lot at once. Try again in a few minutes.', 'Gửi quá nhiều lần. Hãy thử lại sau vài phút.')
export function askForm(on: Ctx, site: Site, had: Record<string, string> = {}, wrong: Record<string, string> = {}, of = '') {
  const t = tr(on), to = `${site.key}/ask${of ? `/${of}` : ''}`
  return `<form class="ws-o-form" method="post" action="${safe(on.href(to))}" data-to="${safe(to)}">${trap}<div class="ws-o-pair">${field('name', t('Your name', 'Tên của bạn'), { need: true, auto: 'name', value: had.name, wrong: wrong.name })}${field('reach', t('Phone or email', 'Điện thoại hoặc email'), { need: true, value: had.reach, wrong: wrong.reach })}</div>${field('words', t('What can we do for you?', 'Bạn cần gì?'), { long: true, need: true, value: had.words, wrong: wrong.words })}<button class="ws-o-btn" type="submit">${t('Send', 'Gửi')}${ICON.on}</button></form>`
}
export const partsOf = (site: Site) => { const own = site.parts ?? []; return [...own, ...PIECES.filter((id) => !own.some((one) => one.id === id)).map((id) => ({ id, off: false }))] }
const TOOLS = { up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', off: '<path d="M4 4l16 16M9.5 5.4A10 10 0 0 1 21.5 12a14 14 0 0 1-2.6 3.4M6.2 7.2A14 14 0 0 0 2.5 12a10 10 0 0 0 13 5.6"/>' }
const tools = (on: Ctx, id: Piece) => { const t = tr(on), name = { up: t('Move up', 'Đưa lên'), down: t('Move down', 'Đưa xuống'), off: t('Take off the page', 'Bỏ khỏi trang') }; return on.edit ? `<div class="ws-o-tools">${(['up', 'down', 'off'] as const).map((what) => `<button type="button" data-do="${what}:${id}" aria-label="${name[what]}" title="${name[what]}"><svg class="ws-o-i" viewBox="0 0 24 24">${TOOLS[what]}</svg></button>`).join('')}</div>` : '' }

export function front(on: Ctx, site: Site): string {
  const t = tr(on), plan = site.plan ?? 'poster', can = offered(on.box).length > 0, now = status(on), { logo, name } = houseOf(on), mine = logoTag(logo, name, isWord(logo) ? 58 : 64, plan === 'board' || plan === 'mosaic' ? 'colour' : modeOf(houseOf(on), site)), said = `<h1${wide(nameOf(on, site))}${pen(on, 'title', nameOf(on, site), t('Your name', 'Tên của bạn'))}</h1>`
  // A logo with the name in it stands where the name would, unless this page goes by another.
  const h1 = !mine ? said : isWord(logo) && nameOf(on, site) === name ? `<h1 class="ws-o-logo">${mine}</h1>` : `<div class="ws-o-logo">${mine}</div>${said}`
  const line = site.line || on.edit ? `<p class="ws-o-line"${pen(on, 'line', site.line ?? '', t('One line about you', 'Một dòng về bạn'))}</p>` : '', live = `<span class="ws-o-now" data-open="${now.open}">${safe(now.words)}</span>`
  const act = can ? go(on, booking(on, site), `${t('Book', 'Đặt lịch')}${ICON.on}`, 'ws-o-btn') : `<a class="ws-o-btn" href="#ws-o-ask">${t('Write to us', 'Nhắn cho chúng tôi')}${ICON.on}</a>`, picture = `<div class="ws-o-art">${art(on, site.cover, site.coverAt)}</div>`
  const some = partsOf(site).flatMap(({ id, off }) => { const one = off ? null : part(on, site, id); return one ? [{ id, ...one }] : [] }), body = some.map(({ id, head, html }) => `<section class="ws-o-part" data-part="${id}" id="ws-o-${id}">${tools(on, id)}${head ? `<h2>${head}</h2>` : ''}<div>${html}</div></section>`).join('')
  const bar = `<div class="ws-o-bar">${act}</div>`
  const own: Record<Plan, () => string> = {
    poster: () => `<header>${picture}<div class="ws-o-plate">${live}${h1}${line}${act}</div></header><main>${body}</main>`,
    split: () => `<header>${picture}</header><main><div class="ws-o-hello">${live}${h1}${line}${act}</div>${body}</main>`,
    letter: () => `<main><header>${picture}${h1}${line}${live}</header>${body}</main>`,
    board: () => `<header><div class="ws-o-hello">${live}${act}</div>${h1}${line}</header><main>${body}</main><footer>${picture}</footer>`,
    today: () => `<header><div class="ws-o-hello">${h1}${line}</div><p class="ws-o-big" data-open="${now.open}">${safe(now.words)}</p>${can ? `<div class="ws-o-next">${offered(on.box).slice(0, 4).map((one) => { const free = timesFor(on.box, one, on.now, on.now + 5 * DAY, { now: on.now }), day = free[0] && dayIn(free[0].at, on.zone); return day ? `<div><b>${safe(one.name)}<em>${safe(dayWord(on, free[0]!.at))}</em></b><span>${free.filter((slot) => dayIn(slot.at, on.zone) === day).slice(0, 5).map((slot) => go(on, `${booking(on, site, one)}?at=${slot.at}`, time(on, slot.at), 'ws-o-time')).join('')}</span></div>` : '' }).join('')}</div>` : ''}</header>${picture}<main>${body}</main>`,
    mosaic: () => `<header class="ws-o-tile">${h1}${line}${act}</header>${picture}<div class="ws-o-tile ws-o-tile-now" data-open="${now.open}"><b>${safe(now.short)}</b><span>${safe(now.words)}</span></div>${body}`,
  }
  const jsonLd = on.edit ? '' : renderStorefrontJsonLd({ ...on, formatField: (table, row, field) => say(on.box, table, row, field) }, site)
  return page(on, `${own[plan]()}${bar}${jsonLd}`, { site, plan })
}
