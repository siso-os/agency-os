// @vitest-environment jsdom
// The link to a customer's own page, as the screen holds it: never shown under the name of another customer.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { useLatch } from '../workspace/src/trade/use.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
it('a link that was made for one is gone the moment the page speaks of another, also when it comes late', async () => {
  const said: string[] = [], late: (() => void)[] = []; let now: ReturnType<typeof useLatch> | undefined
  const doors = { link: (row: string) => new Promise<{ link: string; until: number }>((done) => { late.push(() => done({ link: `/t/in/${row}`, until: 1 })) }), inside: async () => [], shut: async () => {} }
  const Part = ({ row }: { row: string }) => { now = useLatch(doors, row); said.push(`${row} ${now.made?.link ?? '-'}`); return null }
  const root = createRoot(document.createElement('div')); await act(async () => { root.render(createElement(Part, { row: 'a' })) })
  await act(async () => { now!.make() }); await act(async () => { late.shift()!() }); expect(now!.made?.link).toBe('/t/in/a')
  await act(async () => { root.render(createElement(Part, { row: 'b' })) }); expect(now!.made).toBeUndefined()
  await act(async () => { now!.make() }); await act(async () => { root.render(createElement(Part, { row: 'c' })) }); await act(async () => { late.shift()!() }); expect(now!.made).toBeUndefined()
  expect(said.filter((one) => /^[bc] \/t\/in/.test(one))).toEqual([]); act(() => root.unmount())
})
