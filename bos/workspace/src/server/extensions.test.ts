// @vitest-environment node
// origin: siso build. What goes into the registry of `@agency-os/sdk`, and what does not.
import { expect, it } from 'vitest'
import { ExtensionRefused, createRegistry, defineExtension, isActive, type ExtensionDefinition } from '../../packages/sdk/index.ts'
import { extensionsHere } from './extensions-found.ts'
import { servicesOf } from './extensions.ts'
import { WITH } from './with.ts'

const ok = () => new Response('ok')
const make = (more: Partial<ExtensionDefinition> = {}) => defineExtension({ contract: 1, id: 'atlantis', version: '1.0.0', name: { en: 'Atlantis' }, ...more })
const tool = (name: string) => ({ name, about: 'Says how high the water is.', input: { properties: {} }, run: () => 'high' })
const refusal = (run: () => unknown) => { try { run() } catch (error) { if (error instanceof ExtensionRefused) return error.code; throw error } return 'taken' }

it('takes an extension whole, and finds each part of it again', () => {
  const all = createRegistry().add(make({
    routes: [{ method: 'GET', path: '/tides/:day', handle: ok }, { method: 'GET', path: '/tides/today', handle: ok }, { method: 'POST', path: '/tides', handle: ok }],
    tools: [tool('tide')], pages: [{ id: 'map', label: { en: 'Map' }, render: () => '' }], jobs: [{ id: 'measure', everyMinutes: 5, run: () => 1 }], services: { 'country-pack': { id: 'x' } },
  }))
  expect(all.route('atlantis', 'GET', '/tides/mon%20day')).toMatchObject({ key: 'GET /tides/:day', params: { day: 'mon day' } })
  expect(all.route('atlantis', 'GET', '/tides/today')).toMatchObject({ key: 'GET /tides/today', params: {} })
  expect(all.route('atlantis', 'GET', '/tides')).toBe('method')
  for (const path of ['/tides/', '/tides/%zz', '/', '/tides/a/b']) expect(all.route('atlantis', 'GET', path), path).toBeUndefined()
  expect(all.route('mu', 'GET', '/tides/today')).toBeUndefined()
  expect([all.tools()[0]!.key, all.pages()[0]!.key, all.jobs()[0]!.key]).toEqual(['atlantis_tide', 'ext-atlantis-map', 'ext-atlantis-measure'])
  expect(servicesOf(all)).toEqual({ countryPack: { id: 'x' } })
})
it('refuses what is there already, and leaves everything as it was', () => {
  const all = createRegistry({ tools: ['look', 'put_rows'] }).add(make({ tools: [tool('tide')], services: { 'country-pack': {} } })), before = JSON.stringify([all.extensions(), all.tools(), all.pages()])
  expect(refusal(() => all.add(make()))).toBe('DUPLICATE')
  expect(refusal(() => all.add(make({ id: 'put', tools: [tool('rows')] })))).toBe('CONFLICT')
  expect(refusal(() => all.add(make({ id: 'mu', tools: [tool('fine')], services: { 'country-pack': {} } })))).toBe('CONFLICT')
  expect(JSON.stringify([all.extensions(), all.tools(), all.pages()])).toBe(before); expect(all.tool('mu_fine')).toBeUndefined()
  const page = (id: string) => ({ id, label: { en: 'Map' }, render: () => '' })
  const two = createRegistry().add(make({ id: 'a-b', pages: [page('c')] })); expect(refusal(() => two.add(make({ id: 'a', pages: [page('b-c')] })))).toBe('CONFLICT')
  expect(refusal(() => all.add(make({ id: 'mu', routes: [{ method: 'GET', path: '/a/:x', handle: ok }, { method: 'GET', path: '/a/:y', handle: ok }] })))).toBe('DUPLICATE')
  expect(refusal(() => all.seal().add(make({ id: 'late' })))).toBe('SEALED')
})
it('refuses what is not written for this core', () => {
  const wrong: [Partial<Record<keyof ExtensionDefinition | 'hooks', unknown>>, string][] = [
    [{ contract: 2 }, 'CONTRACT'], [{ id: 'Atlantis' }, 'INVALID'], [{ id: '../base' }, 'INVALID'], [{ version: '1' }, 'INVALID'], [{ name: {} }, 'INVALID'], [{ hooks: [] }, 'INVALID'], [{ when: { currency: 'shells' } }, 'INVALID'], [{ env: ['path'] }, 'INVALID'],
    [{ routes: [{ method: 'GET', path: 'tides', handle: ok }] }, 'INVALID'], [{ routes: [{ method: 'GET', path: '/a/../b', handle: ok }] }, 'INVALID'], [{ routes: [{ method: 'GET', path: '/pages/x', handle: ok }] }, 'INVALID'], [{ routes: [{ method: 'GET', path: '/a' }] }, 'INVALID'],
    [{ tools: [{ ...tool('tide'), input: { properties: {}, required: ['day'] } }] }, 'INVALID'], [{ tools: [{ ...tool('tide'), who: 'guest' }] }, 'INVALID'], [{ jobs: [{ id: 'x', everyMinutes: 0, run: ok }] }, 'INVALID'], [{ jobs: [{ id: 'x', everyMinutes: 1 }] }, 'INVALID'],
  ]
  for (const [part, code] of wrong) expect(refusal(() => createRegistry().add(make(part as Partial<ExtensionDefinition>))), JSON.stringify(part)).toBe(code)
  expect(refusal(() => createRegistry().add(null as unknown as ExtensionDefinition))).toBe('INVALID')
})
it('is there only in a house it is meant for, and not where an owner switched it off', () => {
  const one = make({ when: { currency: 'ATL' } })
  expect(isActive(one, { currency: 'ATL' })).toBe(true); expect(isActive(one, { currency: 'EUR' })).toBe(false); expect(isActive(one, { currency: 'ATL', places: ['-atlantis'] })).toBe(false)
})
it('the packs laid beside the core are found where they stand', () => {
  const all = extensionsHere([make()])
  expect(all.extensions().map((one) => one.id)).toEqual(['vietnam', 'briefingnews', 'hiring', 'news', 'atlantis'])
  expect(WITH.countryPack?.currency).toBe('VND'); expect(WITH.extensions!.service('country-pack')).toBe(WITH.countryPack)
})
