// Letters to readers: who gets one, what the mail is made of, who may do what, and the whole way on a real server: signing up, saying yes, a letter that goes out in the
// mails a day leaves room for, a press that is counted once and never named, and leaving.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { write } from '../workspace/src/docs/write.ts'
import { addReaders, again, newLetter } from '../workspace/src/news/acts.ts'
import { newsHand } from '../workspace/src/news/hand.ts'
import type { Newsletter, Reader } from '../workspace/src/news/kinds.ts'
import { betterLine, freeSlug, halfOf, peopleIn, readersFor, standOf, wrongLetter } from '../workspace/src/news/letters.ts'
import { forReader, mailOf } from '../workspace/src/news/mail.ts'
import { mayWrite, sees } from '../workspace/src/server/sight.ts'
import { openNewsDoor } from '../workspace/src/news/door.ts'
import { openLetters } from '../workspace/src/news/round.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { serve } from '../workspace/src/server/server.ts'
import { extensionsHere } from '../workspace/src/server/extensions-found.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'

const AT = Date.UTC(2026, 11, 20), who = (id: string, name: string, more: Partial<Person> = {}): Person => ({ id, name, email: `${id}@hearth.test`, access: 'member', ...more }) as Person
const reader = (id: string, more: Partial<Reader> = {}): Reader => ({ id, email: `${id}@mail.test`, lang: 'en', how: 'web', yes: AT, by: '', at: AT, ...more })
const held = (more: Held = {}): Held => { const all = bare(), house = all.house![0]!; return { ...all, house: [{ ...house, lang: 'en', name: 'Hearth', zone: 'Europe/London', places: [...house.places, '+news'] }], person: [...all.person!, who('lea', 'Lea Stone'), who('gus', 'Gus Guest', { access: 'guest' }), who('bot', 'Helper', { agent: true, boss: 'lea' })], reader: [reader('ann'), reader('ben', { lang: 'vi' }), reader('new', { yes: undefined }), reader('off', { left: AT })], ...more } as Held }

