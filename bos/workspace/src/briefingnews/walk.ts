// origin: own build. Walk-test fixtures for News. Imported only by tests, never by the server or browser.
import type { WalkFor } from '../base/server-kind.ts'
import type { briefingnews } from './kinds.ts'

export const walk: WalkFor<typeof briefingnews> = {
  newspick: ({ base }) => [{ id: 'house', picks: ['en-business'], off: [], own: [], ...base }],
  newsstory: ({ base, mark }) => [{ id: 'en-business-npr-1', source: 'en-business-npr', subject: 'en-business', from: 'NPR', head: mark('newsstory.head'), text: mark('newsstory.text'), href: 'https://example.com/one', at: base.at, got: base.at }],
  newsgot: ({ base }) => [{ id: 'house', went: { 'en-business-npr': { at: base.at, good: base.at } } }],
  newsread: ({ ann }) => [{ id: ann, ids: ['en-business-npr-1'] }],
}
