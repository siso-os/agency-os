// origin: siso build. Two rooms for the made-up home shop: what may stand on each of their spots, as wide as it is. Both stand there as pictures
// of the things alone. Without a picture address the living room's are cut out of their photos in the browser, and say which part they fill.
import type { Scene, Stand } from '../../shop/settings.ts'
import type { Both } from './words.ts'

const say = (en: string, vi: string) => ({ en, vi }), both = ([en, vi]: Both) => ({ en, vi })
const thing = (row: string, wide: number, ...cut: [number, number, number, number]): Stand => ({ row, wide, cut })
export const LIVING: Scene = {
  id: 'living', title: say('Your living room', 'Phòng khách của bạn'), across: 430,
  game: { title: say('A room under {sum}', 'Phòng khách dưới {sum}') },
  spots: [
    { id: 'rug', name: both(['Rug', 'Thảm']), x: 46, y: 1, wall: true, things: [thing('diamond-rug-taupe', 240, 3.8, 26.2, 92.2, 46.9), thing('persian-rug-teal', 240, 3.8, 28.1, 92.2, 44.4), thing('jute-rug-natural', 240, 4.1, 24.4, 92.2, 50.9), thing('trellis-rug-sand', 240, 3.8, 25, 92.2, 50)] },
    { id: 'mirror', name: say('Mirror', 'Gương'), x: 45, y: 53, wall: true, things: [thing('arch-mirror-whitewash', 66, 16.6, 3.8, 67.2, 92.5), thing('half-moon-mirror-brass', 57, 3.8, 3.8, 92.5, 92.5), thing('compass-mirror-natural', 71, 3.8, 4.1, 92.5, 91.9)] },
    { id: 'hanging', name: say('Hanging light', 'Đèn treo'), x: 71, hangs: true, glows: true, things: [thing('woven-pendant-natural', 51, 4.1, 4.1, 92.2, 91.9), thing('five-globe-light-brass', 76, 4.1, 5, 91.9, 89.7), thing('drum-chandelier-brass', 51, 7.8, 3.8, 84.4, 92.5), thing('bamboo-pendant-natural', 25, 26.2, 3.8, 47.5, 92.5)] },
    { id: 'shelf', name: say('Shelf', 'Kệ'), x: 89, y: 27, things: [thing('ladder-shelf-white', 46, 36.2, 3.8, 27.5, 92.5), thing('zigzag-bookcase-oak', 89, 25.6, 4.1, 48.8, 91.9)] },
    { id: 'lamp', name: say('Floor lamp', 'Đèn cây'), x: 12, y: 22, glows: true, things: [thing('globe-floor-lamp-terrazzo', 23, 43.8, 3.8, 12.5, 92.2), thing('globe-floor-lamp-black-marble', 23, 43.8, 3.8, 12.5, 92.5), thing('globe-floor-lamp-white-marble', 23, 43.8, 3.8, 12.5, 92.5)] },
    { id: 'sofa', name: say('Sofa', 'Sofa'), x: 45, y: 17, things: [thing('tufted-sofa-emerald', 203, 4.1, 28.1, 92.2, 43.8), thing('low-sofa-cream', 203, 3.8, 28.8, 92.2, 42.2), thing('tufted-sofa-mustard', 203, 4.1, 28.1, 91.9, 43.8), thing('chesterfield-sofa-warm-grey', 236, 3.8, 31.6, 92.5, 36.9)] },
    { id: 'chair', name: say('Armchair', 'Ghế bành'), x: 84, y: 8, things: [thing('leather-club-chair-cognac', 104, 4.1, 13.8, 92.2, 72.5), thing('round-armchair-dark-brown', 77, 3.8, 5.9, 92.2, 87.8), thing('frame-armchair-white', 82, 7.5, 4.1, 85, 92.2), thing('tub-armchair-marine', 86, 5, 4.4, 90, 91.6)] },
    { id: 'table', name: say('Coffee table', 'Bàn trà'), x: 47, y: 4, things: [thing('block-coffee-table-oak', 90, 4.1, 24.7, 92.2, 50.6), thing('lift-coffee-table-oak', 100, 6.2, 20, 87.5, 59.7), thing('storage-ottoman-green', 91, 4.1, 23.8, 92.2, 51.9), thing('cube-pouf-mustard', 51, 3.8, 12.5, 92.5, 74.7)] },
  ],
  sets: [
    { id: 'wood', name: say('Green and oak', 'Xanh lá và gỗ'), with: { rug: 'diamond-rug-taupe', mirror: 'arch-mirror-whitewash', hanging: 'woven-pendant-natural', lamp: 'globe-floor-lamp-terrazzo', sofa: 'tufted-sofa-emerald', chair: 'leather-club-chair-cognac', table: 'block-coffee-table-oak' } },
    { id: 'light', name: say('Light and quiet', 'Sáng và nhẹ'), with: { rug: 'trellis-rug-sand', mirror: 'half-moon-mirror-brass', hanging: 'five-globe-light-brass', shelf: 'ladder-shelf-white', lamp: 'globe-floor-lamp-white-marble', sofa: 'low-sofa-cream', chair: 'frame-armchair-white', table: 'lift-coffee-table-oak' } },
    { id: 'sun', name: say('Mustard and blue', 'Vàng và xanh dương'), with: { rug: 'jute-rug-natural', mirror: 'compass-mirror-natural', hanging: 'drum-chandelier-brass', shelf: 'zigzag-bookcase-oak', lamp: 'globe-floor-lamp-white-marble', sofa: 'tufted-sofa-mustard', chair: 'tub-armchair-marine', table: 'cube-pouf-mustard' } },
  ],
}

