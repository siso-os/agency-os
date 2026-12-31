// origin: siso build. Getting better at it: what a look comes to, which look stands, that two who look do not see each other, that nobody reads how a colleague
// did, that what is picked is fair, one thing at a time, somebody to practise with, and that the server holds to all of it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Doc, Held, Kind, Kinds, Person, Practice, PracticeSaid, Rubric, Score, ScoreLine, Thread, Turn } from '../workspace/src/base/model.ts'
import { askAgain, askSecond, finishLook, giveFocus, keepLines, sendPractice, setLine, startLook, teachOn } from '../workspace/src/coach/acts.ts'
import { jump, kindFor, markAt, marked } from '../workspace/src/coach/film.ts'
import { ideaFor, missedBy, monday, sinceOf, teamNow } from '../workspace/src/coach/focus.ts'
import { openScore, tickFocus, tickScore } from '../workspace/src/coach/hand.ts'
import { EACH, picksFor, seconds } from '../workspace/src/coach/pick.ts'
import { PARTS, noticed, replyTo, say } from '../workspace/src/coach/play.ts'
import { FITS_ALL, readyOne } from '../workspace/src/coach/ready.ts'
import { differ, idOf, isPlace, keyOf, readKey, resultOf, standing, unclearIn } from '../workspace/src/coach/score.ts'
import { asSeen, judge, sees, turnsSight } from '../workspace/src/server/sight.ts'

const NOW = Date.UTC(2026, 9, 20, 14), MIN = 60_000, H = 60 * MIN, DAY = 24 * H
const P = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: 'Desk', email: '', access: 'member', boss: 'rosa', ...part })
const PEOPLE = [P('iris', { access: 'owner', boss: undefined }), P('rosa', { boss: 'iris' }), P('mina'), P('lucas'), P('tariq'), P('sami', { boss: 'tariq' }), P('echo', { agent: true }), P('oscar', { boss: 'iris' })]
const RUBRIC: Rubric = { id: 'ru', name: 'Talk', fit: 'talk', version: 1, by: 'rosa', at: 1, lines: [{ id: 'a', words: 'Says hello', worth: 1, miss: 'Begin with their name.' }, { id: 'b', words: 'Says when', worth: 2, miss: 'Name a day.' }, { id: 'c', words: 'No false promise', worth: 3, miss: 'Say you will find out.', fails: true }] }
const T = (id: string): Thread => ({ id, wire: 'web', who: { name: `Customer ${id}` }, state: 'done', read: {}, at: 1, made: 1 })
const talk = (id: string, who: string, ago = H, gap = MIN): Turn[] => [{ id: `${id}-1`, thread: id, way: 'in', by: '', at: NOW - ago - gap, words: 'When?' }, { id: `${id}-2`, thread: id, way: 'out', by: who, at: NOW - ago, words: 'Soon.' }]
const YES: Record<string, ScoreLine> = { a: { ok: true }, b: { ok: true }, c: { ok: true } }, NO: Record<string, ScoreLine> = { ...YES, b: { ok: false, why: 'No day.', at: 't1-2' } }
const S = (thread: string, who: string, by: string, part: Partial<Score> = {}): Score => ({ id: idOf(keyOf({ of: 'thread', id: thread }, who), by), on: { of: 'thread', id: thread }, who, judge: by, rubric: 'ru', version: 1, lines: YES, done: NOW - H, by, at: NOW - H, ...part })
const boxOf = (me = 'rosa', held: Partial<Held> = {}) => { const box = new Box(memorySource(), { house: [{ id: 'house', name: 'H', zone: 'UTC', lang: 'en', currency: 'GBP', me, places: [] } as never], person: PEOPLE, rubric: [RUBRIC], thread: ['t1', 't2', 't3'].map(T), turn: [...talk('t1', 'mina'), ...talk('t2', 'lucas'), ...talk('t3', 'sami')], ...held }); box.me = me; return box }
const person = (id: string) => PEOPLE.find((one) => one.id === id)!
const may = <K extends Kind>(box: Box, who: string, of: K, was: Kinds[K] | null, now: Kinds[K] | null) => judge(box, who, { of, was, now })

