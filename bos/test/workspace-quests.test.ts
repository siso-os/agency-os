// origin: siso build. Quests: which three stand on a day, that they count themselves and say when they cannot, that nobody writes their own yes,
// how the table ranks, whose name is kept back, and that an agent makes one out of a sentence.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { addDays } from '@siso-blocks/bos'
import { asksOf } from '../workspace/src/asks.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { GameRules, Held, Person, Quest, QuestDone, Table, Thanks } from '../workspace/src/base/model.ts'
import { speak } from '../workspace/src/hands/mcp.ts'
import { askTreat, giveTreat, look, makeQuest, makeSet, settle, show, swap, takeOut, takeTreat } from '../workspace/src/quests/acts.ts'
import { doneFor, isDone, leftOf, mayMake, mineOf, othersOf, partAt, picksOf, reachedNow, roundOf, spanOf, standOf, thoseFor, toSpend, todayFor, VEIL, worthOf } from '../workspace/src/quests/quests.ts'
import { SETS, setOf } from '../workspace/src/quests/ready.ts'
import { nameFor, read } from '../workspace/src/quests/sentence.ts'
import { WORKS } from '../workspace/src/quests/measures.ts'
import { newsFor, questNews } from '../workspace/src/wins/use-news.ts'
import { nextSort, places, saysSales, shape, sorted, tableOf } from '../workspace/src/quests/table.ts'
import { asSeen, mayWrite, saidBy, sees } from '../workspace/src/server/sight.ts'
import { eventsOf, rhythmOf, standingOf, weekBoard } from '../workspace/src/wins/work.ts'

const NOW = Date.UTC(2026, 9, 21, 12), DAY = 86_400_000, TODAY = '2026-10-21'
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: `${id[0]!.toUpperCase()}${id.slice(1)} Test`, role: '', team: '', email: '', access: 'member', presence: 'here', ...part })
const JOBS = { id: 'jobs', name: 'Jobs', icon: 'Hammer', tone: 'action', by: 'boss', at: 0, key: 'n', fields: [{ id: 'n', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'person' }, { id: 's', name: 'Status', type: 'choice', options: [{ id: 'todo', name: 'To do', tone: 'neutral' }, { id: 'done', name: 'Done', tone: 'ok' }] }], views: [] } as unknown as Table
const house = (held: Partial<Held> = {}, me = 'boss', game: GameRules = {}) => new Box(memorySource(), {
  house: [{ id: 'house', name: 'Test', look: 'harbour', mode: 'light', currency: 'EUR', zone: 'Europe/Berlin', lang: 'en', ground: '', places: ['quests'], me, game }],
  person: [PERSON('boss', { access: 'owner', team: 'Office' }), PERSON('mia', { boss: 'boss', team: 'Desk' }), PERSON('ana', { boss: 'mia', team: 'Desk' }), PERSON('ben', { boss: 'mia', team: 'Desk' }), PERSON('cy', { boss: 'boss', team: 'Studio' }), PERSON('dot', { boss: 'boss', agent: true }), PERSON('gus', { access: 'guest' })],
  table: [JOBS], ...held,
} as Held)
const Q = (id: string, part: Partial<Quest> = {}): Quest => ({ id, name: id, for: {}, per: 'day', need: 1, counts: { by: 'app', what: 'thanks' }, minutes: 6, from: '2026-10-01', by: 'boss', at: 1, ...part })
const T = (id: string, by: string, at = NOW - 1000): Thanks => ({ id, by, to: ['boss'], words: 'Thanks', mark: 'heart', at })
const D = (id: string, who: string, points: number, part: Partial<QuestDone> = {}): QuestDone => ({ id, quest: 'q', name: 'q', who, team: 'Desk', round: TODAY, on: TODAY, at: NOW - 5000, points, parts: [{ what: 'time', points, minutes: points * 3 }], state: 'counted', ...part })
const PROOF = [{ id: 'a', link: 'https://example.test/clip' }]
const as = (box: Box, who: string, was: unknown, now: unknown, of: 'quest' | 'questdone' | 'questswap' | 'treat' | 'file' = 'questdone') => mayWrite(box, who, { of, item: ((now ?? was) as { id: string }).id, was, now } as never)

beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); setLocale('en') })
afterEach(() => { vi.useRealTimers() })

