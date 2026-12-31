// @vitest-environment jsdom
// A business made to look like itself: what is read from a logo, on which ground it stands, what an agent may hand in, and that all of
// it arrives where others see it.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { colourOf, contrast, groundOf, isLogo, lchOf, logoTag, readLogo, worn, wornTag, type Logo, type Pixels } from '../src/frame/index.ts'
import { logoDrawn, seenOn } from '../src/frame/logo.ts'
import { onFrame } from '../src/frame/logo-mark.tsx'
import { iconStamp } from '../src/frame/app-icon.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { House, Person, Site } from '../workspace/src/base/model.ts'
import { agree, takeBack } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { dressedIn } from '../workspace/src/hands/foresee.ts'
import { logoFrom } from '../workspace/src/hands/logo.ts'
import { piecesOf } from '../workspace/src/hands/told.ts'
import { front, page, type Ctx } from '../workspace/src/outside/draw.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { onto, slim } from '../workspace/src/base/merge.ts'
import { finishLogo } from '../workspace/src/settings/finish-logo.ts'
import { sample } from '../workspace/src/sample.ts'

type Rgba = [number, number, number, number]
const CLEAR: Rgba = [0, 0, 0, 0], WHITE: Rgba = [255, 255, 255, 255], ORANGE: Rgba = [242, 84, 27, 255], BROWN: Rgba = [74, 42, 24, 255], GREEN: Rgba = [15, 91, 58, 255]
/** A picture of so many squares, each ten pixels, with room round it. */
function drawn(rows: string, ink: Record<string, Rgba>, back: Rgba, room = 2): Pixels {
  const lines = rows.split('/'), wide = Math.max(...lines.map((one) => one.length)) + room * 2, tall = lines.length + room * 2, width = wide * 10, height = tall * 10, data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(ink[lines[Math.floor(y / 10) - room]?.[Math.floor(x / 10) - room] ?? ' '] ?? back, (y * width + x) * 4)
  return { data, width, height }
}
const at = ({ data, width }: Pixels, x: number, y: number) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)]
const sees = (hex: string, page: string) => contrast(lchOf(hex), lchOf(page))
const near = (a: string, b: string) => { const [one, other] = [lchOf(a), lchOf(b)]; return Math.abs(one.l - other.l) < .04 && Math.abs(one.c - other.c) < .04 }

