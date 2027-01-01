// @vitest-environment jsdom
// Reminders, where such a thing goes wrong: the stylist is told to come instead of the client, somebody hears it twice, or after they have
// called off, or of the hour it stood at before; or a message goes to whoever has that number in another country.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { asksOf } from '../workspace/src/asks.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Act, Held, Row, Rule, Saying, Table, Thread } from '../workspace/src/base/model.ts'
import { calledBy } from '../workspace/src/inbox/threads.ts'
import { sureOf } from '../workspace/src/base/phones.ts'
import { blanksFor, factsFor, notTold, reachOf, saidWhen, standOf, tellByHand, USUAL, waysTo, wordsOn } from '../workspace/src/remind/remind.ts'
import { begin } from '../workspace/src/ready/open.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { due, run } from '../workspace/src/rules/run.ts'
import { readyRules } from '../workspace/src/rules/ready.ts'
import { setValue } from '../workspace/src/fields/values.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR, now = () => Date.now()
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const table = (id: string, name: string, fields: unknown[], order = 1): Table => ({ id, name, one: name.replace(/s$/, ''), icon: 'Table2', order, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, ...fields] }) as Table
const STATE = { id: 'state', name: 'State', type: 'choice', options: [{ id: 'booked', label: 'Booked', tone: 'info' }, { id: 'urgent', label: 'Urgent', tone: 'crit' }, { id: 'off', label: 'Cancelled', tone: 'crit' }, { id: 'done', label: 'Done', tone: 'ok' }] }
const TABLES = [
  table('visits', 'Visits', [{ id: 'by', name: 'Seen by', type: 'link', to: 'team' }, { id: 'pet', name: 'Pet', type: 'link', to: 'pets' }, { id: 'day', name: 'Day', type: 'date', hour: true }, STATE]),
  table('pets', 'Pets', [{ id: 'owner', name: 'Owner', type: 'link', to: 'owners' }], 2), table('owners', 'Owners', [{ id: 'phone', name: 'Phone', type: 'phone' }, { id: 'mail', name: 'Email', type: 'email' }], 3), table('team', 'Team', [{ id: 'phone', name: 'Phone', type: 'phone' }], 4),
]
const row = (id: string, of: string, values: Row['values'], made = now() - 5 * DAY): Row => ({ id, table: of, order: 1, values: { name: id, ...values }, by: 'me', at: made, made })
const PEOPLE = [row('Ada Cole', 'owners', { phone: '+44 20 7946 0101' }), row('Bo Lind', 'owners', { phone: '020 7946 0102' }), row('Cy Marsh', 'owners', { mail: 'cy@post.example' }), row('Di Wolf', 'owners', {}), row('Dr Finch', 'team', { phone: '+44 20 7946 0199' }),
  row('Fluff', 'pets', { owner: ['Ada Cole'] }), row('Rex', 'pets', { owner: ['Ada Cole'] }), row('Milo', 'pets', { owner: ['Bo Lind'] }), row('Otto', 'pets', { owner: ['Cy Marsh'] }), row('Pip', 'pets', { owner: ['Di Wolf'] }), row('Stray', 'pets', {})]
const visit = (id: string, pet: string, day: string, more: Row['values'] = {}, made?: number) => row(id, 'visits', { pet: [pet], by: ['Dr Finch'], day, state: 'booked', ...more }, made)
const write: Act = { id: 'w', do: 'write', words: USUAL.en }
const rule = (part: Partial<Rule> = {}): Rule => ({ id: 'r', on: true, when: { is: 'day', table: 'visits', field: 'day', days: -1 }, tests: [], then: [write], by: 'me', at: 0, since: now() - 10 * DAY, ...part })
const open = (visits: Row[], held: Held = {}, rules = [rule()]) => { const base = bare({ name: 'Paw & Tail', currency: 'GBP' }); return new Box(memorySource(), { ...base, table: TABLES, row: [...PEOPLE, ...visits], rule: rules, ...held }) }
const talk = (part: Partial<Thread> = {}): Thread => ({ id: 't', wire: 'whatsapp', who: { name: 'Ada', phone: '442079460101' }, state: 'done', read: {}, at: 1, made: 1, ...part })
const all = (box: Box) => { for (const fire of due(box)) run(box, fire) }
const out = (box: Box) => box.all('turn').filter((one) => one.way === 'out').map((one) => one.words)
const VISITS = TABLES[0]!, WHEN = VISITS.fields.find((one) => one.id === 'day')!
const on = (box: Box, day = '2027-03-04') => wordsOn(box, VISITS, WHEN, day).map((one) => `${one.who?.name ?? '-'}: ${one.rows.map((each) => each.id).join(' ')} ${one.stand}`)

