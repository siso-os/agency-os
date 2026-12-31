// @vitest-environment jsdom
// A firm shows its letters on a colour of its own: fourteen of them in one list used to wear the same shop sign.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { firmLetters } from '../workspace/src/base/bust.tsx'
import { Face } from '../src/art/face.tsx'

it('takes the letters that are the firm\'s own', () => {
  expect(['Quince Homes', 'The Old Mill', 'Công ty TNHH Nắng Mai', 'Kindling', 'Ánh Trăng Interiors', 'Harbour & Co', 'The', '21 Grams', ''].map(firmLetters)).toEqual(['QH', 'OM', 'NM', 'K', 'ÁT', 'H', 'T', '2G', ''])
})
it('leaves a person their face', () => { expect(renderToStaticMarkup(h(Face, { name: 'Lina Ho' }))).toContain('data-portrait') })
