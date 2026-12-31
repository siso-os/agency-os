// origin: siso build. The cards of Home as they stand in the page, and where each of them lies, said in one sheet of style.
import { useLayoutEffect, useState } from 'react'
import { useHouse } from '../base/box.ts'
import { COLUMNS, homeWidgetTitle, type HomeBoardLayout, type HomeWidgetId } from './engine.ts'
import { cardsOf } from './hands.ts'

export const boardNow = () => document.querySelector<HTMLElement>('[data-home-board]')
/** On a phone the cards roll in a sheet of their own: it begins at the first of them. */
export const toTop = () => { const sheet = boardNow()?.closest('.ws-horizon-agenda'); if (sheet) sheet.scrollTop = 0 }
const HEADLESS = new Set<HomeWidgetId>(['needs', 'cards', 'shop_money', 'steps'])
/** Whether a card does not begin with a line of its own name, where the handle could stand. */
export const headless = (id: HomeWidgetId) => HEADLESS.has(id)
/** The board and its cards as they stand in the page, asked again whenever the page is drawn anew. */
export function useCards(on: boolean) {
  const [now, setNow] = useState<{ board: HTMLElement | null; cards: [HomeWidgetId, HTMLElement][]; /** Those with nothing in them today. */ bare: Set<HomeWidgetId> }>({ board: null, cards: [], bare: new Set() })
  useLayoutEffect(() => {
    if (!on) return
    const read = () => {
      const board = boardNow(), cards = board ? [...cardsOf(board)] : []
      // What is in a card is only looked at meanwhile.
      const own = (card: HTMLElement) => [...card.children].filter((one) => !one.matches('.ws-arr, .ws-arr-plate, .ws-arr-says, .ws-arr-name')) as HTMLElement[]
      for (const [, card] of cards) for (const one of own(card)) one.inert = true
      const bare = new Set(cards.filter(([, card]) => !own(card).some((one) => one.textContent || one.querySelector('svg, img, canvas'))).map(([id]) => id))
      setNow((was) => (was.board === board && was.cards.length === cards.length && cards.every(([id, one], at) => was.cards[at]![0] === id && was.cards[at]![1] === one) && [...bare].join() === [...was.bare].join() ? was : { board, cards, bare }))
    }
    read(); const watch = new MutationObserver(read), page = document.querySelector('.ws-main') ?? document.body
    watch.observe(page, { childList: true, subtree: true, characterData: true }); return () => { watch.disconnect(); for (const one of document.querySelectorAll<HTMLElement>('[data-home-widget] > [inert]')) one.inert = false }
  }, [on])
  return now
}
/** The order, the widths and what is put away, as one sheet of style: moving a card draws nothing again. */
export const laid = (layout: HomeBoardLayout, phone: boolean): string => layout.widgets.map(({ id, span, hidden }, at) => `[data-home-board]>[data-home-widget='${id}']{${hidden ? '--ws-away:1;position:absolute!important;visibility:hidden;inset:0 auto auto 0;inline-size:min(420px,80vw);pointer-events:none' : `order:${at};grid-column:${phone || span === 'full' ? '1/-1' : `span ${COLUMNS[span]}`}!important`}}`).join('') + '@media (max-width:620px){[data-home-board]>[data-home-widget]{grid-column:1/-1!important}}'
/** What a card is called here. */
export function useNames() { const { lang } = useHouse(); return (id: HomeWidgetId) => homeWidgetTitle(id, lang === 'vi' ? 'vi' : 'en') }
