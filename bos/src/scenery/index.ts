// origin: siso build
// Public exports for the 480x300 scenery illustration family and brand-tinted clay spots.
export { Scenery, type SceneryProps } from './scenery.tsx'
export { SCENERY_META, SCENERY_NAMES, isScenery, type SceneryMeta, type SceneryName } from './scenery.ts'
export { ClaySpot, type ClaySpotProps } from './clay.tsx'
export {
  CLAY_BY_NAME,
  CLAY_NAMES,
  CLAY_SPOTS,
  isClaySpot,
  type ClaySpotMeta,
  type ClaySpotName,
} from './clay-data.ts'
export {
  MachinedObject,
  OBJECT_LIST,
  OBJECT_NAMES,
  isMachinedObject,
  type MachinedObjectMeta,
  type MachinedObjectName,
  type MachinedObjectProps,
} from './objects.tsx'

/** Opaque paper illustrations, paired with a vector that can also stand on its own. */
export const PAPER = {
  agents: new URL('./paper/agents.webp', import.meta.url).href,
  calendar: new URL('./paper/calendar.webp', import.meta.url).href,
  chat: new URL('./paper/chat.webp', import.meta.url).href,
  customers: new URL('./paper/customers.webp', import.meta.url).href,
  delivery: new URL('./paper/delivery.webp', import.meta.url).href,
  inbox: new URL('./paper/inbox.webp', import.meta.url).href,
  money: new URL('./paper/money.webp', import.meta.url).href,
  newsletters: new URL('./paper/newsletters.webp', import.meta.url).href,
  orders: new URL('./paper/orders.webp', import.meta.url).href,
  reports: new URL('./paper/reports.webp', import.meta.url).href,
  search: new URL('./paper/search.webp', import.meta.url).href,
  shop: new URL('./paper/shop.webp', import.meta.url).href,
} as const

export { WORLD_FACTS, WORLD_FILES, WORLD_HOURS, WORLD_LAMPS, WORLD_NAMES, type WorldHour, type WorldName, type WorldSheets } from './worlds.ts'
export { Deck, type DeckProps } from './deck.tsx'