it('knows who reads us, and that nobody else is written to', () => {
  const box = new Box(memorySource(), held())
  expect(readersFor(box, 'all', AT).map((one) => one.id)).toEqual(['ann', 'ben'])
  expect(readersFor(box, 'never', AT).map((one) => one.id)).toEqual(['ann', 'ben'])
  expect(readersFor(box, 'again', AT)).toEqual([])
})
it('finds the people in whatever was pasted, each once', () => {
  expect(peopleIn('Rowan Vale, rowan@example.com\nKim <KIM@example.com>\nrowan@example.com\nnobody here\na@b.test, c@d.test')).toEqual([{ email: 'rowan@example.com', name: 'Rowan Vale' }, { email: 'kim@example.com', name: 'Kim' }, { email: 'a@b.test' }, { email: 'c@d.test' }])
})
it('gives every letter an address of its own that is none of ours', () => {
  expect(freeSlug('Out', [])).toBe('out-1'); expect(freeSlug('What is new', [{ id: 'a', slug: 'what-is-new' }])).toBe('what-is-new-2')
})
it('says why a letter cannot go yet', () => {
  const box = new Box(memorySource(), held()), one = newLetter(box, 'Fresh in', 'en'); expect(wrongLetter(box, one)).toBe('gap')
  box.patch('doc', one.docs.en!, { body: write('Bread is back.') }); expect(wrongLetter(box, one)).toBeUndefined(); expect(standOf(one)).toBe('draft')
  box.patch('doc', one.docs.en!, { only: ['lea', 'me'] }); expect(wrongLetter(box, one)).toBe('only')
  const twin = again(box, one); expect(twin.slug).toBe('fresh-in-2'); expect(twin.docs.en).not.toBe(one.docs.en)
})
it('makes a mail every program draws: a link by itself is a button, and links go over our own address', () => {
  const house = held().house![0]!, links: string[] = [], made = mailOf({ house, lang: 'en', title: 'Fresh <in>', blocks: write('Bread is **back**.\n\n[See the bread](https://hearth.test/s/products/bread)\n\n- rye\n- oat, see [here](https://example.com/oat)') as never, at: 'https://hearth.test', id: 'nl', slug: 'fresh', links })
  expect(links).toEqual(['https://hearth.test/s/products/bread', 'https://example.com/oat'])
  const mine = forReader(made, { out: 'https://hearth.test/n/out/key', sign: 'S' })
  expect(mine.html).toContain('Fresh &lt;in&gt;'); expect(mine.html).toContain('<strong>back</strong>'); expect(mine.html).toMatch(/border-radius:12px[^>]*>See the bread</); expect(mine.html).toContain('https://hearth.test/n/go/nl/1?k=S'); expect(mine.html).toContain('https://hearth.test/n/out/key'); expect(mine.html).not.toContain('%%')
  expect(mine.words).toContain('See the bread'); expect(mine.words).toContain('- rye'); expect(mine.words).toContain('No more letters: https://hearth.test/n/out/key')
  expect(mailOf({ house, lang: 'en', title: 'T', blocks: write('[Go](https://example.com/a)') as never, at: 'https://hearth.test', id: 'nl', slug: 'fresh' }).html).toContain('href="https://example.com/a"')
})
it('splits readers in two halves that stay the same, and calls a winner only when it is one', () => {
  const halves = Array.from({ length: 1000 }, (_, n) => halfOf('nl', `reader-${n}`)), ones = halves.filter(Boolean).length; expect(ones).toBeGreaterThan(420); expect(ones).toBeLessThan(580); expect(halfOf('nl', 'reader-7')).toBe(halves[7])
  const one = { other: { en: 'b' }, out: { at: 1, many: 9, sent: 9 }, came: { people: [40, 12], links: [] } } as unknown as Newsletter
  expect(betterLine(one)).toBe(0); expect(betterLine({ ...one, came: { people: [22, 20], links: [] } })).toBeUndefined()
})
it('lets a person send and an agent only write; readers are no agent\'s to see', () => {
  const box = new Box(memorySource(), held()), one = newLetter(box, 'Fresh in', 'en', 'Bread is back.'), at = (me: string, now: Newsletter | null, was: Newsletter | null = one) => mayWrite(box as never, me, { of: 'newsletter', was, now }), by = (id: string) => ({ ...one, go: { at: AT, by: id } })
  expect(at('lea', by('lea'))).toBe(true); expect(at('lea', by('me'))).not.toBe(true); expect(at('bot', by('bot'))).toContain('Opening something to the world'); expect(at('gus', by('gus'))).not.toBe(true)
  expect(at('lea', { ...one, out: { at: 1, many: 1, sent: 1 } })).not.toBe(true)
  const gone = { ...one, go: { at: AT, by: 'lea' }, out: { at: AT, many: 2, sent: 1 } }; expect(at('lea', { ...gone, whom: 'never' }, gone)).not.toBe(true); expect(at('lea', null, gone)).not.toBe(true)
  const ann = box.one('reader', 'ann')!, off = box.one('reader', 'off')!, to = (me: string, was: Reader | null, now: Reader | null) => mayWrite(box as never, me, { of: 'reader', was, now })
  expect(sees(box as never, 'bot', 'reader', ann)).toBe(false); expect(sees(box as never, 'gus', 'reader', ann)).toBe(false); expect(sees(box as never, 'lea', 'reader', ann)).toBe(true)
  expect(to('lea', ann, { ...ann, left: AT })).toBe(true); expect(to('lea', off, { ...off, left: undefined })).not.toBe(true); expect(to('lea', off, null)).not.toBe(true); expect(to('lea', ann, { ...ann, email: 'x@y.test' })).not.toBe(true)
  expect(to('lea', null, reader('zoe', { how: 'web', by: 'lea' }))).not.toBe(true); expect(to('lea', null, reader('zoe', { how: 'hand', by: 'lea' }))).toBe(true)
  expect(newsHand(box, {})).not.toContain('ann@'); expect(newsHand(box, { title: 'Second', about: 'Rolls too.' })).toContain('ready for a person to send'); expect(() => newsHand(box, { title: 'Second', about: 'x', open: true })).toThrow(/person/)
})
it('adds by hand whoever is not there, and leaves alone whoever left', () => {
  const box = new Box(memorySource(), held()), said = addReaders(box, [{ email: 'zoe@mail.test', name: 'Zoe' }, { email: 'ann@mail.test' }, { email: 'off@mail.test' }], 'en')
  expect([said.added.length, said.had, said.left]).toEqual([1, 1, 1]); expect(box.all('reader')).toHaveLength(5)
})

