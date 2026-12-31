// @vitest-environment node
// Trophies are counted from real rows: the day of the row that made it, four levels, none for a page that is out, none for long days.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person } from '../workspace/src/base/model.ts'
import { TROPHIES, coming, saysOf, standing, trophiesOf } from '../workspace/src/wins/trophies.ts'
import { CLAY_BY_NAME } from '../src/scenery/clay-data.ts'
import { readFileSync } from 'node:fs'
import { BLOCK, HIGHEST, LEAN, SHOWS, STANDS, TOP, TURNING, canTurn, standOf } from '../src/awards/stands.ts'
import { openTurning } from '../src/awards/turning-clay.ts'
import { seesHow } from '../workspace/src/people/page/over.ts'

const NOW = Date.parse('2026-12-30T10:00:00Z'), at = (key: string) => Date.parse(`${key}T09:00:00Z`)
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const box = (more: Held = {}, people: Person[] = []) => { const held = bare({ name: 'Hearth and Loam' }, { id: 'ann', name: 'Ann' }); return new Box(memorySource(), { ...held, person: [...held.person!, PERSON('bob', { since: '2025-11-15' }), ...people], ...more } as never) }
const of = (here: Box, id: string) => trophiesOf(here, here.one('person', id)!, NOW)
const thanks = (n: number) => Array.from({ length: n }, (_, k) => ({ id: `t${k}`, by: 'ann', to: ['bob'], at: at(`2026-12-${String(k + 1).padStart(2, '0')}`), words: 'Thank you', mark: 'heart' }))

describe('trophies', () => {
  it('are twelve, four levels each, all with a thing of clay and both languages', () => {
    expect(TROPHIES).toHaveLength(12)
    for (const one of TROPHIES) { expect(CLAY_BY_NAME[one.art], one.art).toBeTruthy(); expect([...one.needs].sort((a, z) => a - z)).toEqual([...one.needs]); for (const pair of [one.name, one.why, one.dry]) { expect(pair).toHaveLength(2); expect(pair.every(Boolean)).toBe(true) } }
  })
  it('say the day of the row that made them, and how far the next one is', () => {
    const all = of(box({ thanks: thanks(6) }), 'bob'), loved = all.filter((one) => one.kind.id === 'thanked')
    expect(loved.map((one) => [one.finish, one.have, one.at])).toEqual([['bronze', 1, '2026-12-01'], ['silver', 5, '2026-12-05'], ['gold', 6, undefined], ['brand', 6, undefined]])
    expect(standing(all).find((one) => one.kind.id === 'thanked')!.finish).toBe('silver'); expect(coming(all).find((one) => one.kind.id === 'thanked')!.need).toBe(15); expect(saysOf(loved[1]!, 'en').why).toBe('Thanked 5 times')
  })
  it('time with the house counts whole months, on the day', () => expect(of(box(), 'bob').filter((one) => one.kind.id === 'years').map((one) => one.at)).toEqual(['2026-02-15', '2026-11-15', undefined, undefined]))
  it('rest is worth one, being ill is not', () => {
    const leave = (id: string, kind: 'holiday' | 'sick', from: string, until: string) => ({ id, who: 'bob', kind, from, until, state: 'yes' as const, at: NOW })
    const all = of(box({ leave: [leave('a', 'holiday', '2026-08-03', '2026-08-07'), leave('b', 'sick', '2026-09-01', '2026-09-08'), leave('c', 'holiday', '2026-10-01', '2026-10-02'), leave('d', 'holiday', '2026-12-28', '2027-01-04')] }), 'bob')
    expect(all.filter((one) => one.kind.id === 'rest').map((one) => [one.have, one.at])).toEqual([[1, '2026-08-07'], [1, undefined], [1, undefined], [1, undefined]])
    // The same rows on another day: the holiday that was still going counts the morning after its last day, with nothing changed in between.
    const here = box({ leave: [leave('a', 'holiday', '2026-08-03', '2026-08-07'), leave('d', 'holiday', '2026-12-28', '2027-01-04')] }), rest = (now: string) => trophiesOf(here, here.one('person', 'bob')!, Date.parse(now)).filter((one) => one.kind.id === 'rest').at(-1)!.have
    expect([rest('2027-01-04T12:00:00Z'), rest('2027-01-05T12:00:00Z')]).toEqual([1, 2])
  })
  it('one that was told stays, and one of a page that is out is not there', () => {
    const here = box({ thanks: thanks(1) }, [PERSON('cy', { wins: { 'finish-2': '2026-03-04' } })])
    expect(of(here, 'cy').find((one) => one.id === 'finish-2')!.at).toBe('2026-03-04')
    const house = here.one('house', 'house')!; here.put('house', { ...house, places: [...house.places, '-wins'] }); expect(of(here, 'bob').some((one) => one.kind.page === 'wins')).toBe(false)
  })
  it('an agent, a guest and whoever would rather not have none', () => { const here = box({}, [PERSON('scout', { agent: true }), PERSON('gus', { access: 'guest' }), PERSON('di', { plain: true })]); for (const id of ['scout', 'gus', 'di']) expect(of(here, id)).toEqual([]) })
})

