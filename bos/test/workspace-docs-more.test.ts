// Pages, further: nothing written is ever lost, who may read and write, versions, in and out, and when a page is no longer true.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getLocale, setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Doc, type Held, type Past, type Person } from '../workspace/src/base/model.ts'
import { alike } from '../workspace/src/base/alike.ts'
import { agreed, factId, factNow, factsFor, readFact, untrue } from '../workspace/src/base/facts.ts'
import { nameOf } from '../workspace/src/base/links.ts'
import { compare, weight } from '../workspace/src/docs/compare.ts'
import { address, htmlOf } from '../workspace/src/docs/html.ts'
import { keeping, settle, type Paper } from '../workspace/src/docs/keeping.ts'
import { isDue, keeperOf, lookEvery, monthsOn, opened, stillRight, unread, waiting } from '../workspace/src/docs/keeper.ts'
import { fileName, linkTo, markdown, pageMarkdown, wrapped } from '../workspace/src/docs/md.ts'
import { binDoc, copyDoc, fetchDoc, makeDoc, moveDoc, placeDoc, shelveDoc, stepDoc, under, unshelveDoc } from '../workspace/src/docs/pages.ts'
import { bodies, keepPast, MOST, pastOf, putBack, stagesOf, thinned } from '../workspace/src/docs/past.ts'
import { everyone, levelOf, setLevel } from '../workspace/src/docs/share.ts'
import { spots, swapped } from '../workspace/src/docs/swap.ts'
import { mix } from '../workspace/src/docs/weave.ts'
import { mentionsOf, textOf, write, type Bit, type Block } from '../workspace/src/docs/write.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { takeBack } from '../workspace/src/hands/answer.ts'
import { judge } from '../workspace/src/server/sight.ts'

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const held = (part: Held = {}): Held => { const base = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return { ...base, doc: [], ...part, person: [...base.person!, PERSON('bob'), PERSON('cy'), PERSON('gus', { access: 'guest' }), PERSON('scout', { agent: true, boss: 'ann' }), ...(part.person ?? [])] } }
const open = (part: Held = {}) => { const all = held(part), box = new Box(memorySource(all), all); box.me = 'ann'; return box }
afterEach(() => { vi.useRealTimers() })

describe('what went wrong before', () => {
  it('a mention says what kind of thing it is of, so a row and a page with one id are two', () => {
    expect(mentionsOf(write('Ask @[row:x1] about it'))).not.toContain('x1')
    expect(mentionsOf(write('Ask @[row:x1] about it'))).toEqual(['row:x1']); expect(mentionsOf(write('::page x1'))).toEqual(['doc:x1'])
  })
  it('a page thrown away earlier keeps its own mark when the one above it goes, and stays away when that comes back', () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const box = open(), top = makeDoc(box, { title: 'Top' }), old = makeDoc(box, { title: 'Old', parent: top.id }), kept = makeDoc(box, { title: 'Kept', parent: top.id })
    binDoc(box, old.id); vi.setSystemTime(2_000_000); binDoc(box, top.id)
    expect(box.one('doc', old.id)!.bin).toBe(1_000_000)
    fetchDoc(box, top.id); expect(box.one('doc', kept.id)!.bin).toBeUndefined(); expect(box.one('doc', old.id)!.bin).toBe(1_000_000)
  })
  it('a copy is a page nobody has read, nobody must read, and nobody locked', () => {
    const box = open(), one = makeDoc(box, { title: 'Rules', must: 5, seen: { bob: 6 }, locked: true, star: true }); makeDoc(box, { title: 'Under', parent: one.id, must: 5, seen: { bob: 6 }, locked: true })
    const copy = copyDoc(box, one.id, 'Copy')!, all = [copy, ...under(box.all('doc'), copy.id)]
    expect(all).toHaveLength(2); for (const each of all) expect([each.must, each.seen, each.locked, each.star || undefined]).toEqual([undefined, undefined, undefined, undefined])
  })
  it('two pages that were put inside each other by two people hang nothing up, and both are still found', () => {
    const doc = (id: string, parent: string | null): Doc => ({ id, parent, order: 1, title: id, body: [], by: 'ann', at: 1, made: 1 })
    const box = open({ doc: [doc('a', 'b'), doc('b', 'a'), doc('c', null)] })
    expect(moveDoc(box, 'a', 'b', null)).toBe(false); expect(moveDoc(box, 'c', 'c', null)).toBe(false); expect(() => binDoc(box, 'c')).not.toThrow()
    expect(under(box.all('doc'), null).map((one) => one.id).sort()).not.toEqual([]); expect(moveDoc(box, 'a', null, null)).toBe(true); expect(under(box.all('doc'), 'a').map((one) => one.id)).toEqual(['b'])
  })
  it('a hundred pages put into the same gap keep their order', () => {
    const box = open(), first = makeDoc(box, { title: 'first' }), last = makeDoc(box, { title: 'last' }), names: string[] = []
    for (let n = 0; n < 100; n++) { const one = makeDoc(box, { title: `n${n}` }); moveDoc(box, one.id, null, last.id); names.push(one.title) }
    expect(under(box.all('doc'), null).map((one) => one.title)).toEqual([first.title, ...names, last.title])
  })
})

