// origin: siso build. The made-up home shop's categories, each in a room of the same house: what stands there side by side, how wide it is in centimetres,
// and how wide its picture alone is for its height. A place names what may stand there; what is sold out makes way for the next.
import type { Lineup, Stand } from '../../shop/settings.ts'
import { TABLE } from './goods.ts'

/** Every thing that stands in a room: how wide it is there, folded or piled as it is in its picture, and each of its colours with how wide that picture is for its height. */
const THINGS: Record<string, [number, Record<string, number>]> = {
  'blue-dinner-set': [45, { blue: 1.05 }],
  'copper-jug': [27, { copper: 1 }],
  'stoneware-set': [42, { cream: 1.14, grey: 1.12 }],
  'colour-dinner-set': [50, { red: 1.21, teal: 1.37, cream: 1.18, grey: 1.3, orange: 1.2 }],
  'copper-mugs': [26, { copper: 1.1 }],
  'curved-dining-chair': [61, { charcoal: 0.78, navy: 0.75, oat: 0.8, teal: 0.8 }],
  'oak-dining-table': [140, { oak: 1.61 }],
  'swivel-counter-stool': [58, { oat: 0.64, mustard: 0.63, espresso: 0.64, teal: 0.63 }],
  'wing-dining-chair': [63, { taupe: 0.65 }],
  'round-bar-stool': [45, { hemp: 0.51, navy: 0.5, grey: 0.51 }],
  'tall-bookcase': [96, { oak: 0.51 }],
  'wood-drawers': [107, { brown: 0.78 }],
  'laundry-round': [43, { 'light-grey': 0.63, charcoal: 0.63, cream: 0.63 }],
  'shoe-bench-shelf': [110, { black: 1.38, white: 1.35 }],
  'ladder-shelf': [46, { white: 0.29 }],
  'stud-bed': [250, { beige: 1.4, charcoal: 1.4, navy: 1.4 }],
  'tufted-bed': [250, { charcoal: 1.41, navy: 1.41, cream: 1.41, taupe: 1.41 }],
  'velvet-quilt': [62, { plum: 1.46, taupe: 1.46 }],
  'persian-rug': [240, { teal: 2.11 }],
  'paisley-rug': [240, { multi: 1.73 }],
  'trellis-rug': [240, { sand: 1.84, navy: 1.92, grey: 1.88 }],
  'border-rug': [240, { brown: 1.82, red: 1.85, 'light-grey': 1.82 }],
  'globe-table-lamp': [17, { 'white-marble': 0.31, 'black-marble': 0.31, terrazzo: 0.32 }],
  'ringed-lamp': [36, { teal: 0.59 }],
  'arc-lamp': [56, { chrome: 0.89, bronze: 0.87 }],
  'pineapple-lamp': [27, { white: 0.54 }],
  'tripod-lamp': [36, { black: 0.5 }],
  'mesh-lamp': [32, { brass: 0.58 }],
  'ceramic-lamp': [28, { grey: 0.47, brown: 0.47 }],
  'arch-mirror': [66, { whitewash: 0.72, natural: 0.72, brown: 0.72 }],
  'compass-mirror': [71, { natural: 1, brown: 1 }],
  'ribbed-vase': [22, { white: 0.58, blue: 0.49, grey: 0.59 }],
  'two-tone-planter': [28, { berry: 0.95, aqua: 0.87, moss: 0.95, indigo: 0.88 }],
  'banded-vase': [20, { yellow: 0.67, green: 0.67, red: 0.67 }],
  'terrazzo-planter': [36, { pink: 0.67, white: 0.67, black: 0.64, grey: 0.66 }],
  'drip-vase': [13, { aqua: 0.61 }],
  'flower-planter': [24, { coral: 1, sage: 0.97, white: 0.95, blue: 1.03 }],
  'paisley-cushion': [51, { indigo: 1.03, grey: 1.01, sand: 1.02, sage: 1.01 }],
  'tassel-cushion': [43, { mustard: 1, terracotta: 1, ivory: 1 }],
  'map-cushion': [51, { taupe: 1.02, denim: 1 }],
  'velvet-cushion': [61, { mustard: 2.02, mauve: 2, navy: 2.03 }],
  'corner-tassel-cushion': [50, { berry: 1.04, black: 0.96 }],
  'bold-stripe-cushion': [43, { indigo: 0.99, grey: 0.99, sand: 1.03, berry: 1 }],
  'towel-set': [40, { pink: 1.3, taupe: 1.3 }],
  'thick-hand-towel': [34, { cream: 1.31, blue: 1.35, grey: 1.38, plum: 1.32 }],
  'adirondack-chair': [80, { brown: 0.81, white: 0.82 }],
  'garden-sofa': [177, { grey: 1.51 }],
  'bistro-set': [130, { blue: 1.33, grey: 1.12 }],
  'garden-wagon': [104, { blue: 0.77, red: 0.77, grey: 0.77, black: 0.77 }],
  'lounge-chair': [92, { black: 0.87, red: 0.87, navy: 0.87 }],
  'tufted-sofa': [203, { emerald: 2.1, storm: 2.16, pebble: 1.83, mustard: 2.1 }],
  'low-sofa': [203, { cream: 2.19, slate: 2.19, rust: 2.21, navy: 2.21 }],
  'leather-club-chair': [104, { cognac: 1.27, 'dark-brown': 1.29, black: 1.31 }],
  'cube-pouf': [51, { mustard: 1.24, sage: 1.23, black: 1.24, ivory: 1.24 }],
  'frame-armchair': [82, { white: 0.93, sky: 0.92, blush: 0.91 }],
  'tub-armchair': [86, { marine: 0.98, charcoal: 1.02, cream: 0.98 }],
  'round-armchair': [77, { 'dark-brown': 1.05, black: 1.06, cream: 1.03 }],
}
/** Where the shade of each lamp is in its picture: middle across, middle down, how wide. */
const LIGHTS: Record<string, [number, number, number]> = {
  'mesh-lamp': [50, 21, 100], 'globe-table-lamp': [50, 16, 100], 'ringed-lamp': [50, 26, 100], 'arc-lamp': [57, 27, 86], 'pineapple-lamp': [50, 24, 100], 'tripod-lamp': [50, 16, 100], 'ceramic-lamp': [50, 24, 100],
}
/** `at`: where the pictures lie. The first three of a row are the three a phone shows. */
export function lineupsAt(at: string): Record<string, Lineup> {
  const thing = (family: string, colour: string): Stand => ({ row: `${family}-${colour}`, wide: THINGS[family]![0], shape: THINGS[family]![1][colour]!, alone: `${at}/alone/${family}-${colour}-800.webp`, ...(LIGHTS[family] ? { light: LIGHTS[family] } : {}) })
  /** What is named comes first, each in the colour it is named in; then their other colours, for when those are sold out and for their own pages. */
  const place = (names: string): Stand[] => {
    const named = names.split(' or ').map((one): [string, string] => { const family = Object.keys(THINGS).find((each) => one.startsWith(`${each}-`))!; return [family, one.slice(family.length + 1)] })
    return [...named, ...named.flatMap(([family, colour]) => Object.keys(THINGS[family]![1]).filter((one) => one !== colour).map((one): [string, string] => [family, one]))].map(([family, colour]) => thing(family, colour))
  }
  const room = (name: string, stand: number, names: string[], more: Partial<Lineup> = {}): Lineup => ({ picture: `${at}/heads/${name}-1400.webp`, shape: 1.778, stand, ...more, places: names.map(place) })
  const on = {
    table: room('table', 22, ['blue-dinner-set-blue or stoneware-set-cream', 'copper-jug-copper', 'colour-dinner-set-red or colour-dinner-set-teal', 'copper-mugs-copper', 'stoneware-set-cream'], { worktop: true }),
    dining: room('dining', 8, ['curved-dining-chair-oat or curved-dining-chair-charcoal', 'oak-dining-table-oak', 'swivel-counter-stool-mustard', 'wing-dining-chair-taupe', 'round-bar-stool-hemp']),
    living: room('living', 10, ['tufted-sofa-emerald or low-sofa-cream', 'leather-club-chair-cognac or round-armchair-dark-brown', 'cube-pouf-mustard', 'frame-armchair-sky or tub-armchair-marine']),
    storage: room('storage', 10, ['wood-drawers-brown', 'laundry-round-charcoal', 'tall-bookcase-oak', 'shoe-bench-shelf-black', 'ladder-shelf-white']),
    bedroom: room('bedroom', 10, ['stud-bed-navy', 'velvet-quilt-plum', 'tufted-bed-cream']),
    rugs: room('rugs', 16, ['persian-rug-teal', 'paisley-rug-multi', 'trellis-rug-navy', 'border-rug-red'], { lies: true }),
    light: room('light', 18, ['mesh-lamp-brass', 'globe-table-lamp-white-marble', 'ringed-lamp-teal', 'arc-lamp-bronze', 'pineapple-lamp-white', 'tripod-lamp-black or ceramic-lamp-grey'], { worktop: true, evening: true }),
    decor: room('mirrors', 20, ['arch-mirror-whitewash', 'ribbed-vase-grey', 'terrazzo-planter-black or flower-planter-coral', 'compass-mirror-natural', 'two-tone-planter-aqua', 'banded-vase-red or drip-vase-aqua']),
    textile: room('textile', 27, ['paisley-cushion-indigo', 'tassel-cushion-terracotta', 'velvet-cushion-mustard', 'map-cushion-denim', 'corner-tassel-cushion-berry', 'bold-stripe-cushion-sand']),
    bath: room('bath', 20, ['towel-set-taupe', 'thick-hand-towel-blue', 'towel-set-pink']),
    garden: room('garden', 10, ['adirondack-chair-white or adirondack-chair-brown', 'bistro-set-blue', 'garden-wagon-red', 'garden-sofa-grey', 'lounge-chair-navy']),
  }
  return Object.fromEntries(Object.entries(on).map(([group, one]) => [`${TABLE}.${group}`, one]))
}
