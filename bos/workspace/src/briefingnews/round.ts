// origin: own build. What the server does for News: twice an hour it asks the sources of the subjects an owner picked, and keeps the newest few of each.
// Nothing picked, the page off, or ZERO_EGRESS=1: nobody is asked anything. A feed that does not answer changes nothing of what came before.
import { createHash } from 'node:crypto'
import type { Box } from '../base/box.ts'
import type { Brought } from '../server/reach.ts'
import { isOn } from '../own/block.ts'
import type { NewsStory, NewsWent, NewsWrong } from './kinds.ts'
import { isPicked, sourcesOn, type Source } from './list.ts'
import { lettersOf, readFeed } from './read.ts'

export const EVERY = 30 * 60_000, KEPT = 14 * 86_400_000, EACH = 12, BIG = 2_000_000, SOON = 60_000
const PAGE = 'briefingnews', AT_ONCE = 4, WRONG = new Set(['address', 'inside', 'gone', 'large', 'slow'])
type Fetch = (address: string, most?: number, how?: { sealed?: boolean }) => Promise<Brought>
interface Round { box: Box; reach: Fetch | undefined; inTurn: <T>(run: () => Promise<T>) => Promise<T>; /** ZERO_EGRESS=1, asked each time. */ zero: () => boolean }
export const storyId = (source: string, head: string, href?: string): string => `${source}-${createHash('sha256').update(href ?? head).digest('hex').slice(0, 16)}`

export function openNews({ box, reach, inTurn, zero }: Round) {
  let busy = false
  /** The page is on no list while nothing may leave, and back as it was when that ends. */
  const stand = async (shut: boolean) => {
    const house = box.one('house', 'house'); if (!house) return
    const was = house.shut?.[PAGE], on = house.places.includes(PAGE) || house.places.includes(`+${PAGE}`), { [PAGE]: _gone, ...others } = house.shut ?? {}
    if (shut ? was !== undefined && !on : was === undefined) return
    await inTurn(async () => {
      if (shut) box.patch('house', 'house', { shut: { ...others, [PAGE]: was || on }, places: house.places.filter((one) => one !== PAGE && one !== `+${PAGE}`) })
      else box.patch('house', 'house', { shut: Object.keys(others).length ? others : undefined, ...(was ? { places: [...house.places, house.places.some((one) => !/^[-+]/.test(one)) ? PAGE : `+${PAGE}`] } : {}) })
      await box.settled()
    })
  }
  const read = async (one: Source, now: number): Promise<{ one: Source; name?: string; stories?: NewsStory[]; wrong?: NewsWrong }> => {
    try {
      const { bytes, type, at } = await reach!(one.url, BIG, { sealed: true }), feed = readFeed(lettersOf(bytes, type), { base: at, now, ...(one.zone === undefined ? {} : { zone: one.zone }) })
      if (!feed) return { one, wrong: 'feed' }
      const stories = feed.stories.map((each): NewsStory => ({ id: storyId(one.id, each.head, each.href), source: one.id, subject: one.subject, from: one.name, ...each, got: now })).filter((each) => (each.at ?? now) > now - KEPT)
      return { one, ...(feed.name ? { name: feed.name } : {}), stories: [...new Map(stories.map((each) => [each.id, each])).values()].sort((a, z) => (z.at ?? 0) - (a.at ?? 0)).slice(0, EACH) }
    } catch (error) { const why = (error as { why?: string }).why; return { one, wrong: why && WRONG.has(why) ? why as NewsWrong : 'gone' } }
  }
  return async function look(now = Date.now()): Promise<number> {
    if (busy) return 0
    busy = true
    try {
      const shut = zero(); await stand(shut)
      const house = box.one('house', 'house'), pick = box.one('newspick', 'house')
      if (shut || !reach || !house || !isOn(house, PAGE) || pick?.sample) return 0
      const wanted = isPicked(pick) ? sourcesOn(pick) : [], went = box.one('newsgot', 'house')?.went ?? {}
      const due = wanted.filter((one) => { const last = went[one.id]?.at ?? 0; return now - last >= EVERY || ((pick!.ask ?? 0) > last && now - last >= SOON) }), came: Awaited<ReturnType<typeof read>>[] = [], line = [...due]
      await Promise.all(Array.from({ length: Math.min(AT_ONCE, line.length) }, async () => { for (let one = line.shift(); one; one = line.shift()) came.push(await read(one, now)) }))
      const sweep = box.all('newsstory').some((one) => !wanted.some((each) => each.id === one.source)) || Object.keys(went).some((id) => !wanted.some((each) => each.id === id))
      if (!came.length && !sweep) return 0
      await inTurn(async () => {
        // Asked for while the lines were open: only what is still wanted now is kept.
        const still = box.one('newspick', 'house'), ids = new Map((isPicked(still) && !still.sample ? sourcesOn(still) : []).map((one) => [one.id, one.url])), next: Record<string, NewsWent> = Object.fromEntries(Object.entries(box.one('newsgot', 'house')?.went ?? {}).filter(([id]) => ids.has(id)))
        box.together(() => {
          for (const one of box.all('newsstory')) if (!ids.has(one.source)) box.drop('newsstory', one.id)
          for (const { one, name, stories, wrong } of came) {
            if (ids.get(one.id) !== one.url) continue
            const called = name ?? next[one.id]?.name, good = stories ? now : next[one.id]?.good
            next[one.id] = { at: now, ...(good ? { good } : {}), ...(wrong ? { wrong } : {}), ...(called ? { name: called } : {}) }
            if (!stories) continue
            const fresh = new Map(stories.map((each) => [each.id, each]))
            for (const old of box.all('newsstory')) if (old.source === one.id) { const now = fresh.get(old.id); if (!now) box.drop('newsstory', old.id); else if (now.head === old.head && now.text === old.text) fresh.delete(old.id); else fresh.set(old.id, { ...now, got: old.got }) }
            for (const each of fresh.values()) box.put('newsstory', each)
          }
          box.put('newsgot', { id: 'house', went: next })
        })
        await box.settled()
      })
      return came.length
    } finally { busy = false }
  }
}