describe('the trophy in the hand', () => {
  // A card that cannot read the shader draws nothing, and says so to nobody: the flat picture stays and looks right. All twelve once had "y--1.19" in them.
  const texts = (name: string) => {
    const page = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true }), out: string[] = [], before = globalThis.document
    const card = new Proxy({}, { get: (_, key) => (key === 'shaderSource' ? (_one: unknown, text: string) => out.push(text) : key === 'getProgramParameter' || key === 'getShaderParameter' ? () => true : typeof key === 'string' && key === key.toUpperCase() ? 1 : () => ({})) })
    globalThis.document = { createElement: () => ({ getContext: () => page }) } as never
    try { openTurning({ getContext: () => card, width: 10, height: 10 } as never, name as never, { front: 'a', back: ['b'], font: 'c' }) } finally { globalThis.document = before }
    return out
  }
  it.each([...TURNING])('%s is written so that a card can read it', (name) => {
    const all = texts(name); expect(all.length).toBeGreaterThan(1)
    for (const text of all) { expect(text.match(/.{0,12}((--|\+\+)\s*[\d.]|NaN|undefined|Infinity).{0,12}/g)).toBeNull(); expect(text.split('(').length).toBe(text.split(')').length); expect(text.split('{').length).toBe(text.split('}').length) }
  })
  it('is asked for and not waited for: until the card has made it, nothing else is asked of it', () => {
    const asked: unknown[] = [], page = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true }), before = globalThis.document; let done = false, links = true
    const card = new Proxy({}, { get: (_, key) => (key === 'getExtension' ? () => ({ COMPLETION_STATUS_KHR: 'made' }) : key === 'isContextLost' ? () => false : key === 'getProgramParameter' ? (_one: unknown, what: unknown) => { asked.push(what); return what === 'made' ? done : links } : key === 'getAttachedShaders' ? () => [] : typeof key === 'string' && key === key.toUpperCase() ? key : () => ({})) })
    const open = () => openTurning({ getContext: () => card, width: 10, height: 10 } as never, 'flame', { front: 'a', back: ['b'], font: 'c' })!, warn = console.warn
    globalThis.document = { createElement: () => ({ getContext: () => page }) } as never; console.warn = () => {}
    try {
      const one = open(); expect(asked).toEqual([]); expect(one.ready()).toBe(false); expect(asked).toEqual(['made'])
      done = true; expect(one.ready()).toBe(true); links = false; expect(one.ready()).toBe(true); expect(open().ready()).toBeNull()
    } finally { globalThis.document = before; console.warn = warn }
  })
  it('leaves the still picture where the processor would have to play the graphics card', () => { let how: WebGLContextAttributes | undefined; expect(openTurning({ getContext: (_: string, said: WebGLContextAttributes) => { how = said; return null } } as never, 'flame', { front: 'a', back: [], font: 'c' })).toBeNull(); expect(how?.failIfMajorPerformanceCaveat).toBe(true) })
  // The picture on the shelf gives way to the model on the same spot. When they differ, the trophy jumps in somebody's hand.
  it.each([...TURNING])('%s stands on its block in the picture as it does in the model', (name) => {
    const { art, pin } = standOf(name), [low, , size] = STANDS[name], unit = 100 / SHOWS, middle = parseFloat(art.top) + parseFloat(art.size) / 2, foot = middle - low * size * Math.cos(LEAN) * unit
    expect(foot).toBeCloseTo((HIGHEST - TOP * Math.cos(LEAN)) * unit, 1); expect(parseFloat(art.top)).toBeGreaterThan(0)
    if (pin) expect(parseFloat(pin.top) + parseFloat(pin.high)).toBeCloseTo((HIGHEST - TOP * Math.cos(LEAN)) * unit, 1)
  })
  it('the block of the picture is the block of the model', () => {
    const css = readFileSync(new URL('../src/awards/cabinet.css', import.meta.url), 'utf8').match(/\.aw-trophy-block \{[^}]*/)![0], top = Number(css.match(/--aw-top: ([\d.]+)%/)![1]), wide = Number(css.match(/inline-size: ([\d.]+)%/)![1]), [w, h] = css.match(/aspect-ratio: (\d+) \/ (\d+)/)!.slice(1).map(Number) as [number, number]
    // The picture has 240 dots to a unit (bin/sculpt/render.py), and its middle is the middle of block and plate.
    expect(wide).toBeCloseTo((w / 240 / SHOWS) * 100, 0); expect(top + (wide * h) / w / 2).toBeCloseTo(((HIGHEST - (TOP - BLOCK[1] - .01) * Math.cos(LEAN)) / SHOWS) * 100, 0)
  })
  it('every kind of trophy can be turned', () => { for (const one of TROPHIES) expect(canTurn(one.art), one.art).toBe(true) })
})

describe('how somebody is doing', () => {
  const people = [PERSON('lead', { boss: 'ann' }), PERSON('kid', { boss: 'lead' }), PERSON('mate', { boss: 'lead' }), PERSON('gone', { boss: 'lead', left: '2026-11-01' } as never), PERSON('scout', { boss: 'lead', agent: true })]
  const who = (me: string, id: string) => { const here = box({}, people); (here as { me: string }).me = me; return seesHow(here, here.one('person', id)!) }
  it('is for whoever leads them, at any height, and the owner', () => expect(['ann', 'lead'].map((me) => who(me, 'kid'))).toEqual([true, true]))
  it('is not for a colleague, nor for who they lead, nor a second time for themselves', () => expect([who('mate', 'kid'), who('bob', 'kid'), who('kid', 'lead'), who('kid', 'kid')]).toEqual([false, false, false, false]))
  it('is not there for an agent or somebody who has left', () => expect([who('ann', 'scout'), who('ann', 'gone')]).toEqual([false, false]))
})
