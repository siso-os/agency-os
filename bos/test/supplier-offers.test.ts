// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { useSupplierOffers } from '../workspace/src/orders/use-supplier-offers.ts'

it('ignores a late supplier response and requires a fresh choice after a price refresh', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const box = new Box(memorySource(), bare({}))
  const host = document.createElement('div')
  const root = createRoot(host)
  const choose = vi.fn()
  const response = (id: string) => Response.json({ offers: [{ id, name: id, read: 1 }] })
  let finish!: (answer: Response) => void
  const first = new Promise<Response>(resolve => { finish = resolve })
  box.source.orderFromSupplier = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(response('new')).mockResolvedValueOnce(response('changed'))
  function Picker({ stock, refresh }: { stock: string; refresh: number }) {
    const { offers } = useSupplierOffers(stock, false, refresh, choose)
    return offers?.[0]?.name
  }
  const render = async (stock: string, refresh = 0) => {
    await act(async () => root.render(createElement(BoxContext.Provider, { value: box }, createElement(Picker, { stock, refresh }))))
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
  }
  try {
    await render('one')
    await render('two')
    await act(async () => { finish(response('old')) })
    expect(host.textContent).toBe('new')
    expect(choose).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'new' }))
    await render('two', 1)
    expect(host.textContent).toBe('changed')
    expect(choose).toHaveBeenCalledTimes(1)
    expect(box.source.orderFromSupplier).toHaveBeenCalledTimes(3)
  } finally {
    act(() => root.unmount())
    box.dispose()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
