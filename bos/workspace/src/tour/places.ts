// origin: siso build. One real control or piece of work on each page, with its matching clay object.
import type { ClaySpotName } from '@siso-blocks/bos/scenery'
import type { TOLD } from './say.ts'

export const places = {
  home: ['home', '.ws-priority, .ws-first-one'],
  yes: ['checklist-board', '.ws-yq-list li > a, .ws-yq .ws-nothing :is(a, button), .ws-yq-ways a'],
  numbers: ['report-bars', '.ws-num-board article[data-card], .ws-num-rgrid article'],
  day: ['alarm-clock', '.ws-my-day [data-heap="today"] li, .ws-mine-clear'],
  people: ['team', '.ws-people > a:not(:first-child), .ws-people-first .ws-nothing :is(button, a)'],
  orders: ['order-bag', '.ws-sale .kit-dt-row, .ws-personal-record, .ws-sale .ws-nothing :is(button, a)'],
  customers: ['handshake', '.ws-cust .kit-dt-row'],
  goods: ['product-tag', '.gd-rows li > button, .gd-table tbody tr, .gd-table .gd-name, .gd-tiles li > button'],
  inbox: ['speech-bubbles', '.ws-inbox-list section li > a[href^="#/inbox/"], .ws-inbox-empty .ws-do'],
  calendar: ['desk-calendar', '.ws-agenda-days li:not([data-past]), .ws-hours-grid [data-today] .ws-hours-item, .ws-hours-long a'],
  money: ['wallet-coins', '.ws-money-view > .ws-top, .ws-money-view .kit-dt-row'],
  till: ['ledger-coins', 'input[type="search"], button[aria-pressed]'],
  buying: ['parcel', 'a[href^="#/buying/"], tbody tr'],
  calls: ['headset', 'a[href^="#/calls/"], li a'],
  flow: ['flag', '[draggable="true"], [role="tab"]'],
  files: ['filing-cabinet', 'a[download], a[href^="#/files/"]'],
  talk: ['message-phone', 'a[href^="#/talk/"]'],
  ways: ['stacked-books', 'a[href^="#/ways/"]'],
  daily: ['recap-phone', 'textarea, form button'],
  stock: ['parcel', 'input[type="search"], tbody tr'],
  cash: ['ledger-coins', 'tbody tr, [role="tab"]'],
  debts: ['wallet-coins', 'tbody tr, a[href^="#/debts/"]'],
  shop: ['shopfront', 'a[href^="#/shop/"]'],
  paper: ['rising-sun', 'article, .ws-paper li'],
  docs: ['star-folder', 'a[href^="#/docs/"]'],
  tables: ['window-stack', 'a[href^="#/tables/"]'],
  training: ['stacked-books', 'a[href^="#/training/"]'],
  agents: ['control-desk', 'a[href^="#/agents/"]'],
} satisfies Record<keyof typeof TOLD.en, [ClaySpotName, string]>

export function ring(main: HTMLElement, card: HTMLElement, selector: string, empty: (value: boolean) => void) {
  const visible = (node: HTMLElement) => {
    const box = node.getBoundingClientRect()
    return box.width > 12 && box.height > 12 && box.width <= main.clientWidth + 1 &&
      !node.closest('[aria-hidden="true"], [hidden], [inert], [data-outline]') && node.checkVisibility({ visibilityProperty: true })
  }
  const find = (query: string) => [...main.querySelectorAll<HTMLElement>(query)].find(visible)
  // A table can clip an outline outside its first row. Draw in the frame, above the page and below the guide.
  const line = document.createElement('i')
  line.className = 'ws-tour-ring'
  line.hidden = true
  line.setAttribute('aria-hidden', 'true')
  const page = card.parentElement!
  card.before(line)
  let selected: HTMLElement | undefined
  const fit = () => {
    if (!selected) return
    const rect = selected.getBoundingClientRect(), base = page.getBoundingClientRect()
    const left = Math.max(4, rect.left - base.left - 10), right = Math.min(base.width - 4, rect.right - base.left + 10)
    const row = selected.matches('tr, li, li > a, li > button')
    const gap = row ? 2 : 10
    Object.assign(line.style, {
      left: left + 'px', top: rect.top - base.top - gap + 'px',
      width: right - left + 'px', height: rect.height + gap * 2 + 'px',
    })
  }
  // Scroll restoration runs after the page commits. Check again in the next frame, after the shell has settled.
  let frame = 0
  const reveal = () => {
    if (!selected) return
    const rect = selected.getBoundingClientRect()
    if (rect.bottom > card.getBoundingClientRect().top - 12 || rect.top < main.getBoundingClientRect().top + 8) {
      selected.scrollIntoView({ block: 'center', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    }
    fit()
  }
  const resize = new ResizeObserver(fit)
  resize.observe(card)
  resize.observe(main)
  main.addEventListener('scroll', fit, true)
  window.addEventListener('resize', fit)
  const show = () => {
    // A selector list follows document order. On Home the figures and search may precede the lead.
    const target = find(selector) ?? (selector === places.home[1]
      ? find('.ws-first, .ws-today-figures > a, .ws-needs li, .ws-day-list li')
      : find('.ws-nothing :is(a, button), .ws-inbox-find label, .ws-do, .ws-first, .ws-yq-ways a') ?? find('article, li, [role="tab"][aria-selected="true"], .ws-nothing') ?? find('a, button, label'))
    if (target === selected) return fit()
    if (selected) { resize.unobserve(selected); delete selected.dataset.tourFocus }
    selected = target
    line.hidden = !target
    if (!target) return
    line.toggleAttribute('data-photo', target.matches('.ws-priority'))
    resize.observe(target)
    empty(!!target.closest('.ws-nothing, .ws-people-first'))
    target.dataset.tourFocus = ''
    fit()
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(reveal)
  }
  show()
  const observer = new MutationObserver(show)
  observer.observe(main, { childList: true, subtree: true })
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    resize.disconnect()
    window.removeEventListener('resize', fit)
    main.removeEventListener('scroll', fit, true)
    line.remove()
    if (selected) delete selected.dataset.tourFocus
  }
}
