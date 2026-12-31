// origin: siso build. What stands on a board and the words on it, for whoever only has to find it: the first page carries no more than this.
import type { Board } from '../base/model.ts'

export type Drawn = Board['drawn']
export type Point = [number, number]
/** The part of Excalidraw's element we read. Everything else in it is kept as it came. */
export interface Thing { id: string; type: string; x: number; y: number; width: number; height: number; angle: number; strokeColor: string; backgroundColor: string; fillStyle: string; strokeWidth: number; strokeStyle: string; roundness: { type: number; value?: number } | null; opacity: number; index: string | null; version: number; versionNonce: number; isDeleted: boolean; groupIds: string[]; boundElements: { id: string; type: string }[] | null
  points?: Point[]; elbowed?: boolean; startArrowhead?: string | null; endArrowhead?: string | null
  text?: string; fontSize?: number; fontFamily?: number; textAlign?: string; lineHeight?: number; containerId?: string | null
  fileId?: string | null; scale?: Point; crop?: { x: number; y: number; width: number; height: number; naturalWidth: number; naturalHeight: number } | null; name?: string | null }

/** Lowest first. `index` is made so that something always fits between two others; the same one twice is settled by name. */
export const inOrder = (drawn: Drawn): Thing[] => (Object.values(drawn) as unknown as Thing[]).filter((one) => !one.isDeleted).sort((a, z) => ((a.index ?? '') < (z.index ?? '') ? -1 : (a.index ?? '') > (z.index ?? '') ? 1 : a.id < z.id ? -1 : 1))
/** What is written on it, top to bottom, a line for each. */
export const wordsOn = (drawn: Drawn): string => inOrder(drawn).filter((one) => one.text || one.name).sort((a, z) => a.y - z.y || a.x - z.x).map((one) => String((one as { originalText?: string }).originalText ?? one.text ?? one.name).replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')
