// Hiring: which job may stand on the web, who reads of the people that applied, the pages at "/jobs" through the real door, and that what somebody sent goes for good.
import { mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Doc, type Held, type Person } from '../workspace/src/base/model.ts'
import { write } from '../workspace/src/docs/write.ts'
import { addHopeful, hire, meet, newOpening, toStep } from '../workspace/src/hiring/acts.ts'
import { asksOf } from '../workspace/src/hiring/asks.ts'
import { jobsHand } from '../workspace/src/hiring/hand.ts'
import { beforeOf, freeSlug, goesOn, hiringNow, isOpen, letterFor, looksAfter, mayHire, openNow, paySays, starsOf, wrongOpening } from '../workspace/src/hiring/jobs.ts'
import type { Hopeful, Opening } from '../workspace/src/hiring/kinds.ts'
import { lettersOut, outOfTime } from '../workspace/src/hiring/round.ts'
import { asSeen, mayWrite, sees, turnsSight } from '../workspace/src/server/sight.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { extensionsHere } from '../workspace/src/server/extensions-found.ts'

const NOW = Date.now(), DAY = 86_400_000, TODAY = '2027-03-01'
const who = (id: string, name: string, more: Partial<Person> = {}): Person => ({ id, name, role: '', team: '', email: `${id}@test.local`, access: 'member', presence: 'away', ...more }) as Person
const doc = (id: string, title: string, text: string): Doc => ({ id, parent: null, order: 1, title, body: write(text), by: 'me', at: NOW, made: NOW })
const steps = [{ id: 'new', name: 'New' }, { id: 'talk', name: 'First talk' }, { id: 'offer', name: 'Offer' }]
const baker: Opening = { id: 'baker', title: 'Baker', slug: 'baker', on: true, work: 'full', where: 'Leeds', pay: { from: 210_000, to: 240_050, per: 'month' }, docs: { en: 'd-baker' }, asks: [{ id: 'when', words: 'When could you start?', as: 'line', must: true }, { id: 'nights', words: 'Can you work at night?', as: 'yes' }], steps, lead: 'lea', team: ['tim'], by: 'me', at: NOW }
const hopeful = (id: string, more: Partial<Hopeful> = {}): Hopeful => ({ id, opening: 'baker', name: 'Rowan Pell', email: 'rowan@pell.test', phone: '+44 20 7946 0143', step: 'new', by: '', at: NOW, ...more })
const HELD: Held = { doc: [doc('d-baker', 'Baker', 'You bake bread with us, from four in the morning.'), doc('d-gap', 'Driver', 'You drive [which van].')], opening: [baker, { ...baker, id: 'driver', title: 'Driver', slug: 'driver', on: false, docs: { en: 'd-gap' }, team: [] }], hopeful: [hopeful('h1')] }
const heldOf = (more: Held = {}): Held => { const all = bare(), house = all.house![0]!; return { ...all, house: [{ ...house, lang: 'en', currency: 'GBP', zone: 'Europe/London', name: 'Hearth', places: [...house.places, '+hiring'] }], person: [...all.person!, who('lea', 'Lea Stone'), who('tim', 'Tim Vale'), who('cam', 'Cam Reed'), who('bot', 'Helper', { agent: true, boss: 'me' })], ...HELD, ...more } }
const boxOf = (more: Held = {}, me?: string) => { const held = heldOf(more), box = new Box(memorySource(), held); if (me) Object.defineProperty(box, 'me', { value: me }); return box }