describe('a logo, read from its pixels', () => {
  it('loses the white paper it came on and the empty edge, the hole in a dark letter too, and keeps what is written in white on a bright shape', () => {
    expect(at(readLogo(drawn('OOOO/OWWO/OOOO', { O: GREEN, W: WHITE }, WHITE))!.pixels, 15, 15)[3]).toBe(0)
    const seen = readLogo(drawn('OOOO/OWWO/OOOO', { O: ORANGE, W: WHITE }, WHITE))!
    expect([seen.pixels.width, seen.pixels.height]).toEqual([40, 30]); expect(at(seen.pixels, 15, 15)).toEqual(WHITE)
    const ring = readLogo(drawn(' OO /OOOO/ OO ', { O: GREEN }, WHITE))!; expect(at(ring.pixels, 2, 2)[3]).toBe(0); expect(ring.about.wide).toBeCloseTo(1.33, 2)
  })
  it('names the colour that is a colour first, however much black stands beside it', () => {
    const { colours } = readLogo(drawn('OKKKKKKKK/OKKKKKKKK', { O: ORANGE, K: [20, 20, 22, 255] }, CLEAR))!
    expect(near(colours[0]!, '#f2541b'), colours[0]).toBe(true); expect(colours).toHaveLength(2); expect(lchOf(colours[1]!).l).toBeLessThan(.25)
  })
  it('knows the ground it reads on, and makes the other half of the day for one that would be lost there', () => {
    const two = readLogo(drawn('OOOBBBBBB/OOOBBBBBB', { O: ORANGE, B: BROWN }, CLEAR))!
    expect(two.about).toMatchObject({ reads: 'light', plain: true }); expect(two.day).toBeUndefined()
    const [r, g, b] = at(two.night!, 60, 10), brown = `#${[r, g, b].map((n) => n!.toString(16).padStart(2, '0')).join('')}`; expect(sees(brown, '#141414')).toBeGreaterThan(7)
    expect(at(two.night!, 10, 10)[0]).toBeGreaterThan(225)
    expect(readLogo(drawn('GG/GG', { G: GREEN }, CLEAR))!.about.one).toMatch(/^#/); expect(readLogo(drawn('WWW', { W: WHITE }, CLEAR))!.about).toMatchObject({ reads: 'dark', one: '#ffffff' })
  })
  it('leaves an app\'s picture whole, and does not turn a shape with white words in it', () => {
    expect(readLogo(drawn(' W /WWW', { W: WHITE }, [123, 63, 228, 255]))!.about).toMatchObject({ full: true, reads: 'any' })
    const badge = readLogo(drawn('BBBBBB/BWWWWB/BBBBBB', { B: [10, 31, 68, 255], W: WHITE }, CLEAR))!; expect(badge.night).toBeUndefined(); expect(badge.about.plain).toBeUndefined()
    expect(logoDrawn({ url: 'data:image/png;base64,AA', ...badge.about }, 30, 'night').plate).toBe(true); expect(logoDrawn({ url: 'data:image/png;base64,AA', ...badge.about }, 30, 'day').plate).toBe(false)
  })
  it('finds the drawing before the name, and takes no letter for one', () => {
    const paw = readLogo(drawn('OOO  BBBB BB B/O O  B  B BB B/OOO  BBBB BB B', { O: ORANGE, B: BROWN }, CLEAR))!; expect(paw.about.wide).toBeGreaterThan(1.75); expect(paw.symbol?.about).toMatchObject({ wide: 1, reads: 'any' }); expect(near(paw.symbol!.colours[0]!, '#f2541b')).toBe(true)
    expect(readLogo(drawn('OOO   BB B BB B/O O   BB B BB B/OOO   BB B BB B', { O: BROWN, B: BROWN }, CLEAR))!.symbol?.about.wide).toBe(1)
    expect(readLogo(drawn('BBB BBB BBB BBB/B B B B B B B B/BBB BBB BBB BBB', { B: BROWN }, CLEAR))!.symbol).toBeUndefined(); expect(readLogo(drawn('BBBBBBBBB/BBBBBBBBB', { B: BROWN }, CLEAR))!.symbol).toBeUndefined()
  })
  it('keeps parts that touch apart where it is drawn in one colour', () => {
    const met = readLogo(drawn('OOOBBB/OOOBBB', { O: ORANGE, B: BROWN }, CLEAR))!; expect(at(met.flat!, 50, 10)[3]).toBe(255); expect(at(met.flat!, 10, 10)[3]).toBeLessThan(140)
    expect(readLogo(drawn('OO BB/OO BB', { O: ORANGE, B: BROWN }, CLEAR))!.flat).toBeUndefined()
    const both: Logo = { url: 'data:image/png;base64,AA', flat: 'data:image/png;base64,BB', ...met.about }; expect(logoDrawn(both, 30, 'colour').style['--logo']).toContain('BB'); expect(logoDrawn(both, 30, 'day').url).toContain('AA'); expect(isLogo({ ...both, flat: 'javascript:1' })).toBe(false)
  })
  it('finds nothing in an empty picture', () => { expect(readLogo(drawn(' ', {}, CLEAR))).toBeNull(); expect(readLogo(drawn(' ', {}, WHITE))).toBeNull() })
})

const MARK: Logo = { url: 'data:image/png;base64,AAAA', wide: 1, reads: 'light', one: '#0f5b3a', plain: true }
describe('a logo, drawn', () => {
  it('stands in its own colour where that reads, in the words\' colour where it does not', () => {
    expect(logoDrawn(MARK, 28, 'day').style.background).toBe('#0f5b3a'); expect(logoDrawn(MARK, 28, 'night').style.background).toBeUndefined(); expect(logoDrawn(MARK, 28, 'colour')).toMatchObject({ one: true, plate: false })
    expect(logoDrawn({ ...MARK, wide: 9 }, 30, 'day').style).toMatchObject({ width: '165px', height: '18px' })
  })
  it('is written by a server for a reader\'s own day and night, or for the one that was set', () => {
    const both = logoTag(MARK, 'Fern & "Co"', 30); expect(both).toContain('bos-logo-day'); expect(both).toContain('bos-logo-night'); expect(both).toContain('Fern &#38; &#34;Co&#34;'); expect(logoTag(MARK, 'Fern', 30, 'light')).not.toContain('bos-logo-night')
  })
  it('is nothing at all when it is no picture', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html;base64,AA', 'https://x.example/a.png") url(', "https://x.example/'><script>", 'http://plain.example/a.png']) { expect(isLogo({ ...MARK, url }), url).toBe(false); expect(logoTag({ ...MARK, url }, 'x', 30)).toBe('') }
    expect(isLogo(null)).toBe(false); expect(isLogo({ ...MARK, one: 'red;background:url(x)' })).toBe(false); expect(isLogo({ ...MARK, night: 'javascript:1' })).toBe(false); expect(isLogo({ ...MARK, symbol: { ...MARK, url: 'javascript:1' } })).toBe(false); expect(isLogo({ ...MARK, symbol: { ...MARK, symbol: MARK } })).toBe(false); expect(isLogo({ ...MARK, symbol: MARK })).toBe(true)
  })
})

