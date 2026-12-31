// The marks of the blocks. Their own door (`@siso-blocks/bos/marks`) and not the kit's front one: a first page fetches them after itself.
export { BlockMark, MARKS, isMark, lineAt, type BlockMarkProps, type MarkName } from './mark.tsx'
export { markSvg, type SvgColours } from './svg.ts'
export type { Go, Ink, Part } from './drawn.ts'
export const ceramic = () => import('./ceramic.ts')
