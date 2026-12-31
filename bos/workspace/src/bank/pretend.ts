// origin: siso build. A made-up business has no server a bank could knock at: how its doors would stand, and each button does what it would.
// Fetched when it is asked for, never with the first page.
import type { Box } from '../base/box.ts'
import { newId, type Source } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { readKnock, tryBody, type Feeding } from './feed.ts'

export function pretendFeeds(box: Box): Required<Pick<Source, 'feeds'>> {
  const fed = box.all('entry').filter((one) => one.fed), first = fed[0], DAY = 86_400_000, id = () => newId().replaceAll('-', '').slice(0, 24)
  let all: Feeding[] = first ? [{ id: id(), account: first.account, kind: 'plain', path: '', by: first.by, at: Date.now() - 40 * DAY, last: Math.max(...fed.map((one) => one.at)), many: 143 + fed.length }] : []
  const shown = () => all.map((one) => ({ ...one, path: `/in/bank/${one.id}` }))
  return { feeds: {
    list: async () => ({ ready: true, all: shown() }),
    make: async (account, kind) => { const one: Feeding = { id: id(), account, kind, path: '', by: box.me, at: Date.now(), many: 0 }; all = [...all.filter((each) => each.account !== account), one]; return { feed: shown().at(-1)!, key: `sample-${id()}-only-to-look-at` } },
    try: async (which) => { const one = all.find((each) => each.id === which), account = box.one('account', one?.account); if (!one || !account) throw new Error('gone'); const got = readKnock(one.kind, new TextEncoder().encode(tryBody(one.kind, account, dayKey(Date.now()))), account.currency); return typeof got === 'string' ? { ok: false, why: got } : { ok: true, line: got.lines[0]! } },
    end: async (which) => { all = all.filter((one) => one.id !== which) },
  } }
}
