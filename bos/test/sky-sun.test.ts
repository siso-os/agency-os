import { describe, expect, it } from 'vitest'
import { placeOf } from '../workspace/src/base/sky/places.ts'
import { moonPhase, sunAt, sunDay } from '../workspace/src/base/sky/sun.ts'
import { skyOf, sunNext } from '../workspace/src/base/sky/hour.ts'

const near = (at: number | undefined, said: string, minutes = 4) => expect(Math.abs((at ?? 0) - Date.parse(said)) / 60_000, `${at && new Date(at).toISOString()} is not near ${said}`).toBeLessThan(minutes)

describe('the sun over a place', () => {
  // SunCalc's own published figures for Kyiv, 5 March 2013: an outside check on the port.
  it('agrees with SunCalc', () => {
    const kyiv = { lat: 50.5, lng: 30.5 }, sun = sunAt(Date.parse('2013-03-05T00:00:00Z'), kyiv), day = sunDay(Date.parse('2013-03-05T10:00:00Z'), kyiv)
    expect(sun.height).toBeCloseTo(-.7000406838781611 * 180 / Math.PI, 3)
    expect(sun.bearing).toBeCloseTo(180 - 2.5003175907168385 * 180 / Math.PI, 3)
    near(day.top, '2013-03-05T10:10:57Z', 1); near(day.rise, '2013-03-05T04:34:56Z', 1); near(day.set, '2013-03-05T15:46:57Z', 1)
    expect(moonPhase(Date.parse('2013-03-05T00:00:00Z')).lit).toBeCloseTo(.4848068202456373, 3)
    expect(moonPhase(Date.parse('2013-03-05T00:00:00Z')).phase).toBeCloseTo(.7548368838538762, 3)
  })
  it('stays up, or stays down, near a pole', () => {
    const tromso = { lat: 69.6, lng: 19 }
    expect(sunDay(Date.parse('2026-06-21T11:00:00Z'), tromso).set).toBeUndefined()
    expect(sunDay(Date.parse('2026-12-21T11:00:00Z'), tromso).rise).toBeUndefined()
  })
})

describe('the city of a time zone', () => {
  it('is known by its new name and its old one', () => {
    expect(placeOf('Asia/Ho_Chi_Minh')).toEqual({ lat: 10.8, lng: 106.7 })
    expect(placeOf('Asia/Saigon')).toEqual(placeOf('Asia/Ho_Chi_Minh'))
    expect(placeOf('Asia/Calcutta')).toEqual(placeOf('Asia/Kolkata'))
    expect(placeOf('America/Argentina/Buenos_Aires')!.lat).toBeLessThan(-34)
  })
  it('is known for every zone a browser offers', () => expect(Intl.supportedValuesOf('timeZone').filter((zone) => zone.includes('/') && !zone.startsWith('Etc/') && !placeOf(zone))).toEqual([]))
  it('is nowhere for a clock that is no place', () => { expect(placeOf('UTC')).toBeUndefined(); expect(placeOf('')).toBeUndefined() })
})

describe('the sky of a business', () => {
  it('is day in one city and night in another at the same moment', () => {
    const at = Date.parse('2026-12-29T05:30:00Z')
    expect(skyOf(at, 'Asia/Ho_Chi_Minh').sun.height).toBeGreaterThan(50)
    expect(skyOf(at, 'Europe/London').sun.height).toBeLessThan(-20)
    expect(skyOf(at, 'America/Los_Angeles').sun.height).toBeLessThan(-40)
  })
  it('rises and sets on the business\'s own day', () => {
    const saigon = skyOf(Date.parse('2026-12-29T00:30:00Z'), 'Asia/Ho_Chi_Minh'), london = skyOf(Date.parse('2026-12-29T23:30:00Z'), 'Europe/London')
    near(saigon.rise, '2026-12-28T23:09:00Z'); near(saigon.set, '2026-12-29T10:39:00Z')
    near(london.rise, '2026-12-29T08:06:00Z'); near(london.set, '2026-12-29T15:59:00Z')
  })
  it('looks north where the sun passes there', () => {
    const at = Date.parse('2026-12-29T03:00:00Z')
    expect(skyOf(at, 'Australia/Sydney').north).toBe(true)
    expect(skyOf(at, 'Asia/Ho_Chi_Minh').north).toBe(false)
  })
  it('goes by the clock when the zone is no place, and claims no sunset', () => {
    const noon = skyOf(Date.parse('2026-12-29T12:00:00Z'), 'UTC'), night = skyOf(Date.parse('2026-12-29T00:00:00Z'), 'UTC')
    expect(noon.placed).toBe(false); expect(noon.sun.height).toBeGreaterThan(50); expect(night.sun.height).toBeLessThan(-50)
    expect(skyOf(Date.parse('2026-12-29T18:00:00Z'), 'UTC').sun.height).toBeCloseTo(0, 5)
    expect(sunNext(Date.now(), noon)).toBeUndefined()
  })
  it('says what the sun does next', () => {
    const at = (said: string) => { const now = Date.parse(said); return sunNext(now, skyOf(now, 'Asia/Ho_Chi_Minh'))?.what }
    expect([at('2026-12-28T22:00:00Z'), at('2026-12-29T05:00:00Z'), at('2026-12-29T13:00:00Z')]).toEqual(['rises', 'sets', undefined])
  })
})