const P = (id: string, text: string, more: Partial<Block> = {}): Block => ({ id, type: 'paragraph', content: text ? [{ type: 'text', text, styles: {} }] : [], ...more })
const words = (box: Box, id = 'p') => textOf(box.one('doc', id)!.body).split('\n')
const DOC = (body: Block[], part: Partial<Doc> = {}): Doc => ({ id: 'p', parent: null, order: 1, title: 'Rules', body, by: 'bob', at: 1, made: 1, ...part })
/** An editor without a screen. It writes every block out in full and keeps an empty line at the end, as the real one does. */
function editor(body: Block[]) {
  const full = (one: Block): Block => ({ ...one, props: { textColor: 'default', ...one.props }, content: one.content, children: (one.children ?? []).map(full) }), tail = { ...full(P('tail', '')) }; let now = [...body.map(full), tail], hear = () => {}
  const paper: Paper & { type(id: string, text: string): void; set(next: (all: Block[]) => Block[]): void; says(): string[] } = {
    get document() { return now }, lay: (blocks) => { now = blocks.map(full); if (now.at(-1)?.content?.length) now.push({ ...tail, id: newId() }); hear() }, onChange: (one) => { hear = one; return () => { hear = () => {} } },
    type(id, text) { now = now.map((one) => (one.id === id ? { ...one, content: [{ type: 'text', text, styles: {} }] } : one)); hear() }, set(next) { now = next(now).map(full); hear() }, says: () => textOf(now).split('\n') }
  return paper
}
/** Somebody else's edit comes in, as a server or another tab sends it. */
const other = (box: Box, change: (doc: Doc) => Partial<Doc>, by = 'bob') => { const was = box.one('doc', 'p')!; box.hear([{ id: newId(), of: 'doc', item: 'p', was, now: { ...was, ...change(was), by, at: Date.now() }, by, at: Date.now() }]) }
const say = (id: string, text: string) => (doc: Doc) => ({ body: (doc.body as Block[]).map((one) => (one.id === id ? P(id, text) : one)) })