describe('a job', () => {
  it('stands on the web only when it is whole, somebody looks after it, and its last day is not over', () => {
    const box = boxOf(), one = box.one('opening', 'baker')!
    expect(wrongOpening(box, one, TODAY)).toBeUndefined(); expect(openNow(box, TODAY).map((each) => each.id)).toEqual(['baker'])
    expect(wrongOpening(box, { ...one, docs: { en: 'd-gap' } }, TODAY)).toBe('gap'); expect(wrongOpening(box, { ...one, docs: {} }, TODAY)).toBe('words')
    expect(wrongOpening(box, { ...one, until: '2027-02-28' }, TODAY)).toBe('day'); expect(isOpen(box, { ...one, until: TODAY }, TODAY)).toBe(true); expect(isOpen(box, { ...one, shut: 1 }, TODAY)).toBe(false)
    expect(wrongOpening(box, { ...one, lead: 'bot' }, TODAY)).toBe('lead'); expect(wrongOpening(box, { ...one, slug: 'map' }, TODAY)).toBe('slug'); expect(wrongOpening(box, { ...one, slug: 'driver' }, TODAY)).toBe('slug')
    expect(wrongOpening(box, { ...one, pay: { from: 300, to: 200, per: 'hour' } }, TODAY)).toBe('pay')
    expect(freeSlug('Baker', box.all('opening'))).toBe('baker-2'); expect(freeSlug('Thợ bánh', [])).toBe('tho-banh'); expect(freeSlug('Map', [])).toBe('map-2')
  })
  it('says what it pays, in the money of the house', () => {
    expect(paySays(baker.pay, 'GBP', 'en')).toBe('£2,100 to £2,400.50 a month'); expect(paySays({ from: 14_000_000, per: 'month' }, 'VND', 'vi')).toMatch(/^14\.000\.000.₫ một tháng$/); expect(paySays({ to: 1_500, per: 'hour' }, 'GBP', 'en')).toBe('up to £15 an hour'); expect(paySays({ from: 1_300, per: 'hour' }, 'USD', 'vi')).toMatch(/^13.\$ một giờ$/) /* "$", as on every other page, not "US$" */; expect(paySays({ per: 'hour' }, 'GBP', 'en')).toBe('')
  })
  it('begins shut, with gaps where only the house knows', () => {
    const box = boxOf(), one = newOpening(box, '  Shop assistant ', 'en')
    expect([one.title, one.on, one.slug]).toEqual(['Shop assistant', false, 'shop-assistant']); expect(wrongOpening(box, { ...one, on: true })).toBe('gap'); expect(box.one('doc', one.docs.en)!.parent).toBeTruthy()
  })
})