/** How wide each of its things is for its height, on a picture of the thing alone. */
const SHAPES: Record<string, number> = {
  'diamond-rug-taupe': 1.98, 'persian-rug-teal': 2.112, 'jute-rug-natural': 1.817, 'trellis-rug-sand': 1.84, 'arch-mirror-whitewash': 0.721, 'half-moon-mirror-brass': 0.998,
  'compass-mirror-natural': 1.003, 'woven-pendant-natural': 1.001, 'five-globe-light-brass': 1.027, 'drum-chandelier-brass': 0.915, 'bamboo-pendant-natural': 0.504, 'ladder-shelf-white': 0.29,
  'zigzag-bookcase-oak': 0.532, 'globe-floor-lamp-terrazzo': 0.133, 'globe-floor-lamp-black-marble': 0.134, 'globe-floor-lamp-white-marble': 0.133, 'tufted-sofa-emerald': 2.103,
  'low-sofa-cream': 2.187, 'tufted-sofa-mustard': 2.103, 'chesterfield-sofa-warm-grey': 2.516, 'leather-club-chair-cognac': 1.274, 'round-armchair-dark-brown': 1.046,
  'frame-armchair-white': 0.93, 'tub-armchair-marine': 0.983, 'block-coffee-table-oak': 1.83, 'lift-coffee-table-oak': 1.469, 'storage-ottoman-green': 1.812, 'cube-pouf-mustard': 1.237,
}
/** The living room where there are pictures of its things alone: clean edges, and nothing left to cut in the browser. */
export const livingAt = (at: string): Scene => ({ ...LIVING, spots: LIVING.spots.map((spot) => ({ ...spot, things: spot.things.map((one) => ({ ...one, shape: SHAPES[one.row], alone: `${at}/alone/${one.row}-800.webp` })) })) })