describe('whom a row is for', () => {
  it('is found at the end of the chain, and is never one of us', () => {
    const box = open([visit('check', 'Fluff', '2027-03-04T14:30')])
    expect(waysTo(box, VISITS).map((one) => one.path.join('/'))).toEqual(['pet/owner'])
    expect(reachOf(box, box.one('row', 'check')!, waysTo(box, VISITS))).toMatchObject([{ id: 'Ada Cole', called: 'Ada', number: '442079460101' }])
  })
  it('is known in every ready business that has a diary', async () => {
    const want: Record<string, string> = { vet: 'Visits > Owners', salon: 'Visits > Clients', restaurant: 'Bookings > Guests', gym: 'Training > Members', cleaning: 'Visits > Clients' }
    for (const [id, said] of Object.entries(want)) {
      const box = new Box(memorySource(), { ...bare({ name: 'Test' }) }); await begin(box, id, {})
      const [name, to] = said.split(' > '), from = box.all('table').find((one) => one.name === name)!; expect(`${from.name} > ${waysTo(box, from)[0]?.table.name}`).toBe(said)
    }
  })
  it('everybody of a class is, each once', () => {
    const many = open([row('class', 'visits', { pet: ['Fluff', 'Rex', 'Milo'], day: '2027-03-04T09:00' })]); expect(on(many)).toEqual(['Ada Cole: class no', 'Bo Lind: class no'])
  })
  it('a number that may be somebody else’s abroad is not written to', () => {
    const euro = new Box(memorySource(), bare({ name: 'A', currency: 'EUR' })), pound = open([]), dong = new Box(memorySource(), bare({ name: 'A', currency: 'VND' })), dollar = new Box(memorySource(), bare({ name: 'A', currency: 'USD' }))
    expect(sureOf(euro, '020 912 0167')).toBeUndefined(); expect(sureOf(euro, '+353 20 912 0167')).toBe('353209120167'); expect(sureOf(euro, '00353 20 912 0167')).toBe('353209120167')
    expect(sureOf(pound, '020 7946 0102')).toBe('442079460102'); expect(sureOf(dong, '090 555 0178')).toBe('84905550178'); expect(sureOf(dollar, '(415) 555-0132')).toBe('14155550132'); expect(sureOf(pound, '12')).toBeUndefined()
  })
  it('is spoken to as they are written down', () => {
    expect(['Ada Cole', 'Mrs Jane Hale', 'Dr. Finch', 'Anna & Tom Reed', 'Nguyễn Văn Nam', 'The Corner Deli', 'Cher', 'Inês Carvalho', 'Zoë Brontë', 'Lê Minh', 'Kevin Nguyen'].map((name) => calledBy(name))).toEqual(['Ada', 'Mrs Hale', 'Dr. Finch', 'Anna & Tom Reed', 'Nam', 'The Corner Deli', 'Cher', 'Inês', 'Zoë', 'Minh', 'Kevin'])
  })
})

describe('what it says', () => {
  it('the day as people say it, and every hour they come', () => {
    expect([['2027-03-04T14:30'], ['2027-03-03T09:00'], ['2027-03-07T10:00', '2027-03-07T14:30'], ['2027-03-04']].map((one) => saidWhen('en', one))).toEqual(['tomorrow at 14:30', 'today at 09:00', 'on Sunday 7 March at 10:00 and 14:30', 'tomorrow'])
    expect(saidWhen('vi', ['2027-03-04T14:30', '2027-03-04T09:00'])).toBe('ngày mai lúc 14:30 và 09:00')
  })
  it('a message WhatsApp agreed to is filled in by the names of its blanks, else in order', () => {
    expect(blanksFor({ words: 'Hi {{1}}, see you {{2}}. {{3}}' })).toEqual(['{Who}', '{When}', '{House}']); expect(blanksFor({ words: '{{shop_name}}: {{customer}}, your visit is {{date}}' })).toEqual(['{House}', '{Who}', '{When}'])
    expect(factsFor(open([]), 'en', { called: 'Ada' }, ['2027-03-04T14:30'])).toEqual({ who: 'Ada', house: 'Paw & Tail', when: 'tomorrow at 14:30' })
  })
})