describe('two in one page', () => {
  const begin = () => { vi.useFakeTimers({ now: 10_000_000 }); const box = open({ doc: [DOC([P('a', 'One'), P('b', 'Two'), P('c', 'Three')])] }), paper = editor(box.one('doc', 'p')!.body as Block[]), stop = keeping(paper, box, 'doc', 'p'); return { box, paper, stop } }
  it('what another writes in another paragraph comes in while this one is being written, and both are kept', () => {
    const { box, paper } = begin()
    paper.type('a', 'One, by me'); other(box, say('c', 'Three, by Bob'))
    expect(paper.says()).toEqual(['One, by me', 'Two', 'Three, by Bob']); vi.advanceTimersByTime(600)
    expect(words(box)).toEqual(['One, by me', 'Two', 'Three, by Bob']); expect(box.one('doc', 'p')!.also).toBeUndefined()
  })
  it('one paragraph changed by both keeps ours in the page and theirs beside it, until somebody chooses', () => {
    const { box, paper } = begin()
    paper.type('b', 'Two, mine'); other(box, say('b', 'Two is Bob’s')); vi.advanceTimersByTime(600)
    expect(words(box)).toEqual(['One', 'Two, mine', 'Three']); const beside = box.one('doc', 'p')!.also!.b!; expect([beside.by, textOf([beside.block])]).toEqual(['bob', 'Two is Bob’s'])
    settle(box, 'doc', 'p', 'b', 'both'); expect(words(box)).toEqual(['One', 'Two, mine', 'Two is Bob’s', 'Three']); expect(box.one('doc', 'p')!.also).toBeUndefined(); expect(paper.says()).toEqual(['One', 'Two, mine', 'Two is Bob’s', 'Three'])
  })
  it('says who wrote the other one, also when something of ours lies over it already', () => {
    const { box, paper } = begin(); paper.type('b', 'Two, mine'); other(box, say('b', 'Two is Bob’s')); box.patch('doc', 'p', { title: 'New', by: 'ann' }); vi.advanceTimersByTime(600); expect(box.one('doc', 'p')!.also!.b!.by).toBe('bob')
  })
  it('a line one of them takes away stays when the other was writing in it, and goes when not', () => {
    const { box, paper } = begin()
    paper.type('b', 'Two, still writing'); other(box, (doc) => ({ body: (doc.body as Block[]).filter((one) => one.id !== 'b' && one.id !== 'c') })); vi.advanceTimersByTime(600)
    expect(words(box)).toEqual(['One', 'Two, still writing']); expect(paper.says()).toEqual(['One', 'Two, still writing'])
  })
  it('new lines of both, and a new order, stand where they were put', () => {
    const { box, paper } = begin()
    paper.set((all) => [all[2]!, all[0]!, P('mine', 'Mine'), all[1]!, all[3]!]); other(box, (doc) => ({ body: [...doc.body, P('his', 'His')] })); vi.advanceTimersByTime(600)
    expect(words(box)).toEqual(['Three', 'His', 'One', 'Mine', 'Two'])
  })
  it('nothing is written when nothing was typed: opening a page is not an edit, and the editor’s own last line is not kept', () => {
    const { box, paper, stop } = begin(), was = box.one('doc', 'p')
    other(box, say('a', 'One, by Bob')); vi.advanceTimersByTime(2_000); expect(paper.says()[0]).toBe('One, by Bob'); expect(box.changes.every((one) => one.by === 'bob')).toBe(true); stop(); expect(box.one('doc', 'p')!.body).toHaveLength(was!.body.length)
  })
  it('what is not kept yet is kept when the page is left, and somebody who only reads sees it come', () => {
    const { box, paper, stop } = begin(), reader = editor(box.one('doc', 'p')!.body as Block[]); keeping(reader, box, 'doc', 'p', true)
    paper.type('a', 'One, late'); stop(); expect(words(box)[0]).toBe('One, late'); expect(reader.says()[0]).toBe('One, late')
  })
  it('two changes in one line are both taken when they are about two things, and not when they touch', () => {
    const bit = (text: string): Bit[] => [{ type: 'text', text, styles: {} }], said = (a: string, b: string, c: string) => { const all = mix(bit(a), bit(b), bit(c)); return all && all.map((one) => (one.type === 'text' ? one.text : '@')).join('') }
    expect(said('We open at 8. We close at 5.', 'We open at 9. We close at 5.', 'We open at 8. We close at 6.')).toBe('We open at 9. We close at 6.')
    expect(said('It takes 30 minutes', 'It takes 45 minutes', 'It takes 30 hours')).toBeNull(); expect(said('Same', 'Mine', 'Yours')).toBeNull()
  })
})

