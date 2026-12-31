// origin: own build. The paper of quests and of practice: a hole for each time a quest asks for, inside its sheet; a shape for every quest;
// and a customer whose face goes with what was said to them.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Person, Quest } from '../workspace/src/base/model.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { moodOf, PARTS, replyTo } from '../workspace/src/coach/play.ts'
import { CUTS, cutNamed, HIGH, holesFor, inArch, MOST, MOST_SMALL, paperOf, WIDE, type Cut } from '../src/papercut/cuts.ts'
import { PUPPETS, type Piece } from '../src/papercut/puppets.ts'
import { cutOf } from '../workspace/src/quests/cut.ts'
import { WORKS } from '../workspace/src/quests/measures.ts'
import { wrongQuest } from '../workspace/src/quests/quests.ts'

const shapes = Object.keys(CUTS) as Cut[], counts = Array.from({ length: MOST }, (_, n) => n + 1)
describe('a quest as a sheet of paper', () => {
  it('has a hole for each time it asks for, none outside the sheet and none over another', () => {
    for (const need of counts) {
      const all = holesFor(need); expect(all).toHaveLength(need)
      for (const { x, y, size } of all) { expect(x - size / 2).toBeGreaterThanOrEqual(0); expect(x + size / 2).toBeLessThanOrEqual(WIDE); expect(y - size / 2).toBeGreaterThanOrEqual(0); expect(y + size / 2).toBeLessThanOrEqual(HIGH); expect(size).toBeGreaterThan(16); if (need > 1) expect(inArch(x - size / 2, y - size / 2) && inArch(x + size / 2, y - size / 2), `${need} in the arch`).toBe(true) }
      all.forEach((a, n) => all.slice(n + 1).forEach((b) => expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), `${need}`).toBeGreaterThanOrEqual(a.size)))
    }
  })
  it('is one big hole the light rises in, when it asks for more than can be cut', () => { expect(holesFor(MOST + 1)).toHaveLength(1); expect(holesFor(1000)).toHaveLength(1); expect(holesFor(13, MOST_SMALL)).toHaveLength(1); expect(holesFor(12, MOST_SMALL)).toHaveLength(12); expect(holesFor(0)).toHaveLength(1) })
  it('knows a shape and a paper for everything the app counts, and for what it does not know', () => {
    for (const what of WORKS) expect(shapes, what).toContain(cutOf({ counts: { by: 'app', what } }))
    expect(cutOf({ counts: { by: 'eye' } })).toBe('star'); expect(cutOf({ cut: 'vase', counts: { by: 'eye' } })).toBe('vase'); expect(cutOf({ cut: 'toString', counts: { by: 'eye' } })).toBe('star')
    for (const cut of shapes) expect(paperOf(cut), cut).toMatch(/^#[0-9a-f]{6}$/i); expect(new Set(shapes.map(paperOf)).size).toBe(shapes.length)
  })
  it('takes only a shape there is', () => {
    const boss = { id: 'boss', name: 'Boss', access: 'owner', role: '', team: '', email: '', presence: 'here' } as Person, here = new Box(memorySource(), { house: [{ id: 'house', name: 'Test', look: 'harbour', mode: 'light', currency: 'EUR', zone: 'Europe/Berlin', lang: 'en', ground: '', places: ['quests'], me: 'boss' }], person: [boss] } as never)
    const one = (cut?: string): Quest => ({ id: 'q', name: 'Shelf', for: {}, per: 'day', need: 1, counts: { by: 'eye' }, minutes: 5, from: '2026-10-21', by: 'boss', at: 1, cut })
    const plain = wrongQuest(here, boss, null, one()); expect(wrongQuest(here, boss, null, one('shelf'))).toBe(plain); expect(plain).toBeUndefined()
    expect(wrongQuest(here, boss, null, one('dragon'))).toBeTruthy(); expect(cutNamed(undefined)).toBe(false)
  })
})

describe('a practice customer', () => {
  const talk = (id: string, words: string[], lang: 'en' | 'vi') => {
    const part = PARTS.find((one) => one.id === id)!, said = [{ by: 'them' as 'them' | 'me', words: part.first[lang === 'vi' ? 1 : 0] }], moods = [moodOf(part, said, lang)]
    for (const one of words) { said.push({ by: 'me', words: one }); const back = replyTo(part, said, lang); said.push({ by: 'them', words: back.words }); moods.push(moodOf(part, said, lang, back.end)); if (back.end) break }
    return moods
  }
  it('comes in as they are, warms to something exact, and is glad when it is said again', () => {
    for (const { id } of PARTS) expect(talk(id, ['I will do it today at three.', 'Yes. Tomorrow at ten I call you.'], 'en'), id).toEqual(['first', 'heard', 'glad'])
    expect(talk('late', ['Trước trưa ngày mai chị nhận được ạ.', 'Em sẽ gọi lại lúc ba giờ.'], 'vi')).toEqual(['first', 'heard', 'glad'])
  })
  it('doubts words that say nothing, and goes', () => { for (const { id } of PARTS) for (const lang of ['en', 'vi'] as const) expect(talk(id, ['ok', 'hm', 'ok', 'hm'], lang), id).toEqual(['first', 'doubt', 'doubt', 'gone']) })
  it('has a puppet, with a mouth for every mood and nothing without a place to turn', () => {
    const flat = (all: Piece[]): Piece[] => all.flatMap((one) => [one, ...flat(one.in ?? [])])
    for (const { id } of PARTS) { const all = flat(PUPPETS[id]!.pieces); for (const is of ['cp-m-cross', 'cp-m-calm', 'cp-m-glad', 'cp-head', 'cp-brow', 'cp-lid']) expect(all.some((one) => one.is === is), `${id} ${is}`).toBe(true); for (const one of all) if (one.is && /head|ear|brow|lid|blink|mouth$/.test(one.is)) expect(one.pin, `${id} ${one.is}`).toBeTruthy() }
    expect(Object.keys(PUPPETS).sort()).toEqual(PARTS.map((one) => one.id).sort())
  })
})

describe('rows that reach to the edge of the page', () => {
  it('go no further than the page\'s own margin: a phone page would slide sideways', () => {
    for (const file of ['lantern.css', 'sheet.css']) for (const [, side] of readFileSync(new URL(`../src/papercut/${file}`, import.meta.url), 'utf8').matchAll(/margin(?:-inline)?: ([^;]*)/g)) expect(side, file).not.toMatch(/\s-\d+px(?=\s+(?:0|-?\d+px)$)/)
    expect(readFileSync(new URL('../src/papercut/lantern.css', import.meta.url), 'utf8')).toContain('--side: min(28px, var(--pad, 28px))')
  })
})
