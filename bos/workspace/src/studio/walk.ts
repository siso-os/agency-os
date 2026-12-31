// origin: siso build. Walk-test fixture for Studio: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import { EMPTY_STYLE, type EditFile } from './edit-types.ts'
import type { WalkFor } from '../base/server-kind.ts'
import type { studio } from './kinds.ts'

/** A cut that plays from its take and has no film file yet, so the page also draws what is done about that. */
const CUT: EditFile = { file: 'walk.json', version: 1, title: 'Walk', duration: 6, ratio: '9:16', strength: 'more', style: EMPTY_STYLE, cuts: [0], items: [{ id: 'v1', track: 'video', kind: 'clip', name: 'v1', start: 0, duration: 6, params: { mediaId: 's1' }, source: 'you', reason: '', enabled: true }] }

export const walk: WalkFor<typeof studio> = {
  clip: ({ base, mark }) => [{ ...base, id: 'cl1', title: mark('clip.title'), kind: 'short', ratio: '9:16', state: 'check', shots: [{ id: 's1', order: 1, label: 'Opening shot', frame: 'close', seconds: 6, kept: true, file: 'up-walk' }], versions: [{ id: 'cl1-1', label: '1', n: 1, duration: 6, by: 'me', at: 1, edit: CUT }], remarks: [], approvals: [], made: 1 }],
}
