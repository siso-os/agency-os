// origin: siso build. What the made-up company says to its customers: four pages, a week of posts, adverts by day, and words that wait to be read.
import { minorDigits } from '@siso-blocks/bos'
import type { Held, Outlet, Pitch, PitchTo, Row, Stint } from './base/model.ts'
import { addDays } from './marketing/post.ts'
import { ran } from './sample-adverts.ts'
import { dayKey } from './fields/values.ts'

export function marketed(currency: string, shop: Row[]): Pick<Held, 'outlet' | 'pitch' | 'stint' | 'advert'> {
  const now = Date.now(), today = dayKey(now), ago = (days: number, hour = 10) => Math.min(now - 60_000, Date.parse(`${addDays(today, -days)}T${String(hour).padStart(2, '0')}:00`)), on = (days: number, hour: string) => `${addDays(today, days)}T${hour}`
  const outlet: Outlet[] = ([['harbour', 'facebook', 'Harbour shop'], ['map', 'google', 'Harbour shop, Quay Street'], ['insta', 'instagram', 'harbour.shop'], ['clips', 'tiktok', 'Harbour shop clips']] as const).map(([id, net, name]) => ({ id: `page-${id}`, net, name, by: 'hana', at: ago(60) }))
  const goes = (...ids: string[]): PitchTo[] => ids.map((id) => ({ outlet: `page-${id}`, state: 'waits' })), out = (id: string, days: number, hour: number, seen: number, pressed: number): PitchTo => ({ outlet: `page-${id}`, state: 'out', at: ago(days, hour), by: 'hana', seen, pressed })
  const yes = { by: 'ines', at: ago(4) }
  const pitch: Pitch[] = [
    { id: 'post-buns', title: 'Cinnamon buns are back', words: 'Out of the oven at eight, gone by eleven.\n\nCinnamon buns are back on the counter, {price} each. We keep one for you if you write to us before nine.', good: 'shop-bun', form: 'post', theme: 'product', when: on(-3, '19:30'), state: 'yes', said: yes, to: [out('harbour', 3, 19, 1840, 96)], by: 'hana', at: ago(5) },
    { id: 'post-loaf', title: 'How we bake the sourdough', words: 'Three days, flour, water and salt.\n\nMarcus starts the dough on Monday so your loaf is ready on Thursday.', good: 'shop-sour', theme: 'howto', when: on(-2, '11:00'), state: 'yes', said: yes, to: [{ outlet: 'page-map', state: 'failed', at: ago(2, 11), tries: 1, why: 'The page asked to sign in again' }], by: 'hana', at: ago(5, 11) },
    { id: 'post-soup', title: 'Soup of the day', words: 'It is cold out. Soup of the day and bread, {price}, from noon until it is gone.', good: 'shop-soup', form: 'post', theme: 'season', when: on(0, '23:45'), state: 'yes', said: yes, to: goes('harbour', 'map'), by: 'hana', at: ago(4, 12) },
    { id: 'post-mug', title: 'A gift that is used every day', words: 'The harbour mug is made ten minutes from here.\n\nBring it in and your first coffee is on us. {price} on the counter.', good: 'shop-mug', form: 'post', theme: 'offer', when: on(1, '20:00'), state: 'asks', to: goes('harbour'), by: 'hana', at: ago(0, 9) },
    { id: 'post-beans', title: 'House beans, by weight', words: 'Bring your own jar and take as much as you need.', good: 'shop-beans', theme: 'product', state: 'draft', to: goes('harbour'), by: 'hana', at: ago(1, 15) },
  ]
  const priced = (one: Pitch): Pitch => { const price = shop.find((row) => row.id === one.good)?.values.price; return one.state === 'yes' && one.words.includes('{price}') && typeof price === 'number' ? { ...one, price: { cents: Math.round(price * 10 ** minorDigits(currency)), currency } } : one }
  const stint: Stint[] = ([['photos', 'Photos of the new mugs', 'shop-mug', 1], ['web', 'Opening hours for the holidays', undefined, 2], ['photos', 'One minute at the oven', 'shop-sour', 9], ['other', 'Board for the pavement', undefined, 15]] as const).map(([did, words, good, days], n) => ({ id: `did-${n}`, did, words, ...(good ? { good } : {}), by: n % 2 ? 'marcus' : 'hana', at: ago(days, 11) }))
  const cents = (n: number) => (minorDigits(currency) === 0 ? n * 10_000 : n * 100), advert = ran([{ id: 'run-buns', net: 'facebook', name: 'Buns before nine', does: 'full', daily: cents(18), good: 'shop-bun' }, { id: 'run-lunch', net: 'google', name: 'Lunch near the harbour', does: 'room', daily: cents(14), good: 'shop-soup' }, { id: 'run-beans', net: 'instagram', name: 'Beans to take home', does: 'dull', daily: cents(9), good: 'shop-beans' }], { currency, today, by: 'hana', basket: cents(12) })
  return { outlet, pitch: pitch.map(priced), stint, advert }
}
