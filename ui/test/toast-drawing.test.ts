// What draws the toasts comes after the page does: a page that cannot fetch it keeps standing.
import { expect, it, vi } from 'vitest'
import { drawing } from '../src/toast/drawing.ts'

const all = { ToastStack: () => null } as unknown as typeof import('../src/arc/toast-stack/toast-stack.tsx')
const now = async () => {}

it('asks once more when the first try fails', async () => {
  const get = vi.fn().mockRejectedValueOnce(new Error('gone')).mockResolvedValue(all)
  expect((await drawing(get, now)).default).toBe(all.ToastStack)
  expect(get).toHaveBeenCalledTimes(2)
})
it('draws nothing when it cannot be had, and does not throw', async () => {
  const get = vi.fn().mockRejectedValue(new Error('gone'))
  const { default: Nothing } = await drawing(get, now)
  expect((Nothing as () => unknown)()).toBeNull()
  expect(get).toHaveBeenCalledTimes(2)
})