describe('which ones stand on a day', () => {
  it('knows the round of a day and where it begins and ends', () => {
    expect([roundOf('day', TODAY), roundOf('week', TODAY), roundOf('month', TODAY), roundOf('once', TODAY)]).toEqual([TODAY, '2026-10-19', '2026-10', 'once'])
    expect(spanOf(Q('a', { per: 'week', from: '2026-10-20' }), TODAY)).toEqual({ from: '2026-10-20', to: '2026-10-25' }); expect(spanOf(Q('a', { per: 'month' }), TODAY)).toEqual({ from: '2026-10-01', to: '2026-10-31' }); expect(spanOf(Q('a', { per: 'week', until: '2026-10-22' }), TODAY).to).toBe('2026-10-22')
  })
  it('is three, the same three all day, what is meant for them first, and another mix tomorrow', () => {
    const box = house({ quest: [...'abcdefgh'].map((id) => Q(id)).concat(Q('mine', { for: { who: ['ana'] } })) }), now = picksOf(box, 'ana', 'day', TODAY).map((one) => one.id)
    expect(now).toHaveLength(3); expect(now[0]).toBe('mine'); expect(picksOf(box, 'ana', 'day', TODAY).map((one) => one.id)).toEqual(now); expect(new Set([0, 1, 2, 3, 4].map((n) => picksOf(box, 'ana', 'day', addDays(TODAY, n)).map((one) => one.id).join()))).not.toHaveLength(1)
    // One more that comes in the day pushes nothing away.
    const later = house({ quest: [Q('a'), Q('b'), Q('c'), Q('new', { from: TODAY, for: { who: ['ana'] } })] }); expect(picksOf(later, 'ana', 'day', TODAY).map((one) => one.id).sort()).toEqual(['a', 'b', 'c'])
  })
  it('is swapped once a day, for one that did not stand there', () => {
    const box = house({ quest: ['a', 'b', 'c', 'd'].map((id) => Q(id)) }, 'ana'), [out] = picksOf(box, 'ana', 'day', TODAY), [into] = othersOf(box, 'ana', TODAY)
    const id = `${TODAY} ana`, one = { id, who: 'ana', day: TODAY, out: out!.id, in: into!.id, at: NOW }; expect(as(box, 'ana', null, one, 'questswap')).toBe(true); expect(as(box, 'ben', null, one, 'questswap')).not.toBe(true); expect(as(box, 'ana', null, { ...one, in: out!.id }, 'questswap')).not.toBe(true)
    swap(box, out!.id, into!.id); expect(picksOf(box, 'ana', 'day', TODAY).map((each) => each.id)).toContain(into!.id); expect(othersOf(box, 'ana', TODAY)).toEqual([])
  })
  it('is for a team by its name, for whoever works a part of the day, and never for agents, guests or whoever wants out', () => {
    const told = (who: string, start: number) => ({ who, start, end: start + 8 * 3_600_000, at: 1 }), box = house({ duty: [{ id: 'd', start: NOW, end: NOW + 1, by: 'boss', at: 1, told: told('ana', Date.UTC(2026, 9, 21, 20)) }, { id: 'e', who: 'ben', start: NOW, end: NOW + 1, by: 'boss', at: 1 }] as never })
    expect(partAt(5) + partAt(14) + partAt(22) + partAt(2)).toBe('morningeveningnightnight'); expect(thoseFor(box, Q('a', { for: { team: 'desk ' } }), TODAY).map((one) => one.id)).toEqual(['mia', 'ana', 'ben']); expect(thoseFor(box, Q('a', { for: { part: 'night' } }), TODAY).map((one) => one.id)).toEqual(['ana'])
    box.patch('person', 'ben', { plain: true }); expect(thoseFor(box, Q('a'), TODAY).map((one) => one.id)).toEqual(['boss', 'mia', 'ana', 'cy'])
  })
})

describe('a department', () => {
  const DEPT = (id: string, part: object = {}) => ({ id, name: 'Front of house', mark: 'story', tone: 'warn', teams: [], people: [], menu: [], home: [], room: '', order: 0, by: 'boss', at: 1, ...part }), here = { department: [DEPT('front', { teams: ['Desk'], people: ['cy'], head: 'mia' }), DEPT('back', { name: 'Back', teams: ['Office'], order: 1 })] as never }
  it('is whom a quest is for: its people and the people of its teams, also when it is called something else', () => {
    const box = house({ ...here, quest: [Q('a', { for: { dept: 'front' } })] }), ids = () => thoseFor(box, box.one('quest', 'a')!, TODAY).map((one) => one.id); expect(ids()).toEqual(['mia', 'ana', 'ben', 'cy']); box.patch('department', 'front', { name: 'Reception' }); expect(ids()).toEqual(['mia', 'ana', 'ben', 'cy'])
    expect(thoseFor(house(), Q('a', { for: { team: 'Desk' } }), TODAY).map((one) => one.id)).toEqual(['mia', 'ana', 'ben'])
  })
  it('is led by its head, and by nobody else in it', () => { const box = house(here), may = (id: string, dept: string) => mayMake(box, box.one('person', id), { dept }); expect([may('boss', 'front'), may('mia', 'front'), may('mia', 'back'), may('ana', 'front'), may('mia', 'gone')]).toEqual([true, true, false, false, false]) })
  it('is read in a sentence, before a team of the same name', () => { const depts = [{ id: 'd1', name: 'Desk' }], teams = ['Desk', 'Studio']; expect(read('Desk: hold 3 shows this week', { teams, depts, people: [] }, 'en')).toMatchObject({ for: { dept: 'd1' }, need: 3, counts: { what: 'show' } }); expect(read('Studio: hold 3 shows this week', { teams, depts, people: [] }, 'en')!.for).toEqual({ team: 'Studio' }); expect(read('Desk: hold 3 shows this week', { teams, people: [] }, 'en')!.for).toEqual({ team: 'Desk' }) })
})

