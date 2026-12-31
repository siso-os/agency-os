// origin: siso build. The kinds of data Shows keeps (`show`) and the tiny facts the first page needs.
import type { Repeat } from '@siso-blocks/bos'
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** A live show, class, webinar, match or radio hour (`shows/`). `log` and `figures` are append-only: nothing that happened is edited. */
export interface Show { id: string; title: string; on: string[]; places: ShowPlace[]; start: number; minutes: number; hostZone: string; houseZone: string; crew: ShowCrew[]; goal?: ShowGoal; cues: ShowCue[]; checks: ShowCheck[]; state: ShowState; log: ShowEntry[]; figures: ShowFigure[]; recaps?: ShowRecap[]; repeat?: Repeat; skip?: Record<string, true>; talk?: ShowTalkItem[]; clips?: ShowClip[]; film?: string; overlay?: ShowOverlay; health?: PictureHealth; blockedWords?: string[]; ground?: string; by: string; at: number }
export type ShowState = 'planned' | 'ready' | 'on' | 'ending' | 'over' | 'off'
export type ShowPlaceState = 'unknown' | 'ready' | 'on' | 'quiet' | 'closed' | 'down'
export interface ShowPlace { id: string; name: string; url?: string; state?: ShowPlaceState; at?: number }
export interface ShowCrew { person: string; role?: string; cover?: string }
export interface ShowGoalStep { id: string; label: string; target: number; then: string }
export interface ShowGoal { label: string; target: number; unit: string; currency?: string; steps?: ShowGoalStep[]; mode?: 'stop' | 'repeat' }
export interface ShowCue { id: string; title: string; seconds: number; words?: string; who?: string; startedAt?: number; doneAt?: number }
export interface ShowCheck { id: string; label: string; who?: string; done?: { by: string; at: number }; warnOnly?: boolean }
export type ShowEntryKind = 'state' | 'cue' | 'check' | 'note' | 'break' | 'break-end' | 'help' | 'help-clear' | 'place' | 'figure' | 'closed' | 'recap' | 'handover' | 'clip' | 'talk' | 'overlay' | 'health'
export interface ShowEntry { id: string; at: number; by: string; kind: ShowEntryKind; text?: string; cue?: string; place?: string; to?: string; level?: 'info' | 'warn' | 'crit'; dedupe?: string }
export interface ShowFigure { at: number; place?: string; viewers?: number | null; goal?: number | null; amount?: number | null; returning?: number | null; note?: string }
export interface ShowRecap { id: string; learned: [string, string, string]; by: string; at: number; agent?: boolean }
export interface ShowTalkItem { id: string; at: number; place?: string; who: string; text?: string; amount?: number; returning?: boolean; kind?: 'chat' | 'gift' | 'join'; held?: boolean; why?: 'spam' | 'command' | 'blocked'; translated?: string }
export interface ShowClip { id: string; title: string; at: number; seconds: number; cue?: string; by: string }
export interface ShowOverlay { token: string; createdAt: number; rev?: number; revoked?: boolean; showGoal?: boolean; showGiver?: boolean; showCountdown?: boolean; backSoon?: boolean }
export type PictureHealthState = 'healthy' | 'black' | 'frozen' | 'silent' | 'no-input' | 'unknown'
export interface PictureHealth { state: PictureHealthState; at: number; detail?: string; source?: string }

export const shows = defineModuleKinds({
  id: 'shows',
  page: { part: 'days', few: true, group: 'push', after: 'posts' },
  asks: true,
  finds: true,
  kinds: {
    show: kind<Show>('days', { href: (id) => to('shows', id) }),
  },
})