beforeEach(() => { vi.useFakeTimers({ now: NOW }) })
afterEach(() => { vi.useRealTimers() })

describe('what a look comes to', () => {
  it('weighs the lines that came up, and one line alone can fail the whole', () => {
    expect(resultOf(RUBRIC.lines, YES)).toMatchObject({ right: 3, of: 3, share: 1, is: 'good' })
    expect(resultOf(RUBRIC.lines, NO)).toMatchObject({ right: 2, of: 3, is: 'near' })
    const failed = resultOf([...RUBRIC.lines, { id: 'd', words: 'x', miss: 'x', worth: 3 }, { id: 'e', words: 'x', miss: 'x', worth: 3 }, { id: 'f', words: 'x', miss: 'x', worth: 3 }, { id: 'g', words: 'x', miss: 'x', worth: 3 }, { id: 'h', words: 'x', miss: 'x', worth: 3 }], { ...YES, c: { ok: false, why: 'x' }, d: { ok: true }, e: { ok: true }, f: { ok: true }, g: { ok: true }, h: { ok: true } })
    expect(failed.share).toBeGreaterThan(.8); expect(failed).toMatchObject({ is: 'again', failed: { id: 'c' } })
    expect(resultOf(RUBRIC.lines, { a: { ok: true }, b: {}, c: {} })).toMatchObject({ right: 1, of: 1, share: 1 })
  })
  it('an old look keeps the lines it was made with', () => {
    const box = boxOf('rosa', { score: [S('t1', 'mina', 'rosa', { lines: NO })] })
    keepLines(box, RUBRIC, 'Talk', [{ ...RUBRIC.lines[0]!, words: 'Says hello by name' }]); const now = box.one('rubric', 'ru')!
    expect(now.version).toBe(2); expect(now.before).toEqual([{ version: 1, lines: RUBRIC.lines }]); expect(openScore(box, 'thread.t1.mina')).toContain('Says when: missed. No day.')
  })
  it('the address of a piece can be read back, also when an id has a full stop in it', () => { expect(readKey(keyOf({ of: 'seen', id: 'a.b' }, 'mina'))).toEqual({ of: 'seen', id: 'a.b', who: 'mina' }); expect(readKey('me')).toBeUndefined(); expect(readKey('good.x.y')).toBeUndefined() })
  it('five lists are ready in both languages, five to eight lines each', () => {
    for (const fit of FITS_ALL) for (const lang of ['en', 'vi'] as const) { const one = readyOne(fit, lang, 'rosa', 1); expect(one.lines.length).toBeGreaterThanOrEqual(5); expect(one.lines.length).toBeLessThanOrEqual(8); expect(may(boxOf(), 'rosa', 'rubric', null, one)).toBe(true) }
    expect(FITS_ALL.map((fit) => readyOne(fit, 'en', 'x', 1).lines.length)).not.toEqual([]); expect(FITS_ALL).toHaveLength(5)
  })
})

describe('which look stands', () => {
  it('a person decides: an agent’s never counts, one that only measures neither, and a second look that was asked for stands instead', () => {
    const agent = S('t1', 'mina', 'echo', { lines: NO }), first = S('t1', 'mina', 'rosa'), twice = S('t1', 'mina', 'iris', { how: 'twice', lines: NO }), key = 'thread.t1.mina'
    expect(standing(boxOf('rosa', { score: [agent] }), key)).toBeUndefined(); expect(standing(boxOf('rosa', { score: [agent, twice, first] }), key)?.id).toBe(first.id)
    expect(standing(boxOf('rosa', { score: [first, { ...twice, how: 'again' }] }), key)?.judge).toBe('iris')
  })
  it('where two differ again and again the line is unclear, not the person', () => {
    const both = (thread: string, who: string, lines = NO) => [S(thread, who, 'rosa'), S(thread, who, 'iris', { how: 'twice', lines })]
    const box = boxOf('rosa', { score: [...both('t1', 'mina'), ...both('t2', 'lucas'), ...both('t3', 'sami', YES)] })
    expect(differ(...(both('t1', 'mina') as [Score, Score]))).toEqual(['b']); expect(unclearIn(box, RUBRIC)).toMatchObject([{ line: { id: 'b' }, differs: 2, of: 3 }])
    expect(unclearIn(box, { ...RUBRIC, version: 2 })).toEqual([])
  })
})

