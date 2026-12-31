// origin: siso build. Arranging Home, as far as more than one part of the app has to know of it: that somebody is at it, the board that
// lies on the page, and every step back. The page hands its board in here; the hands (hands.ts) and the tray (tray.tsx) take it from here.
import { useSyncExternalStore } from 'react'
import type { HomeBoardLayout } from './engine.ts'

export interface HomeBoardNow {
  layout: HomeBoardLayout
  /** This person arranged it; else it is as it comes. */
  mine: boolean
  /** Kept with the person, at once. */
  apply: (next: HomeBoardLayout) => void
  /** Everything as it comes, or as the owner laid it for everybody. */
  reset: () => void
  /** For an owner: this arrangement for everybody who has none of their own. */
  share?: () => void
}
interface State { on: boolean; board: HomeBoardNow | null; past: HomeBoardLayout[]; /** Where the panel has room for what else the page lets a person arrange. */ room: HTMLElement | null }
let now: State = { on: false, board: null, past: [], room: null }
const ears = new Set<() => void>()
const set = (part: Partial<State>) => { now = { ...now, ...part }; for (const ear of [...ears]) ear() }
const hear = (ear: () => void) => { ears.add(ear); return () => { ears.delete(ear) } }

export const arrangement = (): State => now
export const useArrangement = (): State => useSyncExternalStore(hear, () => now, () => now)
/** Only whether somebody is at it: the page itself hears no more than that. */
export const useArranging = (): boolean => useSyncExternalStore(hear, () => now.on, () => now.on)
/** Somebody begins to arrange, or is done. The steps back are of this one time. */
export const arrange = (on: boolean) => { if (now.on !== on) set({ on, past: [] }) }
/** The page says which board it has; null when it goes. */
export const handBoard = (board: HomeBoardNow | null) => { if (now.board !== board) set({ board }) }
/** One step: kept at once, and one step back for `stepBack`. */
export function step(next: HomeBoardLayout): void {
  const { board, past } = now
  if (!board || next === board.layout) return
  set({ past: [...past, board.layout].slice(-50) }); board.apply(next)
}
export function stepBack(): boolean {
  const { board, past } = now, last = past.at(-1)
  if (!board || !last) return false
  set({ past: past.slice(0, -1) }); board.apply(last)
  return true
}
/** The panel gives a place, and Home puts its own arranging there (yours/home.tsx), in one panel with the cards. */
export const giveRoom = (room: HTMLElement | null) => { if (now.room !== room) set({ room }) }
export const useRoom = (): HTMLElement | null => useSyncExternalStore(hear, () => now.room, () => now.room)
