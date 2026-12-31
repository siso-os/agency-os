// The logins a team shares, through the doors of the server: first whoever should not get a password, then what happens to it, who looked, and who should
// hear that it changed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Held, Login, Person } from '../workspace/src/base/model.ts'
import { leaked } from '../workspace/src/logins/leak.ts'
import { heldBy, inOrder, keeps, mayUse, needsNew, noted, siteOf, strangers, tellLeft } from '../workspace/src/logins/logins.ts'
import { Browser, KEY, WORD, came, edit, named, open, shutAll, stop, type Os } from './workspace-ways-kit.ts'

beforeEach(() => { setLocale('en') })
afterEach(shutAll)
const LOGIN = (part: Partial<Login> = {}): Login => ({ id: 'mill', name: 'Mill shop', kind: 'supplier', url: 'https://mill.example', user: 'orders@team.test', who: ['bob'], by: 'ann', at: 1, ...part })
const SECRET = 'grain-and-water-77'
const put = (one: Browser, word = SECRET, id = 'mill') => one.say<{ why?: string; none?: boolean }>('POST', `/api/logins/${id}`, { word })
const look = (one: Browser, how = 'saw', id = 'mill') => one.say<{ word?: string; why?: string; none?: boolean }>('POST', `/api/logins/${id}`, { how })
const all = async (one: Browser) => (await one.say<{ held: Held }>('GET', '/api/all')).held
async function shop(part?: Partial<Login>) { const os = await open(), ann = await named(os, 'ann'); expect((await ann.put(edit('login', null, LOGIN(part)))).status).toBe(200); expect((await ann.say('POST', '/api/sure', { word: WORD })).status).toBe(200); expect((await put(ann)).status).toBe(200); return { os, ann } }
const login = (os: Os) => os.box.one('login', 'mill')!

