// origin: siso build. The kinds of data Studio keeps (`clip`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { ClipRender } from './render-jobs.ts'

/** A film, photo, post, poster, song or advert made in Studio, from idea to posted. */
export type ClipKind = 'short' | 'video' | 'photo' | 'poster' | 'song' | 'ad'
export type ClipRatio = '9:16' | '4:5' | '1:1' | '16:9'
export type ClipState = 'idea' | 'asked' | 'filmed' | 'cutting' | 'check' | 'ready' | 'out'
export type ShotFrame = 'stand' | 'close' | 'hands' | 'shoulder' | 'wide' | 'medium' | 'detail' | 'top' | 'low' | 'walk' | 'mirror' | 'split'
export interface ClipShot { id: string; order: number; label: string; frame: ShotFrame; line?: string; notes?: string; seconds?: number; file?: string; /** Its first picture, as an address or `kept:<id>`. */ still?: string; kept?: boolean; sha?: string }
export interface ClipRemark { id: string; version: string; atSec?: number; draw?: { x: number; y: number; w?: number; h?: number; path?: string }; text: string; by: string; at: number; done?: boolean }
export interface ClipApproval { id: string; version: string; by: string; at: number; decision: 'yes' | 'changes'; note?: string; outside?: string }
export interface ClipVersion { id: string; label: string; n: number; file?: string; url?: string; poster?: string; duration?: number; edit?: unknown; /** The job that makes this cut into one film, `file` once it is finished (`render-jobs.ts`). */ render?: ClipRender; by: string; at: number; note?: string; source?: 'human' | 'auto' | 'upload' }
export interface ClipPosted { id: string; outlet?: string; url?: string; at?: string; views?: number; likes?: number; shares?: number; saves?: number; clicks?: number }
export interface ClipLink { key: string; until: string; by: string; at: number; off?: number; folder?: string; count?: number }
export interface ClipRights { where: string[]; until?: string; note?: string }
export interface ClipPhotoScore { bg: string; plain: boolean; badge: boolean; sharp: number }
export interface Clip { id: string; title: string; kind: ClipKind; ratio: ClipRatio; state: ClipState; for?: { of: 'person' | 'row' | 'outlet'; id: string; label?: string }; maker?: string; filmer?: string; cutter?: string; checker?: string; due?: string; brief?: string; light?: string; script?: string; example?: { title?: string; url?: string; file?: string; duration?: number }; shots: ClipShot[]; /** What stands for it on the wall until something is cut. */ still?: string; versions: ClipVersion[]; remarks: ClipRemark[]; approvals: ClipApproval[]; rights?: ClipRights; share?: ClipLink; upload?: ClipLink; posted?: ClipPosted[]; from?: string; photoScore?: ClipPhotoScore; by: string; at: number; made: number; bin?: number }

export const studio = defineModuleKinds({
  id: 'studio',
  page: { part: 'marketing', few: true, group: 'push', after: 'shows' },
  asks: true,
  finds: true,
  kinds: {
    clip: kind<Clip>('marketing', { href: (id) => to('studio', id) }),
  },
})
