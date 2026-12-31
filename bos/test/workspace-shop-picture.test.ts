import { describe, expect, it } from 'vitest'
import {
  fitMoneyRow,
  PICTURE_ROOM_H,
  PICTURE_W,
  pictureFileName,
  pictureLive,
  placePieces,
  wrapLines,
} from '../workspace/src/shop/picture.ts'

// Fixed-width meter: 10px per character so line-break math is exact and deterministic.
const mono = (s: string) => s.length * 10

describe('room picture layout', () => {
  it('places standing, wall, and hanging pieces to the room scale on a 1080px canvas', () => {
    const [kettle, mirror, lamp] = placePieces(
      [
        { id: 'kettle', name: 'Tall kettle', price: '$65', x: 25, y: 10, wide: 20, shape: 0.5, alone: true, src: 'https://img.example/kettle.webp' },
        { id: 'mirror', name: 'Arch mirror', price: '$90', x: 50, y: 50, wall: true, wide: 40, shape: 1, cut: [10, 10, 80, 80], src: 'https://img.example/mirror.webp' },
        { id: 'lamp', name: 'Pendant', price: '$120', x: 75, hangs: true, wide: 30, shape: 1, alone: true, src: 'https://img.example/lamp.webp' },
      ],
      200,
    )
    const cm = PICTURE_W / 200
    expect(kettle).toMatchObject({
      w: 20 * cm,
      h: 40 * cm,
      footX: 270,
      footY: PICTURE_ROOM_H * 0.9,
      x: 270 - (20 * cm) / 2,
      y: PICTURE_ROOM_H * 0.9 - 40 * cm,
      crop: null,
      alone: true,
      hangs: false,
      wall: false,
    })
    expect(kettle!.shadowHalf).toBeGreaterThan(0)

    expect(mirror).toMatchObject({
      wall: true,
      shadowHalf: 0,
      crop: [10, 10, 80, 80],
      alone: false,
    })

    expect(lamp).toMatchObject({
      hangs: true,
      wall: true,
      shadowHalf: 0,
      y: Math.round((60 * PICTURE_W) / 1440),
      footY: Math.round((60 * PICTURE_W) / 1440),
    })
  })

  it('uses crop aspect ratio when a non-alone photo supplies cut coordinates', () => {
    const [sofa] = placePieces(
      [{ id: 'sofa', name: 'Low sofa', price: '$900', x: 50, y: 15, wide: 200, shape: 1, cut: [0, 25, 100, 50] }],
      400,
      1000,
      600,
    )
    // wide = 200 * (1000 / 400) = 500; cropped aspect = (100 * 1) / 50 = 2; h = 250.
    expect(sofa!.w).toBe(500)
    expect(sofa!.h).toBe(250)
    expect(sofa!.footY).toBe(600 * 0.85)
    expect(sofa!.y).toBe(600 * 0.85 - 250)
  })

  it('wraps lines at word boundaries and splits a single overlong word cleanly', () => {
    expect(wrapLines('Cast iron dutch oven in evergreen', 140, mono)).toEqual([
      'Cast iron',
      'dutch oven in',
      'evergreen',
    ])
    expect(wrapLines('Supercalifragilistic', 80, mono)).toEqual(['Supercal', 'ifragili', 'stic'])
    expect(wrapLines('   ', 100, mono)).toEqual([])
  })

  it('never cuts a price or sum, stacking the label when the value is wide', () => {
    const normal = fitMoneyRow('Stand mixer in evergreen', '$249', 400, 20, mono, mono)
    expect(normal.stacked).toBe(false)
    expect(normal.valueText).toBe('$249')
    expect(normal.labelLines).toEqual(['Stand mixer in evergreen'])

    const longSum = fitMoneyRow('8 things come to', '123.456.789 ₫', 260, 24, mono, (s) => s.length * 16)
    expect(longSum.stacked).toBe(true)
    expect(longSum.valueText).toBe('123.456.789 ₫')
    expect(longSum.labelLines.length).toBeGreaterThanOrEqual(1)
  })

  it('sanitizes room ids into PNG filenames', () => {
    expect(pictureFileName('kitchen')).toBe('room-kitchen.png')
    expect(pictureFileName('My Room / #2!')).toBe('room-my-room-2.png')
    expect(pictureFileName('!!!')).toBe('room.png')
  })

  it('ships self-contained serialized helpers that run without module scope', () => {
    for (const fn of [placePieces, wrapLines, fitMoneyRow, pictureFileName, pictureLive]) {
      expect(fn.toString()).not.toMatch(/__vite|import\(/)
      expect(() => new Function(`return ${fn.toString()}`)).not.toThrow()
    }
    const standaloneWrap = new Function(`return (${wrapLines.toString()})`)() as typeof wrapLines
    const standaloneFit = new Function(`return (${fitMoneyRow.toString()})`)() as typeof fitMoneyRow
    expect(standaloneFit('Tall kettle', '$89', 400, 20, mono, mono, standaloneWrap)).toEqual({
      stacked: false,
      labelLines: ['Tall kettle'],
      valueText: '$89',
    })
  })
})
