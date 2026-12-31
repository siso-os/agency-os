// What an update brings: the owners see it first, everybody else finds the menu they know.
import { describe, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { hrefOf } from '../workspace/src/base/links.ts'
import type { House } from '../workspace/src/base/model.ts'
import { OWN } from '../workspace/src/own/find.ts'
import { arrive, knowing, PAGES } from '../workspace/src/roles/came.ts'
import { closedTo } from '../workspace/src/roles/pages.ts'

const HAD = PAGES.filter((id) => id !== 'till' && id !== 'debts')
const open = async (house: Partial<House> = {}) => {
  const box = await Box.open(memorySource(), () => { const start = bare({ name: 'Harbour Goods' }); return { ...start, house: start.house!.map((one) => ({ ...one, ...house })) } }), owner = box.all('person')[0]!
  box.put('person', { ...owner, id: 'lan', name: 'Lan', access: 'member' }); box.me = 'server'; return { box, owner }
}
const house = (box: Box) => box.one('house', 'house')!

describe('the pages an update brings', () => {
  it('knows every page of the menu', () => expect(modulesFor('en').filter((one) => !one.aside && !OWN.has(one.id)).map((one) => one.id).sort()).toEqual([...PAGES].sort()))
  it('are for the owners first, who hear of it once, and for everybody with one press', async () => {
    const { box, owner } = await open({ knows: HAD, trial: { profit: ['lan'] } })
    expect(arrive(box)).toEqual(['till', 'debts']); expect(house(box)).toMatchObject({ knows: PAGES, trial: { till: [], debts: [], profit: ['lan'] } })
    expect([...closedTo(box, box.one('person', 'lan'))].sort()).toEqual(['debts', 'till']); expect(closedTo(box, owner).size).toBe(0)
    const told = box.all('notice').filter((one) => one.on?.of === 'settings'); expect(told.map((one) => [one.to, one.words])).toEqual([[owner.id, 'The update brought 2 new pages. Only owners see them: try them first, then show them to everybody.']]); expect(hrefOf(box, told[0]!.on)).toBe('#/settings/places')
    expect(arrive(box)).toEqual([]); expect(box.all('notice').filter((one) => one.on?.of === 'settings')).toHaveLength(1)
  })
  it('stay off in a house that says what is on, and are nobody\'s news in one that begins or never wrote it down', async () => {
    const { box } = await open({ knows: HAD, places: ['home', 'orders'] }); arrive(box)
    expect(house(box).trial).toBeUndefined(); expect(box.all('notice').at(-1)!.words).toContain('off until you turn them on')
    const { box: old } = await open(); expect(arrive(old)).toEqual([]); expect(house(old).knows).toEqual(PAGES); expect(old.all('notice').filter((one) => one.on?.of === 'settings')).toEqual([])
    const { box: fresh } = await open(knowing(house(old))), was = house(fresh); expect(arrive(fresh)).toEqual([]); expect(house(fresh)).toBe(was)
  })
})