describe('by itself', () => {
  const free = { thread: [talk({ heard: Date.parse('2027-03-03T08:00:00') })] }
  it('goes to whoever wrote lately, once, with all they come for that day', () => {
    const box = open([visit('check', 'Fluff', '2027-03-04T14:30'), visit('teeth', 'Rex', '2027-03-04T10:00')], free)
    all(box); all(box); expect(out(box)).toEqual(['Hello Ada, this is Paw & Tail. We see you tomorrow at 10:00 and 14:30. Can’t make it? Just answer here.'])
    expect(on(box)).toEqual(['Ada Cole: teeth check sending']); expect(asksOf(box, 'en').filter((one) => one.title.startsWith('Remind'))).toEqual([])
  })
  it('moved to another hour they hear it again; an answer that did not arrive counts as nothing', () => {
    const box = open([visit('check', 'Fluff', '2027-03-04T14:30')], free); all(box)
    setValue(box, box.one('row', 'check')!, 'day', '2027-03-04T16:00'); expect(on(box)).toEqual(['Ada Cole: check moved']); all(box); expect(out(box)).toHaveLength(2); expect(out(box)[1]).toContain('16:00')
    box.patch('turn', box.all('turn').at(-1)!.id, { state: 'failed' }); expect(on(box)).toEqual(['Ada Cole: check failed'])
  })
  it('stays silent for what is called off, begun, done, booked just now, or in the evening; urgent is not called off', () => {
    const say = (one: Row, at = '2027-03-03T10:00:00') => { vi.setSystemTime(new Date(at)); const box = open([one], { thread: [talk({ heard: Date.parse(at) - HOUR })] }); all(box); return out(box).length }
    expect(say(visit('a', 'Fluff', '2027-03-04T14:30', { state: 'off' }))).toBe(0); expect(say(visit('a', 'Fluff', '2027-03-04T14:30', { state: 'done' }))).toBe(0); expect(say(visit('a', 'Fluff', '2027-03-04T14:30', { state: 'urgent' }))).toBe(1)
    expect(say(visit('a', 'Fluff', '2027-03-04T14:30', {}, Date.parse('2027-03-03T09:00:00')))).toBe(0)
    expect(say(visit('a', 'Fluff', '2027-03-04T14:30'), '2027-03-03T21:00:00')).toBe(0); expect(say(visit('a', 'Fluff', '2027-03-04T14:30'), '2027-03-03T07:00:00')).toBe(0)
    // Nobody looked on the day before: in the morning it is still worth something, after they came it is not.
    expect(say(visit('a', 'Fluff', '2027-03-04T14:30'), '2027-03-04T09:00:00')).toBe(1); expect(say(visit('a', 'Fluff', '2027-03-04T14:30'), '2027-03-04T15:00:00')).toBe(0)
  })
  it('whoever asked not to be written to is not, and nobody is asked to do it by hand', () => {
    const box = open([visit('check', 'Fluff', '2027-03-04T14:30')], { thread: [talk({ stop: 5 })] }); all(box); expect(out(box)).toEqual([]); expect(asksOf(box, 'en').filter((one) => one.title.startsWith('Remind'))).toEqual([])
  })
  it('a week before and a day before are two messages, a rule for the day after is another', () => {
    const box = open([visit('check', 'Fluff', '2027-03-10T14:30')], free, [rule({ id: 'week', when: { is: 'day', table: 'visits', field: 'day', days: -7 } }), rule(), rule({ id: 'after', when: { is: 'day', table: 'visits', field: 'day', days: 1 }, then: [{ ...write, words: 'How was it, {Who}?' }] })])
    all(box); expect(out(box)).toHaveLength(1)
    for (const at of ['2027-03-09T10:00:00', '2027-03-11T10:00:00']) { vi.setSystemTime(new Date(at)); box.patch('thread', 't', { heard: now() - HOUR }); all(box) }
    expect(out(box).map((one) => one.slice(0, 11))).toEqual(['Hello Ada, ', 'Hello Ada, ', 'How was it,'])
  })
  it('outside the 24 hours only a message WhatsApp agreed to goes, and a talk is begun for it once', () => {
    const saying: Saying = { id: 's', name: 'visit_reminder', words: 'Hi {{1}}, see you {{2}}. {{3}}', by: 'me', at: 1, ready: { lang: 'en', state: 'yes' } }, ready = rule({ then: [{ ...write, ready: { id: 's', blanks: ['{Who}', '{When}', '{House}'] } } as Act] })
    const box = open([visit('check', 'Milo', '2027-03-04T14:30')], { saying: [saying] }, [ready]); all(box); all(box)
    expect(box.all('turn')).toMatchObject([{ words: 'Hi Bo, see you tomorrow at 14:30. Paw & Tail', ready: { id: 's', blanks: ['Bo', 'tomorrow at 14:30', 'Paw & Tail'] }, via: 'r' }]); expect(box.all('thread')).toMatchObject([{ row: 'Bo Lind', who: { phone: '442079460102' } }])
    // An English message for a Vietnamese house, with its own "on" before the day.
    const away = open([visit('check', 'Milo', '2027-03-04T14:30')], { saying: [{ ...saying, words: 'Hi {{1}}, see you on {{2}}. {{3}}' }] }, [ready]); away.patch('house', 'house', { lang: 'vi' }); all(away); expect(out(away)).toEqual(['Hi Bo, see you on Thursday 4 March at 14:30. Paw & Tail'])
    const no = open([visit('check', 'Milo', '2027-03-04T14:30')], { saying: [{ ...saying, ready: { lang: 'en', state: 'asked' } }] }, [ready]); all(no); expect(no.all('turn')).toEqual([])
  })
})

