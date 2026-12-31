// The icon door (bos/bin/icon.mjs) writes a stranger's drawing into our source. It must write a drawing and nothing else.
import { describe, expect, it } from 'vitest'
import { isLine, ours, toJsx } from '../bin/icon.mjs'

describe('an icon taken from outside', () => {
  it('is redrawn with our line when it is a line, and keeps its own drawing when it is not', () => {
    const body = '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" d="M1 1h4"/>'
    expect(isLine(body, 24)).toBe(true)
    expect(toJsx(body, { line: true })).toBe('<path fill="none" stroke="currentColor" strokeLinecap="round" d="M1 1h4" vectorEffect="non-scaling-stroke" />')
    expect(isLine('<path fill="currentColor" d="M1 1h4"/>', 24)).toBe(false)
  })
  it('gives every inner name its own, so two icons on a page never share a gradient', () => {
    expect(toJsx('<defs><linearGradient id="a"><stop offset="0" stop-color="#fff"/></linearGradient></defs><path fill="url(#a)" d="M0 0"/>', { id: 'x' }))
      .toBe('<defs><linearGradient id="x-a"><stop offset="0" stopColor="#fff" /></linearGradient></defs><path fill="url(#x-a)" d="M0 0" />')
  })
  it.each(['<script>alert(1)</script>', '<path d="M0 0" onload="x()"/>', '<image href="https://x.test/a.png"/>', '<use href="https://x.test/a.svg#b"/>', '<path d="{evil()}"/>', '<path d="M0 0"/>{evil()}', '<path fill="url(https://x.test/a)" d="M0 0"/>', '<foreignObject></foreignObject>'])('refuses %s', (body) => {
    expect(() => toJsx(body)).toThrow()
  })
  it('names what we have already drawn first', () => { expect(ours('truck')).toContain('Truck') })
})
