// origin: siso build. What customers see, for an agent: read what is open and what came in, write a page, make something bookable, answer a
// booking. Whatever opens to the world waits for a person (`opensUp`, may.ts).
import { theirName, theirs } from '../base/theirs.ts'
import { LOOKS, minorDigits, lookFor } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Offer, Plan, Site } from '../base/model.ts'
import { minor } from '../money/sums.ts'
import { fold } from '../base/words.ts'
import { answerVisit, askedFor, canOpen } from '../outside/asks.ts'
import { offered } from '../booking/free.ts'
import { siteOf } from '../doors/keys.ts'
import { clockIn } from '../outside/say.ts'
import { cameOf, draftOf, formsOf, newOffer, openPage, week } from '../outside/sites.ts'
import { shopFront } from './front.ts'
import { helpCentre } from '../help/hand.ts'
import { jobsHand } from '../hiring/hand.ts'
import { newsHand } from '../news/hand.ts'
import { mainShop, shopsOf } from '../shop/shops.ts'
import { addressOf, personBy, pick, rowBy, Wrong } from './names.ts'

type Given = Record<string, unknown>
const PLANS: Plan[] = ['poster', 'split', 'letter', 'board', 'today', 'mosaic'], TEXT = ['title', 'line', 'about', 'place', 'phone', 'email'] as const
const STATES = { asked: 'waits', yes: 'comes', no: 'we said no', off: 'called off', waits: 'waits for a free time' }
const sum = (all: number[]) => all.reduce((n, one) => n + one, 0)
const offerLine = (box: Box, one: Offer) => `offer/${one.id} ${one.name}: ${one.minutes} min${one.price === undefined ? '' : `, ${minor(one.price, box.one('house', 'house')!.currency)}`}, ${one.who.map((id) => box.one('person', id)?.name).join(' or ') || 'nobody named'}${one.books.length ? `, in ${one.books.map((id) => rowName(box, id)).join(' or ')}` : ''}${one.seats > 1 ? `, ${one.seats} at one time` : ''}${one.asks ? ', we say yes first' : ''}. ${one.on ? 'Open' : 'Shut'}.`
function all(box: Box): string {
  const sites = box.all('site'), say = (name: string, site: Site | undefined) => `${name}: ${site?.on ? 'open' : 'shut'}${site ? `, ${sum(week(box, [site]))} this week` : ''}`, waits = askedFor(box)
  return [
    say('front page', siteOf(box, 'front')), say('booking', siteOf(box, 'book')), say('own pages', siteOf(box, 'mine')), say('shop', mainShop(box)), ...shopsOf(box).filter((one) => one.shop?.slug).map((one) => say(`shop “${one.shop!.name}”`, one)), ...formsOf(box).map(({ table, view, site }) => say(`form “${view.name}” of ${table.name}`, site)),
    ...box.all('offer').filter((one) => !one.bin).sort((a, z) => a.order - z.order).map((one) => offerLine(box, one)),
    ...(waits.length ? ['', 'Waiting for our yes:', ...waits.map((one) => `visit/${one.id} ${theirName(one.name)}, ${box.one('offer', one.offer)?.name}, ${clockIn(box, one.start)}${one.note ? `: ${theirs(one.note)}` : ''} (thread/${one.thread})`)] : []),
    ...(sites.some((one) => one.came) ? ['', 'Came in last:', ...sites.flatMap(cameOf).sort((a, z) => z.at - a.at).slice(0, 12).map((one) => { const visit = one.what === 'visit' ? box.one('visit', one.of) : undefined; return visit ? `visit/${visit.id} ${theirName(visit.name)}, ${box.one('offer', visit.offer)?.name}, ${clockIn(box, visit.start)}, ${STATES[visit.state]} (thread/${visit.thread})` : `${one.what}/${one.of} ${one.what === 'row' ? rowName(box, one.of) : box.one('thread', one.of)?.who.name ?? ''}` })] : []),
  ].join('\n')
}
/** Whatever has an address outside, opened by it. */
export const openOutside = (box: Box, of: string, id: string): string | undefined => { const offer = of === 'offer' ? box.one('offer', id) : undefined, visit = of === 'visit' ? box.one('visit', id) : undefined; return offer ? `${offerLine(box, offer)}${offer.about ? `\n${offer.about}` : ''}` : visit ? `${theirName(visit.name)}, ${box.one('offer', visit.offer)?.name}, ${clockIn(box, visit.start)}, ${STATES[visit.state]}${visit.note ? `\n${theirs(visit.note)}` : ''}\nday/${visit.day} thread/${visit.thread}` : of === 'site' && box.one('site', id) ? all(box) : undefined }
const text = (value: unknown) => String(value ?? '').trim()
export function outside(box: Box, given: Given): string {
  const opened = typeof given.open === 'boolean' ? { on: given.open } : {}, base = { by: box.me, at: Date.now() }
  if (given.visit) {
    const id = addressOf(text(given.visit))?.[1] ?? text(given.visit), one = box.one('visit', id)
    if (!one || one.state !== 'asked') throw new Wrong(`${text(given.visit)} is not waiting for an answer.`)
    if (typeof given.yes !== 'boolean') throw new Wrong('Say yes: true or false.')
    answerVisit(box, one, given.yes); return `${given.yes ? 'Said yes' : 'Said no'} to ${one.name}, ${clockIn(box, one.start)}. Tell them with write: thread/${one.thread}`
  }
  if (given.customer) {
    const one = pick(box.all('thread'), (each) => each.who.name, given.customer, 'customer', 'thread')
    if (!canOpen(one)) throw new Wrong(`${one.who.name} has no phone number and no email here, so nobody could tell that it is them.`)
    openPage(box, one, given.open !== false); return `${given.open === false ? 'Shut' : 'Opened'} the page of ${one.who.name}`
  }
  if (given.book) {
    const name = text(given.book), id = addressOf(name)?.[1], had = box.all('offer').find((one) => !one.bin && (one.id === id || fold(one.name) === fold(name))), one = had ?? newOffer(box, { name }), house = box.one('house', 'house')!
    if (id && !had) throw new Wrong(`There is no ${name}.`)
    const list = (value: unknown) => (Array.isArray(value) ? value : value ? [value] : []), number = (key: string, least: number, most: number) => { if (given[key] === undefined) return undefined; const n = Number(given[key]); if (!Number.isFinite(n) || n < least || n > most) throw new Wrong(`${key} is a number from ${least} to ${most}.`); return n }
    const minutes = number('minutes', 5, 1440), price = number('price', 0, 1e9), seats = number('seats', 1, 500)
    const now: Offer = { ...one, ...base, ...opened, ...(given.about ? { about: text(given.about) } : {}), ...(minutes ? { minutes } : {}), ...(price === undefined ? {} : { price: Math.round(price * 10 ** minorDigits(house.currency)) }), ...(seats ? { seats } : {}), ...(given.who ? { who: list(given.who).map((each) => personBy(box, each).id) } : {}), ...(given.rooms ? { books: list(given.rooms).map((each) => rowBy(box, each).id) } : {}), ...(typeof given.asks === 'boolean' ? { asks: given.asks } : {}) }
    box.put('offer', now); return `${had ? 'Changed' : 'Made'} ${offerLine(box, now)}`
  }
  if (!given.page) return all(box)
  if (['help', 'help centre', 'help center', 'tro giup'].includes(fold(text(given.page)))) return helpCentre(box, given)
  if (['newsletter', 'newsletters', 'news', 'thu gui khach'].includes(fold(text(given.page)))) return newsHand(box, given)
  if (['jobs', 'job', 'hiring', 'tuyen dung', 'viec lam'].includes(fold(text(given.page)))) return jobsHand(box, given)
  const wanted = fold(text(given.page)), further = shopsOf(box).find((one) => one.shop?.slug && [fold(one.shop.name ?? ''), one.shop.slug].includes(wanted))
  if (further || ['shop', 'web shop', 'cua hang web'].includes(wanted)) return shopFront(box, given, further)
  const name = fold(text(given.page)), kind = ({ front: 'front', 'front page': 'front', booking: 'book', book: 'book', 'own pages': 'mine' } as Record<string, Site['kind']>)[name], forms = formsOf(box), form = kind ? undefined : forms.find((one) => fold(one.view.name) === name) ?? forms.find((one) => fold(one.view.name).includes(name))
  if (!kind && !form) throw new Wrong(`page is one of: front page, booking, own pages, shop${forms.map((one) => `, ${one.view.name}`).join('')}.`)
  const site = kind ? siteOf(box, kind) ?? draftOf(box, kind) : form!.site ?? draftOf(box, 'form', { id: `form-${form!.table.id}-${form!.view.id}`, table: form!.table.id, view: form!.view.id })
  if (given.layout && !PLANS.includes(given.layout as Plan)) throw new Wrong(`layout is one of ${PLANS.join(', ')}.`)
  if (given.look && !lookFor(text(given.look))) throw new Wrong(`look is a colour as #e4572e, or one of ${LOOKS.join(', ')}.`)
  const said = Object.fromEntries(TEXT.flatMap((key) => (given[key] === undefined ? [] : [[key, text(given[key]) || undefined]])))
  box.put('site', { ...site, ...base, ...said, ...opened, ...(given.layout ? { plan: given.layout as Plan } : {}), ...(given.look ? { look: text(given.look) } : {}) })
  return `${given.open === true ? 'Opened' : given.open === false ? 'Shut' : 'Wrote'} ${text(given.page)}.${kind === 'book' && !offered(box).length ? ' Nothing can be booked yet: make something with book.' : ''}`
}
