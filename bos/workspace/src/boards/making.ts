// origin: siso build. Making, copying and binning boards. Every one is a single step of undo.
import type { Box } from '../base/box.ts'
import { newId, type Board } from '../base/model.ts'

export const live = (boards: Board[]) => boards.filter((one) => !one.bin).sort((a, z) => Number(!!z.star) - Number(!!a.star) || z.at - a.at)
export const makeBoard = (box: Box, part: Partial<Board> = {}): Board => { const now = Date.now(); return box.put('board', { id: newId(), title: '', drawn: {}, by: box.me, at: now, made: now, ...part }) }
export const copyBoard = (box: Box, one: Board, title: string): Board => makeBoard(box, { title, drawn: structuredClone(one.drawn), pictures: one.pictures, icon: one.icon, cover: one.cover })
export const binBoard = (box: Box, id: string) => box.patch('board', id, { bin: Date.now() })
export const fetchBoard = (box: Box, id: string) => box.patch('board', id, { bin: undefined })
/** Who drew on it, lately first; until somebody has, whoever made it. */
export const handsOf = (one: Board): string[] => { const hands = Object.entries(one.hands ?? {}).sort(([, a], [, z]) => z - a).map(([id]) => id); return hands.length ? hands : [one.by] }