describe('somebody who applied', () => {
  it('goes step by step, and waits too long after five days without a word', () => {
    const box = boxOf({ hopeful: [hopeful('h1', { at: NOW - 6 * DAY }), hopeful('h2', { step: 'talk', at: NOW - 9 * DAY, past: [{ step: 'new', at: NOW - DAY, by: 'lea' }] }), hopeful('h3', { at: NOW - 30 * DAY, end: { is: 'yes', at: NOW - 10 * DAY, by: 'lea' } }), hopeful('h4', { at: NOW - 6 * DAY, letters: [{ id: 'l', is: 'got', head: 'a', words: 'b', by: 'lea', at: NOW - DAY }] })] })
    const { going, fresh, late, waits, days } = hiringNow(box.all('opening'), box.all('hopeful'), NOW); expect([going.length, fresh, late, waits, days]).toEqual([3, 2, 1, 2, 20])
    toStep(box, baker, box.one('hopeful', 'h1')!, 'talk'); expect(box.one('hopeful', 'h1')!.past).toMatchObject([{ step: 'new', by: box.me }])
  })
  it('is known again by mail or number, and what we think is one figure', () => {
    const old = hopeful('old', { email: undefined, phone: '020 7946 0143', at: 1 }), other = hopeful('x', { email: 'a@b.test', phone: '1' })
    expect(beforeOf([old, other, hopeful('h1')], hopeful('h1')).map((one) => one.id)).toEqual(['old']); expect(starsOf(hopeful('a', { marks: { lea: { stars: 5, at: 1 }, tim: { stars: 2, at: 1 } } }))).toBe(3.5); expect(starsOf(hopeful('a'))).toBeUndefined()
  })
  it('gets a letter with their name, the job and the hour, in the language they wrote in', () => {
    const house = { ...boxOf().one('house', 'house')! }, at = Date.UTC(2027, 2, 4, 10)
    expect(letterFor(house, baker, hopeful('a'), 'meet', 'Lea Stone', at).words).toContain('Hello Rowan,'); expect(letterFor(house, baker, hopeful('a'), 'meet', 'Lea Stone', at).words).toMatch(/on Thursday,? 4 March.*10:00/); expect(letterFor(house, baker, hopeful('a', { lang: 'vi', name: 'Lê Quang Huy' }), 'no', 'Lea', undefined).words).toContain('Chào Huy,')
  })
  it('starts: a person of the house with their first days, and the job says who it was', () => {
    const box = boxOf(), one = box.one('hopeful', 'h1')!, person = hire(box, baker, one, { first: '2027-04-01' })
    expect(box.one('person', person.id)).toMatchObject({ name: 'Rowan Pell', role: 'Baker', email: 'rowan@pell.test', phone: '+44 20 7946 0143', boss: 'lea' }); expect(box.one('stay', person.id)!.first).toBe('2027-04-01'); expect(box.one('hopeful', 'h1')).toMatchObject({ person: person.id, end: { is: 'yes' } })
    box.undo(); expect(box.one('person', person.id)).toBeUndefined(); expect(box.one('hopeful', 'h1')!.end).toBeUndefined()
  })
  it('is met in an hour nobody else can read, and what they sent stays half a year after a no', () => {
    const box = boxOf(), id = meet(box, baker, box.one('hopeful', 'h1')!, NOW + DAY, 30, ['tim']); expect(box.one('day', id)).toMatchObject({ private: true, people: ['lea', 'tim'], end: NOW + DAY + 30 * 60_000 })
    const no = hopeful('n', { end: { is: 'no', at: Date.UTC(2027, 0, 15), by: 'lea' } }); expect(goesOn(undefined, no)).toBe(Date.UTC(2027, 6, 15)); expect(goesOn({ hiring: { keep: 1 } }, { ...no, keep: true })).toBe(Date.UTC(2028, 1, 15)); expect(goesOn(undefined, { ...no, end: { ...no.end!, is: 'yes' } })).toBeUndefined()
    expect(outOfTime(boxOf({ hopeful: [hopeful('a'), hopeful('b', { end: { is: 'no', at: NOW - 200 * DAY, by: 'lea' } })] }))).toEqual(['b'])
  })
})

