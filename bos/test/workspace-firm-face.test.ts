// @vitest-environment jsdom
// A firm shows its letters on a colour of its own: fourteen of them in one list used to wear the same shop sign.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ContactFace } from '../workspace/src/base/bust.tsx'
import { firmLetters, firmsIn, firmsOwn } from '../workspace/src/base/firms.ts'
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

it('knows a firm by an address of its own, and leaves people at their own domain a face', () => {
  const own = (all: [string, unknown][]) => all.map(([name, email]) => firmsOwn(name, email))
  expect(own([['Brass Lane Coffee', 'hello@brasslane.example'], ['Salt & Thyme', 'kitchen@saltandthyme.example'], ['Công ty TNHH Nắng Mai', 'ketoan@nangmai.example'], ['Tidewater Museum', 'accounts@tidewater.example']])).toEqual([true, true, true, true])
  expect(own([['Anna Bell', 'anna@annabell.example'], ['Anna Bell', 'a.bell@annabell.example'], ['Maya Okafor', 'maya@harborfilm.example'], ['Lina Ho', 'lina.ho@postbox.example'], ['Gma Ho', 'x@gma.example'], ['Lina Ho', undefined], ['', 'a@b.example'], ['Lina Ho', 'not an address']])).toEqual([false, false, false, false, false, false, false, false])
})

it('finds the firms in customers, bills and repeating bills, whatever the address column is called', () => {
  const row = (id: string, values: Record<string, unknown>, more = {}) => ({ id, table: 'people', order: 0, by: 'x', at: 0, made: 0, values, ...more })
  const rows = [row('1', { name: 'Studio Lune', mail: 'hello@studiolune.example' }), row('2', { name: 'Anna Bell', mail: 'anna@annabell.example' }), row('3', { name: 'The Old Mill', kind: 'hotel' }), row('4', { name: 'Gone Gallery', mail: 'hi@gonegallery.example' }, { bin: 1 })]
  const found = firmsIn(rows as never, [{ who: 'Tallow House', email: 'office@tallowhouse.example' }, { who: 'Kit Marlow' }] as never, [{ who: 'Orbit Climbing', email: 'team@orbitclimbing.example' }] as never)
  expect([...found]).toEqual(['Studio Lune', 'The Old Mill', 'Tallow House', 'Orbit Climbing'])
})
