// origin: siso build. Walk test fixtures for Inbox. Test-only: never ships with the server.
import type { WalkFor } from '../base/server-kind.ts'
import type { inbox } from './kinds.ts'

export const walk: WalkFor<typeof inbox> = {
  thread: ({ ann, KEY, mark }) => [{ id: 't', wire: 'web', who: { name: 'Quay', phone: '447700900123' }, row: 'tea', state: 'done', read: {}, at: 1, made: 1, page: { key: `${mark('thread.key')}${KEY}`, on: true, by: ann, at: 1 } }],
  turn: ({ ann }) => [{ id: 'tu', thread: 't', way: 'out', by: ann, at: 1, words: 'Hello', state: 'sent' }],
  saying: ({ base }) => [{ ...base, id: 'sa', name: 'Hi', words: 'Hi' }],
}