describe('it counts itself', () => {
  const have = (held: Partial<Held>, what: (typeof WORKS)[number], who = 'ana') => { const one = Q('a', { need: 9, counts: { by: 'app', what } }); return standOf(house({ ...held, quest: [one] }), one, who, TODAY).have }
  it('counts a show that was on and ended, for each who was on it, and none that was called off', () => {
    const show = (id: string, states: string[], state = states.at(-1)) => ({ id, title: id, on: ['ana', 'ben'], crew: [{ person: 'cy' }], places: [], cues: [], checks: [], figures: [], start: NOW - 7_200_000, minutes: 60, state, by: 'boss', at: 1, log: states.map((text, n) => ({ id: `${n}`, at: NOW - 3_600_000 + n, by: 'boss', kind: 'state', text })) }), held = { show: [show('1', ['on', 'over']), show('2', ['off']), show('3', ['on']), show('4', ['over'])] as never }
    expect([have(held, 'show'), have(held, 'show', 'ben'), have(held, 'show', 'cy')]).toEqual([1, 1, 0])
  })
  it('counts the first message to somebody new and not the chase after it', () => {
    const sent = (id: string, by: string, at: number, status = 'sent') => ({ id, at, by, channel: 'email', opener: '', words: '', status }), lead = (id: string, log: object[]) => ({ id, state: 'new', log, by: 'boss', at: 1 })
    const held = { reach: [lead('1', [sent('b', 'ben', NOW - 10), sent('a', 'ana', NOW - 20)]), lead('2', [sent('c', 'ana', NOW - 10, 'draft')]), lead('3', [sent('d', 'boss', NOW - 9 * DAY), sent('e', 'ana', NOW - 10)])] as never }; expect([have(held, 'reach'), have(held, 'reach', 'ben')]).toEqual([1, 0])
  })
  it('counts a customer of a partner for whoever registered them', () => { const held = { known: [{ id: '1', partner: 'p', lead: 'l', name: 'New', knows: true, step: 'received', until: 0, steps: [], by: 'ana', at: NOW - 10 }] as never }; expect([have(held, 'known'), have(held, 'known', 'ben')]).toEqual([1, 0]) })
  it('counts a shift handed over once it was sent', () => { const one = (id: string, part: object) => ({ id, day: TODAY, shift: 'day', from: 'ana', to: ['ben'], accounts: [], open: [], note: '', by: 'ana', at: NOW - 10, ...part }); expect(have({ handover: [one('1', { sent: NOW - 10 }), one('2', {})] as never }, 'handover')).toBe(1) })
  it('counts a piece made to order for whoever made it, the first time it stood ready', () => {
    const one = (id: string, state: string, steps: string[]) => ({ id, number: id, who: 'x', title: id, words: '', maker: 'ana', state, steps: steps.map((to, n) => ({ id: `${n}`, to, by: 'boss', at: NOW - 100 + n })), tries: [], marks: [], key: '', by: 'boss', at: 1 }), held = { commission: [one('1', 'over', ['making', 'ready', 'over']), one('2', 'making', ['making']), one('3', 'off', ['ready', 'off'])] as never }; expect([have(held, 'commission'), have(held, 'commission', 'boss')]).toEqual([1, 0])
  })
  it('has words for every count in both languages, and reads its own words back as the same', () => { for (const what of WORKS) for (const lang of ['en', 'vi'] as const) for (const need of [1, 3]) { const said = nameFor({ by: 'app', what }, need, lang); expect(said, what).not.toContain('{'); expect(read(said, { teams: [], people: [] }, lang)?.counts, said).toEqual({ by: 'app', what }) } })
  it('goes up by what somebody did in this round, and says when it was reached', () => {
    const box = house({ quest: [Q('a', { need: 2 })], thanks: [T('1', 'ana'), T('2', 'ben'), T('3', 'ana', NOW - 2 * DAY)] }); expect(standOf(box, box.one('quest', 'a')!, 'ana', TODAY)).toMatchObject({ have: 1, is: 'open' })
    box.put('thanks', T('4', 'ana', NOW - 10)); expect(standOf(box, box.one('quest', 'a')!, 'ana', TODAY)).toMatchObject({ have: 2, at: NOW - 10 }); expect(reachedNow(box, 'ana').map((one) => [one.quest, one.on, one.state])).toEqual([['a', TODAY, 'counted']]); expect(reachedNow(box, 'ben')).toEqual([])
  })
  it('counts an answer only when it was quick enough, from the first thing nobody had answered', () => {
    const turn = (id: string, way: 'in' | 'out', minute: number, by = '') => ({ id, thread: 'x', way, by, at: NOW - DAY / 24 + minute * 60_000, words: id }) as never, box = house({ quest: [Q('a', { need: 1, counts: { by: 'app', what: 'answer', within: 5 } })], turn: [turn('1', 'in', 0), turn('2', 'in', 4), turn('3', 'out', 7, 'ana')] })
    expect(standOf(box, box.one('quest', 'a')!, 'ana', TODAY).have).toBe(0); box.put('turn', turn('4', 'in', 10)); box.put('turn', turn('5', 'out', 12, 'ana')); expect(standOf(box, box.one('quest', 'a')!, 'ana', TODAY).have).toBe(1)
  })
  it('says "not known" and never nought for what it cannot read', () => {
    const odd = Q('a', { counts: { by: 'app', what: 'shows' } as never }), box = house({ quest: [odd] }), is = standOf(box, odd, 'ana', TODAY); expect(is).toMatchObject({ have: null, is: 'unknown' }); expect(mineOf(box, 'ana').next).toBeUndefined(); expect(reachedNow(box, 'ana')).toEqual([])
  })
  it('lets a day that is done be done, and points first at what can be done here', () => { const box = house({ quest: [Q('a'), Q('w', { per: 'week', need: 9 }), Q('m', { per: 'month', need: 9, counts: { by: 'eye' } })], questdone: [D('1', 'ana', 5, { quest: 'a' })] }); box.patch('house', 'house', { places: ['quests', 'wins'] }); const is = mineOf(box, 'ana'); expect([is.whole, is.next?.quest.id]).toEqual([true, 'w']); box.patch('house', 'house', { places: ['quests', '-wins'] }); expect(mineOf(box, 'ana').next?.quest.id).toBe('m'); box.drop('quest', 'm'); expect(mineOf(box, 'ana').next?.quest.id).toBe('w'); expect(mineOf(house({ quest: [Q('a')] }), 'ana').whole).toBe(false) })
  it('writes a reached one down once, for a page that is on, and not twice', () => {
    const box = house({ quest: [Q('a')], thanks: [T('1', 'boss')] }); expect(settle(box)).toHaveLength(1); expect(settle(box)).toEqual([]); expect(box.all('questdone')).toHaveLength(1)
    const off = house({ quest: [Q('a')], thanks: [T('1', 'boss')] }); off.patch('house', 'house', { places: ['home', '-quests'] }); expect(settle(off)).toEqual([])
  })
  it('stays earned at what it was worth when the quest changes', () => {
    const box = house({ quest: [Q('a')], thanks: [T('1', 'boss')] }), [one] = settle(box); box.patch('quest', 'a', { need: 9, minutes: 600 }); expect(box.one('questdone', one!.id)!.points).toBe(one!.points); expect(standOf(box, box.one('quest', 'a')!, 'boss', TODAY).is).toBe('done')
  })
  it('explains what it is worth, big work and small by the time it takes', () => {
    expect(worthOf({ minutes: 6, per: 'day' })).toEqual({ points: 5, parts: [{ what: 'time', points: 5, minutes: 6 }] }); const big = worthOf({ minutes: 120, per: 'week' }); expect(big.points).toBe(45); expect(big.parts.reduce((n, one) => n + one.points, 0)).toBe(big.points)
  })
})

