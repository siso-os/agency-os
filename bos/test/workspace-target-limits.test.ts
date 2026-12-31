// Beside the month's goal a target may have a weekly goal and a daily limit. A post over the limit is asked about, never refused.
import { expect, it } from 'vitest'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import { agencyOps } from '../workspace/src/sample/agency-ops.ts'
import { judge } from '../workspace/src/server/sight.ts'
import { addPost, setTarget } from '../workspace/src/targets/acts.ts'
import { outInWeek, overDay } from '../workspace/src/targets/kept.ts'

/** A Wednesday at noon, and the month it is in. */
const WED = Date.parse('2026-12-09T12:00:00Z'), DAY = 86_400_000
const ready = () => {
  const box = new Box(memorySource(), agencyOps({ lang: 'en', currency: 'GBP' }, { examples: true }))
  for (const one of box.all('posttarget')) box.drop('posttarget', one.id)
  for (const one of box.all('clientpost')) box.drop('clientpost', one.id)
  const account = box.all('viewaccount')[0]!
  const said = { client: account.client, account: account.id, month: '2026-12', zone: 'Europe/London', many: 8 }
  return { box, account, said, target: () => box.all('posttarget')[0]! }
}
const out = (box: Box, account: string, id: string, on: number) => box.put('clientpost', { id, client: box.one('viewaccount', account)!.client, account, form: 'post', words: id, state: 'published', post: id, on, checked: { by: 'bruno', at: on }, by: box.me, at: on })

it('keeps a weekly goal and a daily limit, whole numbers or nothing', () => {
  const { box, said, target } = ready()
  expect(setTarget(box, { ...said, week: 3, day: 1 })).toBeUndefined()
  expect([target().week, target().day]).toEqual([3, 1])
  expect(judge(box, box.me, { of: 'posttarget', was: null, now: { ...target(), id: 'other', month: '2027-01' } })).toBe(true)
  expect(setTarget(box, { ...said, week: 2.5 }, target())).toBe('INVALID_TARGET_COUNT')
  expect(setTarget(box, { ...said, day: 2 }, target())).toBeUndefined()
  expect([target().week, target().day]).toEqual([undefined, 2])
})

it('counts what went out this week, Monday to Sunday', () => {
  const { box, account, said, target } = ready()
  setTarget(box, { ...said, week: 3 })
  out(box, account.id, 'mon', WED - 2 * DAY); out(box, account.id, 'wed', WED); out(box, account.id, 'last-sun', WED - 3 * DAY)
  expect(outInWeek(target(), box.all('clientpost'), box.all('viewsnap'), WED)).toBe(2)
})

it('asks about a post over the day\u2019s limit and still takes it', () => {
  const { box, account, said } = ready()
  setTarget(box, { ...said, day: 1 })
  const asked = () => overDay(box.all('posttarget'), box.all('clientpost'), { account: account.id, on: WED })
  expect(asked()).toBeUndefined()
  out(box, account.id, 'first', WED - 3_600_000)
  expect(asked()).toEqual({ had: 1, limit: 1 })
  expect(overDay(box.all('posttarget'), box.all('clientpost'), { id: 'first', account: account.id, on: WED })).toBeUndefined()
  expect(addPost(box, { account: account.id, form: 'post', words: 'Second', state: 'published', link: 'https://posts.example/second', on: WED }, WED)).toBeUndefined()
})