describe('versions', () => {
  const HOUR = 3_600_000, begin = (part: Held = {}) => { vi.useFakeTimers({ now: new Date(2026, 5, 1, 9).getTime() }); const now = Date.now(), box = open({ doc: [DOC([P('a', 'One'), P('b', 'Two')], { at: now - 5 * HOUR, made: now - 90 * HOUR })], ...part }), past = keepPast(box); return { box, past } }
  const writes = (box: Box, who: string, text: string, part: Partial<Doc> = {}) => { const was = box.me; box.me = who; box.patch('doc', 'p', { body: (box.one('doc', 'p')!.body as Block[]).map((one) => (one.id === 'a' ? P('a', text) : one)), by: who, at: Date.now(), ...part }); box.me = was }
  const line = (box: Box) => stagesOf(box.one('doc', 'p')!, pastOf(box, 'p')).map((one) => `${one.who.join('+')}: ${textOf(one.body).split('\n')[0]}`)
  it('one sitting of one person is one version, however often it is kept; a pause or somebody else begins another', () => {
    const { box } = begin()
    for (const text of ['One a', 'One ab', 'One abc']) { writes(box, 'ann', text); vi.advanceTimersByTime(60_000) }
    expect(line(box)).toEqual(['bob: One', 'ann: One abc'])
    writes(box, 'cy', 'Cy was here'); vi.advanceTimersByTime(HOUR); writes(box, 'cy', 'Cy came back')
    expect(line(box)).toEqual(['bob: One', 'ann: One abc', 'cy: Cy was here', 'cy: Cy came back'])
  })
  it('two who write at once are two versions, not one for each word', () => { const { box } = begin(); for (let n = 0; n < 20; n++) { writes(box, n % 2 ? 'ann' : 'cy', `One ${n}`); vi.advanceTimersByTime(700) } expect(pastOf(box, 'p')).toHaveLength(2) })
  it('making a page is not a version of it, and a page that only moved has none', () => {
    const { box } = begin(), doc = makeDoc(box, { title: '' }); box.patch('doc', doc.id, { title: 'New', at: Date.now() }); box.patch('doc', doc.id, { body: write('Hello'), at: Date.now() }); box.patch('doc', 'p', { star: true, order: 9 }); expect(box.all('past')).toEqual([])
  })
  it('a version is put back without losing what came after it, and back again', () => {
    const { box } = begin()
    writes(box, 'ann', 'Wrong'); const [first] = stagesOf(box.one('doc', 'p')!, pastOf(box, 'p')); putBack(box, 'p', first!)
    expect(words(box)).toEqual(['One', 'Two']); expect(line(box)).toEqual(['bob: One', 'ann: Wrong', 'ann: One']); expect(stagesOf(box.one('doc', 'p')!, pastOf(box, 'p')).at(-1)!.back).toBe(first!.at)
    putBack(box, 'p', stagesOf(box.one('doc', 'p')!, pastOf(box, 'p'))[1]!); expect(words(box)[0]).toBe('Wrong'); expect(line(box)).toHaveLength(4)
  })
  it('what an agent did is a version of its own that knows its deed, and so is taking it back', () => {
    const { box } = begin(), told = act(box, 'scout', 'write_page', { page: 'Rules', change: [{ find: 'Two', put: 'Two hundred' }] }); expect(told.wrong).toBeUndefined()
    const last = stagesOf(box.one('doc', 'p')!, pastOf(box, 'p')).at(-1)!; expect([last.who, last.deeds]).toEqual([['scout'], [told.deed]])
    takeBack(box, box.one('deed', told.deed)!); expect(words(box)[1]).toBe('Two'); expect(stagesOf(box.one('doc', 'p')!, pastOf(box, 'p')).map((one) => one.who[0])).toEqual(['bob', 'scout', 'ann'])
  })
  it('only the newest is whole: the others keep what the next one changed, and read the same', () => {
    const { box } = begin(); const said: string[] = []
    for (let n = 0; n < 6; n++) { said.push(words(box)[0]!); writes(box, n % 2 ? 'ann' : 'cy', `Text ${n}`); vi.advanceTimersByTime(HOUR) }
    const all = pastOf(box, 'p'); expect(bodies(all).map((one) => textOf(one).split('\n'))).toEqual(said.map((one) => [one, 'Two'])); expect(all.slice(0, -1).every((one) => one.body[1] === 'b')).toBe(true)
  })
  it('the older they are the fewer: every day of a month, every week of a year, never more than sixty, and what is left reads as it did', () => {
    const DAY = 24 * HOUR, now = new Date(2026, 5, 1).getTime(), all = Array.from({ length: 400 }, (_, n): Past => ({ id: `v${n}`, doc: 'p', at: now - (400 - n) * 6 * HOUR, who: [n % 3 ? 'ann' : 'bob'], had: { by: 'ann', at: now - (400 - n) * 6 * HOUR - 1 }, title: '', body: [P('a', `Text ${n}`), P('b', 'Two')] })), left = thinned(all, now)
    expect(left.length).toBeLessThanOrEqual(MOST); expect(left[0]!.id).toBe('v0'); expect(left.filter((one) => now - one.at < 2 * DAY).length).toBeGreaterThanOrEqual(7)
    const texts = new Map(all.map((one) => [one.id, textOf(one.body).split('\n')[0]])); bodies(left).forEach((body, n) => expect(textOf(body)).toBe(`${texts.get(left[n]!.id)}\nTwo`)); expect(left[0]!.who.sort()).toEqual(['ann', 'bob']); expect(thinned(left, now)).toEqual(left)
  })
  it('shows what came and what went: words in a line, whole lines, and says how much', () => {
    const all = compare([P('a', 'We pay in 30 days'), P('b', 'Old'), P('c', 'Same')], [P('a', 'We pay in 14 days'), P('c', 'Same', { props: { textColor: 'default' } }), P('d', 'New line here')]), html = htmlOf(all, { name: () => '' })
    expect(html).toContain('We pay in <del>30</del><ins>14</ins> days'); expect(htmlOf(compare([P('a', 'It is a week late. Yes')], [P('a', 'It is on time. Yes')]), { name: () => '' })).toBe('<p data-id="a">It is <del>a week late.</del><ins>on time.</ins> Yes</p>'); expect(html).toContain('<p data-how="gone" data-id="b">Old</p>'); expect(html).toContain('<p data-how="came" data-id="d">New line here</p>'); expect(html).toContain('<p data-id="c">Same</p>'); expect(weight(all)).toEqual({ came: 4, gone: 2 })
  })
})