describe('who reads of them', () => {
  const at = (me: string, more: Held = {}) => { const box = boxOf(more, me); return { box, me: box.one('person', me)! } }
  it('is whoever looks after the job and the owners, never an agent and nobody else', () => {
    const { box } = at('lea'), one = box.one('hopeful', 'h1')!
    expect(['me', 'lea', 'tim', 'cam', 'bot'].map((id) => sees(box as never, id, 'hopeful', one))).toEqual([true, true, true, false, false]); expect(['cam', 'bot'].map((id) => looksAfter(box.one('person', id), baker))).toEqual([false, false])
    const shy = { ...baker, pay: { ...baker.pay!, hidden: true as const } }; expect(['me', 'tim', 'cam', 'bot'].map((id) => !!(asSeen(box as never, id, 'opening', shy) as Opening).pay)).toEqual([true, true, false, false])
    expect(['lea', 'cam'].map((id) => turnsSight(box as never, id, { of: 'opening', item: 'baker', was: { team: ['tim', 'cam'] }, now: { team: ['tim'] } }))).toEqual([false, true]); expect(turnsSight(box as never, 'cam', { of: 'opening', item: 'baker', was: { where: 'York' }, now: { where: 'Leeds' } })).toBe(false)
    expect(sees(box as never, 'cam', 'opening', baker)).toBe(true); expect(sees(box as never, 'cam', 'opening', { ...baker, on: false })).toBe(false)
  })
  it('lets nobody put words in their mouth, vote for another or give a yes in another name', () => {
    const { box } = at('lea'), was = box.one('hopeful', 'h1')!, may = (me: string, now: Partial<Hopeful>) => mayWrite(box as never, me, { of: 'hopeful', was, now: { ...was, ...now } })
    expect(may('lea', { step: 'talk', past: [{ step: 'new', at: 1, by: 'lea' }] })).toBe(true); expect(may('lea', { words: 'I am lazy' })).not.toBe(true); expect(may('lea', { marks: { tim: { stars: 1, at: 1 } } })).not.toBe(true); expect(may('lea', { marks: { lea: { stars: 4, at: 1 } } })).toBe(true)
    expect(may('lea', { end: { is: 'no', at: 1, by: 'tim' } })).not.toBe(true); expect(may('cam', { step: 'talk' })).not.toBe(true); expect(may('bot', { step: 'talk' })).not.toBe(true)
    expect(may('lea', { letters: [{ id: 'l', is: 'no', head: 'a', words: 'b', by: 'lea', at: 1, went: 5 }] })).not.toBe(true)
  })
  it('lets an agent write a job, and only a person put it on the web', () => {
    const { box } = at('bot'), said = jobsHand(box, { title: 'Porter', about: 'You carry things.', place: 'Leeds' }), one = box.all('opening').find((each) => each.title === 'Porter')!
    expect(said).toContain('waits for a person'); expect([one.on, one.lead, one.where]).toEqual([false, 'me', 'Leeds']); expect(() => jobsHand(box, { title: 'Porter', open: true })).toThrow(/said by a person/); expect(() => jobsHand(box, { title: 'Baker', about: 'New words' })).toThrow(/on the web/)
    expect(jobsHand(box, {})).not.toContain('Rowan'); const edit = (now: Opening) => mayWrite(box as never, 'bot', { of: 'opening', was: one, now })
    expect(edit({ ...one, on: true })).not.toBe(true); expect(edit({ ...one, team: ['cam'] })).not.toBe(true); expect(edit({ ...one, where: 'York' })).toBe(true)
  })
  it('asks whoever looks after it, and an owner when somebody else said yes', () => {
    expect(asksOf(at('lea').box, 'en')).toMatchObject([{ title: 'Somebody who applied as Baker waits for a word', href: '#/hiring/baker' }]); expect(asksOf(at('cam').box, 'en')).toEqual([]); expect(asksOf(at('bot').box, 'en')).toEqual([])
    expect(asksOf(at('me', { hopeful: [hopeful('h1', { end: { is: 'yes', at: 1, by: 'lea' } })] }).box, 'en')).toMatchObject([{ title: 'Let Rowan Pell in as Baker', line: 'Lea Stone said yes' }])
    expect(['me', 'lea', 'bot'].map((id) => { const { box, me } = at(id); return mayHire(box, me) })).toEqual([true, false, false])
  })
})

describe('letters', () => {
  it('leave once, only by mail that is joined, and say so when the address is wrong', async () => {
    const letter = { id: 'l1', is: 'no' as const, head: 'About it', words: 'No.', by: 'lea', at: NOW }, box = boxOf({ hopeful: [hopeful('h1', { letters: [letter, { ...letter, id: 'l2', hand: true }, { ...letter, id: 'l3', at: NOW - 9 * DAY }] }), hopeful('h2', { email: 'gone', letters: [{ ...letter, id: 'l4' }] })] }), sent: string[] = []
    const send = (on: boolean) => ({ rules: async () => ({ on: { email: on } }), add: async (one: { once: string; to: string }) => { if (one.to === 'gone') return { not: 'address' }; sent.push(one.once); return { id: 'x' } } }) as never, turn = <T,>(run: () => Promise<T>) => run()
    expect(await lettersOut(box, send(false), turn)).toBe(0); expect(await lettersOut(box, send(true), turn)).toBe(1); expect(await lettersOut(box, send(true), turn)).toBe(0)
    expect(sent).toEqual(['hiring.l1']); expect(box.one('hopeful', 'h1')!.letters!.map((one) => !!one.went)).toEqual([true, false, false]); expect(box.one('hopeful', 'h2')!.letters![0]!.not).toBe('address')
  })
})

