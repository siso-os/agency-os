// The background nobody chose (bos/src/backdrops): it holds still for a person, follows the day, and takes the kit's own
// pictures when asked. The colours are proved in looks.test.ts.
import { describe, expect, it } from 'vitest'
import { TRADES, autoBackdrop, resolveTrade } from '../src/backdrops/auto-backdrop.ts'
import { keepBackdrop, openBackdrop } from '../src/backdrops/keep.ts'
import { GROUNDS } from '../src/pictures/index.ts'

const at = (hour: number, day = 23) => new Date(2026, 11, day, hour)

describe('a background chosen for you', () => {
  it('is the same one every day at the same hour, and not the same for everybody', () => {
    const one = autoBackdrop({ trade: 'cafe', person: 'lan', now: at(9) })
    expect(autoBackdrop({ trade: 'cafe', person: 'lan', now: at(9, 24) })).toEqual(one)
    const names = ['lan', 'an', 'minh', 'hoa', 'tuan'].map((person) => { const got = autoBackdrop({ trade: 'cafe', person, now: at(9) }); return got.kind === 'drawn' ? got.name : got.kind })
    expect(new Set(names).size).toBeGreaterThan(1)
  })
  it('is light while people work and deep in the evening, unless told to hold one strength', () => {
    expect(autoBackdrop({ now: at(9) }).tone).toBe('wash')
    expect(autoBackdrop({ now: at(20) }).tone).toBe('deep')
    expect(autoBackdrop({ now: at(20), tone: 'paper' }).tone).toBe('paper')
  })
  it('names only pictures that ship with the kit', () => {
    const have = new Set(GROUNDS.map((ground) => ground.name))
    expect(Object.values(TRADES).flatMap((trade) => trade.pictures).filter((name) => !have.has(name))).toEqual([])
    expect(autoBackdrop({ trade: 'law', from: 'pictures', now: at(9) }).kind).toBe('picture')
    expect(autoBackdrop({ trade: 'law', from: 'both', now: at(13) }).kind).toBe('drawn')
  })
})

describe('keeping a ground', () => {
  it('keeps a kit picture by name, a drawing by name, and gives both back', () => {
    const picture = GROUNDS[0]!
    const kept = keepBackdrop({ kind: 'picture', url: picture.url, side: picture.side, dim: 0.2 })
    expect(kept).toEqual({ kind: 'kit', name: picture.name, dim: 0.2 })
    expect(openBackdrop(kept)).toEqual({ kind: 'picture', url: picture.url, side: picture.side, dim: 0.2 })
    expect(openBackdrop(keepBackdrop({ kind: 'drawn', name: 'dunes', tone: 'deep', moving: true }))).toEqual({ kind: 'drawn', name: 'dunes', tone: 'deep', moving: true })
    expect(openBackdrop(keepBackdrop({ kind: 'plain', tone: 'wash' }))).toEqual({ kind: 'plain', tone: 'wash' })
  })
  it('keeps your own picture whole, and answers null for one this version does not know', () => {
    const own = 'data:image/webp;base64,AAAA'
    expect(openBackdrop(keepBackdrop({ kind: 'picture', url: own, side: 'light', focus: [10, 20] }))).toMatchObject({ kind: 'picture', url: own, side: 'light', focus: [10, 20] })
    expect(openBackdrop({ kind: 'kit', name: 'gone' })).toBeNull()
    expect(openBackdrop({ kind: 'drawn', name: 'gone' })).toBeNull()
    expect(openBackdrop(null)).toBeNull()
  })
  it('finds the trade in a longer name', () => {
    expect(resolveTrade('law-firms')).toBe('law')
    expect(resolveTrade('Aviation parts distribution')).toBe('yard')
    expect(resolveTrade('youtube-creators')).toBe('studio')
    expect(resolveTrade('something new')).toBe('office')
  })
})
