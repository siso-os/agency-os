// @vitest-environment jsdom
// The places behind the greeting: every folder is whole, and which light and how much shade a moment needs.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WORLD_FACTS, WORLD_NAMES } from '../src/scenery/worlds.ts'
import { brandOf, byClock, clockLight, lightIn, turned, turnedMatrix } from '../workspace/src/base/sky/by-clock.ts'
import { skyOf } from '../workspace/src/base/sky/hour.ts'
import { MOST, lightness, shadeFor, shadeOn, shaded } from '../workspace/src/base/sky/use-own.ts'
import { besideWords, dayAt, lampsAt, seenIn, spotIn } from '../workspace/src/base/sky/paint.ts'
import { HOURS, mixOf, sheetsOf } from '../workspace/src/base/sky/plates.ts'
import { dropFoot, frameOf, wearFoot } from '../workspace/src/base/sky/tab.ts'
import { DAY_SKY, FRAG, HOUSE_IN_PICTURE } from '../workspace/src/base/sky/shader.ts'
import { MUST, SHEETS, WORLDS, isWorld, worldOf } from '../workspace/src/base/sky/worlds.ts'

const DIR = resolve(import.meta.dirname, '../workspace/src/base/worlds'), MINUTE = 60_000, DAY = 86_400_000
/** Width and height from the head of a WebP. */
const sizeOf = (file: string): [number, number] => {
  const b = readFileSync(file), kind = b.toString('latin1', 12, 16)
  return kind === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : kind === 'VP8L' ? [1 + (b.readUInt32LE(21) & 0x3fff), 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff)] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
}
const folders = readdirSync(DIR, { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name)

describe('a place is a folder', () => {
  it.each(folders)('%s has the pictures no place is without, each the same size, light enough for a phone, and its facts', (name) => {
    const has = SHEETS.filter((sheet) => existsSync(resolve(DIR, name, `${sheet}.webp`))); expect(has).toEqual(expect.arrayContaining([...MUST]))
    for (const sheet of has) {
      const file = resolve(DIR, name, `${sheet}.webp`)
      expect(sizeOf(file), `${name}/${sheet}.webp`).toEqual([2021, 778]); expect(statSync(file).size, `${name}/${sheet}.webp in bytes`).toBeLessThanOrEqual(70 * 1024)
    }
    const { en, vi, ridge, shore, near } = JSON.parse(readFileSync(resolve(DIR, name, 'world.json'), 'utf8'))
    expect([typeof en, typeof vi]).toEqual(['string', 'string']); for (const one of [ridge, near, shore ?? .9]) { expect(one).toBeGreaterThan(.3); expect(one).toBeLessThanOrEqual(1) }
    if (shore !== undefined) expect(shore).toBeGreaterThan(ridge)
  })
  it('is found without being named in the code, and one that went away gives way to the lake', () => {
    expect(WORLDS.map((one) => one.id).sort()).toEqual([...new Set([...folders, ...WORLD_NAMES])].sort()); expect(WORLDS[0]!.id).toBe('lake'); for (const one of WORLDS) expect(SHEETS.filter((sheet) => !one.links[sheet])).toEqual([])
    expect(isWorld('world:lake')).toBe(true); expect(isWorld('mountain road')).toBe(false); expect(worldOf('world:gone').id).toBe('lake'); expect(worldOf(undefined).id).toBe('lake')
  })
})

it('nobody downloads a place they did not choose: the two hours in use and the mask, and the lamps only after dark', () => {
  for (const world of WORLDS) for (let at = Date.parse('2026-12-30T00:00:00Z'); at < Date.parse('2026-12-31T00:00:00Z'); at += 20 * MINUTE) {
    const sky = skyOf(at, 'Asia/Ho_Chi_Minh'), mix = mixOf(sky, at), lit = lampsAt(sky.sun.height) > 0, { needs, lamps } = sheetsOf(world, mix, lit), all = [...needs, ...(lamps ? [lamps] : [])]
    expect(new Set(all).size).toBeLessThanOrEqual(lit ? 4 : 3); expect(all.filter((url) => !new RegExp(`/${world.id}(/|\\.webp)`).test(url)), world.id).toEqual([])
    expect(!!lamps).toBe(lit && !!world.lamps)
  }
})

describe('after dark', () => {
  it('the lamps are off by day, come on as the sun goes and are all on once it is gone', () => {
    expect([60, 10, 2].map(lampsAt)).toEqual([0, 0, 0]); expect([-4, -30].map(lampsAt)).toEqual([1, 1])
    let was = 0; for (let height = 3; height >= -5; height -= .25) { const now = lampsAt(height); expect(now).toBeGreaterThanOrEqual(was); expect(now - was).toBeLessThan(.1); was = now }
  })
  it('every place that has lamps says where they are, and a beam only goes round where a lantern is', () => {
    expect(WORLDS.filter((one) => one.lamps).map((one) => one.id)).toEqual(['city', 'hills', 'sea', 'street'])
    for (const { id, beam, lamps, near, ridge } of WORLDS) if (beam) { expect(lamps, id).toBeTruthy(); expect(beam[0]).toBeGreaterThan(near); expect(beam[1]).toBeLessThan(ridge) }
  })
  it('a moving part names its motion in full: without the name the build drops all of it', () => {
    const css = readFileSync(resolve(DIR, '../sky/beam.css'), 'utf8'); for (const name of ['ws-beam-round', 'ws-beam-flash']) expect(css).toMatch(new RegExp(`animation: ${name} 12s linear infinite`))
  })
  it('the lamps are laid on after the colour of the house and before the shade behind the words', () => {
    const lamps = FRAG.indexOf('u_lit>0.'), shade = FRAG.indexOf('White words read at 4.5'); expect(lamps).toBeGreaterThan(0); expect(shade).toBeGreaterThan(lamps)
  })
})

describe('the hour', () => {
  it.each([['Asia/Ho_Chi_Minh', '2026-12-30'], ['Europe/London', '2026-06-21'], ['Europe/Oslo', '2026-12-21'], ['Arctic/Longyearbyen', '2026-12-21'], ['Arctic/Longyearbyen', '2026-06-21'], ['Australia/Sydney', '2026-03-01'], ['UTC', '2026-12-30']])('in %s on %s goes round without a jump, never over half of the second painting', (zone, day) => {
    const from = Date.parse(`${day}T00:00:00Z`); let was: Map<string, number> | undefined, most = 0
    for (let at = from; at <= from + DAY; at += 5 * MINUTE) {
      const { near, far, share } = mixOf(skyOf(at, zone), at), now = new Map(HOURS.map((one) => [one as string, 0]))
      expect(share).toBeGreaterThanOrEqual(0); expect(share).toBeLessThanOrEqual(.5)
      now.set(near, now.get(near)! + 1 - share); now.set(far, now.get(far)! + share)
      if (was) most = Math.max(most, ...HOURS.map((one) => Math.abs(now.get(one)! - was!.get(one)!)))
      was = now
    }
    expect(most).toBeLessThan(.34)
  })
  it('by the clock alone is dark at midnight, bright at noon, and red at the end of the day', () => {
    const at = (hour: number) => Date.parse(`2026-12-30T${String(hour).padStart(2, '0')}:00:00Z`)
    expect(byClock(at(12), 'UTC').height).toBeGreaterThan(50); expect(byClock(at(0), 'UTC').height).toBeLessThan(-50)
    expect(lightness(clockLight(at(12), 'UTC').low)).toBeGreaterThan(lightness(clockLight(at(0), 'UTC').low) * 3)
    const [red, , blue] = clockLight(at(18), 'UTC').low; expect(red).toBeGreaterThan(blue)
    expect(lightIn({ near: 'noon', far: 'noon', share: 0 }).over).toEqual([[255, 255, 255], [255, 255, 255]])
  })
})

describe('broad day', () => {
  it('begins an hour after the sun rose and ends an hour before it sets, in a city of the south and in a northern winter', () => {
    for (const zone of ['Asia/Ho_Chi_Minh', 'Europe/London', 'America/New_York']) {
      const noon = skyOf(Date.parse('2026-12-30T12:00:00Z'), zone), of = (at: number) => dayAt(skyOf(at, zone), at), hour = 3_600_000
      expect(of(noon.noon), zone).toBe(1); expect(of(noon.rise! + hour)).toBeCloseTo(1, 1); expect(of(noon.set! - hour)).toBeCloseTo(1, 1)
      expect(of(noon.rise!)).toBe(0); expect(of(noon.set!)).toBe(0); expect(of(noon.noon - 11.9 * hour)).toBe(0)
      const half = of(noon.rise! + hour * 2 / 3); expect(half).toBeGreaterThan(.3); expect(half).toBeLessThan(.7)
    }
  })
  it('goes by the height of the sun where that never sets, or where the place is not known', () => {
    const at = (height: number) => dayAt({ sun: { height, bearing: 180 } }, 0)
    expect([at(-3), at(3), at(14)]).toEqual([0, 0, 1])
  })
  it('puts white words on the blue of the day wherever the dark side of a painting is seen, and leaves the phone, the dark setting and the evening alone', () => {
    // OKLab back to the light it is, by its published numbers.
    const light = (L: number) => {
      const [a, b] = DAY_SKY.blue.map((step) => step * (.35 + L)) as [number, number], [l, m, s] = [L + .3963378 * a + .2158038 * b, L - .1055613 * a - .0638542 * b, L - .0894842 * a - 1.2914855 * b].map((v) => v ** 3) as [number, number, number]
      return .2126 * (4.0767417 * l - 3.3077116 * m + .2309699 * s) + .7152 * (-1.268438 * l + 2.6097574 * m - .3413194 * s) + .0722 * (-.0041961 * l - .7034186 * m + 1.7076147 * s)
    }
    for (const down of [0, .35, .7]) { const seen = light(DAY_SKY.top + DAY_SKY.foot * down), white = 1.05 / (seen + .05); expect(white).toBeGreaterThan(5); expect(white, 'day, not night').toBeLessThan(8) }
    expect(FRAG).toContain('float lift=u_day*(1.-u_dark)*mix(1.,1.-smoothstep(.28,.40,u_seen.x),u_narrow);')
    for (const name of WORLD_NAMES) expect(seenIn(390, 395, [WORLD_FACTS[name].eye?.along ?? .88, .5]).x, `${name} on a phone`).toBeGreaterThan(.4)
    expect(seenIn(525, 350, [.5, .5]).x, 'a small window with a panel open').toBeLessThan(.28)
  })
})

describe('words on a picture', () => {
  it('the sun stands right of them, on a wide screen and on a phone, whatever the hour', () => {
    for (const [wide, high, words, clear] of [[1440, 292, .5, .5], [390, 395, .62, .9], [809, 255, .65, .6], [809, 255, .7, .95]] as const) for (let along = 0; along <= 1; along += .1) {
      const seen = seenIn(wide, high, [wide < 500 ? .88 : .5, .5]), [x, y] = spotIn(seen, along, 62 * Math.sin(Math.PI * along), .606, clear), on = (x - seen.x) / seen.w
      expect(on).toBeGreaterThan(words); expect(on).toBeLessThan(.9); expect(y).toBeLessThanOrEqual(.607); expect(y).toBeGreaterThan(seen.y)
    }
  })
  it('and on a phone it goes up from behind a line that runs right across', () => {
    const seen = seenIn(390, 395, [.88, .5]), spot = spotIn(seen, .4, 40, .606), of = ([, y]: readonly [number, number]) => (y - seen.y) / seen.h
    const line = [.41, .4, .94, .47] as const, name = [.05, .22, .52, .3] as const, up = besideWords(spot, seen, [name, line])
    expect(up[0]).toBe(spot[0]); expect(of(up)).toBeLessThan(.3); expect(of(up)).toBeGreaterThan(.1)
    expect(besideWords(spot, seen, [name])).toEqual(spot)
    // The bar at the top is words too: between it and the line there is room, and with less the sun takes the middle.
    const bar = [.05, .045, .95, .145] as const, one = of(besideWords(spot, seen, [bar, name, [.41, .42, .94, .47]])), tight = of(besideWords(spot, seen, [bar, [.41, .3, .94, .56]]))
    expect(one).toBeGreaterThan(.25); expect(one).toBeLessThan(.315); expect(tight).toBeGreaterThan(.2); expect(tight).toBeLessThan(.25)
  })
  it('and on a wide screen it goes over a long name, never behind it or behind the search', () => {
    // 1440 with Ask open, then a window of 900: the day, the title, the search, the bar at the top.
    for (const [wide, title] of [[1042, [.045, .247, .87, .38]], [502, [.06, .22, .8, .325]]] as const) {
      const seen = seenIn(wide, 360, [.5, .5]), spot = spotIn(seen, .5, 30, .606, title[2]), [x, y] = besideWords(spot, seen, [[.045, .14, .3, .19], title, [.045, .43, wide > 900 ? .5 : .95, 1, true], [0, 0, 1, .103, true]]), down = (y - seen.y) / seen.h
      expect(x).toBe(spot[0]); expect(title[1] - down).toBeGreaterThan(.05); expect(down - .103).toBeGreaterThan(.05)
    }
  })
  it('get as much shade as a picture of their own needs: a little on a dark one, enough on a white wall', () => {
    const says = (c: readonly [number, number, number]) => 1.05 / (lightness(shaded(c, shadeFor([c]))) + .05)
    expect(shadeFor([[10, 20, 40]])).toBeLessThan(.25); expect(shadeFor([[255, 255, 255]])).toBeLessThanOrEqual(MOST)
    for (const one of [[255, 255, 255], [255, 220, 120], [160, 200, 220], [90, 90, 90], [0, 0, 0]] as const) expect(says(one)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('the colour of a client', () => {
  const PINK = brandOf('#d6336c')!, GREEN = brandOf('#2d6a4f')!, light = ([r, g, b]: readonly number[]) => r! * .2126 + g! * .7152 + b! * .0722
  it('takes the place of the blue in the picture, in the sky as well as in the land and behind the words', () => {
    for (const share of Object.values(HOUSE_IN_PICTURE)) expect(share).toBeGreaterThan(.6)
    expect(FRAG).toContain(`mix(${HOUSE_IN_PICTURE.sky.toFixed(3)},${HOUSE_IN_PICTURE.land.toFixed(3)}*`)
  })
  it('turns a blue to its own side, as light as it was, and leaves what is warm alone', () => {
    const night = [30, 52, 92] as const, dusk = [222, 160, 96] as const
    expect(turned(night, GREEN)[1]).toBeGreaterThan(turned(night, GREEN)[2]); expect(turned(night, PINK)[0]).toBeGreaterThan(turned(night, PINK)[2])
    for (const brand of [PINK, GREEN]) { expect(Math.abs(light(turned(night, brand)) - light(night))).toBeLessThan(9); expect(turned(dusk, brand)).toEqual([...dusk]) }
  })
  it('does the same to the painting that stands there where nothing is drawn', () => {
    expect(turnedMatrix(GREEN)!.split(' ')).toHaveLength(20)
    expect([turnedMatrix(undefined), turnedMatrix([20, 20, 20]), turnedMatrix([255, 255, 255])]).toEqual([undefined, undefined, undefined])
    expect(brandOf('harbour')).toBeUndefined()
  })
  it('is worn before the sun, the stars and the moon are laid on, so none of them can take it', () => {
    const paint = FRAG.slice(FRAG.indexOf('void main()')), worn = paint.indexOf('c=house('), after = paint.slice(worn + 8, paint.indexOf('What is held back'))
    expect(worn).toBeGreaterThan(0)
    for (const one of ['u_sunny*', 'star(p', 'vec3 stone']) expect(paint.indexOf(one), one).toBeGreaterThan(worn)
    expect(after).not.toMatch(/u_brand|worn\(|house\(/)
  })
  it('is one colour: a second one has no way into a picture', () => {
    for (const file of ['sky/living.tsx', 'sky/draw.ts', 'sky/shader.ts', 'toned.tsx']) expect(readFileSync(resolve(import.meta.dirname, '../workspace/src/base', file), 'utf8'), file).not.toMatch(/\.second\b|look-second/)
  })
})

describe('the tab of Home', () => {
  const foot = (...colours: string[]) => `linear-gradient(90deg, ${colours.map((one, n) => `rgb(${one}) ${n * 10}.5%`).join(', ')})`
  it('is shaded as much as white words need on the picture under it: nothing by night, enough at noon', () => {
    expect(shadeOn(foot('1 12 34', '6 29 64'))).toBe(0)
    for (const bright of ['122 158 196', '196 214 232', '255 255 255']) { const much = shadeOn(foot('10 20 40', bright)), [r, g, b] = bright.split(' ').map(Number) as [number, number, number]; expect(much).toBeGreaterThan(0); if (much < MOST) expect(1.05 / (lightness(shaded([r, g, b], much)) + .05)).toBeGreaterThanOrEqual(4.5) }
  })
  it('hangs on every frame, also one in the colour of the business, and leaves nothing behind', () => {
    const css = readFileSync(resolve(import.meta.dirname, '../workspace/src/base/sky/sky.css'), 'utf8'), rules = css.split('\n').filter((line) => /ws-sky-foot|data-tab-on/.test(line))
    expect(rules.length).toBeGreaterThan(5); for (const line of rules) expect(line).not.toContain('data-horizon')
    const kept = new Map<string, string>(), frame = { style: { setProperty: (name: string, value: string) => kept.set(name, value), removeProperty: (name: string) => kept.delete(name), getPropertyValue: (name: string) => kept.get(name) ?? '' } } as unknown as HTMLElement
    const asked: string[] = []; frameOf({ closest: (what: string) => { asked.push(what); return frame } } as unknown as HTMLElement); expect(asked).toEqual(['.ws-skied'])
    wearFoot(frame, 'a', .1); wearFoot(frame, 'b', .2); dropFoot(frame, 'a'); expect(kept.get('--ws-sky-foot')).toBe('b'); dropFoot(frame, 'b'); expect(kept.size).toBe(0)
  })
})
