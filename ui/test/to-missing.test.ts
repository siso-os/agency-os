// @vitest-environment jsdom
// A button that cannot be pressed yet leads to the first field that is still empty (src/field/to-missing.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toMissing } from '../src/field/to-missing.ts'

const at = () => document.activeElement?.id
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  document.body.innerHTML = `
    <div data-need="who"><input id="named" value="Ines"><input id="hidden" type="hidden"><input id="off" disabled><textarea id="phone"></textarea></div>
    <details id="fold"><summary>Bring it</summary><div><input id="address" data-need="place"></div></details>
    <div data-need="full"><input id="first" value="a"><input id="second" value="b"></div>
    <div data-need="pick"><button id="choose">Choose</button></div>
    <div data-need="nothing"><p>Only words</p></div>`
})

describe('to what is missing', () => {
  it('puts the cursor in the first empty field, past the filled, hidden and switched-off ones', () => {
    expect(toMissing('who')).toBe(true)
    expect(at()).toBe('phone')
  })
  it('opens the fold a field lies in, and brings it to the middle', () => {
    expect(toMissing('place')).toBe(true)
    expect((document.getElementById('fold') as HTMLDetailsElement).open).toBe(true)
    expect(at()).toBe('address')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' })
  })
  it('takes the first field when all are filled, and the button when there is no field', () => {
    toMissing('full'); expect(at()).toBe('first')
    toMissing('pick'); expect(at()).toBe('choose')
  })
  it('does not glide for a person who asked for less movement', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true })); toMissing('who')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' })
  })
  it('says when there is nowhere to go', () => {
    expect(toMissing('nobody')).toBe(false)
    expect(toMissing('nothing')).toBe(false)
  })
})