describe('who sees it', () => {
  const box = () => boxOf('rosa', { score: [S('t1', 'mina', 'rosa'), S('t1', 'mina', 'echo'), S('t2', 'lucas', 'rosa', { done: undefined, lines: { a: { ok: true } } })] }), seen = (here: Box, who: string) => here.all('score').filter((one) => sees(here, who, 'score', one)).map((one) => one.id)
  it('the person sees what counts about them, those above see all of theirs, and a colleague nothing', () => {
    const here = box(); expect(seen(here, 'mina')).toEqual(['thread.t1.mina.rosa']); expect(seen(here, 'lucas')).toEqual([]); expect(seen(here, 'oscar')).toEqual([]); expect(seen(here, 'rosa')).toHaveLength(3)
    expect(seen(here, 'iris')).toEqual(['thread.t1.mina.rosa', 'thread.t1.mina.echo'])
  })
  it('two who look at the same do not see each other’s before their own is done, on the server too', () => {
    const here = box(), first = here.one('score', 'thread.t1.mina.rosa')!; askSecond(here, first, 'iris'); const ask = here.one('score', 'thread.t1.mina.iris')!
    expect(seen(here, 'iris')).toEqual(['thread.t1.mina.iris'])
    const half = { ...ask, lines: { a: { ok: false, why: 'x' } } }; expect(asSeen(here, 'rosa', 'score', half).lines).toEqual({}); expect(asSeen(here, 'iris', 'score', half).lines).toEqual(half.lines)
    expect(may(here, 'iris', 'score', ask, { ...ask, lines: NO, done: NOW })).toBe(true); here.patch('score', ask.id, { lines: NO, done: NOW })
    expect(turnsSight(here, 'iris', { of: 'score', item: ask.id, was: { done: undefined }, now: { done: NOW } })).toBe(true); expect(seen(here, 'iris')).toContain(first.id); expect(seen(here, 'mina')).toEqual([first.id])
  })
  it('a film of oneself is for them and those above them', () => {
    const one: Practice = { id: 'pr', who: 'mina', rubric: 'ru', name: 'Door', how: 'film', film: 'f', marks: [], long: 5000, by: 'mina', at: NOW }, here = boxOf('rosa', { practice: [one], file: [{ id: 'f', name: 'a.webm', folder: null, type: 'video/webm', size: 1, by: 'mina', at: NOW, of: 'practice/pr' }] }), film = here.one('file', 'f')!
    for (const [who, ok] of [['mina', true], ['rosa', true], ['iris', true], ['lucas', false], ['oscar', false]] as const) { expect(sees(here, who, 'practice', one)).toBe(ok); expect(sees(here, who, 'file', film)).toBe(ok) }
  })
})

