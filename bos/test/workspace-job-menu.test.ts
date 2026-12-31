// @vitest-environment node
// Role-adaptive daily menu: each job opens to its 5-7 daily pages, rest folded under "More", curation never grants access,
// nobody loses a page they can open today, and when no choice is made everything stays identical to the default.
import { afterEach, describe, expect, it } from 'vitest'
import type { NotchPlace } from '@siso-blocks/bos'
import type { Held, Person, Role } from '../workspace/src/base/model.ts'
import { DAILY_MAX, DAILY_MIN, dailyFor, phoneTabsFor, splitDaily } from '../workspace/src/shell/job-menu.ts'
import { came, edit, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)

const place = (id: string, badge?: number, aside = false): NotchPlace => ({ id, label: id, icon: null, href: `#/${id}`, badge, aside })

describe('role-adaptive daily menu (Item 1)', () => {
  it('returns null when no choice is made or for owners (default menu untouched)', () => {
    const roles: Role[] = [{ id: 'warehouse', name: 'Warehouse', icon: 'Warehouse', order: 1, opens: ['orders', 'goods'], parts: {}, tables: {}, by: 'ann', at: 1 }]
    const ann: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: '', email: '', access: 'owner' }
    const bob: Person = { id: 'bob', name: 'Bob', role: 'Warehouse', team: '', email: '', access: 'member', roles: ['warehouse'] }
    const here = { one: (of: string, id: string) => (of === 'role' ? roles.find((r) => r.id === id) : undefined), all: () => [] } as never
    expect(dailyFor(here, ann)).toBeNull()
    expect(dailyFor(here, bob)).toBeNull()
  })

  it('splits into 5-7 daily rows with top-up when fewer than 5 are named, and puts every other open page under More', () => {
    const places = ['home', 'orders', 'goods', 'buying', 'supply', 'tables', 'files', 'checks', 'talk'].map((id) => place(id, id === 'talk' ? 4 : id === 'checks' ? 2 : undefined))
    // 4 named daily pages out of 9 open -> tops up to DAILY_MIN (5), puts remaining 4 under More.
    const { daily, more, unreadMore } = splitDaily(places, ['home', 'orders', 'goods', 'buying'])
    expect(daily.map((p) => p.id)).toEqual(['home', 'orders', 'goods', 'buying', 'supply'])
    expect(daily).toHaveLength(DAILY_MIN)
    expect(more.map((p) => p.id)).toEqual(['tables', 'files', 'checks', 'talk'])
    expect(daily.length + more.length).toBe(places.length)
    // Unread badge counts only waiting badges in More (2 + 4 = 6), never row count.
    expect(unreadMore).toBe(6)
  })

  it('caps daily rows at DAILY_MAX (7), keeps all remaining open pages in More, and never grants access to restricted pages', () => {
    const permitted = ['home', 'orders', 'goods', 'buying', 'supply', 'tables', 'files', 'checks', 'talk', 'docs'].map((id) => place(id))
    // 'money' and 'pay' are NOT in permitted -> must never appear in daily or more.
    const { daily, more } = splitDaily(permitted, ['money', 'pay', 'orders', 'goods', 'buying', 'supply', 'tables', 'files', 'checks', 'talk'])
    expect(daily).toHaveLength(DAILY_MAX)
    expect(daily.map((p) => p.id)).not.toContain('money')
    expect(daily.map((p) => p.id)).not.toContain('pay')
    expect(daily[0]!.id).toBe('home')
    expect(daily.length + more.length).toBe(permitted.length)
    expect(new Set([...daily, ...more].map((p) => p.id))).toEqual(new Set(permitted.map((p) => p.id)))
  })

  it('merges daily pages across multiple held roles in role.order order', () => {
    const r1: Role = { id: 'wh', name: 'Warehouse', icon: 'Warehouse', order: 1, opens: ['orders', 'goods'], daily: ['home', 'goods', 'buying'], parts: {}, tables: {}, by: 'ann', at: 1 }
    const r2: Role = { id: 'desk', name: 'Desk', icon: 'Store', order: 2, opens: ['orders', 'customers'], daily: ['orders', 'goods', 'customers'], parts: {}, tables: {}, by: 'ann', at: 1 }
    const bob: Person = { id: 'bob', name: 'Bob', role: 'Both', team: '', email: '', access: 'member', roles: ['desk', 'wh'] }
    const here = { one: (of: string, id: string) => (of === 'role' ? [r1, r2].find((r) => r.id === id) : undefined), all: () => [] } as never
    expect(dailyFor(here, bob)).toEqual(['home', 'goods', 'buying', 'orders', 'customers'])
  })

  it('spills hidden badges onto More on a 390px phone thumb bar', () => {
    const places = [place('home'), place('goods'), place('buying'), place('orders', 5), place('talk', 3)]
    const { tabs, moreBadge } = phoneTabsFor(places, ['home', 'goods', 'buying'], 3)
    expect(tabs.map((p) => p.id)).toEqual(['home', 'goods', 'buying'])
    expect(moreBadge).toBe(8)
  })

  it('lets only the owner save a job daily menu on the server', async () => {
    const role: Role = { id: 'warehouse', name: 'Warehouse', icon: 'Warehouse', order: 1, opens: ['orders', 'goods', 'buying', 'supply', 'checks', 'talk'], parts: {}, tables: {}, by: 'ann', at: 1 }
    const first = (): Held => { const held = team(); return { ...held, role: [role], person: held.person!.map((p) => (p.id === 'bob' ? { ...p, roles: ['warehouse'] } : p)) } }
    const os = await open(undefined, { first }), ann = await came(os, 'ann'), bob = await came(os, 'bob')
    // Non-owner cannot change role.daily.
    expect((await bob.put(edit('role', role, { ...role, daily: ['home', 'goods', 'buying'] }))).status).toBe(403)
    // Owner sets role.daily and server persists it for bob.
    expect((await ann.put(edit('role', role, { ...role, daily: ['home', 'goods', 'buying', 'supply', 'checks'] }))).status).toBe(200)
    const bobHeld = (await bob.say<{ held: Held }>('GET', '/api/all')).held
    const bobRole = bobHeld.role?.find((r) => r.id === 'warehouse')
    expect(bobRole?.daily).toEqual(['home', 'goods', 'buying', 'supply', 'checks'])
  })
})
