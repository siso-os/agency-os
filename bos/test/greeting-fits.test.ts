// The greeting never breaks inside "Good afternoon": smaller letters first, then a line of its own for the name, and only a name breaks.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Hello } from '../workspace/src/home/hello.tsx'
import { LEAST, fitOf } from '../workspace/src/home/use-fit.ts'

const NORA = { greets: 370, space: 13, name: 117 }
describe('the greeting takes the room it has', () => {
  it('stands on one line at full size where there is room', () => expect(fitOf(NORA, 740)).toEqual({ size: 1, on: 'one' }))
  it('gets smaller on one line before it breaks', () => {
    const { size, on } = fitOf(NORA, 400); expect(on).toBe('one'); expect(size).toBeCloseTo(.8); expect(size).toBeGreaterThanOrEqual(LEAST)
  })
  it('then gives the name a line of its own, the letters large again', () => expect(fitOf(NORA, 368)).toEqual({ size: 368 / 370, on: 'two' }))
  it('on a phone the name always has its own line', () => expect(fitOf(NORA, 740, true)).toEqual({ size: 1, on: 'two' }))
  it('breaks a very long name between its words, never the greeting', () => {
    const long = fitOf({ ...NORA, name: 1400 }, 368); expect(long).toEqual({ size: LEAST, on: 'many' })
    expect(fitOf({ ...NORA, name: 1400 }, 120)).toEqual({ size: 120 / 370, on: 'many' })
  })
  it('whatever the room, nothing is wider than it but a name that breaks', () => {
    for (let room = 90; room < 1200; room += 7) for (const name of [0, 60, 117, 420, 1400]) for (const stacks of [true, false]) {
      const { size, on } = fitOf({ ...NORA, name }, room, stacks); expect(size).toBeLessThanOrEqual(1); expect(NORA.greets * size).toBeLessThanOrEqual(room + 1e-6)
      if (on === 'one') expect((name ? NORA.greets + NORA.space + name : NORA.greets) * size).toBeLessThanOrEqual(room + 1e-6)
      if (on === 'two') expect(name * size).toBeLessThanOrEqual(room + 1e-6)
    }
  })
  it('without a name is the greeting alone, at the size that fits', () => { expect(fitOf({ ...NORA, name: 0 }, 185)).toEqual({ size: .5, on: 'one' }) })
})
it('is read out as one sentence, with the name warm on a phone', () => {
  const words = (html: string) => html.replace(/<[^>]*>/g, '')
  const desk = renderToStaticMarkup(createElement(Hello, { greets: 'Good afternoon', name: 'Nora' })), phone = renderToStaticMarkup(createElement(Hello, { greets: 'Chào buổi chiều', name: 'Phương', warm: true }))
  expect(words(desk)).toBe('Good afternoon, Nora'); expect(words(phone)).toBe('Chào buổi chiều, Phương'); expect(phone).toContain('<em>Phương</em>')
  expect(words(renderToStaticMarkup(createElement(Hello, { greets: 'Good evening', name: '' })))).toBe('Good evening')
})
