// How near somebody is to buying: for several at once, back in one step, and never on what is settled.
import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Advert } from '../workspace/src/base/model.ts'
import { sourcesOf } from '../workspace/src/came/source.ts'
import { byHeat, setHeat } from '../workspace/src/customers/heat.ts'
import { ask } from '../workspace/src/order-rules/quotes.ts'

const open = () => { const box = new Box(memorySource(), { house: [{ id: 'house', name: 'House', lang: 'en', currency: 'GBP', zone: 'UTC' } as never], advert: [{ id: 'ad', net: 'tiktok', name: 'Mugs', currency: 'GBP', days: [], by: 'me', at: 1 } as Advert] }), made = ['Ana', 'Bo', 'Cy'].map((who) => { const one = ask(box, { who }); if (typeof one === 'string') throw new Error(one); return one }); return { box, ids: made.map((one) => one.id) } }
it('marks several in one step, and one undo takes them back', () => {
  const { box, ids } = open(); box.patch('order', ids[2]!, { state: 'cancelled' })
  expect(setHeat(box, [...ids, ids[0]!, 'gone'], 'warm')).toBe(2); expect(ids.map((id) => box.one('order', id)!.quote!.heat)).toEqual(['warm', 'warm', undefined]); expect(setHeat(box, ids, 'warm')).toBe(0)
  box.undo(); expect(ids.map((id) => box.one('order', id)!.quote!.heat)).toEqual([undefined, undefined, undefined])
})
it('puts the warm ones first and the cold ones last', () => { const { box, ids } = open(); setHeat(box, [ids[0]!], 'cold'); setHeat(box, [ids[2]!], 'warm'); expect(ids.map((id) => box.one('order', id)!).sort(byHeat).map((one) => one.who)).toEqual(['Cy', 'Bo', 'Ana']) })
it('takes the advert somebody wrote down for their word', () => { const { box, ids } = open(), one = box.one('order', ids[0]!)!; expect(sourcesOf(box).of({ ...one, quote: { ...one.quote!, advert: 'ad' } })).toEqual({ how: 'said', advert: 'ad', net: 'tiktok' }) })
