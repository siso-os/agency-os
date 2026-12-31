// @vitest-environment jsdom
import { createElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'

const seen: { value: number; currency?: string }[] = []
vi.mock('../workspace/src/base/art.tsx', async (orig) => {
  const mod = await orig<typeof import('../workspace/src/base/art.tsx')>()
  return { ...mod, Rolling: (props: { value: number; currency?: string; plain?: unknown }) => { seen.push({ value: props.value, currency: props.currency }); return createElement('span', { 'data-rolling': props.value }, String(props.plain ?? props.value)) } }
})

import { ChangedMoney } from '../workspace/src/today/today.tsx'

describe('today ChangedMoney', () => {
  it('passes whole units for zero-decimal currencies VND and JPY to Rolling on live updates', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const el = document.createElement('div')
    const root = createRoot(el)
    seen.length = 0
    await act(async () => { root.render(createElement(ChangedMoney, { cents: 100_000, currency: 'VND', plain: '₫100,000' })) })
    await act(async () => { root.render(createElement(ChangedMoney, { cents: 150_000, currency: 'VND', plain: '₫150,000' })) })
    expect(seen.at(-1)).toMatchObject({ value: 150_000, currency: 'VND' })

    seen.length = 0
    const el2 = document.createElement('div')
    const root2 = createRoot(el2)
    await act(async () => { root2.render(createElement(ChangedMoney, { cents: 1_000, currency: 'JPY', plain: '¥1,000' })) })
    await act(async () => { root2.render(createElement(ChangedMoney, { cents: 1_500, currency: 'JPY', plain: '¥1,500' })) })
    expect(seen.at(-1)).toMatchObject({ value: 1_500, currency: 'JPY' })

    seen.length = 0
    const el3 = document.createElement('div')
    const root3 = createRoot(el3)
    await act(async () => { root3.render(createElement(ChangedMoney, { cents: 1_000, currency: 'USD', plain: '$10.00' })) })
    await act(async () => { root3.render(createElement(ChangedMoney, { cents: 1_500, currency: 'USD', plain: '$15.00' })) })
    expect(seen.at(-1)).toMatchObject({ value: 15, currency: 'USD' })
    await act(async () => { root.unmount(); root2.unmount(); root3.unmount() })
  })
})
