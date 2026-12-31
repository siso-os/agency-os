// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { Thing, type ThingSize } from '../src/thing/thing.tsx'

it('grows the original picture and name, keeps the action separate and folds on Escape', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div'), root = createRoot(host), run = vi.fn(), visit = vi.fn()
  function Sample() {
    const [size, set] = useState<ThingSize>('row')
    return <Thing size={size} onSize={set} onVisit={visit} name="A" picture={<img alt="B" />} facts="Details" sum="₫ 637,355,000,000" act={{ label: 'Go', run }} />
  }
  try {
    await act(() => root.render(<Sample />))
    const name = host.querySelector('button')!, image = host.querySelector('img')
    for (const size of ['card', 'open']) {
      await act(() => name.click())
      expect(host.querySelector('article')?.dataset.size).toBe(size)
      expect(host.querySelector('button')).toBe(name)
      expect(host.querySelector('img')).toBe(image)
    }
    await act(() => host.querySelectorAll('button')[1]!.click())
    expect(run).toHaveBeenCalledOnce()
    expect(visit).not.toHaveBeenCalled()
    await act(() => name.click())
    expect(visit).toHaveBeenCalledOnce()
    expect(host.textContent).toContain('Details')
    await act(() => { name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(host.textContent).not.toContain('Details')
    expect(host.textContent).toContain('637,355,000,000')
  } finally { await act(() => root.unmount()); vi.unstubAllGlobals() }
})

it('reverses from the presented box and skips offscreen or reduced motion changes', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  let reduced = false
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const render = (size: ThingSize) => act(() => root.render(<Thing size={size} name="A" picture="B" onSize={() => {}} />))
  try {
    await render('row')
    const panel = host.querySelector('article')!
    const plate = panel.querySelector<HTMLElement>('.kit-thing-plate')!
    const hostMove = vi.fn()
    const cancel = vi.fn(), frames: Keyframe[][] = []
    const animate = vi.fn((keys: Keyframe[]) => { frames.push(keys); return { cancel } })
    for (const node of [panel, ...panel.querySelectorAll('*')]) Object.defineProperty(node, 'animate', { value: node === panel ? hostMove : node === plate ? animate : () => ({ cancel }) })
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 60))
    const measure = vi.spyOn(plate, 'getBoundingClientRect')
    measure.mockReturnValueOnce(new DOMRect(0, 0, 800, 60)).mockReturnValueOnce(new DOMRect(0, 0, 200, 300))
    const nextFrame = vi.fn()
    vi.stubGlobal('requestAnimationFrame', nextFrame)
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const timeline = Object.getOwnPropertyDescriptor(document, 'timeline')
    Object.defineProperty(document, 'timeline', { configurable: true, value: { currentTime: 100 } })
    try {
      await render('card')
      await Promise.resolve()
      expect(nextFrame).not.toHaveBeenCalled()
      expect(animate).toHaveBeenCalledOnce()
      expect(animate.mock.results[0]?.value).not.toHaveProperty('startTime')
    } finally {
      if (timeline) Object.defineProperty(document, 'timeline', timeline)
      else Reflect.deleteProperty(document, 'timeline')
    }
    expect(frames[0]?.[0]?.transform).toContain('scale(4,')
    measure.mockReturnValueOnce(new DOMRect(10, 20, 400, 180)).mockReturnValueOnce(new DOMRect(0, 0, 800, 60))
    await render('row')
    expect(cancel).toHaveBeenCalled()
    expect(frames[1]?.[0]?.transform).toBe('translate(-190px,80px) scale(0.5,3)')
    vi.mocked(panel.getBoundingClientRect).mockReturnValue(new DOMRect(0, innerHeight + 1, 800, 60))
    await render('card')
    reduced = true
    measure.mockReturnValue(new DOMRect(0, 0, 200, 300))
    await render('open')
    expect(animate).toHaveBeenCalledTimes(2)
    expect(hostMove).not.toHaveBeenCalled()
  } finally { await act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() }
})
