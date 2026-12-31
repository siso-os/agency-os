// @vitest-environment jsdom
// HeatmapMatrix's numbers stay readable on every shade. A cell is one of five shades of its tone mixed into the card
// colour; a number written straight on it in ink or in the card colour falls under 4.5:1 somewhere between the fourth
// and the fifth shade in every tone and theme (#fffdf9 on #839db9 is 2.76:1). So each
// number sits on a chip of the card colour, in ink (the card's own words, about 15:1), and the shade shows around it.
// A cell with no data is drawn in ink with a dash in the card colour.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { HeatmapMatrix } from '../src/charts/charts.tsx'

let host: HTMLDivElement, root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

describe('HeatmapMatrix numbers on every shade', () => {
  for (const tone of ['red', 'amber', 'blue'] as const) {
    it(`${tone}: each number is ink on a card-coloured chip, from the palest shade to the darkest`, async () => {
      // One row per shade: 0, then a quarter, a half, three quarters and all of the highest; NaN is "no data".
      const values = [[0, 25, 50, 75, 100, Number.NaN]]
      await act(async () => root.render(h(HeatmapMatrix, { rows: ['Room 1'], cols: ['8h', '9h', '10h', '11h', '12h', '13h'], values, caption: 'Minutes used', valueLabel: 'minutes', tone })))
      const cells = [...host.querySelectorAll<HTMLButtonElement>('button[data-cell]')]
      expect(cells).toHaveLength(6)
      const shades = new Set<string>()
      for (const cell of cells.slice(0, 5)) {
        shades.add(cell.style.backgroundColor)
        const chip = cell.querySelector('span')
        expect(chip, `cell ${cell.dataset.cell}`).not.toBeNull()
        expect(chip!.className.split(' ')).toEqual(expect.arrayContaining(['bg-card', 'text-card-foreground']))
        expect(chip!.textContent).toMatch(/^\d+$/)
        // Nothing on the cell itself sets a colour for words: the chip's words are the only ones.
        expect(cell.style.color).toBe('')
      }
      expect(shades.size, 'five shades, palest to darkest').toBe(5)
      const none = cells[5]!
      expect(none.textContent).toBe('–')
      expect(none.querySelector('span')).toBeNull()
      expect(none.getAttribute('style')).toContain('var(--sys-ink)')
      expect(none.getAttribute('style')).toContain('color: var(--sys-surface)')
    })
  }
})