describe('who reads, who writes, where it stands', () => {
  it('a page takes over what is set on the one above, and is never wider than it', () => {
    const box = open(), top = makeDoc(box, { title: 'Pay' }), sub = makeDoc(box, { title: 'Table', parent: top.id }), level = (doc: Doc, who: string) => levelOf(box, box.one('doc', doc.id)!, box.one('person', who)!)
    setLevel(box, box.one('doc', top.id)!, 'all', 'read'); expect([level(top, 'bob'), level(sub, 'bob'), level(sub, 'ann')]).toEqual(['read', 'read', 'write'])
    setLevel(box, box.one('doc', top.id)!, 'bob', 'write'); expect(level(sub, 'bob')).toBe('write')
    setLevel(box, box.one('doc', top.id)!, 'cy', 'none'); expect([level(top, 'cy'), level(sub, 'cy'), level(sub, 'bob')]).toEqual(['none', 'none', 'write']); expect(everyone(box.one('doc', top.id)!)).toBe('read'); expect(level(top, 'gus')).toBe('none')
    setLevel(box, box.one('doc', top.id)!, 'ann', 'none'); expect(level(top, 'ann')).toBe('write'); setLevel(box, box.one('doc', top.id)!, 'all', 'write'); expect(box.one('doc', top.id)).toMatchObject({ title: 'Pay' }); expect(level(sub, 'cy')).toBe('write')
  })
  it('a guest reads a page once somebody shares it with them, and never writes in it', () => {
    const box = open(), made = makeDoc(box, { title: 'Pay' }), doc = () => box.one('doc', made.id)!, level = (who: string) => levelOf(box, doc(), box.one('person', who)!)
    expect(level('gus')).toBe('none'); setLevel(box, doc(), 'gus', 'read'); expect([level('gus'), level('bob'), everyone(doc())]).toEqual(['read', 'write', 'write']); expect(doc().pen).toBeUndefined()
    setLevel(box, doc(), 'gus', 'write'); expect(level('gus')).toBe('read'); setLevel(box, doc(), 'cy', 'none'); expect([level('gus'), level('cy')]).toEqual(['read', 'none']); setLevel(box, doc(), 'all', 'write'); setLevel(box, doc(), 'gus', 'none'); expect([level('gus'), level('bob')]).toEqual(['none', 'write'])
  })
  it('a server asks the same: no writing, moving in, binning or making there without being named, and a star or "I have read it" still goes', () => {
    const doc = (id: string, part: Partial<Doc> = {}): Doc => DOC([], { id, by: 'ann', ...part }), box = open({ doc: [doc('pay', { pen: ['ann', 'cy'] }), doc('in', { parent: 'pay' }), doc('free'), doc('theirs', { with: ['gus'] })] }); box.whole = true
    const asks = (who: string, id: string, part: Partial<Doc> | null) => { const was = box.one('doc', id)!; return judge(box, who, { of: 'doc', was, now: part && { ...was, by: who, ...part } }) }
    expect(asks('bob', 'in', { title: 'x' })).toBe('pen'); expect(asks('bob', 'in', { bin: 5 })).toBe('pen'); expect(asks('bob', 'pay', { pen: undefined })).toBe('pen'); expect(asks('bob', 'free', { parent: 'pay' })).toBe('pen'); expect(asks('bob', 'in', { parent: null })).toBe('pen'); expect(asks('bob', 'in', null)).toBe('pen')
    expect(judge(box, 'bob', { of: 'doc', was: null, now: doc('n', { parent: 'pay', by: 'bob' }) })).toBe('pen'); expect(asks('cy', 'in', { title: 'x' })).toBe(true); expect(asks('ann', 'pay', { pen: ['cy'] })).toBe(true)
    expect(asks('bob', 'in', { by: 'ann', seen: { bob: 5 }, opened: { bob: 5 } })).toBe(true); expect(asks('bob', 'in', { opened: { cy: 5 } })).toBe('name'); expect(asks('gus', 'free', { title: 'x' })).toBe('gone'); expect(asks('gus', 'theirs', { title: 'x' })).toBe('guest')
    expect(asks('ann', 'pay', { parent: 'in' })).toBe('circle'); expect(asks('scout', 'free', { only: ['scout'] })).toBe('pen'); expect(asks('scout', 'free', { title: 'x' })).toBe(true)
    expect(asks('bob', 'free', { web: { key: 'short', by: 'bob', at: 1 } })).toBe('fixed'); expect(asks('bob', 'free', { web: { key: 'k'.repeat(24), by: 'bob', at: 1 } })).toBe(true); expect(judge(box, 'ann', { of: 'past', was: null, now: { id: 'v', doc: 'free' } as Past })).toBe('server')
  })
  it('goes before, after and into, by hand and by the arrow keys', () => {
    const box = open(), [a, b, c] = ['a', 'b', 'c'].map((title) => makeDoc(box, { title })) as [Doc, Doc, Doc], top = (parent: string | null = null) => under(box.all('doc'), parent).map((one) => one.title).join('')
    placeDoc(box, a.id, c.id, 'after'); expect(top()).toBe('bca'); placeDoc(box, a.id, b.id, 'before'); expect(top()).toBe('abc'); placeDoc(box, c.id, a.id, 'in'); expect([top(), top(a.id)]).toEqual(['ab', 'c']); expect(placeDoc(box, a.id, c.id, 'after')).toBe(false)
    stepDoc(box, c.id, 'out'); expect(top()).toBe('acb'); stepDoc(box, c.id, 'down'); expect(top()).toBe('abc'); stepDoc(box, c.id, 'in'); expect(top(b.id)).toBe('c'); expect(stepDoc(box, a.id, 'up')).toBe(false)
  })
  it('the shelf takes a page out of the tree with all in it, and gives it back', () => {
    const box = open(), top = makeDoc(box, { title: 'Old' }), sub = makeDoc(box, { title: 'Sub', parent: top.id }); shelveDoc(box, top.id); expect(under(box.all('doc'), null)).toEqual([]); unshelveDoc(box, top.id); expect(under(box.all('doc'), top.id)[0]!.id).toBe(sub.id)
  })
  it('a page has a day to be looked at again, by whoever keeps it', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 31, 9) }); const box = open(), doc = makeDoc(box, { title: 'Fire drill' }), now = () => box.one('doc', doc.id)!
    lookEvery(box, now(), 1); expect([now().look!.next, keeperOf(now()), isDue(now())]).toEqual(['2026-02-28', 'ann', false]); expect(monthsOn(new Date(2026, 10, 30).getTime(), 3)).toBe('2027-02-28')
    vi.setSystemTime(new Date(2026, 1, 28, 9)); expect(waiting(box, 'ann').map((one) => one.doc.id)).toEqual([doc.id]); expect(waiting(box, 'bob')).toEqual([]); stillRight(box, now()); expect(waiting(box, 'ann')).toEqual([]); expect(now().look!.next).toBe('2026-03-28')
  })
  it('knows a page nobody opens, and writes it down once a day', () => {
    vi.useFakeTimers({ now: 100 * 86_400_000 }); const box = open({ doc: [DOC([])] }); expect(unread(box.one('doc', 'p')!, Date.now())).toBe(true); const n = box.changes.length; opened(box, box.one('doc', 'p')!); opened(box, box.one('doc', 'p')!); expect(box.changes.length).toBe(n + 1); expect(unread(box.one('doc', 'p')!, Date.now())).toBe(false); expect(box.canUndo).toBe(false)
  })
})

