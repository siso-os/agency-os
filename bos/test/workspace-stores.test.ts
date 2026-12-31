// @vitest-environment jsdom
// Stores: opens as an empty page in both languages, is registered in the workspace, and enforces its server rules.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, type Person } from '../workspace/src/base/model.ts'
import { judge, sees } from '../workspace/src/server/sight.ts'
import Stores from '../workspace/src/stores/stores.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let cleanup = async () => {}
afterEach(async () => { await cleanup(); cleanup = async () => {} })

const person = (id: string, access: Person['access'] = 'member'): Person => ({
  id, name: id, role: '', team: '', email: `${id}@example.com`, access,
})

const makeBox = (lang: 'en' | 'vi') => new Box(memorySource(), {
  house: [{ ...HOUSE, places:['+stores'], lang, me: 'ann' }],
  person: [person('ann', 'owner'), person('bob', 'member'), person('gus', 'guest')],
})

it('registers stores and stores in the workspace', () => {
  expect(KINDS).toContain('stores')
  expect(modulesFor('en').find((one) => one.id === 'stores')?.label).toBe("Stores")
  expect(modulesFor('vi').find((one) => one.id === 'stores')?.label).toBe("Cửa hàng")
})

it('opens as an empty page in English and Vietnamese', async () => {
  for (const [lang, title, empty] of [['en', "Stores", 'Nothing here yet'], ['vi', "Cửa hàng", 'Chưa có gì ở đây']] as const) {
    const box = makeBox(lang), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    cleanup = async () => { await act(async () => root.unmount()); host.remove() }
    await act(async () => { root.render(h(BoxContext, { value: box }, h(Stores, { path: [] }))) })
    expect(host.textContent).toContain(title)
    expect(host.textContent).toContain(empty)
    await cleanup(); cleanup = async () => {}
  }
})

it('lets team members see and write stores while hiding it from guests', () => {
  const box = makeBox('en'), item = { address:'first.example', colours:[], history:[], trade:'shop', client:'First', id: 'one', title: 'First', by: 'bob', at: 1 }
  expect(sees(box, 'bob', 'stores', item)).toBe(true)
  expect(sees(box, 'gus', 'stores', item)).toBe(false)
  expect(judge(box, 'bob', { of: 'stores', was: null, now: item })).toBe(true)
  expect(judge(box, 'ann', { of: 'stores', was: null, now: item })).toBe('fixed')
})