describe('who may write what', () => {
  const held = { quest: [Q('a'), Q('show', { counts: { by: 'eye' } })], thanks: [T('1', 'ana', NOW - 7000)] }
  it('believes a counted one only when it counts the same itself', () => {
    const box = house(held), [good] = reachedNow(box, 'ana').map((one) => ({ ...one, id: 'g' })); expect(as(box, 'ana', null, good)).toBe(true); expect(as(box, 'ben', null, good)).not.toBe(true); expect(as(box, 'ben', null, { ...good, who: 'ben' })).not.toBe(true); expect(as(box, 'ana', null, { ...good, points: 90 })).not.toBe(true); expect(as(box, 'dot', null, { ...good, who: 'dot' })).not.toBe(true)
  })
  it('lets nobody say yes to their own, and a "not yet" takes a word', () => {
    const box = house(held, 'ana'); show(box, box.one('quest', 'show')!, PROOF); const [one] = box.all('questdone'); expect(one).toMatchObject({ state: 'shown', who: 'ana' }); const yes = { ...one!, state: 'yes', seen: { by: 'mia', at: NOW } }
    const before = house(held, 'ana'); expect(as(before, 'ana', null, one)).toBe(true); expect(as(before, 'ana', null, { ...one!, proof: [] })).not.toBe(true); expect(as(before, 'ana', null, { ...one!, state: 'yes' })).not.toBe(true); expect(as(box, 'mia', one, yes)).toBe(true); expect(as(box, 'ben', one, { ...yes, seen: { by: 'ben', at: NOW } })).not.toBe(true); expect(as(box, 'ana', one, { ...yes, seen: { by: 'ana', at: NOW } })).not.toBe(true)
    expect(as(box, 'mia', one, { ...yes, state: 'again' })).not.toBe(true); expect(as(box, 'mia', one, { ...yes, state: 'again', said: 'One more picture' })).toBe(true); expect(as(box, 'mia', yes, null)).not.toBe(true)
  })
  it('keeps a picture as a file of its own, for them and whoever looks, and takes nobody else\'s', async () => {
    const box = house(held, 'ana'); await show(box, box.one('quest', 'show')!, [{ id: 'pic', blob: new Blob(['x'.repeat(40_000)], { type: 'image/jpeg' }), wide: 800, high: 600 }]); const [one] = box.all('questdone'), file = box.one('file', 'pic')!
    expect(one!.proof).toEqual([{ id: 'pic', file: 'pic' }]); expect(JSON.stringify(one).length).toBeLessThan(600); expect(file).toMatchObject({ of: `questdone/${one!.id}`, by: 'ana', wide: 800 }); expect(await box.source.openFile!('pic')).toBeTruthy()
    expect(['boss', 'mia', 'ana', 'ben', 'cy', 'dot', 'gus'].filter((who) => sees(box, who, 'file', file))).toEqual(['boss', 'mia', 'ana']); look(box, one!, true); expect(sees(box, 'ben', 'file', file)).toBe(false)
    const before = house({ ...held, file: [file] }, 'ana'); expect(as(before, 'ana', null, one)).toBe(true); expect(as(house(held, 'ana'), 'ana', null, one)).not.toBe(true); expect(as(house({ ...held, file: [{ ...file, by: 'ben' }] }, 'ana'), 'ana', null, one)).not.toBe(true); expect(as(house({ ...held, file: [{ ...file, of: 'questdone/other' }] }, 'ana'), 'ana', null, one)).not.toBe(true)
  })
  it('shows nothing when a picture does not come through', async () => { const box = house(held, 'ana'); box.source.keepFile = () => Promise.reject(new Error('gone')); await expect(show(box, box.one('quest', 'show')!, [{ id: 'pic', blob: new Blob(['x']), wide: 1, high: 1 }])).rejects.toThrow(); expect(box.all('questdone')).toHaveLength(0); expect(box.all('file')).toHaveLength(0) })
  it('makes quests only for those they lead', () => {
    const box = house(); const person = (id: string) => box.one('person', id); expect(mayMake(box, person('boss'), {})).toBe(true); expect(mayMake(box, person('mia'), {})).toBe(false); expect(mayMake(box, person('mia'), { team: 'Desk' })).toBe(true); expect(mayMake(box, person('mia'), { who: ['cy'] })).toBe(false); expect(mayMake(box, person('ana'), { team: 'Desk' })).toBe(false)
    expect(as(box, 'mia', null, Q('n', { by: 'mia', for: { team: 'Desk' } }), 'quest')).toBe(true); expect(as(box, 'ana', null, Q('n', { by: 'ana', for: { who: ['ana'] } }), 'quest')).not.toBe(true)
  })
  it('keeps what was shown and a swap between them and whoever looks', () => {
    const box = house({ ...held, questdone: [D('one', 'ana', 5, { state: 'again', proof: PROOF, said: 'Sharper please' })] }), one = box.one('questdone', 'one')!; expect(doneFor(box, box.one('person', 'mia')!, one, one).said).toBe('Sharper please'); expect(asSeen(box, 'ben', 'questdone', one)).not.toHaveProperty('said'); expect(asSeen(box, 'ben', 'questdone', one)).not.toHaveProperty('proof')
  })
  it('shows what is meant for one only to them, whoever leads them, and an agent of either', () => { const box = house({ quest: [Q('mine', { for: { who: ['ana'] } })] }), one = box.one('quest', 'mine')!; expect(['boss', 'mia', 'ana', 'ben', 'cy', 'dot', 'gus'].filter((who) => sees(box, who, 'quest', one))).toEqual(['boss', 'mia', 'ana', 'dot']); box.patch('person', 'dot', { boss: 'cy' }); expect(sees(box, 'dot', 'quest', one)).toBe(false) })
  it('tells whoever leads what waits, and the other what was said', () => {
    const box = house({ ...held, questdone: [D('one', 'ana', 5, { quest: 'show', state: 'shown', proof: PROOF })] }); expect(asksOf(box, 'en').filter((one) => one.id === 'one')).toHaveLength(1); look(box, box.one('questdone', 'one')!, false, 'A wider one'); expect(asksOf(box, 'en').filter((one) => one.id === 'one')).toHaveLength(0); expect(box.all('notice').at(-1)).toMatchObject({ to: 'ana', on: { of: 'questdone', id: 'one' } })
  })
  it('throws no quest away that somebody has done', () => { const box = house({ quest: [Q('q'), Q('b')], questdone: [D('one', 'ana', 5)] }); takeOut(box, box.one('quest', 'q')!); takeOut(box, box.one('quest', 'b')!); expect(box.all('quest').map((one) => [one.id, !!one.off])).toEqual([['q', true]]) })
})

