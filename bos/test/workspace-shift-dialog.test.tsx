// @vitest-environment jsdom
import { act, createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ShiftDialog } from '../workspace/src/punch/door.tsx'

it('keeps clock controls active and lets a tap anywhere dismiss the closing scene', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div'), root = createRoot(host)
  const dialog = createRef<HTMLDialogElement>(), done = vi.fn()
  try {
    await act(async () => root.render(
      <ShiftDialog dialog={dialog} label="Time card" closeLabel="Close" onClose={done}>
        <button type="button" data-clock="">Start</button>
      </ShiftDialog>,
    ))
    const card = dialog.current!
    const close = vi.fn(() => card.dispatchEvent(new Event('close')))
    card.close = close
    card.querySelector<HTMLButtonElement>('[data-clock]')!.click()
    expect(close).not.toHaveBeenCalled()
    card.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click()
    expect(done).toHaveBeenCalledTimes(1)
    card.click()
    expect(done).toHaveBeenCalledTimes(2)

    await act(async () => root.render(
      <ShiftDialog scene dialog={dialog} label="Good night" closeLabel="Close" dismiss={done}>
        <canvas />
      </ShiftDialog>,
    ))
    dialog.current!.querySelector('canvas')!.click()
    expect(done).toHaveBeenCalledTimes(3)
    dialog.current!.querySelector('button')!.click()
    expect(done).toHaveBeenCalledTimes(4)
    expect(close).toHaveBeenCalledTimes(2)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
