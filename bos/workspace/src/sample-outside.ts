// origin: siso build. The made-up company's side for customers: a front page, five things to book, one customer who follows her job, a form.
import { GROUNDS } from '@siso-blocks/bos'
import type { Day, Held, Offer, Site, Thread, Visit } from './base/model.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE, KEY = (of: string) => `sample-${of}-`.padEnd(26, 'x0k7m2w9q4')
/** The next working day, so many further on. */
const workday = (n: number, hour: number, minute = 0) => { const at = new Date(); at.setHours(hour, minute, 0, 0); for (let left = n; left > 0;) { at.setDate(at.getDate() + 1); if (at.getDay() % 6) left-- } return at.getTime() }
const has = (name: string) => GROUNDS.find((one) => one.name === name)?.name
export function outside(threads: Thread[], zone: string): { site: Site[]; offer: Offer[]; visit: Visit[]; day: Day[]; thread: Thread[] } {
  const now = Date.now(), ago = (hours: number) => now - hours * HOUR
  const offer = ([
    ['talk', 'First talk', 30, 0, ['hana', 'tom', 'priya'], [], { about: 'Bring the idea, we bring the coffee.', picture: has('harbour'), gap: 10, soon: 2, until: 4 }],
    ['morning', 'Studio morning', 180, 48000, ['priya', 'linh'], ['big'], { about: 'Three hours, one table, your site or your shop taken apart and put together again.', picture: has('print workshop'), gap: 30, soon: 24 }],
    ['evening', 'Open workshop', 90, 3500, ['marcus'], ['kitchen'], { about: 'Eight people learn to print their own sign.', picture: has('kitchen pass'), seats: 8, hours: { days: [2, 4], from: '17:00', until: '18:30' }, soon: 4 }],
    ['photos', 'Photo day at your place', 240, 96000, ['linh'], ['van'], { about: 'We come with light, backdrops and the van.', picture: has('mountain road'), asks: true, soon: 72, until: 48 }],
    ['repair', 'Something is broken', 45, undefined, ['leo', 'marcus'], [], { about: 'We look at it together, the same week.', picture: has('parts shelf'), gap: 15, soon: 1, until: 2 }],
  ] as const).map(([id, name, minutes, price, who, books, more], n): Offer => ({ id, name, order: n + 1, on: true, by: 'ines', at: ago(400), minutes, ...(price === undefined ? {} : { price }), who: [...who], books: [...books], seats: 1, gap: 0, soon: 2, ahead: 45, until: 24, ...(more as Partial<Offer>) }))
  const visit: Visit[] = [], day: Day[] = [], thread: Thread[] = []
  const come = (id: string, of: string, name: string, phone: string, start: number, booked: number, part: Partial<Visit> = {}, host?: string, book?: string) => {
    const one = offer.find((each) => each.id === of)!, end = start + one.minutes * MINUTE, known = threads.find((each) => each.who.phone === phone), shared = one.seats > 1 ? visit.find((each) => each.offer === of && each.start === start) : undefined, state = part.state ?? 'yes'
    if (!known && !thread.some((each) => each.who.phone === phone)) thread.push({ id: `o-${id}`, wire: 'web', who: { name, phone }, state: 'waiting', read: { ines: now }, at: ago(booked), made: ago(booked) })
    if (!shared) day.push({ id: `d-${id}`, title: one.seats > 1 ? one.name : `${one.name}, ${name}`, start, end, people: host ? [host] : [], tone: state === 'asked' ? 'warn' : 'action', by: host ?? 'ines', ...(host ? { says: { [host]: 'yes' } } : {}), ...(book ? { books: [book] } : {}) })
    visit.push({ id, key: KEY(`visit-${id}`), offer: of, day: shared?.day ?? `d-${id}`, thread: known?.id ?? thread.find((each) => each.who.phone === phone)!.id, name, start, end, zone, state, at: ago(booked), ...(host ? { who: host } : {}), ...(book ? { book } : {}), ...part })
  }
  const evening = (() => { for (let n = 1; ; n++) { const at = workday(n, 17); if ([2, 4].includes(new Date(at).getDay())) return at } })()
  come('v1', 'talk', 'Eva Holm', '442079460131', workday(2, 11), 30, {}, 'tom'); come('v2', 'evening', 'Sam Okoro', '442079460132', evening, 52, {}, 'marcus', 'kitchen'); come('v3', 'evening', 'Julia Brandt', '442079460133', evening, 27, {}, 'marcus', 'kitchen')
  come('v4', 'photos', 'Omar Haddad', '442079460134', workday(6, 9), 3, { state: 'asked', note: 'A small bakery, twelve kinds of bread. Mornings are best for the light.' }, 'linh', 'van')
  come('v5', 'morning', 'Sofia Lind', '442079460110', workday(4, 9), 74, {}, 'priya', 'big'); come('v6', 'repair', 'Noel Baker', '442079460135', workday(3, 15, 30), 100, {}, 'leo')
  // Called off by them, and nobody has asked for another day yet.
  const off = 'v7', free = offer.find((one) => one.id === 'talk')!, start = workday(1, 14); thread.push({ id: `o-${off}`, wire: 'web', who: { name: 'Ruth Adler', phone: '442079460136' }, state: 'waiting', read: { ines: now }, at: ago(26), made: ago(90) }); visit.push({ id: off, key: KEY(`visit-${off}`), offer: 'talk', day: `d-${off}`, thread: `o-${off}`, name: 'Ruth Adler', start, end: start + free.minutes * MINUTE, zone, state: 'off', gone: 'them', at: ago(90), who: 'ines' })
  const site: Site[] = [
    { id: 'front', kind: 'front', key: KEY('front'), on: true, by: 'ines', at: ago(400), plan: 'poster', cover: has('harbour'), line: 'A small studio by the water. We build shops, sites and signs.', about: 'Six people, one long table and a printing press from 1961. We draw it, build it and stay until it works.', place: 'Harbour Street 12', phone: '+44 20 7946 0100', email: 'hello@common.example', photos: ['print workshop', 'sound studio', 'plant nursery'].flatMap((one) => has(one) ?? []), faces: ['hana', 'tom', 'linh', 'marcus', 'priya'], table: 'projects', fields: ['cover'], parts: [{ id: 'about' }, { id: 'book' }, { id: 'photos' }, { id: 'faces' }, { id: 'when' }, { id: 'where' }, { id: 'ask' }, { id: 'goods', off: true }], came: { 'thread/c-owen': ago(20) } },
    { id: 'book', kind: 'book', key: KEY('book'), on: true, by: 'ines', at: ago(400), came: Object.fromEntries(visit.map((one) => [`visit/${one.id}`, one.at])) },
    { id: 'mine', kind: 'mine', key: KEY('mine'), on: true, by: 'ines', at: ago(400), table: 'projects', steps: 'state', fields: ['who', 'done', 'until', 'cover'], bills: true },
    { id: 'form-companies-ask', kind: 'form', key: KEY('form'), on: true, by: 'hana', at: ago(400), table: 'companies', view: 'ask', cover: 'drawn:paper', came: { 'row/tideway': ago(70) } },
  ]
  return { site, offer, visit, day, thread }
}
/** What Sofia finds on her own page. */
export const sofia = (body: unknown[]): Partial<Thread> => ({ page: { key: KEY('sofia'), on: true, by: 'hana', at: Date.now() - 90 * HOUR }, papers: { terms: { title: 'How we work together', body, by: 'hana', at: Date.now() - 80 * HOUR } } })