describe('at the door', () => {
  let folder: string, os: Served, from = 0
  const AT = 'https://os.test', PDF = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52, 10])
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'bos-hiring-')); os = await serve({ extensions: extensionsHere(), keep: sqliteKeep(folder), first: () => heldOf({ hopeful: [] }) }); from += 1 })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const go = async (path: string, more: RequestInit = {}) => { const got = await os.fetch(new Request(AT + path, { redirect: 'manual', ...more, headers: { 'user-agent': 'Mozilla/5.0 Safari', ...more.headers as Record<string, string> } }), `10.1.${from}.1`); return { status: got.status, to: got.headers.get('location'), rules: got.headers.get('content-security-policy') ?? '', text: await got.text() } }
  const GOOD = { name: 'Rowan Pell', mail: 'rowan@pell.test', phone: '020 7946 0143', words: 'I bake at home.', 'a-when': 'In May', 'a-nights': 'yes', keep: 'yes', from: 'Instagram' }
  const send = (fields: Record<string, string>, files: File[] = [], path = '/jobs/baker', headers: Record<string, string> = { origin: AT, 'sec-fetch-site': 'same-origin' }) => { const form = new FormData(); for (const [name, value] of Object.entries(fields)) form.append(name, value); for (const file of files) form.append('files', file); return go(path, { method: 'POST', headers, body: form }) }

  it('shows what is open, without a script, and says it to search engines', async () => {
    const list = await go('/jobs'), one = await go('/jobs/baker'); expect([list.status, one.status]).toEqual([200, 200]); expect(list.text).toContain('Baker'); expect(list.text).toContain('Full time · Leeds · £2,100 to £2,400.50 a month'); expect(list.text).not.toContain('Driver'); expect(one.rules).toContain("default-src 'none'")
    const said = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(one.text)![1]!) as Record<string, unknown>; expect(said).toMatchObject({ '@type': 'JobPosting', title: 'Baker', employmentType: 'FULL_TIME', baseSalary: { currency: 'GBP', value: { minValue: 2100, maxValue: 2400.5, unitText: 'MONTH' } } })
    expect((await go('/jobs/driver')).status).toBe(404); expect((await go('/jobs/none')).text).toContain('What is open'); expect((await go('/jobs/map')).text).toContain('/jobs/baker</loc>'); expect((await go('/jobs/en/baker')).to).toBe('/jobs/baker'); expect((await go('/jobs/vi/baker')).text).toContain('Ứng tuyển')
  })
  it('takes an application with its papers, tells whoever looks after it, and nobody else reads it', async () => {
    expect((await send(GOOD, [new File([PDF], 'cv.pdf', { type: 'application/pdf' })])).text).toContain('We have it, thank you')
    const [one] = os.box.all('hopeful'); expect(one).toMatchObject({ opening: 'baker', name: 'Rowan Pell', email: 'rowan@pell.test', step: 'new', keep: true, came: 'Instagram', lang: 'en', by: '', answers: { when: 'In May', nights: 'yes' } }); expect(one!.letters).toBeUndefined()
    const file = os.box.one('file', one!.files![0])!; expect(file).toMatchObject({ name: 'cv.pdf', of: `hopeful/${one!.id}` }); expect(['me', 'lea', 'cam', 'bot'].map((id) => sees(os.box as never, id, 'file', file))).toEqual([true, true, false, false]); expect(os.box.all('notice').filter((each) => each.on?.id === one!.id).map((each) => each.to).sort()).toEqual(['lea', 'tim'])
    // Sent again within the hour, it puts the first one right.
    await send({ ...GOOD, words: 'I bake at home, and at my aunt\'s.' }); expect(os.box.all('hopeful')).toHaveLength(1); expect(os.box.all('hopeful')[0]!.words).toContain('aunt')
  })
  it('says what is missing and keeps what was typed', async () => {
    const none = await send({ ...GOOD, 'a-when': '' }); expect(none.text).toContain('Please answer this: When could you start?'); expect(none.text).toContain('value="Rowan Pell"'); expect((await send({ ...GOOD, mail: 'nowhere' })).text).toContain('We need a mail address that works')
    expect((await send(GOOD, [new File(['MZ'], 'run.exe', { type: 'application/x-msdownload' })])).text).toContain('is a kind we cannot open'); expect((await send({ ...GOOD, website: 'spam' })).text).toContain('We have it'); expect(os.box.all('hopeful')).toEqual([])
    expect((await send(GOOD, [], '/jobs/baker', { origin: 'https://else.test', 'sec-fetch-site': 'cross-site' })).status).toBe(403); expect((await send(GOOD, [], '/jobs/driver')).status).toBe(404)
  })
  it('takes six from one house in an hour', async () => {
    for (let n = 0; n < 6; n += 1) await send({ ...GOOD, mail: `p${n}@pell.test` }); expect((await send({ ...GOOD, mail: 'p7@pell.test' })).text).toContain('Try again in an hour'); expect(os.box.all('hopeful')).toHaveLength(6)
  })
  it('is gone for good when it is deleted: the papers, and every line of the log', async () => {
    await send(GOOD, [new File([PDF], 'cv-rowan.pdf', { type: 'application/pdf' })]); const one = os.box.all('hopeful')[0]!, file = one.files![0]!, was = { ...one }
    await os.write('lea', [{ id: newId(), of: 'hopeful', item: one.id, by: 'lea', at: Date.now(), was, now: { ...was, marks: { lea: { stars: 2, words: 'Rowan talks a lot', at: 1 } } } }]); await os.write('lea', [{ id: newId(), of: 'hopeful', item: one.id, by: 'lea', at: Date.now(), was: os.box.one('hopeful', one.id)!, now: null }])
    expect(os.box.all('hopeful')).toEqual([]); expect(os.box.one('file', file)).toBeUndefined(); expect(os.box.all('notice').some((each) => each.on?.id === one.id)).toBe(false)
    await os.close(); const db = new DatabaseSync(join(folder, 'business.db')), told = JSON.stringify(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().flatMap((table) => { const { name } = table as { name: string }; return db.prepare(`SELECT * FROM "${name}"`).all().map((row) => JSON.stringify(row, (_, value) => (typeof value === 'bigint' ? Number(value) : value))) })); db.close()
    expect(told).not.toContain('Rowan'); expect(told).not.toContain('rowan@pell.test'); expect(told).not.toContain('900143'); os = await serve({ extensions: extensionsHere(), keep: sqliteKeep(folder), first: () => ({}) }); expect(os.box.all('opening')).toHaveLength(2)
  })
  it('is nowhere while the page is turned off', async () => { await os.write('me', [{ id: newId(), of: 'house', item: 'house', by: 'me', at: Date.now(), was: os.box.one('house', 'house')!, now: { ...os.box.one('house', 'house')!, places: os.box.one('house', 'house')!.places.filter((one) => one !== '+hiring') } }]); expect((await go('/jobs/')).status).toBe(404); expect((await send(GOOD)).status).toBe(404) })
  it('adds somebody we heard of ourselves', () => { const box = boxOf(); expect(addHopeful(box, baker, { name: ' Bea ', phone: ' 1 ', email: '' })).toMatchObject({ name: 'Bea', phone: '1', step: 'new', by: box.me }) })
  it('refuses invalid title, steps, or pay edits even on a live opening', async () => {
    const live = os.box.one('opening', 'baker')!
    for (const bad of [
      { ...live, title: '' },
      { ...live, steps: [] },
      { ...live, pay: { per: 'month' as const, from: 5000, to: 1000 } },
    ]) {
      await expect(os.write('me', [{ id: newId(), of: 'opening', item: live.id, by: 'me', at: Date.now(), was: live, now: bad }])).rejects.toThrow()
    }
  })
})
