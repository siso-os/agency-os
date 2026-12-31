// origin: siso build. A cover is a picture of the kit ("harbour"), an address, or a word the app draws itself: "ground:silk",
// "drawn:mesh", "clay:wallet". What the app draws has no file, so a page outside the app draws its own instead.
import type { GroundName } from '@siso-blocks/bos/grounds'

export const isOwnDrawing = (cover: string | undefined): boolean => /^(drawn|clay|ground|master|world):/.test(cover ?? '')
export const WHITE_GROUNDS: ReadonlySet<string> = new Set(['aurora', 'dusk-city', 'cover-archway', 'cover-monolith', 'cover-blueprint', 'cover-canopy'])
export const isGroundCover = (cover: string | undefined): cover is `ground:${GroundName}` => !!cover?.startsWith('ground:')
export const groundNameOf = (cover: string | undefined): GroundName | undefined => (isGroundCover(cover) ? (cover.slice(7) as GroundName) : undefined)
export const groundTextOf = (cover: string | undefined): 'ink' | 'white' => (cover?.startsWith('ground:') && WHITE_GROUNDS.has(cover.slice(7)) ? 'white' : 'ink')
