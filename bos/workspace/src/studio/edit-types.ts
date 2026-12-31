// origin: siso build. Pure data types for the browser film editor: one edit file per cut version,
// with every block tagged by where it came from (ref, auto, or you).

export type EditSource = 'ref' | 'auto' | 'you'
export type EditTrack = 'text' | 'fx' | 'look' | 'video' | 'audio'
export type EditKind = 'clip' | 'caption' | 'question' | 'zoom' | 'pulse' | 'emoji' | 'graphic' | 'filter' | 'music' | 'sfx'
export type EditStrength = 'off' | 'minimal' | 'more' | 'bold'
export type EditRatio = '9:16' | '4:5' | '1:1' | '16:9'

export interface EditItem {
  id: string
  track: EditTrack
  kind: EditKind
  name: string
  start: number
  duration: number
  params: Record<string, unknown>
  source: EditSource
  reason: string
  enabled: boolean
  edited?: 'you'
}

export interface StyleColor { name: string; hex: string; use: string }
export interface StyleFont { name: string; use: string }
export interface StyleKit {
  colors: StyleColor[]
  captionPreset: string
  captionBackup: string
  fonts: StyleFont[]
  emoji: { allowed: string[]; banned: string[]; rules: string[] }
  filter: { name: string; label: string; strength: number; note: string }
  effectsTone: string
  notes: string
  skipped: { what: string; why: string }[]
  keepReferenceLook?: boolean
}

export interface EditFile {
  file: string
  version: number
  title: string
  duration: number
  ratio: EditRatio
  strength: EditStrength
  style: StyleKit
  cuts: number[]
  items: EditItem[]
}

export interface TakeMedia {
  id: string
  label: string
  angle?: string
  url?: string
  durationSec?: number
  contentType?: string
}

export const EMPTY_STYLE: StyleKit = {
  colors: [{ name: 'Accent', hex: '#29C4DC', use: 'accent' }],
  captionPreset: 'clean',
  captionBackup: 'tiktok',
  fonts: [{ name: 'Inter', use: 'caption' }],
  emoji: { allowed: [], banned: [], rules: [] },
  filter: { name: 'natural', label: 'Natural', strength: 0, note: '' },
  effectsTone: '',
  notes: '',
  skipped: [],
}

/** Resolve which raw take a video clip points at: explicit mediaId first, then matching camera angle. */
export function clipMedia(item: Pick<EditItem, 'kind' | 'params'>, media: readonly Pick<TakeMedia, 'id' | 'angle'>[]): string | null {
  if (item.kind !== 'clip') return null
  const id = typeof item.params.mediaId === 'string' ? item.params.mediaId : null
  const angle = typeof item.params.angle === 'string' ? item.params.angle : null
  return media.find((m) => id !== null && m.id === id)?.id ?? media.find((m) => angle !== null && m.angle === angle)?.id ?? null
}

export function editUsesTake(edit: Pick<EditFile, 'items'>, media: readonly Pick<TakeMedia, 'id' | 'angle'>[]): boolean {
  return edit.items.some((item) => item.enabled && item.track === 'video' && clipMedia(item, media) !== null)
}
