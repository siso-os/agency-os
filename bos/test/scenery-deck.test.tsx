// origin: siso build. A drawing needs no network and can stand empty.
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { Deck } from '../src/scenery/deck.tsx'

test('the deck takes local light and keeps the actual work outside the decorative layer', () => {
  const html = renderToStaticMarkup(<Deck light="morning" subject={<img src="chair.webp" alt="" />}><button>Review</button></Deck>)
  expect(html).toContain('data-light="morning"')
  expect(html).toContain('chair.webp')
  expect(html).toContain('</div><button>Review</button>')
  const empty = renderToStaticMarkup(<Deck light="night">All done</Deck>)
  expect(empty).not.toContain('bos-deck-subject')
  expect(empty).not.toContain('<img')
  expect(empty).toContain('All done')
})