const homes: string[] = [], open: (() => Promise<void>)[] = []
afterEach(async () => { for (const one of open.splice(0)) await one(); for (const one of homes.splice(0)) await rm(one, { recursive: true, force: true }) })
interface Mail { to: string[]; subject: string; text: string; html?: string; headers?: Record<string, string> }
/** The door, the round and the queue as the server puts them together, with a mail service that takes everything. */
async function house({ day = 200, more = {} as Held } = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'bos-news-')); homes.push(folder)
  const keep = sqliteKeep(folder), box = new Box(memorySource(), held(more)), mails: Mail[] = [], address = 'https://hearth.test', inTurn = <T,>(run: () => Promise<T>) => run()
  let now = Date.UTC(2026, 11, 21, 11)
  const way = (async (_url: unknown, init?: RequestInit) => { mails.push(JSON.parse(String(init?.body)) as Mail); return Response.json({ id: `m${mails.length}` }) }) as typeof fetch
  const round = openLetters({ box, keep, send: () => send, inTurn, address, soon: () => {} })
  const send: Awaited<ReturnType<typeof openSend>> = await openSend({ keep, box, vault: { get: async () => ({ key: 're_madeupkey1', from: 'hello@hearth.test' }), list: async () => [] }, address, fetch: way, wanted: round.wants, made: round.made })
  await send.setRules({ ...USUAL, on: { email: true }, day: { ...USUAL.day, email: day } }, now)
  const door = openNewsDoor({ box, keep, inTurn, body: async (request) => new Uint8Array(await request.arrayBuffer()), ours: (request) => request.headers.get('origin') === address, send, soon: () => {}, address })
  open.push(async () => { await door.stop(); await keep.close() })
  return { box, keep, mails, door, send, to: (at: string, agent = 'Mozilla/5.0 (Macintosh) Safari/605') => door.open(new Request(at.startsWith('http') ? at : address + at, { headers: { 'user-agent': agent } }), '192.0.2.9'), press: (at: string, form: Record<string, string> = {}, origin: string | undefined = address) => door.open(new Request(at.startsWith('http') ? at : address + at, { method: 'POST', body: new URLSearchParams(form), headers: { ...(origin ? { origin } : {}) } }), '192.0.2.9'),
    async pass(ms = 60_000) { now += ms; const n = await round.look(now); await send.look(() => now); return n }, get now() { return now } }
}
const inMail = (words: string, path: string) => new RegExp(`https://hearth\\.test(/n/(?:vi/)?${path}/[^\\s"]+)`).exec(words)![1]!

