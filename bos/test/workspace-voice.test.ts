// Calls, on the server: who may be in one, who may reach whom, and what stays when it is over. The voices never come here.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MOST_IN_CALL, type Held, type Kind, type Message, type Person, type Room, type Spot, type Word } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { openAir, readPlace, type Listener, type Talked } from '../workspace/src/server/air.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Here } from '../workspace/src/server/sight.ts'
import { WITH } from '../workspace/src/server/with.ts'
import { babble } from '../workspace/src/voice/babble.ts'
import { Meter } from '../workspace/src/voice/sound.ts'

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const ROOM = (id: string, people: string[], part: Partial<Room> = {}): Room => ({ id, name: id, kind: 'room', people, order: 1, read: {}, ...part })
const mates = Array.from({ length: MOST_IN_CALL + 1 }, (_, n) => `p${n}`)

describe('who is in which call', () => {
  afterEach(() => { vi.useRealTimers() })
  /** The rooms and people alone, with an ear for each window. */
  function open(rooms: Room[], people: Person[]) {
    vi.useFakeTimers()
    const all = { person: people, room: rooms } as Partial<Record<Kind, { id: string }[]>>, here = { one: (of: Kind, id: string) => all[of]?.find((one) => one.id === id), all: (of: Kind) => all[of] ?? [] } as unknown as Here
    const ears = new Set<Listener>(), words: (Word & { to: string })[] = [], spots = new Map<string, Spot[]>(), ends: [string, Talked][] = [], air = openAir(here, ears, (room, call) => { ends.push([room, call]) })
    const come = (who: string, tab = who) => { ears.add({ who, tab, here: (some) => { spots.set(tab, some) }, word: (word) => { words.push({ ...word, to: tab }) } }) }
    const say = (who: string, room: string | null, tab = who, more: object = {}) => { air.say(who, tab, readPlace({ path: 'home', ...(room ? { call: { room, ...more } } : {}) })!); vi.advanceTimersByTime(100) }
    return { air, come, say, words, spots, ends, rooms: all.room as Room[] }
  }

  it('a call in a room you are not in is not told to you, and you cannot come into it', () => {
    const { come, say, spots, air } = open([ROOM('pair', ['bob', 'cy'], { kind: 'direct' }), ROOM('all', ['ann', 'bob'])], ['ann', 'bob', 'cy'].map((id) => PERSON(id)))
    for (const one of ['ann', 'bob', 'cy']) come(one)
    say('bob', 'pair', 'bob', { mic: true, at: 5 })
    expect(spots.get('cy')).toMatchObject([{ who: 'bob', call: { room: 'pair', mic: true } }])
    expect(spots.get('cy')![0]!.call!.at).not.toBe(5)
    expect(spots.get('ann')![0]).not.toHaveProperty('call.room')
    say('ann', 'pair')
    expect(spots.get('bob')!.find((one) => one.who === 'ann')!.call).toBeUndefined()
    expect(air.pass('ann', 'ann', 'bob', 'pair', {})).toBe(false)
    expect([air.talking('cy'), air.talking('ann')]).toEqual([[{ room: 'pair', who: ['bob'] }], []])
  })
  it('a word goes to one window of the same call, under the name of who sent it, and not without end', () => {
    const { come, say, words, air } = open([ROOM('all', ['ann', 'bob', 'cy'])], ['ann', 'bob', 'cy'].map((id) => PERSON(id)))
    for (const one of ['ann', 'bob', 'cy']) come(one)
    say('ann', 'all'); say('bob', 'all')
    expect(air.pass('ann', 'ann', 'bob', 'all', { hi: 1 })).toBe(true)
    expect(words).toEqual([{ tab: 'ann', who: 'ann', room: 'all', data: { hi: 1 }, to: 'bob' }])
    // Cy looks at the room and is not in the call.
    say('cy', null)
    expect(air.pass('ann', 'ann', 'cy', 'all', {})).toBe(false); expect(air.pass('cy', 'cy', 'ann', 'all', {})).toBe(false)
    // Nobody speaks in the name of somebody else's window.
    expect(air.pass('cy', 'ann', 'bob', 'all', {})).toBe(false)
    say('cy', 'all', 'ann')
    expect(air.pass('ann', 'ann', 'bob', 'all', {})).toBe(true)
    let sent = 0
    while (air.pass('ann', 'ann', 'bob', 'all', {}) && sent < 5_000) sent++
    expect(sent).toBeLessThan(1_000)
    vi.advanceTimersByTime(11_000)
    expect(air.pass('ann', 'ann', 'bob', 'all', {})).toBe(true)
  })
  it('eight is the most, a second window takes over from the first, and whoever loses the room is out', () => {
    const { come, say, words, spots, rooms } = open([ROOM('all', mates), ROOM('shut', ['p0', 'p1'], { closed: true })], mates.map((id) => PERSON(id)))
    for (const one of mates) come(one)
    come('p0', 'other')
    for (const one of mates) say(one, 'all')
    expect(words).toEqual([{ tab: '', who: '', room: 'all', data: { out: 'full' }, to: mates.at(-1) }])
    expect(spots.get('p1')!.filter((one) => one.call)).toHaveLength(MOST_IN_CALL - 1)
    say('p0', 'all', 'other')
    expect(words.at(-1)).toMatchObject({ data: { out: 'elsewhere' }, to: 'p0' })
    expect(spots.get('p1')!.filter((one) => one.who === 'p0' && one.call)).toHaveLength(1)
    say('p0', 'shut', 'other'); say('p1', 'shut')
    rooms[1] = ROOM('shut', ['p0'], { closed: true }); say('p2', null)
    expect(words.at(-1)).toMatchObject({ room: 'shut', data: { out: 'closed' }, to: 'p1' })
  })
  it('it is over when the last one is gone, and says who was in it', () => {
    const { come, say, ends } = open([ROOM('all', ['ann', 'bob'])], ['ann', 'bob'].map((id) => PERSON(id)))
    come('ann'); come('bob')
    say('ann', 'all'); vi.advanceTimersByTime(60_000); say('bob', 'all'); vi.advanceTimersByTime(60_000); say('ann', null)
    expect(ends).toEqual([])
    say('bob', null)
    expect(ends).toHaveLength(1)
    const [[room, { from, to, by, who }]] = ends as [[string, Talked]]
    expect([room, by, who]).toEqual(['all', 'ann', ['ann', 'bob']]); expect(to - from).toBeGreaterThan(119_000)
  })
  it('what is no call is not one', () => {
    expect(readPlace({ path: 'home', call: { room: 'a', mic: 'yes', at: 9, hand: true, more: 1 } })).toEqual({ path: 'home', call: { room: 'a', at: 0, hand: true } })
    for (const call of [null, 'a', {}, { room: '' }, { room: 'x'.repeat(300) }]) expect(readPlace({ path: 'home', call })).toEqual({ path: 'home' })
  })
})

