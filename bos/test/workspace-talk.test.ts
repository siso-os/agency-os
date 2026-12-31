// origin: siso build. Chat: what is offered after "@", drafts, what a message is made of, who is told, and who sees a room. The
// ranking cases follow how people really type names: without accents, by surname, in small letters.
// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { hrefOf } from '../workspace/src/base/links.ts'
import { sample } from '../workspace/src/sample.ts'
import { asked, draftAt, keepDraft, namesIn, namesOut, nearest } from '../workspace/src/talk/draft.ts'
import { directRoom, insideOf, isQuiet, outsideOf, sayIn, seesRoom, unreadIn } from '../workspace/src/talk/rooms.ts'
import { blocksOf } from '../workspace/src/talk/words.ts'

const open = () => { const box = new Box({ read: async () => ({}), write: async () => {} }, sample()); box.me = 'ines'; return box }
const named = (...labels: string[]) => labels.map((label) => ({ label }))
const found = (labels: string[], query: string) => nearest(named(...labels), query).map((one) => one.label)
beforeEach(() => localStorage.clear())

describe('names after "@"', () => {
  it('starts at a word, takes a surname along, and is not an email address', () => {
    expect(asked('ask @ha', 7)).toEqual({ from: 4, query: 'ha' })
    expect(asked('@Hana Sa', 8)).toEqual({ from: 0, query: 'Hana Sa' })
    expect(asked('(@le', 4)).toEqual({ from: 1, query: 'le' })
    expect(asked('hana@example.com', 16)).toBeNull()
    expect(asked('ask @ha and then', 5)).toEqual({ from: 4, query: '' })
    expect(asked('nobody here', 6)).toBeNull()
    expect(asked('ask @Hana Sato now', 8, ['Hana Sato'])).toBeNull(); expect(asked('ask @Hana Sato @le', 18, ['Hana Sato'])).toEqual({ from: 15, query: 'le' })
  })
  it('finds a name written without its accents, and a surname', () => {
    expect(found(['José María', 'Joan'], 'jose mar')).toEqual(['José María'])
    expect(found(['Łuke adam', 'Zoe'], 'a')).toContain('Łuke adam')
    expect(found(['Nguyễn Thị Hoa', 'Đỗ Minh'], 'do')).toEqual(['Đỗ Minh'])
    expect(found(['Hana Sato', 'Leo Brandt'], 'sat')).toEqual(['Hana Sato'])
  })
  it('puts what starts with it before what merely holds it', () => {
    const all = found(['book', 'space ok', 'okay', 'ok'], 'ok')
    expect(all.slice(0, 2).sort()).toEqual(['ok', 'okay']); expect(all.indexOf('space ok')).toBeLessThan(all.indexOf('book') < 0 ? 99 : all.indexOf('book'))
  })
  it('turns names into who they are and back, the longest name first', () => {
    const people = [{ id: 'an', name: 'An' }, { id: 'anna', name: 'Anna Lee' }], said = namesIn('@Anna Lee and @An, see @Price list', { 'Price list': 'doc:prices' }, people)
    expect(said).toBe('@[person:anna] and @[person:an], see @[doc:prices]')
    const back = namesOut(said, (_, id) => ({ anna: 'Anna Lee', an: 'An', prices: 'Price list' })[id]!)
    expect(back.words).toBe('@Anna Lee and @An, see @Price list'); expect(namesIn(back.words, back.names, people)).toBe(said)
  })
})
describe('a draft', () => {
  it('is kept per room, per thread and per person, and an empty one is gone', () => {
    keepDraft(draftAt('ines', 'care'), { words: 'half a thought', names: {}, at: 1 }); keepDraft(draftAt('ines', 'care', 'm1'), { words: 'an answer', names: {}, at: 1 })
    const all = () => Object.values(localStorage).join('')
    expect(all()).toContain('half a thought'); expect(all()).toContain('an answer')
    keepDraft(draftAt('ines', 'care'), { words: '  ', names: {} }); expect(all()).not.toContain('half a thought'); expect(all()).toContain('an answer')
    keepDraft(draftAt('ines', 'care', 'm1'), null); expect(all()).not.toContain('an answer')
  })
})
describe('what a message is made of', () => {
  const kinds = (text: string) => blocksOf(text).map((one) => `${one.is}:${one.lines.length}`)
  it('keeps lists, quotes and code as they were meant', () => {
    expect(kinds('Two things:\n- bread\n- milk\nthanks')).toEqual(['p:1', 'ul:2', 'p:1'])
    expect(kinds('1. first\n2) second')).toEqual(['ol:2']); expect(blocksOf('3. third')[0]!.from).toBe(3)
    expect(kinds('> you said this\nyes')).toEqual(['quote:1', 'p:1'])
    expect(blocksOf('look:\n```js\n- not a list\n@nobody\n```\ndone').map((one) => [one.is, one.lines.join('|')])).toEqual([['p', 'look:'], ['code', '- not a list\n@nobody'], ['p', 'done']])
  })
  it('leaves a dash, a price and a number inside a sentence alone', () => {
    for (const text of ['-5 today', '3.50 each', 'a - b', '#1 is Hana', '2026. A good year?']) expect(kinds(text).length, text).toBe(1)
    expect(kinds('-5 today')).toEqual(['p:1']); expect(kinds('3.50 each')).toEqual(['p:1']); expect(kinds('2026. A good year?')).toEqual(['p:1'])
  })
  it('keeps an empty line between two thoughts and drops those at the end', () => { expect(blocksOf('one\n\ntwo\n\n')).toEqual([{ is: 'p', lines: ['one', '', 'two'] }]) })
})
describe('a room', () => {
  it('tells whoever is named and whoever is in the thread, never yourself, and points at the message', () => {
    const box = open(), room = box.one('room', 'care')!, first = sayIn(box, room, 'Can @[person:hana] look?'), told = () => box.all('notice').filter((one) => one.on?.at)
    expect(told().map((one) => [one.to, one.on])).toEqual([['hana', { of: 'room', id: 'care', at: first.id }]]); expect(hrefOf(box, told()[0]!.on!)).toBe(`#/talk/care/at/${first.id}`)
    box.me = 'hana'; const answer = sayIn(box, room, 'Looking now', first.id)
    expect(told().at(-1)).toMatchObject({ to: 'ines', on: { at: answer.id } }); expect(hrefOf(box, told().at(-1)!.on!)).toBe(`#/talk/care/${first.id}/at/${answer.id}`)
  })
  it('counts what others said since you looked, not your own words and not answers', () => {
    const box = open(), room = box.one('room', 'care')!; box.patch('room', 'care', { read: { ines: Date.now() - 1 } })
    const before = unreadIn(box, box.one('room', 'care')!); sayIn(box, room, 'mine'); expect(unreadIn(box, box.one('room', 'care')!)).toBe(before)
    box.me = 'leo'; const his = sayIn(box, room, 'theirs'); sayIn(box, room, 'an answer', his.id); box.me = 'ines'; expect(unreadIn(box, box.one('room', 'care')!)).toBe(before + 1)
  })
  it('that is closed is for the people in it, and quiet is each person\'s own', () => {
    const box = open(), room = box.put('room', { id: 'pay', name: 'Pay', kind: 'room', people: ['ines', 'leo'], order: 1, read: {}, closed: true })
    expect([seesRoom(room, 'leo'), seesRoom(room, 'hana'), seesRoom({ ...room, closed: undefined }, 'hana')]).toEqual([true, false, true])
    // Named or not, nobody outside a closed room gets a word of what was said in it.
    const words = 'Ask @[person:hana] and @[person:leo] about May'; sayIn(box, room, words); expect(box.all('notice').filter((one) => one.on?.id === 'pay').map((one) => one.to)).toEqual(['leo']); expect(outsideOf(box, room, words)).toEqual(['hana'])
    expect([isQuiet({ ...room, quiet: true }, 'ines'), isQuiet({ ...room, quiet: true, hush: { ines: false } }, 'ines'), isQuiet({ ...room, hush: { ines: true } }, 'leo')]).toEqual([true, false, false])
  })
  it('for everyone also holds who came later, but no guest; two people have one room', () => {
    const box = open(), all = box.one('room', 'everyone') ?? box.put('room', { id: 'everyone', name: 'Everyone', kind: 'room', people: [], order: 0, read: {} })
    box.put('person', { ...box.one('person', 'leo')!, id: 'new', name: 'New One' }); box.put('person', { ...box.one('person', 'leo')!, id: 'visitor', name: 'Visitor', access: 'guest' })
    expect(insideOf(box, all)).toContain('new'); expect(insideOf(box, all)).not.toContain('visitor'); expect(directRoom(box, 'new').id).toBe(directRoom(box, 'new').id)
  })
})
