// origin: siso build. A living room for the made-up home shop: what may stand on each of its spots, as wide as it is, and which part of its
// photo it fills.
import type { Scene, Stand } from '../../shop/settings.ts'
import type { Both } from './words.ts'

const say = (en: string, vi: string) => ({ en, vi }), both = ([en, vi]: Both) => ({ en, vi })
const thing = (row: string, wide: number, ...cut: [number, number, number, number]): Stand => ({ row, wide, cut })
export const LIVING: Scene = {
  id: 'living', title: say('Your living room', 'Phòng khách của bạn'), across: 430,
  spots: [
    { id: 'rug', name: both(['Rug', 'Thảm']), x: 46, y: 1, wall: true, things: [thing('diamond-rug-taupe', 240, 3.8, 26.2, 92.2, 46.9), thing('persian-rug-teal', 240, 3.8, 28.1, 92.2, 44.4), thing('jute-rug-natural', 240, 4.1, 24.4, 92.2, 50.9), thing('trellis-rug-sand', 240, 3.8, 25, 92.2, 50)] },
    { id: 'mirror', name: say('Mirror', 'Gương'), x: 45, y: 53, wall: true, things: [thing('arch-mirror-whitewash', 66, 16.6, 3.8, 67.2, 92.5), thing('half-moon-mirror-brass', 57, 3.8, 3.8, 92.5, 92.5), thing('compass-mirror-natural', 71, 3.8, 4.1, 92.5, 91.9)] },
    { id: 'hanging', name: say('Hanging light', 'Đèn treo'), x: 71, hangs: true, glows: true, things: [thing('woven-pendant-natural', 51, 4.1, 4.1, 92.2, 91.9), thing('five-globe-light-brass', 76, 4.1, 5, 91.9, 89.7), thing('drum-chandelier-brass', 51, 7.8, 3.8, 84.4, 92.5), thing('bamboo-pendant-natural', 25, 26.2, 3.8, 47.5, 92.5)] },
    { id: 'shelf', name: say('Shelf', 'Kệ'), x: 89, y: 27, things: [thing('ladder-shelf-white', 46, 36.2, 3.8, 27.5, 92.5), thing('zigzag-bookcase-oak', 89, 25.6, 4.1, 48.8, 91.9)] },
    { id: 'lamp', name: say('Floor lamp', 'Đèn cây'), x: 12, y: 22, glows: true, things: [thing('globe-floor-lamp-terrazzo', 23, 43.8, 3.8, 12.5, 92.2), thing('globe-floor-lamp-black-marble', 23, 43.8, 3.8, 12.5, 92.5), thing('globe-floor-lamp-white-marble', 23, 43.8, 3.8, 12.5, 92.5)] },
    { id: 'sofa', name: say('Sofa', 'Sofa'), x: 45, y: 17, things: [thing('tufted-sofa-emerald', 203, 4.1, 28.1, 92.2, 43.8), thing('low-sofa-cream', 203, 3.8, 28.8, 92.2, 42.2), thing('tufted-sofa-mustard', 203, 4.1, 28.1, 91.9, 43.8), thing('chesterfield-sofa-warm-grey', 236, 3.8, 31.6, 92.5, 36.9)] },
    { id: 'chair', name: say('Armchair', 'Ghế bành'), x: 84, y: 8, things: [thing('leather-club-chair-cognac', 104, 4.1, 13.8, 92.2, 72.5), thing('round-armchair-dark-brown', 77, 3.8, 5.9, 92.2, 87.8), thing('frame-armchair-sky', 89, 7.5, 4.1, 85, 92.2), thing('tub-armchair-marine', 86, 5, 4.4, 90, 91.6)] },
    { id: 'table', name: say('Coffee table', 'Bàn trà'), x: 47, y: 4, things: [thing('block-coffee-table-oak', 90, 4.1, 24.7, 92.2, 50.6), thing('lift-coffee-table-oak', 100, 6.2, 20, 87.5, 59.7), thing('storage-ottoman-green', 91, 4.1, 23.8, 92.2, 51.9), thing('cube-pouf-mustard', 51, 3.8, 12.5, 92.5, 74.7)] },
  ],
  sets: [
    { id: 'wood', name: say('Green and oak', 'Xanh lá và gỗ'), with: { rug: 'diamond-rug-taupe', mirror: 'arch-mirror-whitewash', hanging: 'woven-pendant-natural', lamp: 'globe-floor-lamp-terrazzo', sofa: 'tufted-sofa-emerald', chair: 'leather-club-chair-cognac', table: 'block-coffee-table-oak' } },
    { id: 'light', name: say('Light and quiet', 'Sáng và nhẹ'), with: { rug: 'persian-rug-teal', mirror: 'half-moon-mirror-brass', hanging: 'five-globe-light-brass', shelf: 'ladder-shelf-white', lamp: 'globe-floor-lamp-black-marble', sofa: 'low-sofa-cream', chair: 'round-armchair-dark-brown', table: 'lift-coffee-table-oak' } },
    { id: 'sun', name: say('Mustard and blue', 'Vàng và xanh dương'), with: { rug: 'jute-rug-natural', mirror: 'compass-mirror-natural', hanging: 'drum-chandelier-brass', shelf: 'zigzag-bookcase-oak', lamp: 'globe-floor-lamp-white-marble', sofa: 'tufted-sofa-mustard', chair: 'tub-armchair-marine', table: 'cube-pouf-mustard' } },
  ],
}
