// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { hostDialog } from '../src/top-layer.ts'

it('keeps a late confirmation out of the payment drawer during its exit animation', () => {
  const first = document.createElement('dialog'), drawer = document.createElement('dialog')
  const submit = document.createElement('button')
  drawer.append(submit)
  first.open = drawer.open = true
  document.body.append(first, drawer)
  try {
    expect(hostDialog()).toBe(drawer)
    expect(hostDialog(submit)).toBe(drawer)
    drawer.dataset.leaving = 'true'
    expect(hostDialog()).toBe(first)
    expect(hostDialog(submit)).toBe(first)
    first.open = false
    expect(hostDialog()).toBeNull()
  } finally {
    first.remove()
    drawer.remove()
  }
})
