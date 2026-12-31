// @vitest-environment node
// Saved filters and chosen columns per person, kept on the server, private to each person, and layered with role defaults.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Held, type Person, type Role } from '../workspace/src/base/model.ts'
import { colsKey, filterKey, resolve, validChoices, type Choices } from '../workspace/src/yours/choices.ts'
import { sanitizeFilters } from '../workspace/src/yours/table-prefs.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const role: Role = { id: 'sales', name: 'Sales', icon: 'Handshake', order: 1, opens: ['orders', 'goods', 'customers'], parts: { orders: { sees: 'all' }, customers: { sees: 'all' } }, tables: {}, by: 'owner', at: 1 }
const staff: Person = { id: 'lan', name: 'Lan', role: 'Sales', team: '', email: '', access: 'member', roles: [role.id] }
const first = (): Held => {
  const initial = bare({ mode: 'light', zone: 'UTC' }, { id: 'owner' })
  return { ...initial, person: [...initial.person!, staff], role: [role] }
}

const folders: string[] = [], servers: Served[] = []
afterEach(async () => {
  for (const server of servers.splice(0)) await server.close()
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

async function open() {
  const folder = mkdtempSync(join(tmpdir(), 'saved-views-')); folders.push(folder)
  const os = await serve({ keep: sqliteKeep(folder), first })
  servers.push(os)
  return os
}

async function login(os: Served, id: string) {
  const origin = 'http://shop.test'
  let cookie = ''
  const ask = async (path: string, body?: unknown) => {
    const res = await os.fetch(new Request(origin + path, { method: body ? 'POST' : 'GET', headers: { cookie, origin }, body: JSON.stringify(body) }))
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return res
  }
  expect((await ask('/api/door', { link: (await os.link(id)).split('/').at(-1) })).status).toBe(200)
  const read = async () => {
    const { held } = await (await ask('/api/all')).json() as { held: Held }
    return { held, ...resolve(held.house![0]!, held.person!.find((one) => one.id === id), held.role ?? []) }
  }
  const put = async (of: 'person' | 'role' | 'house', item: string, personal?: unknown) => {
    const was = (await read()).held[of]?.find((one) => one.id === item)
    return (await ask('/api/changes', { changes: [{ of, item, id: newId(), by: id, at: 1, was, now: { ...was, personal } }] })).status
  }
  return { read, put }
}

describe('server-saved filters and columns per person (Item 4)', () => {
  it('persists a person’s filters and chosen columns across sign-ins, keeps them private, and layers role defaults', async () => {
    const os = await open(), owner = await login(os, 'owner'), lan = await login(os, 'lan')
    const ownerSaved = {
      [filterKey('customers')]: { v: 1, value: { filters: { owing: 'owing', stage: 'hot' }, sort: { by: 'owed', down: true } } },
      [colsKey('goods')]: { v: 1, value: ['name', 'code', 'price', 'level'] },
    } as unknown as Choices
    expect(await owner.put('person', 'owner', ownerSaved)).toBe(200)

    // Second device / session for owner sees the exact saved filters and columns.
    const ownerPhone = await login(os, 'owner')
    const phoneState = await ownerPhone.read()
    expect(phoneState.active[filterKey('customers')]?.value).toEqual({ filters: { owing: 'owing', stage: 'hot' }, sort: { by: 'owed', down: true } })
    expect(phoneState.active[colsKey('goods')]?.value).toEqual(['name', 'code', 'price', 'level'])

    // Staff member sees nothing of owner's saved filters or columns and cannot overwrite owner's.
    const lanBefore = await lan.read()
    expect(lanBefore.active[filterKey('customers')]).toBeUndefined()
    expect(lanBefore.active[colsKey('goods')]).toBeUndefined()
    expect(lanBefore.held.person!.find((p) => p.id === 'owner')).not.toHaveProperty('personal')
    expect(await lan.put('person', 'owner', ownerSaved)).toBe(404)

    // Owner publishes default columns for Sales role -> Lan inherits them, then overrides with her own, then resets back to role default.
    expect(await owner.put('role', role.id, { [colsKey('goods')]: { v: 1, value: ['name', 'price', 'state'] } })).toBe(200)
    expect((await lan.read()).active[colsKey('goods')]?.value).toEqual(['name', 'price', 'state'])

    const lanOwn = {
      [colsKey('goods')]: { v: 1, value: ['name', 'brand', 'price'] },
      [filterKey('goods')]: { v: 1, value: { filters: { state: ['low', 'out'] } } },
    } as unknown as Choices
    expect(await lan.put('person', 'lan', lanOwn)).toBe(200)
    const lanCustom = await lan.read()
    expect(lanCustom.active[colsKey('goods')]?.value).toEqual(['name', 'brand', 'price'])
    expect(lanCustom.active[filterKey('goods')]?.value).toEqual({ filters: { state: ['low', 'out'] } })

    // Clearing Lan's personal choices removes her filters and falls back to role default columns.
    expect(await lan.put('person', 'lan', undefined)).toBe(200)
    const lanReset = await lan.read()
    expect(lanReset.active[filterKey('goods')]).toBeUndefined()
    expect(lanReset.active[colsKey('goods')]?.value).toEqual(['name', 'price', 'state'])
  })

  it('rejects malformed, oversized, or duplicate filter and column payloads on the server', async () => {
    const os = await open(), lan = await login(os, 'lan')
    // Overlong string value (>200 chars)
    expect(await lan.put('person', 'lan', { [filterKey('goods')]: { v: 1, value: { filters: { q: 'x'.repeat(201) } } } })).toBe(403)
    // Duplicate columns
    expect(await lan.put('person', 'lan', { [colsKey('goods')]: { v: 1, value: ['name', 'name'] } })).toBe(403)
    // Empty columns array (clearing must remove the key, not save empty)
    expect(await lan.put('person', 'lan', { [colsKey('goods')]: { v: 1, value: [] } })).toBe(403)
    // Too many filter keys (>24)
    const tooMany = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`k${i}`, '1']))
    expect(validChoices({ [filterKey('goods')]: { v: 1, value: { filters: tooMany } } }, undefined, false)).toBe(false)
    // Prototype-polluting key rejected
    expect(validChoices({ [filterKey('goods')]: { v: 1, value: { filters: JSON.parse('{"__proto__":"bad"}') } } }, undefined, false)).toBe(false)
  })

  it('sanitizes filters against an allowlist and drops empty or unsafe keys', () => {
    const dirty = JSON.parse('{"owing":"owing","unknown":"drop","__proto__":"bad","stage":"","tags":["a","","b"]}')
    expect(sanitizeFilters(dirty, ['owing', 'stage', 'tags'])).toEqual({ owing: 'owing', tags: ['a', 'b'] })
  })
})
