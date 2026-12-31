// What needs a person now, once: one order, one count wherever it is shown, and what an agent has in hand told apart.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { countFor } from '../workspace/src/asks.ts'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Person, Start } from '../workspace/src/base/model.ts'
import { byWhen } from '../workspace/src/base/by-when.ts'
import { byNeed, lastOf, nextDay, once, rankOf } from '../workspace/src/base/need.ts'
import { bellSays } from '../workspace/src/bell/bell.tsx'
import { sentenceOf, whyFirst } from '../workspace/src/home/sentence.ts'
import { busyFor } from '../workspace/src/mine/busy.ts'
import { askAll, isWhole, needsOf, placed } from '../workspace/src/needs.ts'
import { present, taking } from '../workspace/src/own/block.ts'
import { OWN } from '../workspace/src/own/find.ts'
import { asThem } from '../workspace/src/roles/open.ts'
import { closedTo, openTo, pagesOf } from '../workspace/src/roles/pages.ts'
import { sample } from '../workspace/src/sample.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const NOW = Date.now(), HOUR = 3_600_000, DAY = 24 * HOUR
beforeAll(async () => { setLocale('en'); await bringAsks() })
/** The places somebody has, as the page works them out. */
const placesOf = (box: Box) => { const house = box.one('house', 'house')!, me = box.one('person', box.me)!; return taking(present(openTo(box.all('role').length ? pagesOf(box, me) : null, modulesFor('en'), house.trial && closedTo(box, me)), { places: house.places }, OWN)) }
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: '', access: 'member', ...part })
const team = () => { const box = new Box(memorySource(), bare({ name: 'Test' })); for (const one of [person('hana'), person('leo', { boss: 'me' }), person('scout', { agent: true, boss: 'me' }), person('pip', { agent: true, boss: 'hana' })]) box.put('person', one); return box }
const task = (box: Box, id: string, part: Record<string, unknown>) => {
  if (!box.one('table', 'jobs')) box.put('table', { id: 'jobs', name: 'Jobs', one: 'job', icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'person' }, { id: 'due', name: 'Due', type: 'date' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'open', label: 'Open', tone: 'idle' }, { id: 'done', label: 'Done', tone: 'ok', done: true }] }] } as never)
  box.put('row', { id, table: 'jobs', order: 1, by: 'me', at: 1, made: 1, values: { state: 'open', ...part } } as never)
}
const day = (n: number) => { const at = new Date(NOW + n * DAY); return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}` }

describe('what stands first', () => {
  const one = (id: string, part: Partial<Parameters<typeof rankOf>[0]> = {}) => ({ id, at: NOW - HOUR, href: `#/${id}`, ...part })
  it('harm to a person, money, somebody who waits, late, the rest', () => {
    const all = [one('rest'), one('late', { until: NOW - DAY }), one('answer', { by: 'hana' }), one('money', { need: 'money', by: 'hana' }), one('harm', { need: 'harm' })]
    expect(all.sort(byNeed(NOW, 'me')).map(({ id }) => id)).toEqual(['harm', 'money', 'answer', 'late', 'rest'])
  })
  it('inside each, the one that waits longest; a time nobody knows is never taken for a young one', () => {
    const all = [one('hour', { by: 'hana' }), one('week', { by: 'leo', at: NOW - 7 * DAY }), one('unknown', { by: 'leo', at: Number.NaN }), one('day', { by: 'leo', at: NOW - DAY })]
    expect(all.sort(byNeed(NOW, 'me')).map(({ id }) => id)).toEqual(['unknown', 'week', 'day', 'hour'])
  })
  it('of the answers, those that have to be given today before the one that waits longest; tomorrow is not today', () => {
    const today = nextDay(NOW) - 1, all = [one('week', { by: 'leo', at: NOW - 7 * DAY }), one('today', { by: 'hana', until: today }), one('tomorrow', { by: 'hana', until: today + 1 }), one('over', { by: 'hana', until: NOW - 2 * DAY }), one('harm', { need: 'harm' })]
    expect(all.sort(byNeed(NOW, 'me')).map(({ id }) => id)).toEqual(['harm', 'over', 'today', 'week', 'tomorrow'])
    expect(lastOf(one('mine', { until: NOW - DAY }), NOW, 'me')).toBe(NOW - DAY); expect(lastOf(one('money', { need: 'money', until: NOW - DAY }), NOW, 'me')).toBeUndefined()
  })
  it('says by when in words: the day, the hour, or how late it is', () => {
    const noon = new Date(NOW).setHours(12, 30, 0, 0), start = new Date(NOW).setHours(0, 0, 0, 0)
    expect([start, noon, nextDay(NOW) - 1].map((at) => byWhen(at, NOW, 'en'))).toEqual(['today', expect.stringMatching(/^by 12:30/), 'today'])
    expect([byWhen(noon - DAY, NOW, 'en'), byWhen(noon - 3 * DAY, NOW, 'en'), byWhen(noon - 3 * DAY, NOW, 'vi'), byWhen(start, NOW, 'vi')]).toEqual(['1 day late', '3 days late', 'trễ 3 ngày', 'hôm nay'])
  })
  it('the same thing asked twice is one', () => {
    expect(once([one('a'), one('a'), one('b', { task: true } as never), { ...one('c'), href: '#/b' }]).map(({ id }) => id)).toEqual(['a', 'c'])
  })
})