describe('all of today is done', () => {
  const three = [Q('a'), Q('b', { need: 2 }), Q('c', { counts: { by: 'eye' } })], told = (box: Box) => { box.patch('person', box.me, { wins: { ...box.one('person', box.me)?.wins, day: TODAY } }) }
  it('is said once, with what the three gave, and small before that', () => {
    const box = house({ quest: three, thanks: [T('1', 'ana')], questdone: [D('c1', 'ana', 5, { quest: 'c', state: 'yes' })] }, 'ana'); const [small] = questNews(box); expect(small).toMatchObject({ is: 'quest', done: { quest: 'a' } }); expect(small).not.toHaveProperty('all'); expect(questNews(box)).toEqual([])
    box.put('thanks', T('2', 'ana', NOW - 10)); expect(questNews(box)).toEqual([expect.objectContaining({ is: 'quest', all: { many: 3, points: 15 } })]); told(box); expect(questNews(box)).toEqual([])
  })
  it('is said too when the last of it was a yes, and not while somebody still has to look', () => {
    const box = house({ quest: three, questdone: [D('a1', 'ana', 5, { quest: 'a' }), D('b1', 'ana', 5, { quest: 'b' }), D('c1', 'ana', 5, { quest: 'c', state: 'shown' })] }, 'ana'); box.patch('person', 'ana', { wins: {} }); expect(questNews(box)).toEqual([]); box.patch('questdone', 'c1', { state: 'yes' }); expect(questNews(box)).toHaveLength(1); told(box); expect(questNews(box)).toEqual([])
  })
  it('is not said for a day that was done before anybody was told of anything, nor where the page is out', () => { const box = house({ quest: [Q('a')], questdone: [D('1', 'ana', 5, { quest: 'a' })] }, 'ana'); expect(questNews(box)).toEqual([]); box.patch('person', 'ana', { wins: {} }); expect(questNews(box)).toHaveLength(1); box.patch('house', 'house', { places: ['home', '-quests'] }); expect(questNews(box)).toEqual([]) })
})

