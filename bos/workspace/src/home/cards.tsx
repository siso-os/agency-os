// origin: siso build. The cards over the edge of the first page's picture. Every module brings its own (`Module.cards`); what the business wants first stands first,
// and four of them stand (card.css): the rest have no room, and one with nothing to say gives nothing.
import { use } from 'react'
import { useHouse } from '../base/box.ts'
import { Readable } from '../base/reading.tsx'
import { EveryModule, ModulesContext, type Module } from '../modules.tsx'

/** Where nothing was said: the day's sales, what is late to come in, what is sold out. */
const SOLD = ['orders', 'money', 'stock']
/** Only there while somebody calls for help, and then before everything else. */
const URGENT = 'care'
/** Friday's cards are only there until one is picked, so meanwhile they keep the last of the four places. */
const AWHILE = 'deck'
/** The cards of these modules, in the order this business has them. */
export function cardsOf(modules: Pick<Module, 'id' | 'cards'>[], front: string[] = []): { key: string; id: string; Card: NonNullable<Module['cards']>[number] }[] {
  const lead = front.length ? front : SOLD, place = (id: string) => { if (id === URGENT) return -1; const n = lead.indexOf(id); return n < 0 ? lead.length : n }
  const all = modules.filter((one) => one.cards?.length).sort((a, z) => place(a.id) - place(z.id)).flatMap((one) => one.cards!.map((Card, n) => ({ key: `${one.id}${n}`, id: one.id, Card }))), rest = all.filter((one) => one.id !== AWHILE)
  return [...rest.slice(0, 3), ...all.filter((one) => one.id === AWHILE), ...rest.slice(3)]
}
export default function HomeCards() {
  const cards = cardsOf(use(ModulesContext), useHouse().front), every = use(EveryModule)
  // One that breaks was not read: it says so in its own place, and the others stand.
  return cards.length ? <div className="ws-cards ws-lately ws-sc-row">{cards.map(({ key, id, Card }) => <Readable key={key} name={every.find((one) => one.id === id)?.label ?? id}><Card /></Readable>)}</div> : null
}