/** A thing on the worktop: how wide it is, and how wide its picture alone is for its height. */
export const alone = (at: string) => (row: string, wide: number, shape: number): Stand => ({ row, wide, shape, alone: `${at}/alone/${row}-800.webp` })
/** The kitchen it opens with. The three that stand there first are the morning; with all eight it is evening. `at`: where the pictures lie. */
export function kitchenAt(at: string): Scene {
  const thing = alone(at), back = 36.5, front = 13.5
  return {
    id: 'kitchen', title: say('Your kitchen', 'Căn bếp của bạn'), picture: `${at}/art/kitchen-day-1400.webp`, pictureEvening: `${at}/art/kitchen-evening-1400.webp`, pictureNight: `${at}/art/kitchen-night-1400.webp`, worktop: true, across: 172, acrossSmall: 136, game: { spots: ['coffee', 'blender', 'jars'] },
    spots: [
      { id: 'coffee', name: say('Coffee', 'Cà phê'), x: 15, y: back, steams: true, things: [thing('lever-espresso-steel', 31, 0.711), thing('lever-espresso-black', 31, 0.711), thing('coffee-grinder-cream', 17, 0.416), thing('coffee-grinder-black', 15.3, 0.415)] },
      { id: 'blender', name: say('Mixing', 'Xay và trộn'), x: 38, xSmall: 40, y: back, things: [thing('jug-blender-black', 19, 0.499), thing('slow-juicer-steel', 18, 0.441), thing('stand-mixer-evergreen', 24, 0.606), thing('stand-mixer-cream', 24, 0.606), thing('stand-mixer-red', 24, 0.606)] },
      { id: 'fryer', name: say('Air fryer', 'Nồi chiên'), x: 61, y: back, things: [thing('air-fryer-black', 28, 0.751), thing('rice-cooker-white', 29, 1.007)] },
      { id: 'pot', name: say('Pots', 'Nồi'), x: 84, xSmall: 82, y: back, steams: true, things: [thing('five-pot-set-steel', 46, 1.693), thing('round-casserole-red', 34, 1.618), thing('round-casserole-evergreen', 34, 1.618), thing('round-casserole-cream', 34, 1.62), thing('three-pan-set-copper', 44, 1.754)] },
      { id: 'kettle', name: say('Kettle', 'Ấm nước'), x: 24, xSmall: 15, y: front, steams: true, things: [thing('tall-kettle-evergreen', 22, 0.749), thing('tall-kettle-cream', 22, 0.751), thing('tall-kettle-black', 22, 0.747)] },
      { id: 'toaster', name: say('Toaster', 'Máy nướng bánh'), x: 46, xSmall: 41, y: front, things: [thing('two-slot-toaster-cream', 30, 1.321), thing('two-slot-toaster-evergreen', 30, 1.321), thing('two-slot-toaster-steel', 30, 1.321)] },
      { id: 'jars', name: say('On the table', 'Trên bàn'), x: 67, xSmall: 65, y: front, things: [thing('mill-pair-oak', 14, 0.664), thing('three-jar-set-clear', 34, 1.244)] },
      { id: 'board', name: say('Boards and knives', 'Thớt và dao'), x: 88, xSmall: 87, y: front, things: [thing('three-board-set-oak', 29, 1.085), thing('knife-block-oak', 16, 0.673)] },
    ],
    sets: [
      { id: 'morning', name: say('A good breakfast', 'Bữa sáng ngon'), with: { coffee: 'lever-espresso-steel', toaster: 'two-slot-toaster-cream', kettle: 'tall-kettle-evergreen' } },
      { id: 'cook', name: say('For somebody who cooks', 'Cho người thích nấu'), with: { blender: 'stand-mixer-red', pot: 'round-casserole-red', fryer: 'air-fryer-black', board: 'knife-block-oak', jars: 'mill-pair-oak' } },
      { id: 'cream', name: say('All in cream', 'Cả bộ màu kem'), with: { coffee: 'coffee-grinder-cream', blender: 'stand-mixer-cream', pot: 'round-casserole-cream', kettle: 'tall-kettle-cream', toaster: 'two-slot-toaster-cream' } },
      { id: 'black', name: say('Black and steel', 'Đen và thép'), with: { coffee: 'lever-espresso-black', blender: 'jug-blender-black', fryer: 'air-fryer-black', pot: 'five-pot-set-steel', kettle: 'tall-kettle-black', toaster: 'two-slot-toaster-steel' } },
      { id: 'all', name: say('The whole kitchen', 'Đủ cả căn bếp'), with: { coffee: 'lever-espresso-steel', blender: 'jug-blender-black', fryer: 'air-fryer-black', pot: 'five-pot-set-steel', kettle: 'tall-kettle-evergreen', toaster: 'two-slot-toaster-cream', jars: 'mill-pair-oak', board: 'three-board-set-oak' } },
    ],
  }
}