describe('what the server lets through', () => {
  it('nobody looks at themselves, at a colleague or at whoever is above them', () => {
    const here = boxOf(); expect(may(here, 'rosa', 'score', null, S('t1', 'mina', 'rosa'))).toBe(true)
    for (const who of ['mina', 'lucas', 'oscar', 'tariq']) expect(may(here, who, 'score', null, S('t1', 'mina', who))).toBe('coach')
    expect(may(here, 'tariq', 'score', null, S('t3', 'sami', 'tariq'))).toBe(true); expect(may(here, 'mina', 'score', null, S('t1', 'mina', 'rosa'))).toBe('name')
  })
  it('every line has an answer, every miss a sentence and a place that is in it', () => {
    const here = boxOf(), one = S('t1', 'mina', 'rosa'), put = (lines: Record<string, ScoreLine>, part: Partial<Score> = {}) => may(here, 'rosa', 'score', null, { ...one, lines, ...part })
    expect(put({ a: { ok: true } })).toBe('show'); expect(put({ a: { ok: true } }, { done: undefined })).toBe(true); expect(put({ ...YES, b: { ok: false } })).toBe('show'); expect(put({ a: {}, b: {}, c: {} })).toBe('show')
    expect(put(NO)).toBe(true); expect(put({ ...NO, b: { ok: false, why: 'x', at: 't2-1' } })).toBe('fixed'); expect(put({ ...YES, z: { ok: true } })).toBe('fixed'); expect(put({ ...YES, a: { unsure: true } })).toBe('fixed'); expect(put(YES, { version: 2 })).toBe('fixed')
  })
  it('what is finished stands; only whoever it is about adds to it', () => {
    const one = S('t1', 'mina', 'rosa', { lines: NO, seen: NOW }), here = boxOf('rosa', { score: [one] })
    expect(may(here, 'rosa', 'score', one, { ...one, lines: YES })).toBe('theirs'); expect(may(here, 'rosa', 'score', one, null)).toBe('fixed'); expect(may(here, 'mina', 'score', one, { ...one, said: { words: 'I did say it.', at: NOW } })).toBe(true)
    expect(may(here, 'mina', 'score', one, { ...one, lines: YES })).toBe('fixed'); expect(may(here, 'mina', 'score', one, { ...one, better: { b: 'By Friday.' } })).toBe(true); expect(may(here, 'mina', 'score', one, { ...one, better: { a: 'Hi' } })).toBe('fixed'); expect(may(here, 'lucas', 'score', one, one)).toBe('gone')
  })
  it('a second look follows a first one, by somebody else, and only when it was asked for does it stand', () => {
    const one = S('t1', 'mina', 'rosa'), here = boxOf('rosa', { score: [one] })
    expect(may(here, 'iris', 'score', null, S('t1', 'mina', 'iris'))).toBe('said'); expect(may(here, 'iris', 'score', null, S('t1', 'mina', 'iris', { how: 'again' }))).toBe('said'); askAgain(here, one, 'The line dropped.'); expect(may(here, 'iris', 'score', null, S('t1', 'mina', 'iris', { how: 'again' }))).toBe(true)
  })
  it('one thing at a time, given by somebody above them', () => {
    const here = boxOf('rosa', { score: [S('t1', 'mina', 'rosa', { lines: NO })] }), idea = ideaFor(here, 'mina', NOW)!, focus = { ...idea, id: 'fo', by: 'rosa', at: NOW }
    expect(may(here, 'rosa', 'focus', null, focus)).toBe(true); expect(may(here, 'lucas', 'focus', null, { ...focus, by: 'lucas' })).toBe('coach'); giveFocus(here, idea); expect(may(here, 'rosa', 'focus', null, focus)).toBe('onething')
    const kept = here.all('focus')[0]!; expect(may(here, 'mina', 'focus', kept, { ...kept, over: { at: NOW, by: 'mina', better: true } })).toBe('coach'); expect(sees(here, 'lucas', 'focus', kept)).toBe(false)
  })
  it('lines that change are a new version, and one that was used stays', () => {
    const here = boxOf('rosa', { score: [S('t1', 'mina', 'rosa')] }), lines = RUBRIC.lines.slice(1)
    expect(may(here, 'rosa', 'rubric', RUBRIC, { ...RUBRIC, lines })).toBe('fixed'); expect(may(here, 'rosa', 'rubric', RUBRIC, { ...RUBRIC, lines, version: 2, before: [{ version: 1, lines: RUBRIC.lines }] })).toBe(true); expect(may(here, 'rosa', 'rubric', RUBRIC, null)).toBe('fixed'); expect(may(here, 'mina', 'rubric', RUBRIC, { ...RUBRIC, name: 'x' })).toBe('above')
  })
  it('a practice is sent by whoever did it, and then stands', () => {
    const one: Practice = { id: 'pr', who: 'mina', rubric: 'ru', name: 'Hanna', how: 'talk', said: [{ id: 'q', by: 'me', words: 'Hello', at: 0 }], long: 1, by: 'mina', at: NOW }, here = boxOf('mina')
    expect(may(here, 'mina', 'practice', null, one)).toBe(true); expect(may(here, 'rosa', 'practice', null, one)).toBe('name'); expect(may(here, 'mina', 'practice', null, { ...one, said: [] })).toBe('unfilled'); expect(may(here, 'mina', 'practice', one, { ...one, long: 2 })).toBe('fixed')
  })
})

