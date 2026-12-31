// origin: siso build. A sample shop as a whole workspace: its rows in a table, and the shop on the web with the brand's front switched on.
import { bare } from '../../bare.ts'
import type { Held, Lang, Site } from '../../base/model.ts'
import type { Front } from '../front.ts'
import type { LookId } from '../looks.ts'
import { MONEY, sampleShop } from './shops.ts'

/** The last line on top tells of the price for several, which a shop on the web does not give yet. */
export function sampleHeld(look: LookId, lang: Lang, media?: string, more: Partial<Front> = {}): Held {
  const { front, goods, table, row } = sampleShop(look, lang, media), things = Object.fromEntries(goods.map((one) => [one.id, { ...front.things?.[one.id], shots: one.shots }]))
  const site: Site = { id: 'shop', kind: 'shop', key: 'sampleshopsampleshop1234', on: true, by: 'me', at: 1, shop: { langs: [lang], brand: { on: true, front: { ...front, things, notice: (front.notice ?? []).slice(0, front.deal ? -1 : undefined), ...more } } } }
  return { ...bare({ name: front.name, currency: MONEY[lang], lang }), table: [table], row: row.map((one) => ({ ...one, values: { ...one.values, pictures: (goods.find((each) => each.choices.some((choice) => choice.id === one.id))?.shots ?? []).map((shot) => shot.src) } })), site: [site] }
}