describe('a password the team shares', () => {
  it('is not there for whoever it is not shared with, and says the same as one that never was', async () => {
    const { os } = await shop()
    for (const who of ['cy', 'gus']) { const one = await named(os, who); await one.say('POST', '/api/sure', { word: WORD }); const no = await look(one), never = await look(one, 'saw', 'never'); expect(no.status).toBe(never.status); expect(no.why).toBe(never.why); expect((await all(one)).login ?? []).toEqual([]); expect((await put(one)).status).toBe(no.status) }
    expect((await look(new Browser(os))).status).toBe(401)
    expect(login(os).trail!.map((one) => one.did)).toEqual(['set'])
  })
  it('allows a second-checked colleague to look only after an explicit owner opt-in', async () => {
    const { os, ann } = await shop({ allowReveal: true }), bob = await named(os, 'bob'); await bob.say('POST', '/api/sure', { word: WORD })
    expect((await look(bob)).word).toBe(SECRET); expect((await look(bob, 'copied')).word).toBe(SECRET)
    expect(login(os).trail!.map(({ did, by }) => `${by} ${did}`)).toEqual(['ann set', 'bob saw', 'bob copied'])
    // Whoever keeps it reads who looked. The others find their own lines.
    expect((await all(ann)).login![0]!.trail).toHaveLength(3); expect((await all(bob)).login![0]!.trail!.map((one) => one.by)).toEqual(['bob', 'bob'])
  })
  it('does not reveal, copy or replace a password through the old door for a named colleague', async () => {
    const { os, ann } = await shop(), bob = await named(os, 'bob')
    await bob.say('POST', '/api/sure', { word: WORD })
    for (const result of [await look(bob), await look(bob, 'copied'), await put(bob)]) expect(result.status).toBe(404)
    const was = login(os)
    expect((await bob.put(edit('login', was, { ...was, allowReveal: true }))).status).toBe(403)
    expect((await ann.put(edit('login', was, { ...was, allowReveal: true }))).status).toBe(200)
    expect((await look(bob)).word).toBe(SECRET)
    expect((await put(bob)).status).toBe(404)
    expect((await ann.put(edit('login', login(os), { ...login(os), allowReveal: false }))).status).toBe(200)
    expect((await look(bob)).status).toBe(404)
  })
  it('is in no list, no step and no line of the store', async () => {
    const { os, ann } = await shop()
    expect(JSON.stringify(await all(ann))).not.toContain(SECRET)
    expect(JSON.stringify([await os.keep.since(0, 500), await os.keep.secrets.list('')])).not.toContain(SECRET)
  })
  it('has a key of its own: two of the same are kept unalike, and one does not open the other', async () => {
    const { os, ann } = await shop(); await ann.put(edit('login', null, LOGIN({ id: 'dairy', name: 'Dairy' }))); await put(ann, SECRET, 'dairy')
    const [mill, dairy] = await Promise.all(['mill', 'dairy'].map(async (id) => JSON.parse((await os.keep.secrets.get(`login/${id}`))!) as { key: string; word: string; at: number }))
    expect(mill!.key).not.toBe(dairy!.key); expect(mill!.word).not.toBe(dairy!.word)
    await os.keep.secrets.put('login/mill', JSON.stringify({ ...dairy, at: mill!.at })); expect((await look(ann)).status).toBe(410)
  })
  it('is ended by the next one, and editing the login leaves it alone', async () => {
    const { os, ann } = await shop(), before = await os.keep.secrets.get('login/mill')
    const was = login(os); expect((await ann.put(edit('login', was, { ...was, name: 'The mill' }))).status).toBe(200)
    expect(await os.keep.secrets.get('login/mill')).toBe(before); expect((await look(ann)).word).toBe(SECRET)
    await put(ann, 'a new one'); expect((await look(ann)).word).toBe('a new one'); expect(await os.keep.secrets.get('login/mill')).not.toContain(JSON.parse(before!).word)
  })
  it('stays shut without a second look, and for an agent always', async () => {
    const { os } = await shop({ allowReveal: true }), bob = await came(os, 'bob')
    // Without a password of their own they have nothing to show, and are told to choose one.
    const none = await look(bob); expect([none.status, none.none, none.word]).toEqual([428, true, undefined])
    expect(mayUse(os.box, LOGIN({ who: ['scout'], by: 'scout' }), os.box.one('person', 'scout'))).toBe(false)
  })
  it('lets nobody but its keeper or an owner share it on, or write who looked', async () => {
    const { os } = await shop(), bob = await named(os, 'bob'), was = login(os)
    expect((await bob.put(edit('login', was, { ...was, who: ['bob', 'cy'] }))).status).toBe(403)
    const olga = await named(os, 'olga'); expect((await olga.put(edit('login', was, { ...was, trail: [] }))).status).toBe(403); expect((await olga.put(edit('login', was, { ...was, who: ['bob', 'cy'] }))).status).toBe(200)
  })
  it('opens again after the server was stopped, and not with another key', async () => {
    const { os } = await shop(), { data } = os; await stop(os)
    const same = await open(data), ann = await came(same, 'ann'); await ann.say('POST', '/api/sure', { word: WORD }); expect((await look(ann)).word).toBe(SECRET); await stop(same)
    const other = await open(data, { seal: `${KEY} but not this one` }), again = await came(other, 'ann'); await again.say('POST', '/api/sure', { word: WORD }); const got = await look(again); expect(got.word).toBeUndefined(); expect(got.status).toBeGreaterThanOrEqual(400)
  })
  it('asks to be changed once somebody who knew it has left', async () => {
    const { os, ann } = await shop({ allowReveal: true }), bob = await named(os, 'bob'); await bob.say('POST', '/api/sure', { word: WORD }); await look(bob)
    expect(strangers(os.box, login(os))).toEqual([])
    const was = os.box.one('person', 'bob')!; expect((await ann.put(edit('person', was, { ...was, left: { at: 1, by: 'ann' } as never }))).status).toBe(200)
    expect(strangers(os.box, login(os)).map((one) => one.id)).toEqual(['bob'])
    expect(os.box.all('notice').some((one) => one.to === 'ann' && one.on?.of === 'login' && one.on.id === 'mill')).toBe(true)
    await put(ann, 'after bob'); expect(strangers(os.box, login(os))).toEqual([])
  })
})

