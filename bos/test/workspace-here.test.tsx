// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Module } from '../workspace/src/modules.tsx'
import { Here, Walk } from '../workspace/src/live/here.tsx'

// Keep the panel open to inspect the content, independently of portal positioning.
vi.mock('../workspace/src/base/pop.tsx', () => ({
  Pop: ({trigger, children}: {trigger: ReactNode; children(close: () => void): ReactNode}) =>
    <>{trigger}<section>{children(() => {})}</section></>,
}))

it.each([true, false])('keeps the faces, high fives and office in their places (phone %s)', async phone => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const box = new Box(memorySource(), bare({name:'Example'}, {id:'ines',name:'Ines'}))
  const people = ['hana','tom','leo']
  for (const id of people) box.quietly(() => box.put('person',{id,name:id,role:'',team:'',email:'',access:'member'}))
  const five = vi.fn()
  box.source.live = {
    five, say() {}, hear(run) {
      run(people.map(who => ({who, tab:who, at:1, path:'home'})))
      return () => {}
    },
  }
  const modules = [{id:'people'} as Module]
  const host = document.createElement('div'), root = createRoot(host)
  try {
    await act(async () => root.render(<BoxContext value={box}>
      <Here modules={modules} phone={phone} />{!phone && <Walk modules={modules} />}
    </BoxContext>))
    expect(host.querySelectorAll('button.ws-heres > span')).toHaveLength(phone ? 1 : 3)
    expect(host.querySelectorAll('a.ws-lamp-walk')).toHaveLength(1)
    const lamp = host.querySelector('a.ws-lamp-walk')
    expect(lamp?.getAttribute('href')).toBe('#/people/ines/desk')
    expect(lamp).toBe(phone ? host.querySelector('section')?.lastElementChild : host.lastElementChild)
    const buttons = host.querySelectorAll<HTMLButtonElement>('li > button:first-of-type')
    expect([...buttons].map(b => b.textContent)).toEqual(people.map(() => 'High five'))
    await act(async () => buttons[0]!.click())
    expect(five).toHaveBeenCalledWith('hana')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
