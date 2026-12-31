// origin: siso build. Walk-test fixtures for Targets: gathered only by `bos/test/walk-kinds.ts`, never shipped.
import type { WalkFor } from '../base/server-kind.ts'
import type { targets } from './kinds.ts'

export const walk: WalkFor<typeof targets> = {
  posttarget: ({ base, mark }) => [{ ...base, id: 'pt', client: 'hid', account: 'va', month: '2026-01', zone: 'UTC', many: 4, words: mark('posttarget.words'), changed: 1 }],
  clientpost: ({ base, mark }) => [{ ...base, id: 'cp', client: 'hid', account: 'va', form: 'post', words: mark('clientpost.words'), state: 'published', post: mark('clientpost.post'), link: mark('clientpost.link'), on: 1 }],
}