describe('over the real server', () => {
  it('two browsers find each other, a third is kept out, and the room keeps one line of it', async () => {
    const team = (): Held => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return { ...held, person: [...held.person!, PERSON('bob'), PERSON('cy'), PERSON('scout', { agent: true, boss: 'ann' })], room: [...held.room!, ROOM('pair', ['ann', 'bob'], { kind: 'direct', name: '' })] } }
    const folder = mkdtempSync(join(tmpdir(), 'os-voice-')), os = await serve({ keep: sqliteKeep(folder), first: team, ...WITH, ice: [{ urls: 'stun:ours.test' }] })
    try {
      const AT = 'http://team.test', ask = (cookie: string, path: string, body?: unknown) => os.fetch(new Request(AT + path, { headers: { origin: AT, cookie, 'content-type': 'application/json' }, ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }) }), '10.0.0.1')
      const enter = async (person: string) => (await ask('', '/api/door', { link: (await os.link(person)).split('/').at(-1) })).headers.get('set-cookie')!.split(';')[0]!
      const line = async (cookie: string, tab: string) => { const reader = (await ask(cookie, `/api/follow?tab=${tab}`)).body!.pipeThrough(new TextDecoderStream()).getReader(); let heard = ''; return { until: async (words: string) => { while (!heard.includes(words)) { const { done, value } = await reader.read(); if (done) throw new Error('shut'); heard += value } return heard }, end: () => void reader.cancel() } }
      const [ann, bob, cy] = [await enter('ann'), await enter('bob'), await enter('cy')], hers = await line(ann, 'a'), his = await line(bob, 'b'), theirs = await line(cy, 'c')
      expect(await (await ask(ann, '/api/ice')).json()).toEqual({ ice: [{ urls: 'stun:ours.test' }] })
      expect((await ask(ann, '/api/here', { tab: 'a', path: 'home', call: { room: 'pair', mic: true } })).status).toBe(204)
      await his.until('"room":"pair"')
      await ask(bob, '/api/here', { tab: 'b', path: 'talk/pair', call: { room: 'pair' } })
      await ask(cy, '/api/here', { tab: 'c', path: 'home', call: { room: 'pair' } })
      expect((await ask(bob, '/api/word', { tab: 'b', to: 'a', room: 'pair', data: { offer: 'v=0' }, who: 'cy' })).status).toBe(204)
      expect(await hers.until('event: word')).toContain('data: {"tab":"b","who":"bob","room":"pair","data":{"offer":"v=0"}}')
      expect((await ask(cy, '/api/word', { tab: 'c', to: 'a', room: 'pair', data: 1 })).status).toBe(404)
      expect((await ask(cy, '/api/word', { tab: 'b', to: 'a', room: 'pair', data: 1 })).status).toBe(404)
      expect((await ask(bob, '/api/word', { tab: 'b', to: 'a', room: 'pair', data: 'x'.repeat(70_000) })).status).toBe(413)
      expect((await ask(bob, '/api/word', { tab: 'b' })).status).toBe(400)
      for (const [who, tab] of [[ann, 'a'], [bob, 'b']]) await ask(who!, '/api/here', { tab, path: 'home' })
      await his.until('"talked"')
      const said = os.box.all('message').find((one) => one.talked)!
      expect(said).toMatchObject({ room: 'pair', by: 'ann', talked: { who: ['ann', 'bob'] } }); expect(said.words).toBe('Talked for 1 min: Ann, bob.')
      // Nobody writes such a line themselves.
      const now: Message = { ...said, id: 'fake', by: 'bob' }
      expect((await ask(bob, '/api/changes', { changes: [{ id: 'x1', of: 'message', item: 'fake', was: null, now, by: 'bob', at: 1 }] })).status).toBe(403)
      // An agent has no window that hears it: it reads who talks, under a stand-in, and only where it may be.
      const { key } = (await (await ask(ann, '/api/keys', { agent: 'scout', name: 'Desk' })).json()) as { key: string }, reads = async () => JSON.stringify(await (await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'look', arguments: {} } }) }), '10.0.0.2')).json())
      await ask(bob, '/api/here', { tab: 'b', path: 'home', call: { room: 'everyone' } })
      expect(await reads()).toMatch(/In a call now: \[NAME_\w{4}\], in #Everyone \(room\/everyone\)/)
      await ask(bob, '/api/here', { tab: 'b', path: 'home', call: { room: 'pair' } })
      expect(await reads()).not.toContain('In a call now')
      theirs.end(); hers.end(); his.end()
    } finally { await os.close(); rmSync(folder, { recursive: true, force: true }) }
  })
})

