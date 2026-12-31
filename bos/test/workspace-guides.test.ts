// How things are done here. The rules are a partner's, told again: a change lies beside the page until somebody who writes there agrees, one at a time, and then
// everybody reads it again; a ready guide is a draft first, and never laid over what is written here.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Amend, type Change, type Doc, type Held, type Kind, type Kinds, type Person, type Role } from '../workspace/src/base/model.ts'
import { compare, weight } from '../workspace/src/docs/compare.ts'
import { hasRead, readers } from '../workspace/src/docs/pages.ts'
import { write, type Block } from '../workspace/src/docs/write.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sees } from '../workspace/src/server/sight.ts'
import { agree, putOut, takeReady, turnDown } from '../workspace/src/ways/acts.ts'
import { GUIDES, readyIn } from '../workspace/src/ways/ready.ts'
import { isDraft, isSame, mayWrite, named, openOn, readingOf, takes, waysOf, wrongAmend } from '../workspace/src/ways/ways.ts'

const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: 'Shop', email: `${id}@team.test`, access: 'member', boss: 'ann', ...more }), WORDS = { yes: 'yes', again: 'again' }
const page: Doc = { id: 'p', parent: null, order: 1, title: 'Closing', body: write('1. Lights\n2. Door'), by: 'bo', at: 100, made: 1, way: 'Shop', pen: ['bo'], must: 100, seen: { bo: 100, cy: 150 } }
const change = (by: string, more: Partial<Amend> = {}): Amend => ({ id: `a-${by}`, doc: 'p', title: 'Closing', body: write('1. Lights\n2. Alarm\n3. Door'), by, at: 1, from: 100, state: 'open', ...more })
const READER = { id: 'reader', name: 'Reader', icon: 'Users', order: 1, by: 'ann', at: 1, opens: ['docs', 'ways'], parts: { docs: { sees: 'all' } }, tables: {} } as unknown as Role
const heldOf = (more: Partial<Held> = {}): Held => { const base = bare({ name: 'Team' }, { id: 'ann', name: 'ann' }); return { ...base, person: [...base.person!, person('bo'), person('cy'), person('di'), person('el', { team: 'Store' }), person('fay', { roles: ['reader'] })], role: [READER], doc: [page, { ...page, id: 'free', way: undefined, pen: undefined }, { ...page, id: 'draft', only: ['bo'], must: undefined }], ...more } }
const here = (held: Held) => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never }), who = (held: Held, id: string) => held.person!.find((one) => one.id === id)!
const wrong = (id: string, was: Amend | null, now: Amend | null, more: Partial<Held> = {}) => { const held = heldOf(more); return wrongAmend(here(held), who(held, id), was, now) }

const boxOf = (held: Held) => new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, me: 'bo' }] })