describe('in and out', () => {
  const none = () => ''
  it('writes Markdown that reads back as the same page', () => {
    const body: Block[] = [...write('# Opening\n- One\n  - Inside\n- Two\n1. First\n2. Second\n[x] Done\n> Said\n---\nPlain **bold** `code`'), P('l', '1. not a list'), { id: 't', type: 'table', content: { rows: [{ cells: [[{ type: 'text', text: 'A|B', styles: {} }], []] }, { cells: [[{ type: 'text', text: '1', styles: {} }], []] }] } as never }]
    expect(markdown(body, none)).toBe('# Opening\n\n- One\n  - Inside\n- Two\n\n1. First\n2. Second\n\n- [x] Done\n\n> Said\n\n---\n\nPlain **bold** `code`\n\n1\\. not a list\n\n| A\\|B |  |\n| --- | --- |\n| 1 |  |')
    expect(pageMarkdown('Rules', [], none)).toBe('# Rules\n\n\n'); expect(fileName('A/B: "what?"')).toBe('A B what'); expect(fileName('  ')).toBe('page')
  })
  it('addresses and bold as Markdown wants them', () => {
    for (const [given, then] of [['https://example.com/my file.pdf', '<https://example.com/my file.pdf>'], [' https://example.com/file.pdf', '< https://example.com/file.pdf>'], ['my\tfile.pdf', 'my%09file.pdf'], ['my\nfile.pdf', 'my%0Afile.pdf'], ['my\rfile.pdf', 'my%0Dfile.pdf'], ['my file>v.pdf', '<my file\\>v.pdf>'], ['https://example.com/my\u00a0file.pdf', 'https://example.com/my\u00a0file.pdf']]) expect(linkTo(given!)).toBe(then)
    for (const [text, mark, then] of [[' word', '**', ' **word**'], ['word ', '**', '**word** '], [' \tword\t ', '*', ' \t*word*\t '], ['\nfirst\nsecond\n', '~~', '\n~~first\nsecond~~\n'], ['\u00a0word\u00a0', '**', '\u00a0**word**\u00a0'], ['\t \n\t', '**', '\t \n\t'], [' word \\\n', '**', ' **word** \\\n']]) expect(wrapped(text!, mark!)).toBe(then)
  })
  it('as HTML nothing a person wrote can run, and only real addresses are links', () => {
    const evil = '</code></pre><script>alert(1)</script>', html = htmlOf([P('"><img src=x onerror=1>', evil), { id: 'c', type: 'codeBlock', props: { language: 'a"b' }, content: [{ type: 'text', text: evil, styles: {} }] }, { id: 'i', type: 'image', props: { url: 'javascript:alert(1)' } }, { id: 'f', type: 'file', props: { url: 'https://x.test/"onmouseover=1', name: evil } }, { id: 'l', type: 'paragraph', content: [{ type: 'link', href: 'javascript:alert(1)', content: [{ type: 'text', text: 'press', styles: {} }] }] as never }, { id: 'm', type: 'paragraph', content: [{ type: 'mention', props: { of: '"><b>', id: 'x' } }] }], { name: () => evil })
    expect(html).not.toMatch(/<script|<img|javascript:|onmouseover=1"|"><b>/); expect(html).toContain('press'); expect(address('data:text/html,x')).toBeUndefined(); expect(address('https://x.test/a?b=1&c')).toBe('https://x.test/a?b=1&c')
  })
  it('lists, ticks and what is folded are nested as they stand', () => { expect(htmlOf(write('- a\n  - b\n- c\n[x] d\nend'), { name: none }).replace(/ data-id="[^"]*"/g, '')).toBe('<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ul class="ws-p-ticks"><li data-done="true"><i aria-hidden="true"></i><div>d</div></li></ul><p>end</p>') })
})

describe('finding', () => {
  it('finds and replaces over bold and plain, and leaves a mention and a link as they are', () => {
    const body: Block[] = [{ id: 'a', type: 'paragraph', content: [{ type: 'text', text: 'The ', styles: {} }, { type: 'text', text: 'Quay', styles: { bold: true } }, { type: 'text', text: ' and quay', styles: {} }, { type: 'link', href: 'https://q.test', content: [{ type: 'text', text: 'quay', styles: {} }] } as never, { type: 'mention', props: { of: 'person', id: 'ann' } }], children: [P('b', 'quayside')] }], all = spots(body, 'quay')
    expect(all.map((one) => [one.block, one.from, one.fixed])).toEqual([['a', 4, false], ['a', 13, false], ['a', 17, true], ['b', 0, false]]); expect(spots(body, 'quay', true)).toHaveLength(3); expect(spots(body, '')).toEqual([])
    const next = swapped(body, all, 'Pier'); expect(next[0]!.content).toEqual([{ type: 'text', text: 'The ', styles: {} }, { type: 'text', text: 'Pier', styles: { bold: true } }, { type: 'text', text: ' and Pier', styles: {} }, body[0]!.content![3], body[0]!.content![4]]); expect(textOf(next[0]!.children!)).toBe('Pierside'); expect(textOf(swapped(body, [all[1]!], ''))).toContain('Quay and')
  })
  it('a word typed a little wrong still finds it, and a short or a different one does not', () => {
    for (const word of ['handbok', 'hanbdook', 'hndbook', 'handb', 'nhân'.normalize('NFD') && 'handbooks']) expect(alike('The Handbook', [word])).toBe(true)
    for (const word of ['xyzzynope', 'hat', 'handle', 'notebook']) expect(alike('The Handbook', [word])).toBe(false); expect(alike('Sổ tay nhân viên', ['nhan', 'vein'])).toBe(true)
  })
})

describe('a page that says when it is no longer true', () => {
  const begin = () => { const box = open(); box.put('table', { id: 'jobs', name: 'Jobs', one: 'job', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'days', name: 'Days', type: 'number' }] }); box.put('row', { id: 'r.1', table: 'jobs', order: 1, values: { name: 'Roof', days: 30 }, by: 'ann', at: 1, made: 1 }); const fact = factsFor(box).find((one) => one.of === 'row' && one.field === 'days')!; box.put('doc', DOC(write(`A roof takes @[fact:${factId(fact)}] days.\nNothing here.`), { keeper: 'cy' })); return { box, fact } }
  it('a value in a sentence is always the one of now, and the sentence is marked once it has changed', () => {
    const { box, fact } = begin(), doc = () => box.one('doc', 'p')!
    expect(readFact(factId({ ...fact, was: '50% = "a/b"' }))).toEqual({ ...fact, was: '50% = "a/b"' }); expect(untrue(box, doc().body)).toEqual([]); expect(waiting(box, 'cy')).toEqual([])
    box.patch('row', 'r.1', { values: { name: 'Roof', days: 45 } }); expect(textOf(doc().body, nameOf(box))).toContain('45 days'); expect(untrue(box, doc().body)).toMatchObject([{ block: (doc().body[0] as Block).id, now: '45', fact: { was: '30' } }]); expect(waiting(box, 'cy')).toHaveLength(1)
    agreed(box, doc()); expect(untrue(box, doc().body)).toEqual([]); box.patch('row', 'r.1', { bin: 5 }); expect(untrue(box, doc().body)[0]!.now).toBeNull(); expect(readFact('row/x')).toBeNull(); expect(factNow(box, null)).toBeNull()
  })
  it('read in the other language it says the same, so nothing is marked until the value itself moves', () => {
    const box = open(), said = getLocale(); box.put('table', { id: 'jobs', name: 'Jobs', one: 'job', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'USD' }, { id: 'due', name: 'Due', type: 'date' }] }); box.put('row', { id: 'r.1', table: 'jobs', order: 1, values: { name: 'Roof', cost: 32000, due: '2026-12-01' }, by: 'ann', at: 1, made: 1 })
    try {
      setLocale('en'); box.put('doc', DOC(write(factsFor(box).filter((one) => one.of === 'row').map((one) => `It says @[fact:${factId(one)}] here.`).join('\n')))); const doc = () => box.one('doc', 'p')!, first = factNow(box, factsFor(box).find((one) => one.field === 'cost')!)
      setLocale('vi'); expect(factNow(box, factsFor(box).find((one) => one.field === 'cost')!)).not.toBe(first); expect(untrue(box, doc().body)).toEqual([]); expect(said).toBeTruthy()
      box.patch('row', 'r.1', { values: { name: 'Roof', cost: 32001, due: '2026-12-01' } }); expect(untrue(box, doc().body)).toHaveLength(1); agreed(box, doc()); setLocale('en'); expect(untrue(box, doc().body)).toEqual([])
    } finally { setLocale(said) }
  })
  it('an agent sees the mark when it opens the page, reads its versions and puts one back', () => {
    const { box } = begin(); keepPast(box); box.patch('row', 'r.1', { values: { name: 'Roof', days: 45 } })
    expect(act(box, 'scout', 'open', { what: 'page/p' }).text).toMatch(/Kept by cy[\s\S]*No longer true[\s\S]*was 30[\s\S]*now 45/)
    act(box, 'scout', 'write_page', { page: 'Rules', words: 'More.' }); const seen = act(box, 'scout', 'open', { what: 'page/p', versions: true }).text, id = /version\/(\w+)/.exec(seen)![1]!; expect(seen).toMatch(/scout/)
    expect(act(box, 'scout', 'write_page', { page: 'Rules', put_back: `version/${id}` }).wrong).toBeUndefined(); expect(textOf(box.one('doc', 'p')!.body)).not.toContain('More.')
  })
})

