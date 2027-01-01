// origin: siso build. A picture as a page of the shop needs it: its own address, the smaller ones a phone asks for, its shape, so nothing jumps while it loads, and the one
// colour it was photographed on, so its edge never shows. What it is known by was measured when it was brought (`goods/look.ts`).
import type { Kept } from '../base/model.ts'
import type { Shot } from '../shop-brand/good.ts'

export type { Shot } from '../shop-brand/good.ts'
/** How wide the smaller ones are. A phone takes the first or the second, a card on a desk the second, the page of one thing the third. */
export const WIDTHS = [320, 640, 1000] as const
/** Only these are opened: one that can be seen through would lose what shows through it. */
const OPENS = /^image\/(jpeg|webp)$/
/** Is there a smaller one of it? It has to be a good deal larger than that itself. */
export const narrows = (file: Pick<Kept, 'type' | 'wide'> | undefined, wide: number): boolean => !!file?.wide && OPENS.test(file.type) && file.wide >= wide * 1.2
/** A picture that is kept elsewhere says it itself: `…-room.webp`, `…-near-2-800.webp`. */
const SCENE = /-(room|near)(?:-\d+)*\.\w+$/, sceneOf = (src: string): true | 'near' | undefined => { const said = SCENE.exec(src)?.[1]; return said === 'near' ? said : said ? true : undefined }
/** `at` gives the address of a smaller one. Left out: nobody here makes any. */
export function shotFrom(src: string | undefined, file: Kept | undefined, at?: (wide: number) => string): Shot | undefined {
  if (!src) return undefined
  const small = at ? WIDTHS.filter((wide) => narrows(file, wide)) : [], { look } = file ?? {}
  return { src, ...(file?.wide && file.high ? { w: file.wide, h: file.high } : {}), ...(small.length ? { set: [...small.map((wide): [string, number] => [at!(wide), wide]), [src, file!.wide!]] } : {}), ...(look?.plain ? { ground: look.ground } : look ? { scene: true } : !file && sceneOf(src) ? { scene: sceneOf(src)! } : {}) }
}
