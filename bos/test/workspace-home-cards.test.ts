// The cards of the first page: each module brings its own, and the business's own order decides which stand.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CardFaces } from '../workspace/src/home/card.tsx'
import { cardsOf } from '../workspace/src/home/cards.tsx'
import type { Module } from '../workspace/src/modules.tsx'
import { modulesFor } from '../workspace/src/all.tsx'
import { shelfLine } from '../workspace/src/stock/card.tsx'

const card = () => null, said = (modules: Pick<Module, 'id' | 'cards'>[], front?: string[]) => cardsOf(modules, front).map((one) => one.key)
describe('the cards of the first page', () => {
  const some = [{ id: 'home' }, { id: 'stock', cards: [card] }, { id: 'shows', cards: [card] }, { id: 'orders', cards: [card, card] }, { id: 'money', cards: [card] }]
  it('begins with what was sold where nothing was said', () => { expect(said(some)).toEqual(['orders0', 'orders1', 'money0', 'stock0', 'shows0']) })
  it('begins with what the business asked for', () => { expect(said(some, ['home', 'shows', 'money'])).toEqual(['shows0', 'money0', 'stock0', 'orders0', 'orders1']) })
  it('leaves out what this person has no place for', () => { expect(said(some.filter((one) => one.id !== 'money'))).not.toContain('money0') })
  it('keeps the last of the four places for Friday’s cards while they wait, in whatever order the rest stand', () => {
    const dealt = [...some, { id: 'deck', cards: [card] }]
    expect(said(dealt)).toEqual(['orders0', 'orders1', 'money0', 'deck0', 'stock0', 'shows0']); expect(said(dealt, ['home', 'shows', 'money', 'stock', 'orders'])[3]).toBe('deck0')
    expect(said(dealt.slice(-2))).toEqual(['money0', 'deck0'])
  })
  it('has a card of its own for every module that names one, each key once', () => {
    const all = said(modulesFor('en'))
    expect(new Set(all).size).toBe(all.length); expect(all).toEqual(expect.arrayContaining(['orders0', 'orders1', 'money0', 'stock0', 'shows0', 'cover0', 'coach0', 'bespoke0', 'inbox0']))
  })
  it('never says nothing is sold out under the number of things that are', () => {
    expect([shelfLine(0, 0), shelfLine(0, 2), shelfLine(1, 2), shelfLine(1, 0)]).toEqual(['full', 'low', 'low', 'rest'])
  })
  it('shows who owes on two bills as one face, and still four people', () => {
    const shown = renderToStaticMarkup(createElement(CardFaces, { who: ['Ana', 'Ben', 'Ana', 'Cleo', 'Dan', 'Eve'].map((name) => ({ name })) }))
    const faces = createElement(CardFaces, { who: ['Ana', 'Ben', 'Cleo', 'Dan'].map((name) => ({ name })) })
    expect(shown).toBe(renderToStaticMarkup(faces))
  })
})