const PAWS = '<svg viewBox="0 0 400 100"><path fill="#f2541b" d="M0 0h90v90z"/><text fill="#4a2a18" x="100" y="80">Muddy Paws</text></svg>'
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2026-12-23T10:00:00') }) })
const open = (may?: Person['may']) => { const box = new Box(memorySource(), { ...sample(), deed: [] }); if (may) box.patch('person', 'scout', { may }); return box }
const house = (box: Box): House => box.one('house', 'house')!

describe('what an agent hands in', () => {
  it('reads a drawing from its words: its shape, its colours, and a night of its own', () => {
    const { logo, colours } = logoFrom(PAWS); expect(colours).toEqual(['#f2541b', '#4a2a18']); expect(logo).toMatchObject({ wide: 4, reads: 'light', plain: true }); expect(isLogo(logo)).toBe(true)
    const night = atob(logo.night!.split(',')[1]!); expect(night).toContain('xmlns='); expect(night).not.toContain('#4a2a18')
    expect(logoFrom('<svg viewBox="0 0 10 10"><path d="M0 0h9"/></svg>').logo).toMatchObject({ one: '#000000', reads: 'light' })
  })
  it('reads how large a picture is, and says what is wrong with anything else', () => {
    const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 1, 44, 0, 0, 0, 100, 8, 6, 0, 0, 0]); expect(logoFrom(`data:image/png;base64,${btoa(String.fromCharCode(...png))}`).logo.wide).toBe(3)
    for (const bad of ['https://x.example/logo.png', 'data:image/png;base64,AAAA', '<svg><path/></svg>', 'my logo']) expect(() => logoFrom(bad), bad).toThrow()
  })
  it('asks with a picture of the business in its new clothes, and a yes puts them on', () => {
    const box = open(), told = act(box, 'scout', 'set_up', { business: { logo: PAWS, letters: 'round', frame: 'colour' } }); expect(told.wrong, told.text).toBeFalsy()
    const deed = box.one('deed', told.deed)!; expect(deed.state).toBe('asks'); expect(dressedIn(deed.changes)?.look).toBe('#f2541b'); expect(piecesOf(box, deed.changes, 'en', true).map((one) => one.words).join('')).toBe('Give Common a new look'); expect(house(box).logo).toBeUndefined()
    agree(box, deed); expect(house(box)).toMatchObject({ look: '#f2541b', letters: 'round', frame: 'colour', logo: { wide: 4 } })
  })
  it('takes a colour of its own, and says how to write one that is none', () => {
    const box = open({ setup: 'alone' }); expect(act(box, 'scout', 'set_up', { business: { look: '#E57' } }).wrong).toBeFalsy(); expect(house(box).look).toBe('#ee5577')
    expect(act(box, 'scout', 'set_up', { business: { look: 'mauve' } }).text).toContain('#e4572e'); expect(act(box, 'scout', 'set_up', { business: { letters: 'gothic' } }).text).toContain('bookish')
  })
  it('is held to the same by the server', () => {
    const box = open({ setup: 'alone' }), was = house(box), may = (now: Partial<House>) => mayWrite(box, 'scout', { of: 'house', was, now: { ...was, ...now } } as Parameters<typeof mayWrite>[2])
    expect(may({ look: '#f2541b', frame: 'pale', logo: MARK })).toBe(true); expect(may({ upTo: 5 })).not.toBe(true)
  })
})

