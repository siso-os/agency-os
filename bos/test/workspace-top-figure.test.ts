// @vitest-environment jsdom
// On a phone a long sum takes the whole line and its words go under it, unless they are short enough to stand beside it.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Top } from '../workspace/src/base/list.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const box = new Box(memorySource(), bare({ lang: 'vi', currency: 'VND' }, { id: 'ann' }))
function under(figure: string, says: string, parts?: Parameters<typeof Top>[0]['parts']) {
  const host = document.createElement('div'), root = createRoot(host)
  act(() => root.render(h(BoxContext.Provider, { value: box }, h(Top, { figure, says, ...(parts ? { parts } : {}) }))))
  const long = host.querySelector('.ws-top')!.hasAttribute('data-long')
  act(() => root.unmount())
  return long
}

it('keeps a short word beside the sum and puts a sentence under it', () => {
  expect(under('8.200.000 ₫', 'chưa thu')).toBe(false)
  expect(under('8.200.000 ₫', '2 khách còn nợ bạn')).toBe(true)
  expect(under('14.140.000 ₫', 'đang nằm trong kho: 33 cái của 3 sản phẩm')).toBe(true)
  // A sum of seven letters too, and the button beside it takes its room.
  expect(under('£420.00', 'agreed, waiting to be paid', [{ id: 'yes', sum: 1, shown: '1', says: 'to pay out', tone: 'info' }])).toBe(true)
  expect(under('£676.24', 'billed and not paid yet')).toBe(false)
  expect(under('12', 'khách chờ trả lời từ hôm qua')).toBe(false)
})

it('rolls the sum when it becomes another, and not when the page turns to the sum of another thing or could not read it yet', async () => {
  const had = [Element.prototype.animate, Element.prototype.getBoundingClientRect] as const
  Element.prototype.animate = () => ({ cancel() {} }) as unknown as Animation; Element.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 80, 20)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const says = async (figure: string, line: string, shown: string) => { await act(async () => { root.render(h(BoxContext.Provider, { value: box }, h(Top, { figure, says: line, parts: [{ id: 'late', sum: 1, shown, says: 'late', tone: 'crit' }] }))) }); return [host.querySelectorAll('strong [data-touch-roll]').length, host.querySelectorAll('li [data-touch-roll]').length] }
  try {
    expect(await says('—', '3 bills to collect', '8')).toEqual([0, 0])
    expect(await says('$940', '3 bills to collect', '8')).toEqual([0, 0])
    expect(await says('$900', '2 bills to collect', '7')).toEqual([1, 1])
    expect((await says('$12', 'on the shelf', '7'))[0]).toBe(0)
  } finally { await act(async () => root.unmount()); host.remove(); [Element.prototype.animate, Element.prototype.getBoundingClientRect] = had; vi.unstubAllGlobals() }
})