describe('the table', () => {
  it('gives a tie one place and nothing no place', () => { expect(places([{ n: 5 }, { n: 9 }, { n: 5 }, { n: 0 }, { n: null }, { n: 1 }], (one) => one.n).map((one) => [one.place, one.shares])).toEqual([[2, 2], [1, 1], [2, 2], [null, 0], [null, 0], [4, 1]]) })
  it('ranks teams for each person in them, counts only what stands, and leaves whoever wants out without a trace', () => {
    const box = house({ questdone: [D('1', 'ana', 10), D('2', 'ben', 10), D('3', 'mia', 40, { state: 'shown' }), D('4', 'cy', 12, { team: 'Studio' })] }), is = tableOf(box, 'boss'); expect(is.teams.filter((one) => one.place).map((one) => [one.team, one.each])).toEqual([['Studio', 12], ['Desk', 6.7]]); expect(is.people.filter((one) => one.place).map((one) => [one.who, one.place])).toEqual([['cy', 1], ['ana', 2], ['ben', 2]])
    box.patch('person', 'cy', { plain: true }); const left = tableOf(box, 'boss'); expect(left.people.some((one) => one.who === 'cy')).toBe(false); expect(left.teams.some((one) => one.team === 'Studio')).toBe(false); expect(left.people[0]!.place).toBe(1)
  })
  it('sorts by the most, then the least, then as it was', () => { const one = nextSort(null, 'quests'), two = nextSort(one, 'quests'); expect([one, two, nextSort(two, 'quests')]).toEqual([{ by: 'quests', way: 'down' }, { by: 'quests', way: 'up' }, null]); const rows = tableOf(house({ questdone: [D('1', 'ana', 10)] }), 'boss').people; expect(sorted(rows, two).at(-1)!.who).toBe('ana'); expect(sorted(rows, null)).toBe(rows) })
  it('keeps you in sight below the rows that fit', () => { const rows = tableOf(house({ questdone: [D('1', 'boss', 50), D('2', 'cy', 40), D('3', 'mia', 30), D('4', 'ana', 20), D('5', 'ben', 10)] }), 'ben').people, is = shape(rows, 'ben', 1); expect(is.stand.map((one) => one.who)).toEqual(['boss', 'cy', 'mia']); expect(is.list.map((one) => one.who)).toEqual(['ana']); expect([is.more, is.you?.who]).toEqual([1, 'ben']) })
  it('gives no name away where the house keeps them back, not even in who wrote it', () => {
    const box = house({ questdone: [D('1', 'ana', 10), D('2', 'ana', 5)] }, 'boss', { blur: true }), one = box.one('questdone', '1')!, seen = asSeen(box, 'ben', 'questdone', one); expect(seen.who.startsWith(VEIL)).toBe(true); expect(JSON.stringify(seen)).not.toContain('ana'); expect(asSeen(box, 'ben', 'questdone', box.one('questdone', '2')!).who).toBe(seen.who); expect(saidBy(box, 'ben', 'questdone', one, 'ana')).toBe(seen.who); expect(asSeen(box, 'mia', 'questdone', one).who).toBe('ana')
    const theirs = house({ questdone: box.all('questdone').map((each) => asSeen(box, 'ben', 'questdone', each)) }, 'ben', { blur: true }), row = tableOf(theirs, 'ben').people.find((each) => each.place)!; expect(row).toMatchObject({ points: 15, place: 1 }); expect(row.person).toBeUndefined()
  })
  it('says no money unless an owner said so for that team, and then only to them', () => { const box = house({}, 'boss', { sales: ['Desk'] }); expect(saysSales(house(), 'boss', 'Desk')).toBe(false); expect([saysSales(box, 'ana', 'Desk'), saysSales(box, 'cy', 'Desk'), saysSales(box, 'boss', 'Desk'), saysSales(box, 'cy', 'Studio')]).toEqual([true, false, true, false]); const wage = JSON.stringify(tableOf(house({ questdone: [D('1', 'ana', 10)] }), 'boss')); expect(wage).not.toMatch(/sales|pay|money/) })
  it('leaves the old board of finished work as it was', () => { const box = house({ questdone: [D('1', 'ana', 10)] }); expect(weekBoard(box).all).toBe(0); expect(eventsOf(box).some((one) => one.rule === 'quest')).toBe(true); expect(standingOf(box, 'ana').level.points).toBe(10) })
})

