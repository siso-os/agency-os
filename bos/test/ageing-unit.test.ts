// @vitest-environment jsdom
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { AgeingBar, type AgeingBarProps } from '../src/customers/ageing-bar.tsx'

it('keeps debt in đồng by default and names stock counts without debt words when a unit is supplied', () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  setLocale('vi')
  const host = document.createElement('div')
  const root = createRoot(host)
  const draw = (props: AgeingBarProps) => act(() => root.render(h(AgeingBar, props)))
  try {
    draw({ buckets: [1000, 2000, 0, 1000] })
    expect(host.textContent).toContain('Tổng nợ')
    expect(host.textContent).toContain('₫')
    draw({ buckets: [10, 20, 0, 10], unit: 'đơn vị', names: ['0-30', '31-60', '61-90', '90+'] })
    expect(host.textContent).toContain('40 đơn vị')
    expect(host.textContent).not.toMatch(/₫|nợ|khách/i)
    expect(host.querySelector('[role="img"]')?.getAttribute('aria-label')).toContain('31-60: 20 đơn vị, 50%')
    draw({ buckets: [0, 0, 0, 0], unit: 'đơn vị' })
    expect(host.textContent).toContain('Không có số lượng')
    draw({ buckets: [-5], unit: 'đơn vị' })
    expect(host.textContent).toContain('-5 đơn vị')
    expect(host.textContent).not.toContain('trả dư')
  } finally { act(() => root.unmount()) }
})
