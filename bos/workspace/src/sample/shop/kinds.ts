// origin: siso build. Within each category of the made-up home shop, which kind a thing is: sofas, armchairs and footstools in the living room.
import type { Both } from './words.ts'

/** Category → kind → what it is called, and the families that are one. */
export const KINDS: Record<string, Record<string, [Both, string]>> = {
  kitchen: {
    machines: [['Appliances', 'Máy bếp'], 'lever-espresso tall-kettle two-slot-toaster stand-mixer jug-blender air-fryer slow-juicer coffee-grinder rice-cooker'],
    pans: [['Pots and pans', 'Nồi chảo'], 'copper-saucepan milk-pan cookware-set ceramic-pan steel-pan hard-pan deep-pan wok-set grill-pan round-casserole three-pan-set five-pot-set'],
    tools: [['Knives, boards and tools', 'Dao thớt và dụng cụ'], 'whisks tongs knife-block three-board-set mill-pair'],
    baking: [['Baking and jars', 'Đồ làm bánh và hũ đựng'], 'baking-sheets mixing-bowls spice-jars three-jar-set'],
  },
  table: {
    dinner: [['Dinner sets', 'Bộ chén đĩa'], 'painted-melamine-set stoneware-set colour-dinner-set blue-dinner-set marble-dinner-set white-dinner-set'],
    glasses: [['Glasses and jugs', 'Ly và bình nước'], 'wine-glasses stemless-glasses coupe-glasses glass-jug glass-set copper-mugs copper-jug'],
    serving: [['Cutlery and serving', 'Dao nĩa và đồ bày'], 'cutlery-round cutlery-matt salad-bowl'],
  },
  living: {
    sofas: [['Sofas', 'Ghế sofa'], 'tufted-sofa tufted-loveseat chesterfield-sofa leather-corner-sofa low-sofa corner-sofa corner-loveseat family-corner-sofa daybed'],
    armchairs: [['Armchairs', 'Ghế bành'], 'chesterfield-armchair frame-armchair leather-club-chair leather-side-chair tub-armchair swivel-armchair round-armchair leather-recliner'],
    footstools: [['Footstools and benches', 'Ghế đôn và băng ghế'], 'storage-ottoman square-ottoman cube-pouf round-ottoman bed-bench hall-bench'],
  },
  dining: {
    chairs: [['Dining chairs', 'Ghế ăn'], 'curved-dining-chair tufted-dining-chair curved-plastic-chair bistro-chair sled-chair shell-chair wing-dining-chair'],
    stools: [['Stools', 'Ghế đẩu'], 'swivel-counter-stool leather-counter-stool saddle-stool round-bar-stool ceramic-stool lattice-stool'],
    tables: [['Dining tables and desks', 'Bàn ăn và bàn làm việc'], 'desk-one-drawer oak-dining-table kitchen-table shelf-desk'],
    low: [['Coffee and side tables', 'Bàn trà và bàn phụ'], 'basket-side-table glass-coffee-table lift-coffee-table block-coffee-table long-coffee-table pine-coffee-table drawer-side-table'],
  },
  storage: {
    shelves: [['Shelves and bookcases', 'Kệ và tủ sách'], 'wall-shelves u-shelves cube-shelves tall-bookcase zigzag-bookcase ladder-shelf'],
    chests: [['Chests of drawers', 'Tủ ngăn kéo'], 'five-drawers wood-drawers'],
    shoes: [['For shoes', 'Tủ giày'], 'shoe-cabinet shoe-bench-shelf shoe-rack'],
    baskets: [['Baskets and rails', 'Giỏ và giá treo'], 'storage-cubes wood-basket laundry-round clothes-rail'],
  },
  bedroom: {
    beds: [['Beds', 'Giường'], 'tufted-bed stud-bed'],
    headboards: [['Headboards', 'Đầu giường'], 'curved-headboard trellis-headboard pine-headboard'],
    linen: [['Bed linen', 'Chăn ga'], 'matelasse-cover cotton-sheets flannel-sheets sateen-sheet check-bedding'],
    quilts: [['Quilts and throws', 'Mền và chăn mỏng'], 'velvet-quilt light-quilt plush-throw'],
  },
  rugs: {
    patterned: [['Patterned rugs', 'Thảm hoa văn'], 'persian-rug paisley-rug faded-rug diamond-rug trellis-rug knot-rug berber-rug'],
    plain: [['Plain rugs', 'Thảm trơn'], 'shaggy-rug jute-rug border-rug'],
  },
  light: {
    lamps: [['Table and floor lamps', 'Đèn bàn và đèn cây'], 'globe-table-lamp globe-floor-lamp mesh-lamp disc-lamp ceramic-lamp task-lamp glass-lamp tripod-lamp pineapple-lamp clerk-lamp arc-lamp ringed-lamp striped-lamp'],
    hanging: [['Hanging lights', 'Đèn treo'], 'drum-chandelier woven-pendant bamboo-pendant five-globe-light concrete-pendant'],
    wall: [['Wall lights', 'Đèn tường'], 'globe-sconce lantern-sconce wood-cap-sconce'],
  },
  decor: {
    mirrors: [['Mirrors', 'Gương'], 'half-moon-mirror arch-mirror compass-mirror grid-mirror tall-mirror frame-mirror'],
    clocks: [['Clocks', 'Đồng hồ'], 'dot-clock number-clock'],
    vases: [['Vases', 'Bình hoa'], 'banded-vase ribbed-vase angular-vase drip-vase dimple-vase'],
    pots: [['Plant pots', 'Chậu cây'], 'planter-on-stand terrazzo-planter diamond-planter flower-planter linen-planter two-tone-planter'],
  },
  textile: {
    cushions: [['Cushions', 'Gối tựa'], 'paisley-cushion stripe-cushion long-stripe-cushion linen-stripe-cushion velvet-cushion sign-cushion bold-stripe-cushion tassel-cushion map-cushion corner-tassel-cushion'],
    curtains: [['Curtains', 'Rèm'], 'blackout-curtains loop-curtains'],
  },
  bath: {
    towels: [['Towels', 'Khăn tắm'], 'thick-hand-towel stitch-bath-towel towel-set'],
    mats: [['Bath mats', 'Thảm phòng tắm'], 'bath-rug loop-bath-rug'],
  },
  garden: {
    sets: [['Sofas and sets', 'Bộ bàn ghế'], 'bistro-set garden-sofa garden-lounge rocking-set'],
    loungers: [['Garden chairs', 'Ghế sân vườn'], 'adirondack-chair lounge-chair'],
    carts: [['Carts', 'Xe kéo'], 'garden-wagon'],
  },
}
const OF = new Map(Object.values(KINDS).flatMap((kinds) => Object.entries(kinds).flatMap(([kind, [, families]]) => families.split(' ').map((family) => [family, kind] as const))))
export const kindOf = (family: string): string | undefined => OF.get(family)
