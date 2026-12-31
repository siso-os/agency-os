// @vitest-environment jsdom
// What an agent does for marketing: reads what is worth saying, writes a post and the words of products. Nothing is out, or on a product, without a person.
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { goodsOf } from '../workspace/src/till/goods.ts'
import { placeOf } from '../workspace/src/marketing/copy/batch.ts'
import { sample } from '../workspace/src/sample.ts'

beforeEach(() => setLocale('en'))
const open = () => {
  const held = sample(), sold = held.table!.find((one) => one.sell)!, text = { id: 'about-it', name: 'About it', type: 'long' as const }, size = { id: 'its-size', name: 'Width', type: 'text' as const }
  held.table = held.table!.map((one) => (one.id === sold.id ? { ...one, fields: [...one.fields, text, size], sell: { ...one.sell!, words: text.id, facts: [size.id] } } : one)); return new Box(memorySource(), { ...held, deed: [], copy: [] })
}
const say = (box: Box, input: unknown = {}) => act(box, 'scout', 'market', input), WORDS = 'Made by hand early in the morning and still warm when the doors open, with a crust that sings when you press it.'
describe('marketing for agents', () => {
  it('alone, says what lacks words, which pages there are and what the adverts need', () => { const box = open(), { text, wrong } = say(box), good = goodsOf(box)[0]!; expect(wrong, text).toBeFalsy(); expect(text).toContain('Without words or facts'); expect(text).toContain(`row/${good.id}`); expect(text).toContain('Pages: '); expect(text).toContain('Adverts, figures up to') })
  it('writes a post that waits for a yes, and one that lacks something stays a draft', () => {
    const box = open(), before = box.all('pitch').length, told = say(box, { post: 'Fresh from the oven at eight. Come by.' }); expect(told.wrong, told.text).toBeFalsy(); const made = box.all('pitch').at(-1)!; expect(box.all('pitch')).toHaveLength(before + 1); expect(made).toMatchObject({ state: 'asks', by: 'scout' }); expect(made.to.every((one) => one.state === 'waits')).toBe(true)
    expect(say(box, { post: 'x', when: 'soon' }).text).toContain('2026-12-24 19:30'); expect(say(box, { post: 'x', on: 'Nowhere' }).text).toContain('There is no page called')
  })
  it('hands in words and facts for a product, which stay off it; what is made up is refused with the reason', () => {
    const box = open(), good = goodsOf(box)[0]!, told = say(box, { words: { [`row/${good.id}`]: { words: WORDS, Width: '20 cm' } } }); expect(told.wrong, told.text).toBeFalsy(); expect(box.all('copy')).toMatchObject([{ good: good.id, state: 'asks', words: WORDS, facts: { 'its-size': '20 cm' }, by: 'scout' }]); expect(placeOf(box, good.id)!.row.values['about-it']).toBeUndefined()
    const bad = say(box, { words: { [`row/${good.id}`]: { words: `${WORDS} The best in town, 800 g.` } } }); expect(bad.wrong).toBe(true); expect(bad.text).toMatch(/nobody gave this figure “800”/); expect(bad.text).toMatch(/nothing proves this “The best/); expect(box.all('copy')[0]!.words).toBe(WORDS)
    expect(say(box, { words: { [`row/${good.id}`]: { Price: '1' } } }).wrong).toBe(true)
  })
})
