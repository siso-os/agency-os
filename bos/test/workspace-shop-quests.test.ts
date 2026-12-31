// origin: own build. The made-up shop's quests and coaching: a history the app counts the same way, a morning with one thing left, and a page with something on it in both languages.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { PARTS, replyTo } from '../workspace/src/coach/play.ts'
import { cutNamed } from '../src/papercut/cuts.ts'
import { mineOf, reachedNow, toSpend } from '../workspace/src/quests/quests.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

describe.each([['an afternoon, English', '2026-12-30T13:00Z', 'en'], ['early on a Monday, Vietnamese', '2026-12-28T06:10Z', 'vi']] as const)('the shop on %s', (_, at, lang) => {
  const now = Date.parse(at), open = shop({ now, house: { lang } }).then((held) => ({ held, box: new Box(memorySource(), held as never) }))
  it('has both places on, and nothing in them that is not there yet', async () => {
    const { held } = await open, people = new Set(held.person!.map((one) => one.id)), quests = new Set(held.quest!.map((one) => one.id))
    expect(held.house![0]!.places).toEqual(expect.arrayContaining(['+quests', '+coach']))
    for (const one of held.questdone!) { expect(one.at, one.id).toBeLessThanOrEqual(now); expect(people.has(one.who), one.who).toBe(true); expect(quests.has(one.quest), one.quest).toBe(true); for (const each of one.proof ?? []) if (each.file) expect(held.file!.some((file) => file.id === each.file), each.file).toBe(true) }
    for (const one of [...held.practice!, ...held.score!, ...held.treat!]) expect(one.at, one.id).toBeLessThanOrEqual(now)
    for (const one of held.quest!) if (one.cut) expect(cutNamed(one.cut), one.cut).toBe(true)
  })
  it('was counted the way the app counts: opening it finds nothing new', async () => {
    const { held, box } = await open
    for (const one of held.person!.filter((each) => !each.agent)) expect(reachedNow(box, one.id, now), one.id).toEqual([])
  })
  it('leaves the owner one quest today, something to look at, and lanterns lit and dark', async () => {
    const { held, box } = await open, mine = mineOf(box, box.me, now), left = toSpend(box, box.me), shelf = held.house![0]!.game!.shelf!
    expect(mine.day).toHaveLength(3); expect(mine.day.filter((one) => one.is === 'open').length).toBeGreaterThan(0)
    expect(held.questdone!.filter((one) => one.proof?.length && !one.seen)).toHaveLength(3)
    expect(shelf.some((one) => one.points <= left)).toBe(true); expect(shelf.some((one) => one.points > left)).toBe(true)
  })
  it('kept practice talks the script would really have given', async () => {
    const { held } = await open, talks = held.practice!.filter((one) => one.how === 'talk'); expect(talks.length).toBeGreaterThan(1)
    for (const talk of talks) { const part = PARTS.find((one) => one.title.includes(talk.name))!; expect(part, talk.name).toBeTruthy(); talk.said!.forEach((one, n) => { if (n && one.by === 'them') expect(one.words, talk.id).toBe(replyTo(part, talk.said!.slice(0, n), lang).words) }) }
  })
})