describe('what is picked to look at', () => {
  const many = (who: string, n: number, gap = MIN) => Array.from({ length: n }, (_, i) => ({ thread: T(`${who}${i}`), turn: talk(`${who}${i}`, who, (i + 1) * H, gap) }))
  const work = (...all: ReturnType<typeof many>[]) => ({ thread: all.flat().map((one) => one.thread), turn: all.flat().flatMap((one) => one.turn) })
  it('a few from everybody, however much they did, and the same few whoever looks', () => {
    const held = work(many('mina', 30), many('lucas', 3), many('sami', 1)), all = picksFor(boxOf('rosa', held), 'rosa', NOW), count = (who: string) => all.filter((one) => one.who === who).length
    expect([count('mina'), count('lucas'), count('sami')]).toEqual([EACH, EACH, 1]); expect(picksFor(boxOf('iris', held), 'iris', NOW).map((one) => one.key).sort()).toEqual(all.map((one) => one.key).sort())
  })
  it('it is not simply the last ones, and another week draws others', () => {
    const at = (weeks: number) => { const move = weeks * 7 * DAY, held = work(many('mina', 40)); return picksFor(boxOf('rosa', { ...held, turn: held.turn.map((one) => ({ ...one, at: one.at + move })) }), 'rosa', NOW + move).map((one) => one.key) }
    expect(new Set([0, 1, 2, 3].map((n) => at(n).join())).size).toBeGreaterThan(1)
  })
  it('more where something went wrong, first in the row, and what is done is not asked again', () => {
    const held = work(many('mina', 12)), wrong = [3, 7, 9].map((n) => S(`mina${n}`, 'mina', 'echo', { lines: { ...YES, c: { ok: false, why: 'Promised too much.' } } })), all = picksFor(boxOf('rosa', { ...held, score: wrong }), 'rosa', NOW)
    expect(all[0]!.why).toBe('wrong'); expect(all.filter((one) => one.why === 'wrong').length).toBeGreaterThanOrEqual(2); expect(all.length).toBeLessThanOrEqual(4)
    const fair = picksFor(boxOf('rosa', held), 'rosa', NOW), done = fair.map((one) => S(one.on.id, 'mina', 'rosa')); expect(picksFor(boxOf('rosa', { ...held, score: done }), 'rosa', NOW)).toEqual([])
  })
  it('a talk where somebody waited much too long is one of them, and a practice that was sent always is', () => {
    const one: Practice = { id: 'pr', who: 'mina', rubric: 'ru', name: 'Hanna', how: 'talk', said: [], long: 1, by: 'mina', at: NOW }, here = boxOf('rosa', { ...work(many('mina', 9), many('lucas', 1, 80 * H)), practice: [one] }), all = picksFor(here, 'rosa', NOW)
    expect(all[0]).toMatchObject({ why: 'practice', on: { of: 'practice', id: 'pr' } }); expect(all.find((one) => one.who === 'lucas')?.why).toBe('late')
  })
  it('whoever asked for a second look gets it from somebody else than the first', () => {
    const here = boxOf('rosa', { turn: [], score: [S('t1', 'mina', 'rosa', { asks: { why: 'x', at: NOW } })] }); expect(picksFor(here, 'rosa', NOW)).toEqual([]); expect(picksFor(here, 'iris', NOW)).toMatchObject([{ why: 'again' }]); expect(seconds(here, 'thread.t1.mina', 'rosa').map((one) => one.id)).toEqual(['iris'])
  })
})