describe('how loud somebody is', () => {
  it('says who starts and who stops, and tells the page nothing in between', () => {
    vi.useFakeTimers()
    let frame: ((now: number) => void) | null = null, now = 0, told = 0
    vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => { frame = run; return 1 }); vi.stubGlobal('cancelAnimationFrame', () => { frame = null })
    try {
      const meter = new Meter(), run = (ms: number) => { for (const until = now + ms; now < until;) { now += 16; const next = frame; frame = null; next?.(now) } }
      let loud = 1
      meter.hear(() => { told++ }); meter.draw('ann', () => loud); meter.draw('bob', () => 0); run(400)
      expect(meter.talks).toEqual(['ann']); expect(told).toBe(1)
      loud = 0; run(1_500)
      expect(meter.talks).toEqual([]); expect(told).toBe(2)
      const made = Array.from({ length: 400 }, (_, n) => babble(n * 16, 3)); expect(Math.min(...made)).toBeGreaterThanOrEqual(0); expect(Math.max(...made)).toBeLessThanOrEqual(1)
      meter.close(); expect(frame).toBeNull()
    } finally { vi.unstubAllGlobals(); vi.useRealTimers() }
  })
})

it('returns no external ICE service by default', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'os-ice-')), os = await serve({ keep: sqliteKeep(folder), first: () => bare({}, { id: 'owner', name: 'Owner' }), ...WITH })
  try {
    const origin = 'http://team.test'
    const login = await os.fetch(new Request(origin + '/api/door', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ link: (await os.link('owner')).split('/').at(-1) }) }), '10.0.0.1')
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!
    expect(await (await os.fetch(new Request(origin + '/api/ice', { headers: { cookie, origin } }), '10.0.0.1')).json()).toMatchObject({ ice: [] })
  } finally { await os.close(); rmSync(folder, { recursive: true, force: true }) }
})
