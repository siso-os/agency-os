// origin: siso build. Walk test fixtures for Files. Test-only: never ships with the server.
import type { WalkFor } from '../base/server-kind.ts'
import type { files } from './kinds.ts'

export const walk: WalkFor<typeof files> = {
  kitchenpin: ({ base, mark }) => [{ ...base, id: 'pin-1', kind: 'note', body: mark('kitchenpin.note'), x: 500, y: 500, pushed: base.at }],
  file: ({ base, mark }) => ['f-paper', 'f-old', 'f-dead'].map((id) => ({ ...base, id, name: mark(`file.${id.slice(2)}`), folder: null, type: 'application/pdf', size: 1 })),
  folder: () => [{ id: 'fold', name: 'Folder', parent: null, tone: 'info' }],
  consent: ({ base }) => [{ ...base, id: 'c-1', who: 'Release #1', method: 'signed_doc', uses: ['shop', 'social'], items: ['file:f-paper'] }],
}
