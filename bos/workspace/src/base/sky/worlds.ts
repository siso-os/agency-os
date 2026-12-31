// origin: siso build. The places behind the greeting, each painted at eight hours. A folder in `base/worlds` is a place, and so is each one of the kit: nothing here names one.
import { WORLD_FACTS, WORLD_FILES, WORLD_LAMPS, WORLD_NAMES } from '@siso-blocks/bos/scenery/worlds'
import { HOURS, type Hour } from './plates.ts'

/** The eight paintings, and `land`: white where something stands before the sky and the water. */
export type Sheet = Hour | 'land'
export const SHEETS: readonly Sheet[] = [...HOURS, 'land']
/** No place is without these. An hour that is not painted yet is shown by the nearest one that is. */
export const MUST = ['noon', 'sunset', 'night', 'land'] as const
const NEAREST: Partial<Record<Sheet, readonly Hour[]>> = { predawn: ['dusk', 'night'], sunrise: ['sunset'], morning: ['noon'], afternoon: ['morning', 'noon'], dusk: ['predawn', 'night'] }
export interface World {
  id: string; en: string; vi: string; links: Record<Sheet, string>
  /** Where the sky meets the land, and where open water begins, from the top of the painting: 0 to 1. Without water there is no `shore`. */
  ridge: number; shore?: number
  /** From here to the right stands what is close by. */ near: number
  /** Which part is shown where not all of it fits, 0 to 1: how far along on a phone, how far down on a wide screen. */ eye?: { along?: number; down?: number }
  /** What shines after dark, on nothing: windows, lanterns, and their light on what is round them. */ lamps?: string
  /** Where a lighthouse has its lantern, 0 to 1 of the painting. Its beam goes round after dark. */ beam?: readonly [number, number]
}
const LINKS = import.meta.glob<string>('../worlds/*/*.webp', { eager: true, query: '?url', import: 'default' })
const FACTS = import.meta.glob<Omit<World, 'id' | 'links'>>('../worlds/*/world.json', { eager: true, import: 'default' })

const OWN = Object.entries(FACTS).map(([path, facts]): World => {
  const id = path.split('/').at(-2)!, at = (sheet: Sheet) => LINKS[`../worlds/${id}/${sheet}.webp`]
  return { id, ...facts, lamps: LINKS[`../worlds/${id}/lamps.webp`], links: Object.fromEntries(SHEETS.map((sheet) => [sheet, [sheet, ...(NEAREST[sheet] ?? [])].map(at).find(Boolean) ?? ''])) as World['links'] }
}).filter((one) => MUST.every((sheet) => one.links[sheet]))
/** Those of this app first, the lake before all. One of the same name takes the place of the kit's. */
export const WORLDS: readonly World[] = [...OWN, ...WORLD_NAMES.filter((id) => !OWN.some((one) => one.id === id)).map((id): World => ({ id, ...WORLD_FACTS[id], links: WORLD_FILES[id], lamps: WORLD_LAMPS[id] }))].sort((a, z) => Number(z.id === 'lake') - Number(a.id === 'lake') || a.id.localeCompare(z.id))
const LAKE = WORLDS[0]!

export const isWorld = (ground: string | undefined): boolean => !!ground?.startsWith('world:')
/** The place a ground names. One that has been taken away gives way to the lake. */
export const worldOf = (ground?: string): World => (isWorld(ground) && WORLDS.find((one) => one.id === ground!.slice(6))) || LAKE
