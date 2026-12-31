// origin: siso build. Walk test fixtures for Marketing. Test-only: never ships with the server.
import type { WalkFor } from '../base/server-kind.ts'
import type { marketing } from './kinds.ts'

export const walk: WalkFor<typeof marketing> = {
  adNames: ({ base, mark }) => [{ ...base, id: 'adverts', brand: mark('adNames'), format: 'video', audience: 'broad' }],
  adBatch: ({ base, mark, iso }) => [{ ...base, id: 'ad-file', file: mark('adBatch'), sha256: 'a'.repeat(64), source: 'file', net: 'google', kind: 'ad', from: iso, until: iso, rows: 1, added: 1, changed: 0, edits: [] }],
  stint: ({ base, mark }) => [{ ...base, id: 'sti', did: 'web', words: mark('stint') }],
}