it('writes to nobody who has not pressed the button in the first mail', async () => {
  const { box, mails, to, press, pass, send } = await house(); vi.useFakeTimers({ now: Date.UTC(2026, 11, 21, 11), toFake: ['Date'] })
  expect(await (await to('/n/')).text()).toContain('<form method="post" action="/n/#get">'); expect((await press('/n/', { mail: 'zoe@mail.test' }, 'https://else.test')).status).toBe(403)
  expect(await (await press('/n/', { mail: 'zoe' })).text()).toContain('That is not a mail address.')
  expect(await (await press('/n/', { mail: 'Zoe@Mail.test', name: 'Zoe' })).text()).toContain('Zoe@Mail.test'); await press('/n/', { mail: 'zoe@mail.test' }); await send.look(Date.now)
  expect(mails.map((one) => [one.to[0], one.subject])).toEqual([['zoe@mail.test', 'Shall we send you our letters?']]); expect(mails[0]!.html).toContain('Yes, send them')
  const zoe = () => box.all('reader').find((one) => one.email === 'zoe@mail.test')!, link = inMail(mails[0]!.text, 'yes'); expect(zoe().yes).toBeUndefined()
  // A mail program that opens every link says nothing in anybody's name.
  expect(await (await to(link)).text()).toContain('Yes, send them'); expect(zoe().yes).toBeUndefined(); expect((await to(`${link}x`)).status).toBe(404)
  expect(await (await press(link)).text()).toContain('You are in'); expect(zoe().yes).toBeGreaterThan(0)
  // Whoever reads us already is told the same, and gets no second mail.
  await press('/n/', { mail: 'zoe@mail.test' }); await send.look(Date.now); expect(mails).toHaveLength(1); vi.useRealTimers()
  await press('/n/', { mail: 'machine@mail.test', website: 'x' }); expect(box.all('reader').some((one) => one.email.startsWith('machine'))).toBe(false); void pass
})
it('forgets after two weeks who never said yes', async () => {
  const { box, pass } = await house({ more: { reader: [reader('new', { yes: undefined, at: Date.UTC(2026, 11, 1) }), reader('ann')] } as Held }); await pass(); expect(box.all('reader').map((one) => one.id)).toEqual(['ann'])
})
it('sends a letter once to everybody who reads us, in their language, and counts a press without a name', async () => {
  const { box, mails, to, press, pass, door, keep } = await house(), one = newLetter(box, 'Fresh in', 'en', 'Bread is back.\n\n[See the bread](https://hearth.test/s/products/bread)\n\n[Our story](https://example.com/story)')
  box.patch('newsletter', one.id, { go: { at: 1, by: 'me' } }); await pass(); await pass(); await pass()
  expect(mails.map((mail) => mail.to[0]).sort()).toEqual(['ann@mail.test', 'ben@mail.test']); const ann = mails.find((mail) => mail.to[0] === 'ann@mail.test')!, ben = mails.find((mail) => mail.to[0] === 'ben@mail.test')!
  expect(box.one('newsletter', one.id)!.out).toMatchObject({ many: 2, sent: 2, done: expect.any(Number) as number }); expect(ann.subject).toBe('Fresh in'); expect(ann.headers!['List-Unsubscribe']).toMatch(/^<https:\/\/hearth\.test\/n\/out\//); expect(ben.headers!['List-Unsubscribe']).toContain('/n/vi/out/'); expect(ann.text).not.toContain('/o/no/')
  // It can be read on the web now, and a draft cannot.
  expect(await (await to('/n/fresh-in')).text()).toContain('Bread is back.'); const draft = newLetter(box, 'Later', 'en', 'Soon.'); expect((await to(`/n/${draft.slug}`)).status).toBe(404); expect(await (await to('/n/')).text()).toContain('Fresh in')
  const link = inMail(ann.text, 'go').replace(/\)$/, ''), went = await to(link); expect(went.status).toBe(302); expect(went.headers.get('location')).toBe('https://hearth.test/s/products/bread?utm_source=newsletter&utm_medium=email&utm_campaign=fresh-in')
  await to(link); await to(inMail(ben.text, 'go').replace(/\)$/, ''), 'Googlebot/2.1'); await to(link.replace(/k=.*/, 'k=0madeupmadeupmadeu')); await door.write()
  const { came } = box.one('newsletter', one.id)!; expect(came!.people[0] + came!.people[1]).toBe(1); expect(came!.links).toEqual([{ to: 'https://hearth.test/s/products/bread', n: 1 }]); expect(JSON.stringify([box.one('newsletter', one.id), await keep.secrets.get(`news/${one.id}/pressed`)])).not.toContain('ann')
  // The page changes nothing by being opened; the button of a mail program needs no page at all.
  const out = inMail(ann.headers!['List-Unsubscribe']!, 'out').replace(/>$/, ''); expect(await (await to(out)).text()).toContain('No more letters?'); expect(box.one('reader', 'ann')!.left).toBeUndefined()
  await press(out, { 'List-Unsubscribe': 'One-Click' }, ''); expect(box.one('reader', 'ann')!.left).toBeGreaterThan(0); expect(box.one('newsletter', one.id)!.came!.left).toBe(1)
  const next = newLetter(box, 'Next', 'en', 'More.'); box.patch('newsletter', next.id, { go: { at: 1, by: 'me' } }); await pass(); await pass(); expect(mails.filter((mail) => mail.to[0] === 'ann@mail.test')).toHaveLength(1)
  await press(out, { again: '1' }); expect(box.one('reader', 'ann')!.left).toBeUndefined()
})
it('leaves a fifth of a day\'s mails to everything else, goes on the next day, and stops when a person says so', async () => {
  const many = Array.from({ length: 30 }, (_, n) => reader(`r${String(n).padStart(2, '0')}`)), { box, mails, pass, send } = await house({ day: 10, more: { reader: many } as Held }), one = newLetter(box, 'Fresh in', 'en', 'Bread is back.')
  box.patch('newsletter', one.id, { go: { at: 1, by: 'me' } }); await pass(); await pass(); expect(mails).toHaveLength(8); expect(standOf(box.one('newsletter', one.id)!)).toBe('going'); expect((await send.room('email', Date.UTC(2026, 11, 21, 12))).left).toBe(2)
  await pass(24 * 3_600_000); await pass(); expect(mails).toHaveLength(16); expect(new Set(mails.map((mail) => mail.to[0])).size).toBe(16)
  box.patch('newsletter', one.id, { go: undefined }); await pass(24 * 3_600_000); await pass(); expect(mails).toHaveLength(16); expect(box.one('newsletter', one.id)!.out).toMatchObject({ sent: 16, done: expect.any(Number) as number })
})
it('mails one to try to whoever asks for it, and to nobody else', async () => {
  const { box, mails, pass } = await house(), one = newLetter(box, 'Fresh in', 'en', 'Bread is back. [More](https://example.com/more)'); box.patch('person', 'lea', { email: 'lea@hearth.test' })
  box.patch('newsletter', one.id, { try: { at: 5, by: 'lea' } }); await pass(); await pass(); expect(mails.map((mail) => mail.to[0])).toEqual(['lea@hearth.test']); expect(mails[0]!.html).toContain('href="https://example.com/more"'); expect(box.one('newsletter', one.id)!.try!.went).toBeGreaterThan(0); expect(box.one('newsletter', one.id)!.out).toBeUndefined()
})
it('shows no form while mail cannot leave, and nothing at all while the page is off', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'bos-news-')); homes.push(folder); const os = await serve({ extensions: extensionsHere(), keep: sqliteKeep(folder), first: () => held(), address: 'https://hearth.test' }); open.push(() => os.close())
  const page = await os.fetch(new Request('https://hearth.test/n/'), '192.0.2.9'); expect(page.status).toBe(200); expect(await page.text()).not.toContain('<form'); const { places } = os.box.one('house', 'house')!; os.box.patch('house', 'house', { places: places.filter((one) => one !== '+news') }); expect((await os.fetch(new Request('https://hearth.test/n/'), '192.0.2.9')).status).toBe(404)
})