describe('by hand', () => {
  it('what may not go by itself is one thing to do for whoever made the rule, until they did it', () => {
    const box = open([visit('check', 'Fluff', '2027-03-04T14:30'), visit('ears', 'Milo', '2027-03-04T15:00'), visit('jab', 'Otto', '2027-03-04T16:00'), visit('cut', 'Pip', '2027-03-04T17:00'), visit('found', 'Stray', '2027-03-04T18:00')]); all(box)
    const left = () => asksOf(box, 'en').filter((one) => one.title.startsWith('Remind')); expect(left()).toMatchObject([{ title: 'Remind 3 customers for tomorrow', href: '#/tables/visits/remind/2027-03-04' }])
    expect(on(box)).toEqual(['Ada Cole: check no', 'Bo Lind: ears no', 'Cy Marsh: jab no', 'Di Wolf: cut no', '-: found no'])
    const words = wordsOn(box, VISITS, WHEN, '2027-03-04'); vi.setSystemTime(now() + 60_000); tellByHand(box, words[0]!); tellByHand(box, words[1]!); expect(left()).toMatchObject([{ title: 'Remind Cy Marsh for tomorrow' }])
    expect(standOf(box, box.one('row', 'check')!, 'Ada Cole', '2027-03-04T14:30')).toBe('hand'); notTold(box, words[0]!); expect(left()).toMatchObject([{ title: 'Remind 2 customers for tomorrow' }])
    vi.setSystemTime(new Date('2027-03-04T23:30:00')); expect(left()).toEqual([])
  })
  it('a rule that is no reminder leaves one customer to write to, with its own page', () => {
    const box = open([visit('check', 'Milo', '2027-03-09T14:30')], {}, [rule({ when: { is: 'becomes', table: 'visits', field: 'state', value: 'done' }, then: [{ ...write, words: '{Name} is ready, {Who}.' }] })])
    run(box, { rule: box.one('rule', 'r')!, id: 'r.check.1', on: { of: 'row', id: 'check' }, row: box.one('row', 'check')!, facts: {} }); expect(asksOf(box, 'en').filter((one) => one.title.startsWith('Write'))).toMatchObject([{ title: 'Write to Bo Lind', line: 'check', href: '#/tables/visits/remind/check/r' }]); expect(box.one('ran', 'r.check.1')!.did[0]!.words).toBe('check is ready, Bo.')
  })
  it('is offered as a ready rule, and an agent can set it up', () => {
    const box = open([visit('check', 'Fluff', '2027-03-04T14:30')], {}, []); box.put('person', { id: 'scout', name: 'Scout', role: '', team: '', email: '', access: 'member', agent: { by: 'me' } } as never); expect(readyRules(box, 'en', '2027-03-03').find((one) => one.id === 'remind')).toMatchObject({ name: 'Visits: a reminder the day before', rule: { when: { days: -1, field: 'day' } } })
    const ask = (then: unknown, when: unknown = { is: 'day', table: 'Visits', field: 'Day', days: -1 }) => act(box, 'scout', 'automate', { name: 'Remind', when, then }).text
    expect(ask([{ do: 'write', words: 'Hello {Who}, see you {When}.' }])).toContain('Hello Ada, see you tomorrow at 14:30.'); expect(box.all('deed')).toMatchObject([{ state: 'asks', changes: [{ now: { then: [{ do: 'write', words: 'Hello {Who}, see you {When}.' }] } }] }]); expect(box.all('rule')).toEqual([])
    box.patch('person', 'scout', { may: { setup: 'alone' } }); ask([{ do: 'write', words: 'Hello {Who}.' }]); expect(box.all('rule')).toEqual([]); box.patch('person', 'scout', { may: { setup: 'alone', customers: 'alone' } }); ask([{ do: 'write', words: 'Hello {Who}.' }]); expect(box.all('rule')).toHaveLength(1)
    expect(ask([{ do: 'give' }])).toContain('starts when a customer writes')
  })
})
