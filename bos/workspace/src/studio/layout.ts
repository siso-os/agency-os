// origin: siso build. Where the lanes of the editor's line stand, in pixels. A lane nobody uses takes no room, so the whole line fits under the film.
import type { EditItem, EditKind, EditTrack } from './edit-types.ts'
import { KINDS, TRACKS, TRACK_GAP } from './catalogue.ts'

export const LABEL_W = 80
export const RULER_H = 28
export const LANE_GAP = 2
export const RIGHT_PAD = 56

export interface Lanes { tracks: Record<EditTrack, { top: number; high: number }>; lane: (kind: EditKind) => { top: number; h: number }; high: number }
export function lanesOf(items: readonly Pick<EditItem, 'kind'>[]): Lanes {
  const used = new Set(items.map((one) => `${KINDS[one.kind].track}${KINDS[one.kind].lane}`)), tracks = {} as Lanes['tracks'], at = new Map<string, { top: number; h: number }>()
  let y = RULER_H + TRACK_GAP
  for (const track of TRACKS) {
    const top = y, lanes = track.lanes.map((h, n) => ({ h, key: `${track.id}${n}` })), shown = lanes.filter((one) => used.has(one.key))
    for (const one of shown.length ? shown : lanes.slice(0, 1)) { at.set(one.key, { top: y, h: one.h }); y += one.h + LANE_GAP }
    tracks[track.id] = { top, high: y - LANE_GAP - top }
    y += TRACK_GAP - LANE_GAP
  }
  return { tracks, high: y, lane: (kind) => at.get(`${KINDS[kind].track}${KINDS[kind].lane}`) ?? { top: tracks[KINDS[kind].track].top, h: 24 } }
}