const houses: [string, () => Start | Promise<Start>][] = [['the common sample', () => sample()], ['the shop', () => shop()], ['the agency', () => agency()]]
describe.each(houses)('one count in %s', (_name, first) => {
  let live: Box
  beforeAll(async () => { live = new Box(memorySource(), await first()); for (const one of placesOf(live)) one.asks?.(live); countFor(live, 'en'); await vi.waitFor(() => expect(askAll(live, placesOf(live)).is).toBe('here'), { timeout: 20_000 }) }, 60_000)
  const those = () => { const all = live.all('person').filter((one) => !one.agent && !one.left && !one.talent && one.access === 'member'), leads = (id: string) => all.some((one) => one.boss === id); return { leader: all.find((one) => leads(one.id))?.id, small: (all.find((one) => !leads(one.id) && one.roles?.length) ?? all.find((one) => !leads(one.id)))?.id } }
  it.each(['owner', 'leader', 'small'] as const)('for the %s: bell, first page, My day, menu and phone say the same', async (who) => {
    const id = who === 'owner' ? live.me : those()[who]; if (!id) return
    const box = who === 'owner' ? live : asThem(live, { person: id })!.box, places = placesOf(box); box.me = id
    askAll(box, places); await vi.waitFor(() => expect(askAll(box, places).is).toBe('here'))
    const needs = needsOf(box, places), menu = [...placed(needs, places)], many = needs.yours.length
    expect(needs.unread).toEqual([]); expect(new Set(needs.yours.map((one) => one.id)).size).toBe(many)
    expect(menu.reduce((sum, [, n]) => sum + n, 0)).toBe(many); expect(menu.filter(([at]) => !places.some((one) => one.id === at))).toEqual([])
    expect(bellSays(many, isWhole(needs))).toBe(many ? String(many) : ''); expect(countFor(box, 'en')).toBe(many)
  }, 30_000)
  it('says the first of it as a whole sentence, and why, in both languages', () => {
    const { yours } = needsOf(live, placesOf(live)); expect(yours.length).toBeGreaterThan(0)
    for (const lang of ['en', 'vi'] as const) for (const [n, one] of yours.entries()) for (const words of [sentenceOf(live, one, lang), whyFirst(live, one, yours[n + 1], lang)]) {
      expect(words).toMatch(/[.?!…”]$/); expect(words).not.toMatch(/undefined|null|NaN|\{\w+\}|\.\.$|\$\{/); expect(words.length).toBeGreaterThan(8)
    }
  })
})

describe('yours and an agent’s', () => {
  it('what an agent has in hand is told apart, and counted apart', () => {
    const box = team(), places = placesOf(box), before = needsOf(box, places).yours.length
    box.put('job', { id: 'j', agent: 'scout', title: 'Chase invoices', by: 'me', at: NOW, state: 'running', steps: [], lines: [], cost: 0 } as never)
    box.put('job', { id: 'k', agent: 'pip', title: 'Of somebody else', by: 'hana', at: NOW, state: 'running', steps: [], lines: [], cost: 0 } as never)
    const needs = needsOf(box, places); expect(needs.agents.map((one) => one.title)).toEqual(['Chase invoices']); expect(busyFor(box)).toHaveLength(1); expect(needs.yours).toHaveLength(before)
  })
  it('once it asks, it is yours, and not the agent’s any more', () => {
    const box = team(), places = placesOf(box), before = needsOf(box, places).yours.length
    box.put('job', { id: 'j', agent: 'scout', title: 'Chase invoices', by: 'me', at: NOW, state: 'asks', steps: [], lines: [], cost: 0, ask: { words: 'Send two reminders?' } } as never)
    const needs = needsOf(box, places); expect(needs.agents).toEqual([]); expect(needs.yours).toHaveLength(before + 1)
  })
  it('a task of today and one of last week wait; one for next week and one that is done do not', () => {
    const box = team(); task(box, 'now', { name: 'Now', who: 'me', due: day(0) }); task(box, 'old', { name: 'Old', who: 'me', due: day(-7) }); task(box, 'soon', { name: 'Soon', who: 'me', due: day(7) }); task(box, 'done', { name: 'Done', who: 'me', due: day(0), state: 'done' })
    expect(needsOf(box, placesOf(box)).yours.map((one) => [one.title, one.rank])).toEqual([['Old', 'late'], ['Now', 'rest']])
  })
  it('answered, the next moves up', async () => {
    const box = team(), places = placesOf(box)
    box.put('leave', { id: 'a', who: 'hana', from: day(5), until: day(6), kind: 'holiday', state: 'asked', at: NOW - 2 * DAY }); box.put('leave', { id: 'b', who: 'leo', from: day(8), until: day(9), kind: 'holiday', state: 'asked', at: NOW - DAY })
    expect(needsOf(box, places).yours.map((one) => one.id)).toEqual(['a', 'b']); await needsOf(box, places).yours[0]!.yes!.run()
    await vi.waitFor(() => expect(needsOf(box, places).yours.map((one) => one.id)).toEqual(['b']))
  })
})