describe('what an agent could not see', () => {
  const jpg = `data:image/png;base64,${btoa(String.fromCharCode(...[137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 1, 44, 0, 0, 0, 100, 8, 6, 0, 0, 0]))}`
  const looks = async () => ({ logo: { ...MARK, url: 'data:image/png;base64,SEEN', wide: 3 }, colours: ['#fed22e'] })
  it('is looked at by the first page, colour and all, and still taken back whole', async () => {
    const box = open({ setup: 'alone' }), told = act(box, 'scout', 'set_up', { business: { logo: jpg } }), was = { ...house(box) }; expect(was.logo).toMatchObject({ rough: 'colour', wide: 3 }); expect(was.look).toBe(sample().house![0]!.look)
    const deed = box.one('deed', told.deed)!; await finishLogo(box, looks); expect(house(box)).toMatchObject({ look: '#fed22e', logo: { url: 'data:image/png;base64,SEEN' } }); expect(house(box).logo!.rough).toBeUndefined()
    const seen = box.one('deed', deed.id)!; expect(mayWrite(box, 'ines', { of: 'deed', was: deed, now: seen })).toBe(true); expect(mayWrite(box, 'ines', { of: 'deed', was: seen, now: { ...seen, changes: seen.changes.map((one) => ({ ...one, now: { ...(one.now as House), name: 'Mine' } })) } })).not.toBe(true)
    expect(takeBack(box, seen)).toBe('back'); expect(house(box).look).toBe(sample().house![0]!.look); expect(house(box).logo).toBeUndefined()
  })
  it('keeps the colour that was asked for, and stops asking when there is nothing to see', async () => {
    const box = open({ setup: 'alone' }); act(box, 'scout', 'set_up', { business: { logo: jpg, look: 'rose' } }); await finishLogo(box, looks); expect(house(box).look).toBe('rose')
    act(box, 'scout', 'set_up', { business: { logo: jpg } }); await finishLogo(box, async () => null); expect(house(box).logo).toMatchObject({ url: jpg }); expect(house(box).logo!.rough).toBeUndefined()
  })
})
describe('where others see it', () => {
  it('stands on the page outside in place of the name, with its colour and its letters', () => {
    const box = open(); box.patch('house', 'house', { look: '#f2541b', letters: 'round', logo: { ...logoFrom(PAWS).logo } })
    const on = { box, now: Date.now(), key: null, zone: 'UTC', href: (to: string) => to, pic: () => undefined, file: () => undefined } as unknown as Ctx, site = { id: 's', kind: 'front', key: 'k', on: true, by: 'ines', at: 0 } as unknown as Site
    const html = front(on, site); expect(html).toContain('data-look="own"'); expect(html).toContain('data-letters="round"'); expect(html).toContain('class="ws-o-logo"'); expect(html).toContain('alt="Common"'); expect(html).not.toMatch(/<h1[^>]*>Common</)
    expect(page(on, '')).toContain('--look-ah:')
  })
  it('gives every part of the kit the same colour', () => { expect(worn('#f2541b')['data-look']).toBe('own'); expect(wornTag('#f2541b', 'tall')).toContain('data-letters="tall"'); expect(colourOf('#f2541b')).toBe('#f2541b'); expect(colourOf('moss')).toMatch(/^#[0-9a-f]{6}$/) })
})

describe('two logos', () => {
  const A: Logo = { url: 'data:image/png;base64,AAAA', wide: 1, reads: 'light', one: '#0f5b3a', plain: true }, B: Logo = { url: 'data:image/png;base64,BBBB', wide: 4, reads: 'any', night: 'data:image/png;base64,BBBC' }
  it('are never mixed: a change takes the whole of one', () => {
    const was = { id: 'house', logo: A, look: 'moss' }, now = { ...was, logo: B, look: 'rose' }, sent = slim(was, now)
    expect(onto(sent.was, sent.now, was)).toEqual(now); expect(onto(sent.now, sent.was, now)).toEqual(was)
    const seen = { ...now, logo: { ...B, url: 'data:image/png;base64,BBBD', symbol: { url: 'data:image/png;base64,BBBE', wide: 1, reads: 'any' as const } } }; expect(onto(sent.now, sent.was, seen)!.logo).toEqual(A)
  })
})

describe('a logo on the colour of the business', () => {
  const GOLD: Logo = { url: '/gold.png', day: '/deep.png', flat: '/tones.png', wide: 1.3, reads: 'any', plain: true, colours: ['#be8f44', '#643a16'] }
  it('keeps its own colours where they are seen: gold on purple, no white tile and not one flat colour', () => {
    expect(seenOn(GOLD, '#2c103d')).toBe('night'); expect(onFrame('colour', undefined, GOLD, '#2c103d')).toBe('night')
    expect(logoDrawn(GOLD, 28, 'night')).toMatchObject({ url: '/gold.png', one: false, plate: false })
    expect(logoDrawn(GOLD, 28, 'day')).toMatchObject({ url: '/deep.png', plate: false })
  })
  it('is drawn in the colour of the words where they would be lost: gold on red, on yellow, or a logo of one colour', () => {
    for (const look of ['#c0392b', '#d9a441']) { expect(seenOn(GOLD, look)).toBeUndefined(); expect(onFrame('colour', undefined, GOLD, look)).toBe('colour') }
    expect(logoDrawn(GOLD, 28, 'colour')).toMatchObject({ one: true, plate: false, style: { '--logo': 'url("/tones.png")' } })
    expect(seenOn({ ...GOLD, one: '#be8f44' }, '#2c103d')).toBeUndefined(); expect(seenOn({ ...GOLD, colours: undefined }, '#2c103d')).toBeUndefined()
  })
  it('stands on night in a deep side bar, and on the page in any other', () => {
    expect(onFrame(groundOf({ frame: 'side', side: 'deep' }), undefined, GOLD)).toBe('night')
    for (const side of [undefined, 'soft'] as const) expect(onFrame(groundOf({ frame: 'side', side }), 'day', GOLD)).toBe('day')
    expect(groundOf({ frame: 'pale', side: 'deep' })).toBe('pale')  // it is the side bar's only
  })
  it('a dark logo on a dark colour needs its night version', () => {
    const dark: Logo = { url: '/a.png', wide: 1, reads: 'light', colours: ['#c98b3a'] }
    expect(seenOn(dark, '#2c103d')).toBeUndefined(); expect(seenOn({ ...dark, night: '/b.png' }, '#2c103d')).toBe('night')
  })
  it('gets a new icon on the phone when only that changed, and a picture of its own for the browser tab', () => {
    expect(iconStamp({ name: 'A', logo: GOLD, look: '#2c103d' })).not.toBe(iconStamp({ name: 'A', logo: { ...GOLD, colours: undefined }, look: '#2c103d' }))
    expect(isLogo({ ...GOLD, tab: '/tab.png' })).toBe(true); expect(isLogo({ ...GOLD, tab: 'javascript:alert(1)' })).toBe(false)
  })
})