describe('who should know', () => {
  const PEOPLE: Person[] = (['ann', 'bob', 'cy', 'dee'] as const).map((id) => ({ id, name: id, role: '', team: '', access: id === 'ann' ? 'owner' : 'member', ...(id === 'dee' ? { roles: ['till'] } : {}) }) as Person)
  const here = (logins: Login[] = [], people = PEOPLE) => { const held: Record<string, { id: string }[]> = { person: people, login: logins }; return { all: (of: string) => held[of] ?? [], one: (of: string, id: string) => held[of]?.find((one) => one.id === id) } as never }
  const one = (() => { let it = LOGIN({ who: ['bob', '@till'] }); for (const [did, by, at] of [['set', 'ann', 1], ['saw', 'bob', 2], ['saw', 'dee', 3], ['set', 'ann', 4]] as const) it = { ...it, ...noted(it, did, by, at) }; return it })()
  it('names those who used the old one until they have seen the new one', () => {
    expect(needsNew(here(), one).map((each) => each.id)).toEqual(['bob', 'dee']); expect(needsNew(here(), { ...one, ...noted(one, 'saw', 'bob', 5) }).map((each) => each.id)).toEqual(['dee'])
  })
  it('puts one that has to be changed on top', () => {
    const late = { ...LOGIN({ id: 'zz', name: 'Zebra', who: [] }), set: { by: 'ann', at: 1 }, trail: [{ id: '1', did: 'saw' as const, by: 'cy', at: 2 }] }
    expect(inOrder(here(), [one, late]).map((each) => each.id)).toEqual(['zz', 'mill']); expect(heldBy(here([one, late]), 'bob').map((each) => each.id)).toEqual(['mill']); expect(heldBy(here([one, late]), 'cy')).toEqual([])
  })
  it('tells an owner when its keeper is the one who left', () => {
    const kept = { ...LOGIN({ by: 'bob' }), set: { by: 'bob', at: 1 } }, gone = PEOPLE.map((each) => (each.id === 'bob' ? { ...each, left: { at: 1 } as never } : each))
    expect(tellLeft(here([kept], gone), 'bob').map((each) => each.to)).toEqual(['ann']); expect(keeps(kept, gone[1])).toBe(false)
  })
  it('makes only a website something to press', () => { expect(siteOf('mill.example')).toBe('https://mill.example/'); for (const odd of ['javascript:alert(1)', 'data:text/html,x', '', undefined]) expect(siteOf(odd)).toBeUndefined() })
})

describe('a key written where others read it', () => {
  // Put together here, so that no file of ours holds one.
  const key = ['sk', 'ant', 'k3yk3yk3yk3yk3yk3yk3yk3y'].join('-'), doc = (words: string) => ({ id: 'plan', title: 'Plan', body: words, by: 'ann', at: 1 })
  it('is not taken in, and the answer says where it belongs', async () => {
    const os = await open(), ann = await named(os, 'ann'), no = await ann.put(edit('login', null, LOGIN({ user: `use ${key} for now` })))
    expect(no.status).toBe(403); expect(no.why).toContain('Anthropic'); expect(no.why).toContain('People › Logins'); expect(no.why).not.toContain(key)
    expect(login(os)).toBeUndefined()
    expect((await ann.put(edit('login', null, LOGIN({ user: 'the key lies under Logins' })))).status).toBe(200)
  })
  it('that stood there before does not hold up another edit, and a signed address is only an address', () => {
    const held = { one: () => ({ id: 'ann' }), all: () => [] } as never, signed = `https://files.example/a?token=${['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'c2lnbmF0dXJlLXdvcmRz'].join('.')}`
    expect(leaked(held, [{ by: 'ann', was: doc(key) as never, now: doc(`${key} and more`) as never }])).toBeUndefined()
    expect(leaked(held, [{ by: 'ann', was: null, now: doc(signed) as never }])).toBeUndefined()
    expect(leaked(held, [{ by: 'ann', was: null, now: doc(['-----BEGIN', 'PRIVATE KEY-----'].join(' ')) as never }])).toBe('')
  })
  it('from somebody outside is taken as it comes', () => { expect(leaked({ one: () => undefined, all: () => [] } as never, [{ by: 'web', was: null, now: doc(key) as never }])).toBeUndefined() })
})
