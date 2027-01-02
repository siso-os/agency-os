// @vitest-environment node
// origin: siso build. What is used, by whom (a person or an agent, and no more than that), and what nobody can tell.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { openAdoption } from './adoption.ts'
import { sqliteKeep } from './keep.ts'

const DAY = 86_400_000, T0 = Date.UTC(2026, 11, 1, 9), undo: (() => unknown)[] = []
afterEach(async () => { for (const one of undo.splice(0).reverse()) await one() })
function store() { const at = mkdtempSync(join(tmpdir(), 'adoption-')), keep = sqliteKeep(at); undo.push(() => rmSync(at, { recursive: true, force: true }), () => keep.close()); return keep }
const FEATURES = [{ id: 'order' }, { id: 'bill' }, { id: 'ext-atlantis', measured: false }]

it('goes from released to used to adopted, and back to used when the habit is lost', async () => {
  let now = T0; const all = await openAdoption({ keep: store(), features: FEATURES, now: () => now }), stage = async (id: string) => (await all.summary()).features.find((one) => one.feature === id)!.stage
  expect(await stage('order')).toBe('released')
  all.used(['order'], 'person'); all.used(['order'], 'person'); expect(await stage('order')).toBe('used')
  now += DAY; all.used(['order'], 'person'); expect(await stage('order')).toBe('used')
  now += DAY; all.used(['order'], 'agent'); expect(await stage('order')).toBe('adopted')
  now += 40 * DAY; expect(await stage('order')).toBe('used')
  expect((await all.summary()).features.find((one) => one.feature === 'order')).toEqual({ feature: 'order', stage: 'used', released: '2026-12-01', firstUsed: '2026-12-01', lastUsed: '2026-12-03', activeDays: 0, people: 3, agents: 1, agentShare: 0.25 })
})
it('says blind, and never unused, of what nothing counts', async () => {
  const all = await openAdoption({ keep: store(), features: FEATURES, now: () => T0 })
  expect(all.used(['ext-atlantis'], 'person')).toBe(0)
  const said = await all.summary(); expect(said.stages).toEqual({ released: 2, used: 0, adopted: 0, blind: 1 }); expect(said.agentShare).toBeNull()
})
it('keeps nothing but names of features, counts and days, whatever it is handed', async () => {
  const keep = store(), all = await openAdoption({ keep, features: FEATURES, now: () => T0 + 12_345 })
  expect(all.used(['order', 'Zoë O’Brien', 'zoe@example.test', '0900000000', '__proto__', 'constructor'], 'person')).toBe(1)
  const said = JSON.stringify(await all.summary()), kept = String((await keep.beside((run) => [...run("SELECT value FROM about WHERE key = 'adoption'")]))[0]!.value)
  for (const text of [said, kept]) { expect(text).not.toMatch(/Zo|O’Brien|example|0900|proto|constructor/); expect(text, 'a moment of the day').not.toContain(String(T0 + 12_345)) }
  const walk = (value: unknown, at = ''): void => { if (value && typeof value === 'object') for (const [key, one] of Object.entries(value)) walk(one, Array.isArray(value) ? at : key); else if (typeof value === 'string') expect(value, at).toMatch(at === 'feature' ? /^(order|bill|ext-atlantis)$/ : at === 'stage' ? /^(released|used|adopted|blind)$/ : /^\d{4}-\d\d-\d\d$/); else expect(value === null || typeof value === 'number').toBe(true) }
  walk(JSON.parse(said))
  await expect(openAdoption({ keep, features: [{ id: 'Zoë O’Brien' }] })).rejects.toThrow('Not the name of a feature')
})
it('adds up what two servers counted, and is still there after a start', async () => {
  const keep = store(), open = () => openAdoption({ keep, features: FEATURES, now: () => T0 }), one = await open(), two = await open()
  one.used(['order', 'bill'], 'person'); two.used(['order'], 'agent'); two.used(['order'], 'agent')
  await Promise.all([one.stop(), two.stop()])
  expect((await (await open()).summary())).toMatchObject({ people: 2, agents: 2, agentShare: 0.5, stages: { used: 2 } })
})
it('loses nothing when the disk says no for once', async () => {
  const keep = store(), all = await openAdoption({ keep, features: FEATURES, now: () => T0 }), beside = keep.beside
  all.used(['order'], 'person'); keep.beside = () => Promise.reject(new Error('full')); await expect(all.flush()).rejects.toThrow('full')
  all.used(['order'], 'person'); keep.beside = beside
  expect((await all.summary()).people).toBe(2)
})
