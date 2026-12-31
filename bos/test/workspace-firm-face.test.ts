// @vitest-environment jsdom
// A firm shows its letters on a colour of its own: fourteen of them in one list used to wear the same shop sign.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ContactFace, firmLetters } from '../workspace/src/base/bust.tsx'
import { Face } from '../src/art/face.tsx'

it('takes the letters that are the firm\'s own', () => {
  expect(['Quince Homes', 'The Old Mill', 'Công ty TNHH Nắng Mai', 'Kindling', 'Ánh Trăng Interiors', 'Harbour & Co', 'The', '21 Grams', ''].map(firmLetters)).toEqual(['QH', 'OM', 'NM', 'K', 'ÁT', 'H', 'T', '2G', ''])
})
it('leaves a person their face', () => { expect(renderToStaticMarkup(h(Face, { name: 'Lina Ho' }))).toContain('data-portrait') })

it('knows a firm by the legal form in its own name, and nobody by a surname', () => {
  const firm = (name: string) => renderToStaticMarkup(h(ContactFace, { name })).includes('data-firm')
  expect(['Công ty TNHH Nắng Mai', 'CÔNG TY CP Ánh Trăng', 'Quince Homes Ltd', 'Harbour Inc.'].map(firm)).toEqual([true, true, true, true])
  expect(['Lina Ho', 'Nguyễn Công Tý', 'Inc Pham', 'Ann Limitedova'].map(firm)).toEqual([false, false, false, false])
})