describe('a rhythm of one\'s own', () => {
  it('has a medal for coming back, and none for having been there every week', () => { const on = (days: string[]) => standingOf(house({ questdone: days.map((day, n) => D(`${n}`, 'ana', 5, { on: day, round: day, at: Date.parse(`${day}T10:00:00Z`) })) }), 'ana').badges.find((one) => one.id === 'back')!; expect(on(['2026-10-01', '2026-10-15', '2026-10-16'])).toMatchObject({ have: 1, at: '2026-10-15' }); expect(on(['2026-10-01', '2026-10-08', '2026-10-15'])).toMatchObject({ have: 0, at: null }); const box = house({ questdone: [D('1', 'ana', 5)] }, 'ana'); expect(newsFor(box).news).toEqual([]) })
  it('is not ended by days off, and a house can say the days itself', () => {
    const days = ['2026-10-05', '2026-10-06', '2026-10-07', '2026-10-19', '2026-10-20'], held = { questdone: days.map((on, n) => D(`${n}`, 'ana', 5, { on, round: on, at: Date.parse(`${on}T10:00:00Z`) })), leave: [{ id: 'l', who: 'ana', from: '2026-10-12', until: '2026-10-18', kind: 'holiday', state: 'yes', at: 1 }] } as Partial<Held>
    const is = rhythmOf(house(held), 'ana'); expect(is.weeks.map((one) => one.state)).toEqual(['kept', 'away', 'kept']); expect(is.run).toBe(2); expect(rhythmOf(house(held, 'boss', { days: 3 }), 'ana')).toMatchObject({ from: 'set', now: { goal: 3, state: 'open' } }); expect(standingOf(house(held), 'ana').badges.find((one) => one.id === 'weeks-2')).toMatchObject({ have: 2, at: '2026-10-20' })
  })
})