describe('who writes and who proposes', () => {
  it('whoever is named on the page and an owner write; others, and whoever only reads by their role, do not', () => { const held = heldOf(); expect(['bo', 'ann', 'cy', 'fay'].map((id) => mayWrite(here(held), who(held, id), page))).toEqual([true, true, false, false]); expect(['cy', 'fay'].map((id) => mayWrite(here(held), who(held, id), held.doc![1]!))).toEqual([true, false]) })
  it('anybody who reads it may propose, in their own name', () => expect([wrong('cy', null, change('cy')), wrong('fay', null, change('fay')), wrong('cy', null, change('di'))]).toEqual([undefined, undefined, 'name']))
  it('never a second one while one waits', () => { expect(wrong('di', null, change('di'), { amend: [change('cy')] })).toBe('waits'); expect(wrong('di', change('di', { state: 'draft' }), change('di'), { amend: [change('cy'), change('di', { state: 'draft' })] })).toBe('waits'); expect(wrong('di', null, change('di'), { amend: [change('cy', { state: 'no' })] })).toBeUndefined() })
  it('not without a difference, and an empty line more is none', () => { expect(wrong('cy', null, change('cy', { body: [...page.body, { id: 'x', type: 'paragraph', content: [], children: [] }] }))).toBe('same'); expect(isSame(page, change('cy'))).toBe(false) })
  it('not to a page that is thrown away, and not to a draft of somebody else', () => expect([wrong('cy', null, change('cy'), { doc: [{ ...page, bin: 1 }] }), wrong('cy', null, change('cy', { doc: 'draft' })), wrong('cy', null, change('cy', { doc: 'none' }))]).toEqual(['gone', 'gone', 'gone']))
})
describe('the answer', () => {
  const one = change('cy'), yes = (by: string, more: object = {}): Amend => ({ ...one, state: 'yes', said: { by, at: 2, ...more } }), no = (by: string, why: string): Amend => ({ ...one, state: 'no', said: { by, at: 2, why } })
  it('is given by whoever writes there, never by whoever proposed it', () => { expect([wrong('bo', one, yes('bo')), wrong('ann', one, yes('ann')), wrong('di', one, yes('di')), wrong('bo', one, yes('ann'))]).toEqual([undefined, undefined, 'theirs', 'fixed']); const own = change('bo'); expect(wrong('bo', own, { ...own, state: 'yes', said: { by: 'bo', at: 2 } })).toBe('own') })
  it('a no needs a reason', () => expect([wrong('bo', one, no('bo', ' ')), wrong('bo', one, no('bo', 'too long'))]).toEqual(['why', undefined]))
  it('on a page that moved since it is given on purpose', () => { const doc = [{ ...page, at: 200 }]; expect([wrong('bo', one, yes('bo'), { doc }), wrong('bo', one, yes('bo', { over: true }), { doc }), wrong('bo', one, no('bo', 'old'), { doc })]).toEqual(['moved', undefined, undefined]) })
  it('is given once, and what is proposed does not change while it waits', () => expect([wrong('ann', yes('bo'), no('ann', 'x')), wrong('cy', one, { ...one, title: 'Other' }), wrong('cy', one, null)]).toEqual(['said', 'fixed', 'fixed']))
  it('whoever proposed it may take it back, nobody else', () => expect([wrong('cy', one, { ...one, state: 'back' }), wrong('bo', one, { ...one, state: 'back' })]).toEqual([undefined, 'theirs']))
})
describe('reading', () => {
  it('is asked of the team it is for', () => { const held = heldOf(); expect(readers(held.person!, page).map((one) => one.id)).toEqual(['bo', 'cy', 'di', 'fay']); expect(readers(held.person!, { ...page, way: '' })).toHaveLength(6) })
  it('counts for the words that were read', () => expect([readingOf(page, 'cy'), readingOf({ ...page, must: 200 }, 'cy'), readingOf(page, 'di')]).toEqual(['read', 'again', 'new']))
  it('agreed, the page holds the new words, both are told, and everybody reads it again', () => {
    const box = boxOf({ ...heldOf(), amend: [change('cy')] }); agree(box, box.one('amend', 'a-cy')!, false, WORDS); const doc = box.one('doc', 'p')!
    expect([isSame(doc, change('cy')), doc.by, box.one('amend', 'a-cy')!.state, hasRead(doc, 'cy'), hasRead(doc, 'bo')]).toEqual([true, 'bo', 'yes', false, true]); expect(box.all('notice').map((one) => [one.to, one.words]).sort()).toEqual([['cy', 'yes Closing'], ['di', 'again Closing'], ['fay', 'again Closing']]); expect(openOn(box.all('amend'), 'p')).toBeUndefined()
  })
  it('turned down, the page stays and they read why', () => { const box = boxOf({ ...heldOf(), amend: [change('cy')] }); turnDown(box, box.one('amend', 'a-cy')!, ' too long ', 'no'); expect(box.one('doc', 'p')).toEqual(page); expect(box.all('notice').map((one) => [one.to, one.words])).toEqual([['cy', 'no Closing: too long']]) })
})
describe('ready guides', () => {
  const guide = { id: 'g', title: 'Packing', text: '1. Look\n2. Wrap\n3. Label' }, newer = { ...guide, text: '1. Look\n2. Wrap twice\n3. Label' }
  it('one that is taken is a draft nobody else sees, and is taken once', () => { const box = boxOf(heldOf()); expect(takeReady(box, guide, 'Box', '')).toBe('new'); const doc = waysOf(box.all('doc')).find((one) => one.guide)!; expect([isDraft(doc), doc.only]).toEqual([true, ['bo']]); expect(takeReady(box, guide, 'Box', '')).toBe('same'); expect(takes(box, newer).is).toBe('anew'); box.patch('doc', doc.id, { title: 'Ours', at: doc.at + 1 }); expect(takes(box, newer).is).toBe('touched'); box.patch('doc', doc.id, { bin: 5 }); expect(takes(box, guide).is).toBe('gone') })
  it('newer words for a page that is out lie beside it, once, and turned down they stay away', () => {
    const box = boxOf(heldOf()); takeReady(box, guide, 'Box', ''); putOut(box, box.all('doc').find((one) => one.guide)!, 'Shop', 'read'); const out = () => box.all('doc').find((one) => one.guide)!, was = out().body
    expect([out().only, out().way, out().pen, box.all('notice').map((one) => one.to).sort()]).toEqual([undefined, 'Shop', ['bo'], ['cy', 'di', 'fay']]); expect(takeReady(box, newer, 'Box', 'newer')).toBe('amend'); expect(out().body).toEqual(was); const [one] = box.all('amend'); expect(takeReady(box, newer, 'Box', 'newer')).toBe('waits')
    expect(weight(compare(was as Block[], one!.body as Block[]))).toEqual({ came: 1, gone: 0 }); turnDown(box, one!, 'no need', 'no'); expect(takes(box, newer).is).toBe('no'); expect(takeReady(box, { ...newer, title: 'Parcels' }, 'Box', '')).toBe('amend'); agree(box, box.all('amend').find((each) => each.state === 'open')!, false, WORDS); expect([out().title, takes(box, { ...newer, title: 'Parcels' }).is]).toEqual(['Parcels', 'same'])
  })
  it('names the blocks that stayed as they were called before', () => { const was = write('1. A\n2. B\n3. C'), now = named(was, write('1. A\n2. X\n3. C\n4. D')); expect(now.slice(0, 3).map((one) => one.id)).toEqual(was.map((one) => one.id)); expect(was.map((one) => one.id)).not.toContain(now[3]!.id) })
  it('every one is there in both languages, with as many steps', () => { for (const one of GUIDES) { const [en, vi] = [write(readyIn(one, 'en').text), write(readyIn(one, 'vi').text)]; expect(en.map((block) => block.type)).toEqual(vi.map((block) => block.type)) } })
})
describe('by whoever keeps the book', () => {
  let dir: string | undefined, os: Served | undefined
  afterEach(async () => { await os?.close(); os = undefined; if (dir) rmSync(dir, { recursive: true, force: true }); dir = undefined })
  const put = (id: string, now: Amend | null, was: Amend | null = null) => os!.write(id, [{ id: newId(), of: 'amend', item: (now ?? was)!.id, was, now, by: id, at: Date.now() } as Change])
  it('the same rules hold there, for whoever only reads by their role as well', async () => {
    dir = mkdtempSync(join(tmpdir(), 'ways-')); os = await serve({ keep: sqliteKeep(dir), first: () => heldOf() }); const one = change('fay')
    await put('fay', one); await expect(put('cy', change('cy'))).rejects.toThrow('already waits'); await expect(put('fay', { ...one, state: 'yes', said: { by: 'fay', at: 1 } }, one)).rejects.toThrow(); await put('bo', { ...one, state: 'no', said: { by: 'bo', at: 1, why: 'no' } }, one); await put('cy', change('cy'))
  })
  it('a draft is seen by nobody else, a sent one by whoever sees the page', () => { const held = heldOf(), box = here(held) as never, seen = (id: string, one: Amend) => sees(box, id, 'amend' as never, one as Kinds['amend'] as never); expect(['cy', 'bo', 'ann'].map((id) => seen(id, change('cy', { state: 'draft' })))).toEqual([true, false, false]); expect(['cy', 'bo', 'el', 'fay'].map((id) => seen(id, change('cy')))).toEqual([true, true, true, true]); expect(seen('cy', change('bo', { doc: 'draft' }))).toBe(false) })
})
