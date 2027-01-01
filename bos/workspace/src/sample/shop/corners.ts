// origin: siso build. The made-up home shop's tall corners: a photo of an empty corner for each shelf, and what of that shelf stands in it, in centimetres.
import type { Stage } from '../../shop/settings.ts'
import { placesAt } from './lineups.ts'
import { alone } from './room.ts'

/** Where the things of each shelf stand: on the worktop, the table, the floor. `at`: where the pictures lie. */
export function stagesAt(at: string): Record<string, Stage> {
  const on = (name: string, stand: number, corner?: Stage['corner']): Stage => ({ url: `${at}/art/${corner ? 'corner' : 'stage'}-${name}.webp`, stand, ...(corner ? { corner } : {}) }), place = placesAt(at), thing = alone(at)
  const floor = on('living', 14), plinth = on('plinth', 19)
  return {
    kitchen: on('cook', 12, { tall: 205, spots: [
      { x: -6, y: 5, things: [thing('lever-espresso-steel', 31, 0.711), thing('lever-espresso-black', 31, 0.711)] },
      { x: 15, things: [thing('tall-kettle-evergreen', 22, 0.749), thing('tall-kettle-cream', 22, 0.751), thing('tall-kettle-black', 22, 0.747)] },
    ] }),
    table: on('table', 11, { tall: 200, spots: [{ x: 17, y: 8, things: place('copper-jug-copper or copper-mugs-copper or glass-jug-clear') }, { x: -4, things: place('stoneware-set-cream or blue-dinner-set-blue') }] }),
    living: on('living', 7, { tall: 350, at: 60, spots: [
      { x: 30, y: 12, things: place('basket-side-table-green'), top: { sink: 4, things: place('mesh-lamp-brass or globe-table-lamp-white-marble') } },
      { x: -9, things: place('round-armchair-dark-brown or tub-armchair-marine') },
    ] }),
    dining: on('dining', 7, { tall: 350, spots: [
      { x: 42, y: 12, things: place('oak-dining-table-oak'), top: { x: -26, sink: 6, things: place('copper-jug-copper or copper-mugs-copper or glass-jug-clear') } },
      { x: -14, things: place('wing-dining-chair-taupe or curved-dining-chair-oat') },
    ] }),
    storage: on('storage', 7, { tall: 360, at: 96, spots: [
      { x: 12, y: 12, things: place('shoe-cabinet-oak'), top: { sink: 2, things: place('ceramic-lamp-grey') } },
      { x: -24, things: place('laundry-round-charcoal') },
    ] }),
    bedroom: on('bedroom', 7, { tall: 350, at: 62, spots: [
      { x: 14, y: 12, things: place('five-drawers-white'), top: { x: 8, sink: 2, things: place('ceramic-lamp-brown') } },
      { x: -18, things: place('round-ottoman-grey') },
    ] }),
    garden: floor, rugs: floor, light: plinth, decor: plinth, textile: plinth, bath: plinth,
  }
}