describe('what comes of it', () => {
  const lesson = { id: 'd', parent: null, order: 1, title: 'Name a day', body: [{ type: 'p', text: 'Say when: a day or an hour, never soon.' }], way: '', by: 'rosa', at: 1, made: 1 } as unknown as Doc
  it('the line that weighs most and was missed most, in the kind words of the list, with the page that shows how', () => {
    const here = boxOf('rosa', { doc: [lesson], score: [S('t1', 'mina', 'rosa', { lines: NO }), S('t2', 'mina', 'rosa', { lines: { ...NO, a: { ok: false, why: 'x' } } })] }), idea = ideaFor(here, 'mina', NOW)
    expect(missedBy(here.all('score'), here)[0]).toMatchObject({ line: { id: 'b' }, n: 2, of: 2 }); expect(idea).toMatchObject({ line: 'b', words: 'Name a day.', lesson: 'd', until: '2026-10-27' }); expect(ideaFor(here, 'lucas', NOW)).toBeUndefined()
  })
  it('no page is better than a wrong one', () => { const here = boxOf('rosa', { doc: [{ ...lesson, title: 'Holidays', body: [] }], score: [S('t1', 'mina', 'rosa', { lines: NO })] }); expect(ideaFor(here, 'mina', NOW)?.lesson).toBeUndefined() })
  it('it is better when the last two since then were right', () => {
    const here = boxOf('rosa', { score: [S('t1', 'mina', 'rosa', { lines: NO, done: NOW - 5 * DAY })] }), focus = giveFocus(here, ideaFor(here, 'mina', NOW)!)
    for (const [n, lines] of [[1, NO], [2, YES], [3, YES]] as const) here.put('score', S(`t${n}`, 'mina', 'iris', { lines, done: NOW + n * H, on: { of: 'thread', id: `x${n}` }, id: `thread.x${n}.mina.iris` }))
    expect(sinceOf(here, focus)).toEqual({ marks: [false, true, true], better: true })
  })
  it('a team is told in lines, never in names, and not from fewer than three looks', () => {
    const score = ['t1', 't2', 't3'].map((id, n) => S(id, ['mina', 'lucas', 'sami'][n]!, 'rosa', { lines: NO })), team = teamNow(boxOf('rosa', { score }), 'rosa', NOW)
    expect(team).toMatchObject({ looks: 3, miss: { line: { id: 'b' }, share: 0, of: 3 }, good: { share: 1 } }); expect(teamNow(boxOf('rosa', { score: score.slice(1) }), 'rosa', NOW).lines).toEqual([]); expect(teamNow(boxOf('tariq', { score }), 'tariq', NOW).looks).toBe(1)
  })
  it('it is taught on the next Monday, a quarter of an hour from ten', () => { const here = boxOf(), day = teachOn(here, monday(here, NOW), 'Name a day', '', [person('mina')]); expect(new Date(day.start).toISOString()).toBe('2026-10-26T10:00:00.000Z'); expect(day).toMatchObject({ people: ['rosa', 'mina'] }); expect(day.end - day.start).toBe(15 * MIN) })
})

describe('an agent looks with the tools it has', () => {
  it('reads the piece with its places numbered, answers line by line, says where it is not sure, and decides nothing', () => {
    const here = boxOf('echo'), key = 'thread.t1.mina'; expect(openScore(here, 'next')).toContain(`score/${key}`); expect(openScore(here, key)).toContain('[2] Mina: Soon.')
    expect(tickScore(here, key, 1, 'yes', '')).toContain('2 left'); expect(() => tickScore(here, key, 2, 'no', '')).toThrow('Say why'); expect(() => tickScore(here, key, 2, 'no', 'No day [9]')).toThrow('no place'); tickScore(here, key, '2', 'no', 'Gives no day [2]'); expect(tickScore(here, key, 3, 'unsure', '')).toContain('Done: 1 of 2')
    const one = here.one('score', `${key}.echo`)!; expect(one.lines).toEqual({ a: { ok: true }, b: { ok: false, why: 'Gives no day', at: 't1-2' }, c: { unsure: true } }); expect(standing(here, key)).toBeUndefined(); expect(may(boxOf('echo'), 'echo', 'score', null, one)).toBe(true); expect(sees(here, 'mina', 'score', one)).toBe(false)
  })
  it('not of whoever it works for, and what it would have somebody work on waits for a yes', () => { const here = boxOf('echo', { score: [S('t1', 'mina', 'rosa', { lines: NO })] }); expect(() => openScore(here, 'thread.t1.rosa')).toThrow(); expect(tickFocus(here, 'mina')).toContain('Name a day.'); expect(() => tickFocus(here, 'oscar')).toThrow() })
})