it('keeps the general access level for later hires after one person becomes read only or leaves a page', () => {
  const box = open(), page = makeDoc(box, { title: 'Team' })
  setLevel(box, page, 'bob', 'read')
  setLevel(box, box.one('doc', page.id)!, 'cy', 'none')
  const late = box.put('person', PERSON('late')), now = box.one('doc', page.id)!
  expect(levelOf(box, now, late)).toBe('write')
  expect(levelOf(box, now, PERSON('bob'))).toBe('read')
  expect(levelOf(box, now, PERSON('cy'))).toBe('none')
  expect(judge(box, late.id, { of: 'doc', was: now, now: { ...now, title: 'New' } })).toBe(true)
})
it('enforces document and board locks until an editor unlocks separately', () => {
  const box = open(), page = makeDoc(box, { title: 'Team', locked: true })
  const board = box.put('board', { id: 'b', title: 'Test', by: 'ann', at: 1, made: 1, drawn: {}, locked: true })
  for (const [of, was] of [['doc', page], ['board', board]] as const) {
    expect.soft(judge(box, 'ann', { of, was, now: { ...was, title: 'Changed', locked: false } })).not.toBe(true)
    expect(judge(box, 'ann', { of, was, now: { ...was, locked: false } })).toBe(true)
    expect(judge(box, 'bob', { of, was, now: { ...was, star: true } })).toBe(true)
  }
})
