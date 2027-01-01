// origin: siso build. Neutral room, category stage and promise banner photographs that ship with the web shop template.
// Kept separate from workspace grounds so only the storefront loads them. Every picture is asked for with `no-inline` so Vite emits real files.

export type ShopRoomKind = 'living' | 'kitchen' | 'bedroom' | 'bathroom'
export type ShopStageKind = 'living' | 'storage' | 'kitchen' | 'table' | 'dining' | 'bedroom' | 'rugs' | 'light' | 'bath' | 'garden' | 'plain'
export type ShopBannerKind = 'why-made' | 'why-brought' | 'why-shown' | 'why-back'

export interface ResponsivePic {
  src: string
  srcSet: string
  width: number
  height: number
  /** Which part stays in sight where only a strip of it fits: what makes it a room often stands at one side. */
  at?: string
  /** How far up a thing stands on it, where that is not the floor: on the worktop, not in front of it. In parts of its height. */
  stand?: number
}

export interface ShopRoomPics {
  day: ResponsivePic
  evening?: ResponsivePic
}

/** The server writes the shop's pages, and a build for a server leaves `new URL(…, import.meta.url)` as a path on its own disk. These are the addresses the browser's build gives the same files. */
const FILES = import.meta.glob<string>('./*.webp', { eager: true, query: '?url&no-inline', import: 'default' })
const file = (name: string): string => { const at = FILES[`./${name}.webp`]; if (!at) throw new Error(`no picture called ${name}`); return at }

const pair = (name: string, smallW: number, largeW: number, width: number, height: number): ResponsivePic => {
  const small = file(`${name}-${smallW}`)
  const large = file(`${name}-${largeW}`)
  return { src: large, srcSet: `${small} ${smallW}w, ${large} ${largeW}w`, width, height }
}

export const SHOP_ROOMS: Readonly<Record<ShopRoomKind, ShopRoomPics>> = {
  living: {
    day: pair('living-day', 720, 1440, 1440, 960),
    evening: pair('living-evening', 720, 1440, 1440, 960),
  },
  kitchen: {
    day: pair('kitchen-day', 720, 1440, 1440, 960),
    evening: pair('kitchen-evening', 720, 1440, 1440, 960),
  },
  bedroom: { day: pair('bedroom-day', 720, 1440, 1440, 960) },
  bathroom: { day: pair('bathroom-day', 720, 1440, 1440, 960) },
}

export const SHOP_STAGES: Readonly<Record<ShopStageKind, ResponsivePic>> = {
  living: { ...pair('stage-living', 480, 960, 960, 1440), at: '100% 88%' },
  storage: { ...pair('stage-storage', 480, 960, 960, 1440), at: '100% 40%' },
  kitchen: { ...pair('stage-kitchen', 480, 960, 960, 1440), stand: 14 },
  table: { ...pair('stage-table', 480, 960, 960, 1440), stand: 16 },
  dining: pair('stage-dining', 480, 960, 960, 1440),
  bedroom: pair('stage-bedroom', 480, 960, 960, 1440),
  rugs: pair('stage-rugs', 480, 960, 960, 1440),
  light: { ...pair('stage-light', 480, 960, 960, 1440), stand: 8 },
  bath: { ...pair('stage-bath', 480, 960, 960, 1440), stand: 20 },
  garden: pair('stage-garden', 480, 960, 960, 1440),
  plain: pair('stage-plain', 480, 960, 960, 1440),
}

/** The wide room behind the head of a category: where its things stand side by side. `stand`: where their feet are, in parts of its height. */
const ROOMS = SHOP_ROOMS, worktop = { ...ROOMS.kitchen.day, stand: 22 }, floor = { ...ROOMS.bedroom.day, stand: 13 }
export const SHOP_WIDE: Readonly<Record<ShopStageKind, ResponsivePic>> = {
  living: { ...ROOMS.living.day, stand: 12 }, rugs: floor, storage: floor, dining: floor, bedroom: floor, garden: floor, plain: floor,
  kitchen: worktop, table: worktop, light: { ...ROOMS.kitchen.evening!, stand: 22 }, bath: { ...ROOMS.bathroom.day, stand: 12 },
}

export const SHOP_BANNERS: Readonly<Record<ShopBannerKind, ResponsivePic>> = {
  'why-made': pair('why-made', 720, 1440, 1440, 810),
  'why-brought': pair('why-brought', 720, 1440, 1440, 810),
  'why-shown': pair('why-shown', 720, 1440, 1440, 810),
  'why-back': pair('why-back', 720, 1440, 1440, 810),
}