describe('somebody to practise with', () => {
  const play = (n: number, words: string[], lang: 'en' | 'vi' = 'en') => { const part = PARTS[n]!, said: PracticeSaid[] = [{ id: '0', by: 'them', words: say(part.first, lang), at: 0 }]; let end: string | undefined; for (const [i, one] of words.entries()) { said.push({ id: `m${i}`, by: 'me', words: one, at: i }); const reply = replyTo(part, said, lang); said.push({ id: `t${i}`, by: 'them', words: reply.words, at: i }); end = reply.end } return { said, end, last: said.at(-1)!.words } }
  it('tells one more thing to each question, then what worries them, and is glad of something exact', () => {
    const one = play(0, ['Hello Hanna, I am sorry. What was in it?', 'I will ring the driver now and write to you by three.', 'Then I bring it myself on Friday.']); expect(one.said[2]!.words).toContain('present'); expect(one.said[4]!.words).toBe('And if it is late again?'); expect(one.end).toBe('glad')
  })
  it('leaves when it stays vague, in Vietnamese too', () => { expect(play(0, ['It should come.', 'Really, it should.', 'It is on its way.']).end).toBe('gone'); expect(play(0, ['Chào Hanna, quà tặng ai ạ?', 'Để mình gọi lại trước ba giờ.', 'Thứ Sáu mình mang đến.'], 'vi').end).toBe('glad'); expect(play(1, ['Dạ vâng.', 'Dạ.', 'Vâng ạ.'], 'vi').end).toBe('gone') })
  it('says what was in it, and where', () => { const { said } = play(0, ['Hello Hanna, what was in it?', 'Friday at ten.']), all = Object.fromEntries(noticed(PARTS[0]!, said).map((one) => [one.sign, one.at])); expect(all).toMatchObject({ hello: 'm0', name: 'm0', asked: 'm0', exact: 'm1' }); expect(all.heard).toBeUndefined() })
})

describe('a film of oneself', () => {
  const M = (at: number) => ({ id: String(at), at, words: '' })
  it('two presses at once are one mark, and one jumps from mark to mark', () => {
    const all = [4000, 1000, 1300].reduce((some, at) => marked(some, M(at)), [M(0)]); expect(all.map((one) => one.at)).toEqual([0, 1000, 4000]); expect(markAt(all, 3900)?.at).toBe(1000); expect(jump(all, 1100, 1)?.at).toBe(4000); expect(jump(all, 4100, -1)?.at).toBe(1000); expect(jump(all, 9000, 1)).toBeUndefined(); expect(kindFor((type) => type === 'video/mp4')).toBe('video/mp4'); expect(kindFor(() => false)).toBeUndefined()
  })
  it('nothing of it is here before it is sent, and when it cannot be sent nothing is either', async () => {
    const here = boxOf('mina'), one = { rubric: 'ru', name: 'Door', how: 'film' as const, marks: [M(10)], long: 5000 }, film = { blob: new Blob(['x'], { type: 'video/webm' }), name: 'Door.webm' }
    const kept = await sendPractice(here, one, film); expect(here.one('file', kept.film)).toMatchObject({ of: `practice/${kept.id}` }); expect(isPlace(here, { of: 'practice', id: kept.id }, '10')).toBe(true); expect(isPlace(here, { of: 'practice', id: kept.id }, '9000')).toBe(false)
    here.source.keepFile = () => Promise.reject(new Error('no line')); await expect(sendPractice(here, one, film)).rejects.toThrow('no line'); expect(here.all('practice')).toHaveLength(1)
  })
})
it('a look made by hand: begun, answered, finished', () => { const here = boxOf(), one = startLook(here, { of: 'thread', id: 't1' }, 'mina')!; expect(here.all('score')).toEqual([]); setLine(here, one, 'a', { ok: true }); const kept = () => here.one('score', one.id)!; expect(finishLook(here, kept())).toBe(false); setLine(here, kept(), 'b', { ok: true }); setLine(here, kept(), 'c', {}); expect(finishLook(here, kept())).toBe(true) })
