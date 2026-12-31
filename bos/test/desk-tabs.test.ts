// The open tab is in sight on a phone (../src/desk/screen/tabs.tsx): where the row scrolls to, for a tab that is cut, hidden or whole.
import { describe, expect, it } from 'vitest'
import { rowScroll } from '../src/desk/screen/tabs.tsx'

const row = (scrollLeft: number) => ({ scrollLeft, clientWidth: 366 })

describe('the row of tabs and the open one', () => {
  it('leaves the row alone while the whole tab is in sight', () => {
    expect(rowScroll(row(0), { offsetLeft: 116, offsetWidth: 108 })).toBeNull()
  })
  it('brings a tab cut by the right edge to the middle', () => {
    expect(rowScroll(row(0), { offsetLeft: 330, offsetWidth: 166 })).toBe(330 - (366 - 166) / 2)
  })
  it('brings back a tab left behind on the left, never past the start of the row', () => {
    expect(rowScroll(row(200), { offsetLeft: 40, offsetWidth: 100 })).toBe(0)
  })
  it('counts a tab under the faded edge as cut', () => {
    expect(rowScroll(row(0), { offsetLeft: 230, offsetWidth: 120 })).toBe(107)
  })
})
