// From the server to the first page: what a server finds out about its own backup is what an owner's Home says first, and the press there makes one.
import { afterEach, expect, it } from 'vitest'
import { asksFor } from '../workspace/src/asks.ts'
import type { Notice } from '../workspace/src/base/model.ts'
import type { CopyShelf } from '../workspace/src/server/copies.ts'
import type { Copy, Used } from '../workspace/src/watch/copies.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { came, folder, open, shutAll, team, type Browser, type Os } from './workspace-ways-kit.ts'

const DAY = 86_400_000
afterEach(shutAll)
const copyOf = (at: number): Copy => ({ name: `os-${at}.db`, at, size: 90_000, people: 5, rows: 0, things: 40 })
/** Told at any hour, so that this is the same by night. */
const first = () => { const held = team(); return { ...held, house: held.house!.map((one) => ({ ...one, alarms: { backup: 'now' as const } })) } }
const standing = (os: Os) => os.box.all('notice').filter((one) => one.backup).map((one) => [one.to, one.backup!.wrong, one.backup!.make]).sort()
/** The question as this owner's own browser asks it: there the watch can be reached, which gives the button something to press. */
const ask = (os: Os, who: string) => { const was = os.box.me; os.box.me = who; os.box.source.watch = {} as never; try { return asksFor('en').settings(os.box).find((one) => one.id === 'copies') } finally { os.box.me = was; delete os.box.source.watch } }
/** A folder in which people have worked on two days, so that there is something to lose. */
async function used() {
  const data = folder(), keep = sqliteKeep(data), said: Used = { since: Date.now() - 3 * DAY, days: ['2026-01-05', '2026-01-06'] }
  await keep.beside((run) => { run('INSERT OR REPLACE INTO about (key, value) VALUES (?, ?)', 'watch/used', JSON.stringify(said)) }); await keep.close(); return data
}
const look = (one: Browser) => one.say('POST', '/api/jobs/copies')

it('stands for every owner until there is a good one, read or not, and nobody can take it away by hand', async () => {
  let all = [copyOf(Date.now() - 9 * DAY)], full = true
  const shelf: CopyShelf = { place: '/copies', look: async () => all, make: async () => { if (full) throw new Error('The disk is full'); all = [copyOf(Date.now()), ...all] } }
  const os = await open(undefined, { first, copies: shelf }), ann = await came(os, 'ann'), bob = await came(os, 'bob')
  await look(ann); expect(standing(os)).toEqual([['ann', 'old', true], ['olga', 'old', true]]); expect([ask(os, 'ann')?.need, ask(os, 'bob')]).toEqual(['loss', undefined])
  // Read, and then said to be gone by the page itself: the first is theirs to say, the second is not.
  const word = os.box.all('notice').find((one) => one.to === 'ann' && one.backup)!, now: Notice = { ...word, read: true }
  await ann.put({ id: 'c1', of: 'notice', item: word.id, was: word, now, by: 'ann', at: Date.now() }); await ann.put({ id: 'c2', of: 'notice', item: word.id, was: now, now: { ...now, backup: undefined }, by: 'ann', at: Date.now() })
  expect(os.box.one('notice', word.id)).toMatchObject({ read: true, backup: { wrong: 'old' } }); expect(ask(os, 'ann')?.title).toBe('There is no good backup')
  expect((await bob.ask('POST', '/api/watch/copy')).ok).toBe(false); expect(standing(os)).toHaveLength(2)
  // One that could not be made changes nothing, and one that was made ends it for all of them.
  expect((await ann.ask('POST', '/api/watch/copy')).ok).toBe(false); expect(standing(os)).toHaveLength(2)
  full = false; expect((await ann.ask('POST', '/api/watch/copy')).status).toBe(200); expect(standing(os)).toEqual([]); expect(ask(os, 'ann')).toBeUndefined()
})
it('says it where work has been written on two days and there is no backup at all, not on a first day, and is quiet from the first good one', async () => {
  let all: Copy[] = []; const shelf: CopyShelf = { place: '/copies', look: async () => all, make: async () => { all = [copyOf(Date.now())] } }
  // Only opened and looked at: nothing is lost yet, so nothing is said.
  const young = await open(undefined, { first, copies: shelf }); await look(await came(young, 'ann')); expect(standing(young)).toEqual([]); expect(ask(young, 'ann')).toBeUndefined()
  const os = await open(await used(), { first, copies: shelf }), ann = await came(os, 'ann'); await look(ann)
  expect(standing(os)).toEqual([['ann', 'never', true], ['olga', 'never', true]])
  expect([ask(os, 'ann')?.need, ask(os, 'ann')?.yes?.label]).toEqual(['loss', 'Make one now']); expect(ask(os, 'bob')).toBeUndefined()
  expect((await ann.ask('POST', '/api/watch/copy')).status).toBe(200); expect(standing(os)).toEqual([]); expect(ask(os, 'ann')).toBeUndefined()
})
it('has no press where this server cannot make one, and is quiet where the backup is good', async () => {
  const none = await open(undefined, { first, copies: { place: '/copies', look: async () => [copyOf(Date.now() - 9 * DAY)] } }); await look(await came(none, 'ann')); expect(standing(none)).toEqual([['ann', 'old', undefined], ['olga', 'old', undefined]]); expect(ask(none, 'ann')?.need).toBe('loss'); expect(ask(none, 'ann')?.yes).toBeUndefined()
  const good = await open(undefined, { first, copies: { place: '/copies', look: async () => [copyOf(Date.now())] } }); await look(await came(good, 'ann')); expect(standing(good)).toEqual([]); expect(ask(good, 'ann')).toBeUndefined()
})
