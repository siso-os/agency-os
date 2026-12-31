// Staff training on the real server and a real SQLite file: what somebody writes or finishes is still there for them on another device, and for
// nobody it is not for. The server runs the training rules on its own records, whatever a page sent.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Change, type Held, type Kind, type Kinds, type Person } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const who = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: 'Staff', team: 'Shows', email: `${id}@team.test`, access: 'member', ...part })
async function open() {
  const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }), data = mkdtempSync(join(tmpdir(), 'os-training-')); folders.push(data)
  const first: Held = { ...held, person: [...held.person!, who('mo', { team: 'Leads' }), who('max', { team: 'Leads' }), who('sal', { boss: 'mo' }), who('kim', { boss: 'mo' }), who('lee', { boss: 'max' }), who('bob', { team: 'Office', boss: 'max' })] }
  const os = await serve({ keep: sqliteKeep(data), first: () => first, mail: undefined } as never)
  opened.push(os)
  return os
}
/** What somebody gets when they sign in afresh, as on another device. */
async function sees(os: Served, person: string): Promise<Held> {
  const link = (await os.link(person)).split('/').at(-1), door = await os.fetch(new Request('http://team.test/api/door', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://team.test' }, body: JSON.stringify({ link }) }))
  expect(door.status).toBe(200)
  const all = await os.fetch(new Request('http://team.test/api/all', { headers: { cookie: door.headers.get('set-cookie')!.split(';')[0]! } }))
  return ((await all.json()) as { held: Held }).held
}
const change = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K]): Change => ({ id: newId(), of, item: now.id, was, now, by: 'x', at: 1 })
const write = async (os: Served, person: string, ...changes: Change[]) => { try { await os.write(person, changes); return 'kept' } catch { return 'refused' } }

const track = { id: 'tt1', code: 'desk', title: 'The desk', summary: 'How we answer', by: 'mo', at: 1 }
const lesson = { id: 'tl1', code: 'phones', track: 'desk', title: 'Phones', summary: 'Answering', version: 1, steps: ['Say the name', 'Write it down'], team: 'Shows', required: true, acknowledgment: true, by: 'mo', at: 1 }
const written = async () => { const os = await open(); expect(await write(os, 'mo', change('traintrack', null, track), change('trainlesson', null, lesson))).toBe('kept'); return os }
const done = (staff: string) => ({ id: `ta-${staff}`, staff, lesson: 'phones', version: 1, startedAt: Date.now() - 1000, checked: [0, 1], completedAt: Date.now(), acknowledgedVersion: 1, by: staff, at: Date.now() })

it('keeps a lesson for another device, shows it to the people it is for and to nobody else', async () => {
  const os = await written()
  for (const person of ['mo', 'sal', 'ann']) expect((await sees(os, person)).trainlesson?.map((one) => one.title), person).toEqual(['Phones'])
  expect((await sees(os, 'bob')).trainlesson ?? []).toEqual([])
})

it('shows a finished lesson to the person, their manager and the owner, and sends it to no colleague', async () => {
  const os = await written()
  expect(await write(os, 'sal', change('trainattempt', null, done('sal')))).toBe('kept')
  for (const person of ['sal', 'mo', 'ann']) expect((await sees(os, person)).trainattempt?.map((one) => one.staff), person).toEqual(['sal'])
  for (const person of ['kim', 'max', 'bob']) expect((await sees(os, person)).trainattempt ?? [], person).toEqual([])
})

it('decides on its own records who may write and who may finish', async () => {
  const os = await written()
  // Nobody reports to them: they write no lesson.
  expect(await write(os, 'sal', change('trainlesson', null, { ...lesson, id: 'tl2', code: 'mine', by: 'sal' }))).toBe('refused')
  // Nobody finishes for somebody else, skips a step, or takes a lesson that is not theirs.
  expect(await write(os, 'mo', change('trainattempt', null, { ...done('sal'), by: 'mo' }))).toBe('refused')
  expect(await write(os, 'sal', change('trainattempt', null, { ...done('sal'), checked: [0] }))).toBe('refused')
  expect(await write(os, 'bob', change('trainattempt', null, done('bob')))).toBe('refused')
  // What was finished stays finished.
  expect(await write(os, 'sal', change('trainattempt', null, done('sal')))).toBe('kept')
  const kept = os.box.one('trainattempt', 'ta-sal')!
  expect(await write(os, 'sal', change('trainattempt', kept, { ...kept, completedAt: undefined, checked: [] }))).toBe('refused')
  // A second record of the same lesson is not another go at it.
  expect(await write(os, 'sal', change('trainattempt', null, { ...done('sal'), id: 'ta-again' }))).toBe('refused')
})

it('does not let one manager\u2019s change wipe out another\u2019s', async () => {
  const os = await written(), had = os.box.one('trainlesson', 'tl1')!
  expect(await write(os, 'mo', change('trainlesson', had, { ...had, version: 2, title: 'Phones, by Mo', by: 'mo' }))).toBe('kept')
  // Max opened it before Mo saved.
  expect(await write(os, 'max', change('trainlesson', had, { ...had, version: 2, steps: ['Only this'], by: 'max' }))).toBe('refused')
  expect([os.box.one('trainlesson', 'tl1')!.title, os.box.one('trainlesson', 'tl1')!.steps.length, os.box.one('trainlesson', 'tl1')!.version]).toEqual(['Phones, by Mo', 2, 2])
})
