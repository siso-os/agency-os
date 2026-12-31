// The made-up shop as it is found: three pages to put right, whatever the day, and everything in it something the server would have let somebody write.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { heardIn, waitsIn } from '../workspace/src/found/heard.ts'
import { usesOf, wrongMoved } from '../workspace/src/found/moved.ts'
import { answersIn, isReady, pagesIn, standIn } from '../workspace/src/found/pages.ts'
import { daysFrom, isDue, lastOf, wrongWords } from '../workspace/src/found/phrase.ts'
import { byPress } from '../workspace/src/found/list.tsx'
import { wrongLeaf } from '../workspace/src/found/leaf.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

describe.each(['en', 'vi'] as const)('the made-up shop in %s', (lang) => {
  let box: Box; const now = new Date(2026, 5, 16, 15, 20).getTime(), today = dayKey(now)
  beforeAll(async () => { box = new Box(memorySource(), (await shop({ now, pictures: '/pics', house: { lang, currency: lang === 'vi' ? 'VND' : 'USD' } })) as Held) }, 60_000)
  it('asks once per supplier in the sample payment run', () => {
    const names = box.all('bill').filter(one => one.run === 'run-1').map(one => one.who)
    expect(names.length).toBeGreaterThan(1)
    expect(new Set(names).size).toBe(names.length)
  })
  it('has three pages to put right, each with one press', () => { const stand = standIn(box)!, bad = pagesIn(box, stand).filter((one) => !isReady(one)); expect(bad).toHaveLength(3); for (const one of bad) for (const each of one.wrong) expect(byPress(stand, one, each), JSON.stringify(each)).toBe(true) })
  it('has twelve words with a year behind them, for pages that are there', () => {
    const pages = new Set(pagesIn(box).map((one) => one.id)), all = box.all('phrase'); expect(all).toHaveLength(12)
    for (const one of all) { expect(pages.has(one.page!), one.words).toBe(true); expect(wrongWords(one.words, all, one.id)).toBeUndefined(); const days = one.stands.map((each) => each.day); expect([...days].sort()).toEqual(days); expect(new Set(days).size).toBe(days.length); expect(daysFrom(days[0]!, today)).toBeGreaterThan(330); expect(lastOf(one)!.day <= today).toBe(true) }
    const due = all.filter((one) => isDue(one, today)).length; expect(due).toBeGreaterThan(0); expect(due).toBeLessThan(12)
  })
  it('has two old addresses that lead somewhere, a guide in the shop language and eight reviews with one waiting', () => {
    const moved = box.all('moved'); expect(moved).toHaveLength(2); for (const one of moved) { expect(wrongMoved(one, moved.filter((each) => each !== one), answersIn(box)), one.from).toBeUndefined(); expect(usesOf(one)).toBeGreaterThan(5) }
    const [leaf] = box.all('leaf'); expect(wrongLeaf(box, leaf!)).toBeUndefined(); expect(Object.keys(leaf!.docs)).toEqual([lang]); expect(box.all('doc').filter(one => one.id.startsWith('guide-')).map(one => one.id)).toEqual([leaf!.docs[lang]]); for (const id of Object.values(leaf!.docs)) expect(JSON.stringify(box.one('doc', id)!.body)).not.toMatch(/\{\w+\}/)
    const heard = [...heardIn(box, standIn(box)!.goods).values()]; expect(waitsIn(box)).toHaveLength(1); expect(heard.reduce((n, one) => n + one.shown.length, 0)).toBe(7)
  })
})
