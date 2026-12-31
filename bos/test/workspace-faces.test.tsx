// @vitest-environment jsdom
// Somebody without a photo: drawn, drawn in the business's own colours, or two letters. One choice reaches every page.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { Portrait, dressFaces, lettersOf, portraitGround, portraitOf } from '@siso-blocks/ui'
import { Face, faceDress, hexFrom, actOf } from '../src/index.ts'
import { readStyle } from '../workspace/src/settings/style.ts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const read = (url: string) => decodeURIComponent(url.slice('data:image/svg+xml,'.length))
const ours = (name: string) => name === 'Mateo Rossi', house = { name: 'Nắng Mai', look: 'moss', faces: 'house' as const }, green = hexFrom(actOf('moss').fill)
const star = { url: 'data:image/svg+xml;base64,PHN2Zy8+', wide: 1, reads: 'light' as const }
afterEach(() => dressFaces())

it('stays as it was drawn until somebody chooses otherwise', () => {
  const was = portraitOf('Mateo Rossi')
  expect(faceDress({ ...house, faces: undefined })).toBeUndefined(); expect(faceDress({ ...house, faces: 'drawn' })).toBeUndefined()
  dressFaces(faceDress(house, ours)); expect(portraitOf('Mateo Rossi')).not.toBe(was)
  dressFaces(); expect(portraitOf('Mateo Rossi')).toBe(was)
})

it('draws no beard: a name cannot tell who has one', () => {
  const all = new Set(Array.from({ length: 400 }, (_, i) => read(portraitOf(`Somebody ${i}`)))); expect(new Set([...all].map((face) => face.replace(/#[0-9a-f]{6}/g, ''))).size).toBe(12)
  // A mouth drawn pale can only be seen on a beard; each of them has its mouth in ink, straight on the skin.
  for (const face of all) expect(face.match(/stroke="([^"]+)" stroke-width="1\.7"/)?.[1]).toBe('#111d36')
  // Skin is skin: the colour of a sky or a wall stands behind a face, never on it.
  for (const face of all) expect(['#ffd2a5', '#e7a275', '#bd7757', '#f7bb94', '#a5644a', '#ffdab8', '#fff6e2']).toContain(face.match(/26 51Z" fill="([^"]+)"/)?.[1])
})

it('puts the business\u2019s own people in its shirt with its mark, and leaves a customer theirs', () => {
  const dress = faceDress(house, ours)!, mine = read(portraitOf('Mateo Rossi', dress)), theirs = read(portraitOf('Lina Ho', dress))
  expect(mine).toContain(`fill="${green}"`); expect(mine).toContain('>N</text>'); expect(theirs).not.toContain(green); expect(theirs).not.toContain('<text')
  expect(dress.grounds).toContain(portraitGround('Lina Ho', dress)); expect(theirs).toContain(portraitGround('Lina Ho', dress))
})

it('wears the logo when it can be carried in the picture, else the first letter', () => {
  expect(read(portraitOf('Mateo Rossi', faceDress({ ...house, logo: star }, ours)))).toContain(`<image href="${star.url}"`)
  for (const logo of [{ ...star, url: '/logo/gold.webp' }, { ...star, reads: 'dark' as const }, { ...star, url: `data:image/png;base64,${'A'.repeat(30_000)}` }]) {
    const face = read(portraitOf('Mateo Rossi', faceDress({ ...house, logo }, ours))); expect(face).not.toContain('<image'); expect(face).toContain('>N</text>')
  }
})

it('tells people apart: sixty names, far more faces than there are drawings, and the same one for a name each time', () => {
  const first = ['Ada', 'Lena', 'Maya', 'Ruben', 'Paul', 'Sofia', 'Nora', 'Hugo', 'Mateo', 'Linh'], last = ['Bright', 'Fischer', 'Okafor', 'Falk', 'Stern', 'Trần'], names = first.flatMap((one) => last.map((two) => `${one} ${two}`))
  for (const dress of [undefined, faceDress(house, ours)]) { const faces = names.map((one) => portraitOf(one, dress)); expect(new Set(faces).size).toBeGreaterThan(40); expect(names.map((one) => portraitOf(one, dress))).toEqual(faces) }
})

it('writes two letters, and nothing a name says gets into the picture as more than letters', () => {
  const dress = { letters: true }
  expect(lettersOf('Phạm Minh Tâm (demo)')).toBe('MT'); expect(read(portraitOf('Phạm Minh Tâm', dress))).toContain('>MT</text>')
  expect(read(portraitOf('Ann <script>', dress))).toContain('>AS</text>'); expect(read(portraitOf('+84 90 123', dress))).toContain('>?</text>')
  expect(read(portraitOf('Mateo Rossi', faceDress({ ...house, name: '"<b>' }, ours)))).not.toContain('<b>')
})

it('changes the faces that already stand on a page, and never a photo', () => {
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  act(() => root.render(<><Portrait name="Mateo Rossi" /><Face name="Mateo Rossi" /><Face name="Mateo Rossi" src="/me.webp" /></>))
  const urls = () => [...document.querySelectorAll('img')].map((one) => one.getAttribute('src')!), was = urls(); expect(was[0]).toBe(was[1])
  act(() => dressFaces(faceDress(house, ours))); expect(urls()[0]).not.toBe(was[0]); expect(urls()[0]).toBe(urls()[1]); expect(urls()[2]).toBe('/me.webp')
  act(() => root.unmount())
})

it('can be set for a business in its own style file', () => {
  expect(readStyle({ faces: 'house' })).toMatchObject({ faces: 'house' }); expect(() => readStyle({ faces: 'cats' })).toThrow()
})