describe('small rewards', () => {
  const shelf = [{ id: 'music', name: 'Pick the music', icon: 'Heart', points: 30, left: 1 }], game = { shop: true, shelf }, held = { questdone: [D('1', 'ana', 40)] }
  it('are asked for with points, given by a lead, and what was not given comes back', () => {
    const box = house(held, 'ana', game); askTreat(box, shelf[0]!); const [one] = box.all('treat'); expect(as(house(held, 'ana', game), 'ana', null, one, 'treat')).toBe(true); expect(as(house(held, 'ana', game), 'ben', null, { ...one!, who: 'ben' }, 'treat')).not.toBe(true); expect([toSpend(box, 'ana'), leftOf(box, shelf[0]!)]).toEqual([10, 0])
    const lead = house({ ...held, treat: [one!] }, 'mia', game); expect(asksOf(lead, 'en').some((each) => each.id === one!.id)).toBe(true); giveTreat(lead, one!, false, 'On Friday it is mine'); expect(toSpend(lead, 'ana')).toBe(40); expect(as(lead, 'ana', one, { ...one!, answer: { by: 'ana', at: 1, yes: true } }, 'treat')).not.toBe(true); expect(standingOf(lead, 'ana').level.points).toBe(40)
  })
})

it('a reward that was given is theirs to use, once, and nobody else says when', () => {
  const given = { id: 't', who: 'ana', of: 'music', name: 'Music', points: 30, at: NOW - 90, answer: { by: 'mia', at: NOW - 50, yes: true } }, box = house({ treat: [given] }, 'ana'); takeTreat(box, given); const used = box.one('treat', 't')!; expect(used.used).toBe(NOW); expect(as(box, 'ana', given, used, 'treat')).toBe(true); expect(as(box, 'mia', given, used, 'treat')).not.toBe(true); expect(as(box, 'ana', used, { ...used, used: NOW - 1 }, 'treat')).not.toBe(true); expect(as(box, 'ana', given, { ...used, points: 1 }, 'treat')).not.toBe(true); expect(as(box, 'ana', { ...given, answer: { ...given.answer, yes: false } }, { ...used, answer: { ...given.answer, yes: false } }, 'treat')).not.toBe(true)
})

describe('one sentence', () => {
  const here = { teams: ['Office', 'Desk'], people: [PERSON('ana'), PERSON('ben')] }
  it('is read in both languages', () => {
    expect(read('everybody on nights: answer within 5 minutes, ten times, this week', here, 'en')).toMatchObject({ name: 'Answer 10 customers within 5 minutes', for: { part: 'night' }, per: 'week', once: true, need: 10, counts: { by: 'app', what: 'answer', within: 5 }, guessed: [] })
    expect(read('mọi người ca đêm: trả lời trong 5 phút, mười lần, tuần này', here, 'vi')).toMatchObject({ for: { part: 'night' }, per: 'week', once: true, need: 10, counts: { by: 'app', what: 'answer', within: 5 } })
    expect(read('Desk: pack 20 orders every day', here, 'en')).toMatchObject({ for: { team: 'Desk' }, per: 'day', once: false, need: 20, counts: { what: 'order' } }); expect(read('Ana: a picture of a clean shelf each week', here, 'en')).toMatchObject({ for: { who: ['ana'] }, per: 'week', counts: { by: 'eye' } })
  })
  it('says what it had to guess', () => { expect(read('smile more at the door', here, 'en')!.guessed).toEqual(['per', 'need', 'counts']); expect(read('hi', here, 'en')).toBeNull() })
  it('has sets that can be made whole, once', () => { for (const id of SETS) for (const lang of ['en', 'vi'] as const) { const box = house(); expect(makeSet(box, setOf(id, lang), {})).toBe(setOf(id, lang).length); expect(makeSet(box, setOf(id, lang), {})).toBe(0); for (const one of box.all('quest')) expect(as(house(), 'boss', null, one, 'quest'), one.name).toBe(true) } })
  it('ends with its round when it is for this week only', () => { const box = house(); expect(makeQuest(box, read('everybody: say thanks 3 times this week', here, 'en')!)).toMatchObject({ until: '2026-10-25', from: todayFor(box) }) })
  it('is made by an agent with a tool that is there already, and waits for a yes', () => {
    const box = house(), said = speak({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'automate', arguments: { name: 'Quest: everybody on nights: answer within 5 minutes, ten times, this week' } } }, box, 'dot') as unknown as { body: { result: { content: { text: string }[] } } }
    expect(JSON.stringify(said.body)).toMatch(/yes|waits|asked/i); expect(box.all('quest')).toHaveLength(0); expect(box.all('deed').length + box.all('job').length).toBeGreaterThan(0)
  })
})
it('counts what is done as done', () => { expect([isDone(D('1', 'a', 1)), isDone(D('1', 'a', 1, { state: 'shown' })), isDone(undefined)]).toEqual([true, false, false]) })
